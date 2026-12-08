import { Capacitor } from '@capacitor/core';
import { audio } from './audio';
import { BEASTS, ARENA_MAPS, CONTESTANT_COUNT, XP_THRESHOLDS, signatureTier, signatureEvolution, mapFor, createMatch, stepMatch, visibleFrom, type ArenaId, type Input, type Match, type Talent } from './simulation';
import { MenagerieView, drawBeastPortrait, loadMenagerieArt } from './visuals';
import { loadCombatArt } from './art';
import { MenagerieUI } from './interface';
import { ARMOR, loadAccount, saveAccount, accountView, applySoloBoost, buyBeast, buyArmor, equipArmor, buyConsumable, selectConsumable, earnMatch, type Reward } from './progression';

type Action = 'attack' | 'signature' | 'defence' | 'interact';

interface OnlineSnapshot {
  type: 'snapshot';
  match: Match;
  alive: number;
  placement: number;
  survived: number;
  winnerName?: string;
}

const nativeApp = Capacitor.isNativePlatform();
const root = document.getElementById('menagerie-app')!;
// WebKit can still deliver native gesture events on older iOS versions.
// Block only the browser's zoom gesture; never cancel touchend/pointerup,
// which would swallow attack taps or leave a held control stuck.
const blockZoomGesture=(event:Event)=>{if(event.cancelable)event.preventDefault();};
root.addEventListener('dblclick', blockZoomGesture, {passive:false});
for(const type of ['gesturestart','gesturechange','gestureend']){
  root.addEventListener(type,blockZoomGesture,{passive:false});
}

if (!nativeApp && new URLSearchParams(location.search).get('mode') === 'online') {
  location.replace('/online.html');
} else {
  const loading = document.createElement('div');
  loading.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;text-align:center;background:#121927;color:#f5d89b;font:700 22px Georgia,serif;gap:16px';
  loading.textContent = 'Preparing the beasts…';
  root.append(loading);
  root.setAttribute('aria-busy','true');
  void loadMenagerieArt().then(() => {
    root.removeAttribute('aria-busy');
    launch(root);
  }).catch(error => {
    console.error(error);
    root.removeAttribute('aria-busy');
    loading.textContent = 'The arena artwork could not load.';
    const retry = document.createElement('button');
    retry.textContent = 'Try again';
    retry.addEventListener('click', () => location.reload());
    loading.append(retry);
  });
}

function launch(root: HTMLElement) {
  let storage:Storage|undefined;
  try{storage=window.localStorage;}catch{/* The game remains playable without persistent storage. */}
  const account=loadAccount(storage);
  let runReward:Reward|undefined;
  let pendingTalent:Talent|undefined;
  let match: Match | null = null;
  let preparingBattle=false;
  let combatArtReady=false;
  let socket: WebSocket | null = null;
  let latestOnline: OnlineSnapshot | null = null;
  let incoming: OnlineSnapshot | null = null;
  let lastSend = 0;
  let placement = CONTESTANT_COUNT;
  let survived = 0;
  let resultShown = false;
  let lastFrame = performance.now();
  let touchMove = { x: 0, y: 0 };
  let pointerAim: { x: number; y: number } | undefined;
  let pointerAimAt=0;
  let pointerAttack: number | null = null;
  let touchAttack = false;
  let rewardUntil = 0;
  let rewardMessage = '';
  let announcedCacheId = 0;
  let claimedCacheId = 0;
  const keys = new Set<string>();
  const pending = new Set<Action>();
  let heldAttack = false;
  const actions: Record<string, Action> = {
    Space: 'attack',
    KeyQ: 'signature',
    ShiftLeft: 'defence',
    ShiftRight: 'defence',
    KeyE: 'interact',
  };
  const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

  function clearInputs() {
    keys.clear();
    pending.clear();
    heldAttack = false;
    touchAttack = false;
    pointerAttack = null;
    touchMove = { x: 0, y: 0 };
    pointerAim = undefined;
    pendingTalent=undefined;
  }

  function refreshAccount(){saveAccount(account,storage);ui.setAccount(accountView(account));view.setArmorStyle(ARMOR.find(a=>a.id===account.armorEquipped));}

  function awardRun(current:Match,won:boolean,place:number,seconds:number){
    if(runReward)return runReward;
    const player=current.entities[0];
    runReward=earnMatch(account,{beastId:player.beastId,survived:seconds,placement:place,won,kos:player.kos,damage:player.damageDealt,matchXp:player.xp});
    refreshAccount();return runReward;
  }

  function closeOnline() {
    const previous = socket;
    socket = null;
    previous?.close();
    latestOnline = null;
    incoming = null;
    ui.setOnlineWaiting(false);
    ui.showOnlineStatus('');
  }

  async function prepareBattle(){
    if(combatArtReady)return true;
    if(preparingBattle)return false;
    preparingBattle=true;
    const overlay=document.createElement('div');
    overlay.className='mg-combat-loading';
    overlay.innerHTML='<strong>Preparing the arena</strong><span>Loading directional combat animation…</span>';
    root.append(overlay);
    try{await loadCombatArt();combatArtReady=true;return true;}
    catch(error){console.error(error);ui.showOnlineStatus('Combat artwork could not load. Try again.');return false;}
    finally{preparingBattle=false;overlay.remove();}
  }

  async function joinOnline(id: string, code: string, arenaId: ArenaId, entryIndex = 0) {
    if(!account.unlocked.includes(id)||!(await prepareBattle()))return;
    closeOnline();
    clearInputs();
    ui.showOnlineStatus('Connecting to room ' + code + '…');
    ui.setOnlineWaiting(true);
    const configured = import.meta.env.VITE_MENAGERIE_SOCKET_URL;
    const url = configured || (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/menagerie-socket';
    let connection: WebSocket;
    try {
      connection = new WebSocket(url);
    } catch {
      ui.setOnlineWaiting(false);
      ui.showOnlineStatus('Room server URL is invalid. You can still play solo.');
      return;
    }
    socket = connection;
    lastSend = 0;
    void audio.init();

    function failed(message: string) {
      if (socket !== connection) return;
      closeOnline();
      clearInputs();
      match = null;
      ui.showRoster();
      ui.showOnlineStatus(message);
    }
    const connectTimeout = window.setTimeout(() => failed('Room connection timed out. You can still play solo.'), 10000);
    connection.addEventListener('open', () => {
      window.clearTimeout(connectTimeout);
      if (socket === connection) connection.send(JSON.stringify({ type: 'join', code, beastId: id, arenaId, entryIndex }));
    });
    connection.addEventListener('message', event => {
      if (socket !== connection) return;
      let packet;
      try { packet = JSON.parse(event.data); } catch { return; }
      if (!packet || typeof packet !== 'object') return;
      if (packet.type === 'waiting') {
        const arena = ARENA_MAPS[packet.arenaId as ArenaId]?.name;
        ui.showOnlineStatus('Room ' + packet.code + (arena ? ' · ' + arena : '') + ' · ' + packet.count + ' / ' + CONTESTANT_COUNT + ' players · Starts in ' + packet.seconds + 's');
      } else if (packet.type === 'error') {
        failed(packet.message);
      } else if (packet.type === 'snapshot') {
        incoming = packet as OnlineSnapshot;
      }
    });
    connection.addEventListener('close', () => {
      window.clearTimeout(connectTimeout);
      failed('Room disconnected. Join again or play solo.');
    });
    connection.addEventListener('error', () => failed('Room server unavailable. You can still play solo.'));
  }

  const ui = new MenagerieUI(root, BEASTS, {
    async start(id: string, arenaId: ArenaId, entryIndex = 0) {
      if (ui.portraitBlocked||!account.unlocked.includes(id)||!(await prepareBattle())) return;
      closeOnline();
      clearInputs();
      match = createMatch(id, arenaId, entryIndex);
      runReward=undefined;
      const boost=applySoloBoost(account,match);
      refreshAccount();
      placement = match.entities.length;
      survived = 0;
      rewardUntil = 0;
      rewardMessage = boost ? boost+' activated' : '';
      if(boost)rewardUntil=3;
      audio.resetMatch();
      announcedCacheId = 0;
      claimedCacheId = 0;
      resultShown = false;
      lastFrame = performance.now();
      ui.showMatch(match.arenaId, match.entities[0].spawnIndex);
      updateHUD(match);
      view.draw(match, 0);
      void audio.init().then(() => {
        if (match && !match.finished) {
          audio.setMusicVolume(.32);
          audio.warm(match.entities.map(e=>e.beastId));
          audio.startArena(match.arenaId);
          audio.shared('start');
        }
      });
    },
    buyBeast(id){if(buyBeast(account,id)){refreshAccount();audio.playSound('powerup');}},
    buyArmor(id){if(buyArmor(account,id)){refreshAccount();audio.playSound('powerup');}},
    equipArmor(id){if(equipArmor(account,id))refreshAccount();},
    buyConsumable(id){if(buyConsumable(account,id)){refreshAccount();audio.playSound('select');}},
    selectConsumable(id){if(selectConsumable(account,id))refreshAccount();},
    investTalent(kind){if(match&&!match.finished&&match.entities[0].alive&&match.entities[0].talentPoints>0)pendingTalent=kind;},
    action(action: Action) {
      if (!match || match.finished || ui.portraitBlocked || !match.entities[0].alive) return;
      // On-screen action buttons use nearest-target assist, including while moving.
      pointerAim = undefined;
      pending.add(action);
    },
    holdAttack(held: boolean) {
      touchAttack = held && !!match && !match.finished && !!match.entities[0].alive && !ui.portraitBlocked;
      if (touchAttack) {
        pointerAim = undefined;
        pending.add('attack');
      }
    },
    move(x: number, y: number) {
      touchMove = { x, y };
      if (Math.hypot(x, y) > .1) pointerAim = undefined;
    },
    returnToRoster() {
      closeOnline();
      clearInputs();
      match = null;
      audio.stopMusic();
      ui.showRoster();
    },
    drawPortrait: drawBeastPortrait,
    toggleSound(enabled: boolean) {
      audio.setMuted(!enabled);
      if (enabled && match && !match.finished) audio.startArena(match.arenaId, match.phase >= 3);
    },
    joinOnline: nativeApp ? undefined : joinOnline,
    cancelOnline: nativeApp ? undefined : closeOnline,
  });
  const view = new MenagerieView(ui.canvas);
  refreshAccount();
  void loadCombatArt().then(()=>{combatArtReady=true;}).catch(()=>{/* Retry when entering a match. */});

  window.addEventListener('keydown', event => {
    if(match&&!match.finished&&match.entities[0].alive&&!event.repeat&&match.entities[0].talentPoints>0){
      const talent=({'Digit1':'power','Digit2':'guard','Digit3':'agility'} as Record<string,Talent>)[event.code];
      if(talent){pendingTalent=talent;event.preventDefault();return;}
    }
    if (movementKeys.has(event.code) || event.code in actions) {
      if (!match || match.finished || ui.portraitBlocked || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      if (movementKeys.has(event.code)) {
        keys.add(event.code);
      } else if (event.code === 'Space') {
        heldAttack = true;
      } else if (!event.repeat) {
        pending.add(actions[event.code]);
      }
    }
  });
  window.addEventListener('keyup', event => {
    keys.delete(event.code);
    if (event.code === 'Space') heldAttack = false;
  });
  window.addEventListener('blur', clearInputs);
  document.addEventListener('visibilitychange', () => {
    clearInputs();
    if(nativeApp){
      lastFrame=performance.now();
      if(document.hidden)audio.pause();
      else void audio.init();
    }
  });
  window.addEventListener('resize', clearInputs);
  ui.canvas.addEventListener('pointerdown', event => {
    if (!match || match.finished || ui.portraitBlocked || event.button !== 0 || !match.entities[0].alive) return;
    pointerAim = { x: event.clientX, y: event.clientY };pointerAimAt=performance.now();
    pending.add('attack');
    if (event.pointerType === 'mouse') {
      pointerAttack = event.pointerId;
      ui.canvas.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
  });
  ui.canvas.addEventListener('pointermove', event => {
    if (!match || match.finished || ui.portraitBlocked || event.pointerType !== 'mouse') return;
    pointerAim = { x: event.clientX, y: event.clientY };pointerAimAt=performance.now();
  });
  const releasePointer = (event: PointerEvent) => {
    if (pointerAttack === event.pointerId) pointerAttack = null;
  };
  ui.canvas.addEventListener('pointerup', releasePointer);
  ui.canvas.addEventListener('pointercancel', releasePointer);
  ui.canvas.addEventListener('lostpointercapture', releasePointer);
  ui.canvas.addEventListener('contextmenu', event => event.preventDefault());

  function input(): Input {
    function pressed(...codes: string[]) {
      return Number(codes.some(code => keys.has(code)));
    }
    const x = touchMove.x + pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft');
    const y = touchMove.y/.84 + pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp');
    const scale = Math.max(1, Math.hypot(x, y));
    // The cursor is an aim input only for a real committed action. It must
    // never hold a walking beast facing an old desktop pointer position.
    const aiming=pointerAttack!==null||(performance.now()-pointerAimAt<1100&&(pending.has('attack')||pending.has('signature')||pending.has('interact')));
    const aim = aiming && pointerAim ? view.screenToWorld(pointerAim.x, pointerAim.y) : undefined;
    return {
      x: x / scale,
      y: y / scale,
      aimX: aim?.x,
      aimY: aim?.y,
      attack: heldAttack || touchAttack || pointerAttack !== null || pending.has('attack'),
      signature: pending.has('signature'),
      defence: pending.has('defence'),
      interact: pending.has('interact'),
      talent: pendingTalent,
    };
  }

  function updateHUD(current: Match) {
    const player = current.entities[0];
    const alive = latestOnline?.alive ?? current.entities.filter(entity => entity.alive).length;
    const viewer = player.alive ? player : current.entities.find(entity => entity.alive) ?? player;
    const nearby = player.alive && !player.holding ? current.props
      .filter(prop => prop.active && !prop.thrown && prop.fuse === undefined && Math.hypot(prop.x-player.x,prop.y-player.y) < 62 && visibleFrom(current,player,prop))
      .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0] : undefined;
    const combat = current.fx.filter(f=>(f.kind==='parry'||f.kind==='counter'||f.kind==='whiff')&&(f.owner===player.id||f.target===player.id)).sort((a,b)=>b.id-a.id)[0];
    const cache = current.caches.filter(c=>c.state==='announced'||c.state==='open'||(c.state==='claimed'&&current.elapsed-(c.claimedAt??0)<3.2)).sort((a,b)=>b.id-a.id)[0];
    const cacheDistance = cache ? Math.hypot(player.x-cache.x,player.y-cache.y) : Infinity;
    const totalMutations=player.mutations.attack+player.mutations.armor+player.mutations.speed;
    const mutationTypes={fang:'attack',hide:'armor',haste:'speed'} as const;
    const nearbyLoot=current.loot.filter(l=>l.active&&
      (l.kind==='health'?player.hp<=player.maxHp-16:totalMutations<5&&player.mutations[mutationTypes[l.kind]]<3)&&
      Math.hypot(l.x-player.x,l.y-player.y)<80&&visibleFrom(current,player,l))
      .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0];
    ui.update({
      hp: player.hp,
      comboHits:player.comboHits,comboTime:player.comboTime,comboBest:player.comboBest,
      xp: player.xp,level:player.level,xpNext:XP_THRESHOLDS[player.level],talentPoints:player.talentPoints,talents:player.talents,
      skillTier:signatureTier(player.level),skillEvolution:signatureEvolution(player.beastId),
      maxHp: player.maxHp,
      alive,
      time: current.elapsed,
      phase: current.phase,
      phaseRemaining: current.phaseRemaining,
      mutations: player.mutations,
      concealed: player.concealed,
      zoneState: current.zoneState,
      nearbyLoot: nearbyLoot?.kind,
      exposed: player.exposed,
      perfectGuard: player.perfectGuard,
      combatEvent: combat ? {kind:combat.kind as 'parry'|'counter'|'whiff',id:combat.id,local:true,actor:combat.owner===player.id} : undefined,
      cache: cache ? {id:cache.id,state:cache.state,room:roomName(current,cache.x,cache.y),
        seconds:Math.max(0,(cache.state==='announced'?cache.openAt:cache.expiresAt)-current.elapsed),
        progress:cache.progress,contested:cache.contested,local:cache.state==='claimed'?cache.claimant===player.id:cacheDistance<cache.radius,
        distance:cacheDistance,restoredHp:cache.restoredHp} : undefined,
      attackCd: player.attackCd,
      signatureCd: player.signatureCd,
      defenceCd: player.defenceCd,
      holding: player.holding,
      nearby: nearby?.kind,
      room: roomName(current, viewer.x, viewer.y),
      kos: player.kos,
      damageDealt: player.damageDealt,
      feed: current.feed,
      reward: current.elapsed < rewardUntil ? rewardMessage : undefined,
    });
    ui.setSpectating(!player.alive, latestOnline?.placement ?? placement);
    drawMinimap(current, ui.minimap);
  }

  function tick(now: number) {
    const dt = Math.max(0, Math.min(1.2, (now - lastFrame) / 1000));
    lastFrame = now;
    if(nativeApp && document.hidden)return;
    if (socket && incoming && !match) {
      match = incoming.match;
      latestOnline = incoming;
      incoming = null;
      placement = CONTESTANT_COUNT;
      survived = 0;
      runReward=undefined;
      resultShown = false;
      rewardUntil = 0;
      rewardMessage = '';
      audio.resetMatch();
      announcedCacheId = 0;
      claimedCacheId = 0;
      ui.setOnlineWaiting(false);
      ui.showOnlineStatus('');
      ui.showMatch(match.arenaId, match.entities[0].spawnIndex);
      audio.setMusicVolume(.32);
      audio.warm(BEASTS.map(e=>e.id));
      audio.startArena(match.arenaId);
      audio.shared('start');
    }
    if (!match || resultShown) return;
    if (ui.portraitBlocked) clearInputs();
    const previousPlayer = match.entities[0];
    const wasAlive = previousPlayer.alive;
    const oldHp = previousPlayer.hp;
    const oldPhase = match.phase;
    const oldHolding = previousPlayer.holding;
    const oldKos = previousPlayer.kos;
    const oldLevel=previousPlayer.level;
    const oldMutationCount = Object.values(previousPlayer.mutations).reduce((a,b)=>a+b,0);
    if (socket) {
      if (socket.readyState === WebSocket.OPEN && (now - lastSend >= 45 || pending.size || pendingTalent)) {
        socket.send(JSON.stringify({ type: 'input', input: input() }));
        lastSend = now;
        pending.clear();pendingTalent=undefined;
      }
      if (incoming) {
        latestOnline = incoming;
        match = incoming.match;
        incoming = null;
      }
    } else {
      // A throttled embedded webview may deliver seconds between animation
      // frames. Advance in bounded physics slices and consume one-shot inputs once.
      let remaining = dt;
      while (remaining > 0 && !match.finished) {
        const slice = Math.min(remaining, .25);
        stepMatch(match, input(), slice);
        remaining -= slice;
        pending.clear();pendingTalent=undefined;
      }
    }
    const current = match;
    const player = current.entities[0];

    if (wasAlive && !player.alive) {
      placement = latestOnline?.placement ?? current.entities.filter(entity => entity.alive).length + 1;
      survived = latestOnline?.survived ?? current.elapsed;
      awardRun(current,false,placement,survived);
    }
    if (player.kos > oldKos) {
      rewardMessage = 'BEAST DOWN • Claim its essence';
      rewardUntil = current.elapsed + 2.4;
    }
    const mutationCount = Object.values(player.mutations).reduce((a,b)=>a+b,0);
    if (mutationCount > oldMutationCount) {
      rewardMessage = 'EVOLVED • Mutation acquired';
      rewardUntil = current.elapsed + 2.4;
    } else if (player.hp > oldHp + 2) {
      rewardMessage = 'RECOVERED • +' + Math.round(player.hp-oldHp) + ' HP';
      rewardUntil = current.elapsed + 1.8;
    }
    for(const cache of current.caches){
      if(cache.id>announcedCacheId){announcedCacheId=cache.id;audio.shared('cache');}
      if(cache.state==='claimed'&&cache.claimant===player.id&&cache.id>claimedCacheId){
        claimedCacheId=cache.id;audio.shared('claim');
      }
    }
    if(player.level>oldLevel){
      rewardMessage=player.level===5?'SIGNATURE III · '+signatureEvolution(player.beastId):player.level===3?'SIGNATURE II · Faster recharge':'LEVEL UP · Spend a talent point';
      rewardUntil=current.elapsed+3;
    }
    if (player.holding !== oldHolding) audio.shared(player.holding ? 'object_pick' : 'object_throw');
    if (current.phase !== oldPhase) {
      audio.shared('zone');
    }

    audio.update(current,latestOnline?.alive);
    updateHUD(current);
    view.draw(current, dt);
    if (current.finished) {
      resultShown = true;
      clearInputs();
      const won = current.winner === player.id;
      const winner = current.entities.find(entity => entity.id === current.winner);
      audio.stopMusic();
      audio.playSound(won ? 'victory' : 'defeat');
      const finalPlace=won||player.alive?1:latestOnline?.placement??placement;
      const earned=awardRun(current,won,finalPlace,latestOnline?.survived??(player.alive?current.elapsed:survived));
      ui.showResult({
        ...earned,
        won,
        draw: current.winner === null,
        survived: latestOnline?.survived ?? (player.alive ? current.elapsed : survived),
        placement: won || player.alive ? 1 : latestOnline?.placement ?? placement,
        winner: latestOnline?.winnerName ?? winner?.name,
        comboBest:player.comboBest,
        kos: player.kos,
        damageDealt: player.damageDealt,
      });
      closeOnline();
    }
  }

  ui.showRoster();
  function animate(now: number) {
    tick(now);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
  // Embedded or background webviews can suspend animation frames while their
  // remote viewer is still interacting. Keep the simulation and controls live.
  window.setInterval(() => {
    const now = performance.now();
    if (now - lastFrame > 80 && (match || incoming)) tick(now);
  }, 50);
}

function roomName(match: Match, x: number, y: number): string {
  const room = mapFor(match).rooms.find(room => x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h);
  return room?.name ?? 'Passage';
}

function drawMinimap(match: Match, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const map = mapFor(match);
  const sx = w / map.width;
  const sy = h / map.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#34303b';
  ctx.fillRect(0, 0, w, h);
  const local = match.entities[0];
  const viewer = local.alive ? local : match.entities.find(entity => entity.alive) ?? local;
  for (const room of map.rooms) {
    const here = viewer.x >= room.x && viewer.x <= room.x+room.w && viewer.y >= room.y && viewer.y <= room.y+room.h;
    ctx.fillStyle = here ? '#b4884d' : room.color;
    ctx.fillRect(room.x * sx, room.y * sy, room.w * sx, room.h * sy);
    ctx.strokeStyle = '#c8ac77';
    ctx.lineWidth = 1;
    ctx.strokeRect(room.x * sx, room.y * sy, room.w * sx, room.h * sy);
  }
  ctx.fillStyle = '#131321';
  for (const obstacle of match.obstacles) {
    if (obstacle.active !== false) ctx.fillRect(obstacle.x*sx,obstacle.y*sy,Math.max(1,obstacle.w*sx),Math.max(1,obstacle.h*sy));
  }
  // The current hazard and the upcoming safe area are separate signals.
  ctx.save();
  ctx.fillStyle = 'rgba(115,35,72,.58)';
  ctx.beginPath();
  ctx.rect(0,0,w,h);
  ctx.ellipse(match.safeCenter.x*sx,match.safeCenter.y*sy,Math.max(.1,match.safeRadius*sx),Math.max(.1,match.safeRadius*sy),0,0,Math.PI*2);
  ctx.fill('evenodd');
  ctx.strokeStyle = '#ffb456';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(match.safeCenter.x*sx,match.safeCenter.y*sy,Math.max(.1,match.safeRadius*sx),Math.max(.1,match.safeRadius*sy),0,0,Math.PI*2);
  ctx.stroke();
  ctx.strokeStyle = '#b7eee3';
  ctx.setLineDash([3,2]);
  ctx.beginPath();
  ctx.ellipse(match.nextSafeCenter.x*sx,match.nextSafeCenter.y*sy,Math.max(.1,match.nextSafeRadius*sx),Math.max(.1,match.nextSafeRadius*sy),0,0,Math.PI*2);
  ctx.stroke();
  ctx.restore();
  for (const loot of match.loot) {
    if(!loot.active || !visibleFrom(match,viewer,loot)) continue;
    ctx.fillStyle = loot.kind==='health'?'#88e7a1':'#b7eee3';
    ctx.fillRect(loot.x*sx-1,loot.y*sy-1,2,2);
  }
  for(const cache of match.caches){
    if(cache.state!=='announced'&&cache.state!=='open')continue;
    const x=cache.x*sx,y=cache.y*sy, pulse=1+Math.sin(match.elapsed*5)*.12;
    ctx.save();
    ctx.strokeStyle='#171923';ctx.fillStyle=cache.contested?'#f39b70':'#ffe6a3';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(x,y,5.8*pulse,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#4e341c';ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x+3,y);ctx.lineTo(x,y+3);ctx.lineTo(x-3,y);ctx.closePath();ctx.fill();
    if(cache.progress>0){ctx.strokeStyle='#a9ecc6';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,8,-Math.PI/2,-Math.PI/2+Math.PI*2*cache.progress);ctx.stroke();}
    ctx.restore();
  }
  const player = match.entities[0];
  const viewed = player.alive ? player : match.entities.find(entity => entity.alive);
  if (viewed) {
    ctx.fillStyle = '#ffdb81';
    ctx.beginPath();
    ctx.arc(viewed.x * sx, viewed.y * sy, Math.max(2, w / 50), 0, Math.PI * 2);
    ctx.fill();
  }
}
