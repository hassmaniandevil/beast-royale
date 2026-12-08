import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA_MAPS, BEASTS, MAP, PHASE_TIMES, OPENING_GRACE, CONTESTANT_COUNT, BATTLE_DURATION, createMatch, mapFor, stepMatch, visibleFrom, gainXP, XP_THRESHOLDS, signatureTier, signatureCooldownFor, signatureEvolution, type ArenaId, type ArenaMap, type Input, type Match } from '../src/menagerie';

const idle: Input = { x: 0, y: 0 };

function advance(match: Match, seconds: number, controls: Input = idle, humans?: Map<string, Input>) {
  for (let count = 0; count < Math.ceil(seconds * 30); count++) {
    stepMatch(match, controls, 1 / 30, humans);
  }
}

function duel(beastId: string) {
  const match = createMatch(beastId);
  const [player, rival] = match.entities;
  // Keep focused timing tests deterministic now that the match roster is sampled.
  const rivalKit=BEASTS.find(b=>b.id===(beastId==='rock_tortoise'?'honk_goose':'rock_tortoise'))!;
  Object.assign(rival,{beastId:rivalKit.id,name:rivalKit.name,hp:rivalKit.hp,maxHp:rivalKit.hp,radius:rivalKit.radius});
  match.elapsed = OPENING_GRACE;
  for (const other of match.entities.slice(2)) other.alive = false;
  match.obstacles = [];
  match.props = [];
  match.loot = [];
  match.concealments = [];
  player.x = 400;
  player.y = 460;
  rival.x = 475;
  rival.y = 460;
  const humans = new Map([[player.id, idle], [rival.id, idle]]);
  return { match, player, rival, humans };
}

test('each of the sixteen fantasy beasts can start and finish a bot battle on both arenas', () => {
  assert.equal(new Set(BEASTS.map(beast => beast.id)).size, 16);
  assert.deepEqual(BEASTS.map(beast => beast.name), [
    'Ironback', 'Stormtalon', 'Riftstalker', 'Embermaw', 'Ruinclaw', 'Moonwing', 'Bramblehorn', 'Inkfang',
    'Frostfang','Thunderhorn','Dunesting','Jadecoil','Prismback','Ashwing','Nightfang','Mireborn',
  ]);
  for (const arenaId of Object.keys(ARENA_MAPS) as ArenaId[]) {
    for (const beast of BEASTS) {
      const match = createMatch(beast.id, arenaId);
      assert.equal(match.arenaId, arenaId);
      assert.equal(mapFor(match), ARENA_MAPS[arenaId]);
      assert.equal(match.entities.length, CONTESTANT_COUNT);
      assert.equal(new Set(match.entities.map(e=>e.beastId)).size,CONTESTANT_COUNT);
      assert.equal(match.entities[0].beastId, beast.id);
      advance(match, 240);
      assert.ok(match.finished, beast.name + ' on ' + arenaId);
      assert.ok(match.entities.filter(entity => entity.alive).length <= 1);
      assert.equal(match.winner !== null, match.entities.some(entity => entity.alive));
    }
  }
});

type Point = {x: number; y: number};

function hasClearance(arena: ArenaMap, point: Point, radius: number) {
  return !arena.obstacles.some(obstacle => {
    const dx = point.x - Math.max(obstacle.x, Math.min(point.x, obstacle.x + obstacle.w));
    const dy = point.y - Math.max(obstacle.y, Math.min(point.y, obstacle.y + obstacle.h));
    return dx * dx + dy * dy <= radius * radius;
  });
}

function clearLine(arena: ArenaMap, start: Point, end: Point, radius: number) {
  const count = Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 8));
  for (let i = 0; i <= count; i++) {
    const point = {x: start.x + (end.x - start.x) * i / count, y: start.y + (end.y - start.y) * i / count};
    if (!hasClearance(arena, point, radius)) return false;
  }
  return true;
}

test('outdoor and indoor arenas have different cover layouts with safe, reachable spawns', () => {
  const radius = Math.max(...BEASTS.map(beast => beast.radius));
  assert.equal(MAP, ARENA_MAPS.zoo);
  assert.notDeepEqual(ARENA_MAPS.zoo.obstacles, ARENA_MAPS.prison.obstacles);
  for (const arena of Object.values(ARENA_MAPS)) {
    assert.ok(arena.rooms.some(room => room.outdoor));
    assert.ok(arena.rooms.some(room => !room.outdoor));
    assert.equal(arena.spawnPoints.length, CONTESTANT_COUNT);
    const center = {x:640, y:460};
    assert.ok(hasClearance(arena, center, radius));
    for (const spawn of arena.spawnPoints) {
      assert.ok(hasClearance(arena, spawn, radius), arena.id + ' occupied spawn ' + JSON.stringify(spawn));
      // Flood from the final arena with the largest beast, staying in the safe
      // corridor and the spawn's half of the map for the room-closure escape.
      const side = spawn.y < 350 ? 'north' : 'south';
      const grid = 32;
      const cols = Math.floor(arena.width / grid);
      const rows = Math.floor(arena.height / grid);
      const point = (cell: number) => ({x:(cell % cols + .5) * grid, y:(Math.floor(cell / cols) + .5) * grid});
      const valid = (cell: number) => {
        const p = point(cell);
        return (side === 'north' ? p.y <= 570 : p.y >= 350) && hasClearance(arena, p, radius);
      };
      const root = Math.floor(center.y / grid) * cols + Math.floor(center.x / grid);
      assert.ok(valid(root) && clearLine(arena, center, point(root), radius));
      const reached = new Map([[root, Math.hypot(center.x - point(root).x, center.y - point(root).y)]]);
      const queue = [root];
      for (let i = 0; i < queue.length; i++) {
        const current = queue[i];
        const x = current % cols;
        for (const next of [x > 0 ? current - 1 : -1, x < cols - 1 ? current + 1 : -1, current - cols, current + cols]) {
          if (next < 0 || next >= rows * cols || reached.has(next) || !valid(next)) continue;
          if (!clearLine(arena, point(current), point(next), radius)) continue;
          reached.set(next, reached.get(current)! + grid);
          queue.push(next);
        }
      }
      const escapeDistance = Math.min(...[...reached].filter(([cell]) => clearLine(arena, spawn, point(cell), radius))
        .map(([cell, length]) => length + Math.hypot(spawn.x - point(cell).x, spawn.y - point(cell).y)));
      assert.ok(escapeDistance < 1200, arena.id + ' unreachable or overly long spawn escape ' + JSON.stringify(spawn));
    }
    for (const prop of arena.props) {
      assert.ok(hasClearance(arena, prop, prop.kind === 'cask' ? 17 : 13), arena.id + ' occupied ' + prop.kind);
    }
  }
});

test('solid cover blocks line of sight and absorbs an Embermaw strike', () => {
  const { match, player, rival, humans } = duel('boom_frog');
  match.obstacles = [{ id: 'screen', kind: 'wall', x: 431, y: 420, w: 10, h: 80 }];
  const attack = { ...idle, aimX: rival.x, aimY: rival.y, attack: true };
  const originalHp = rival.hp;
  assert.equal(visibleFrom(match, player, rival), false);
  humans.set(player.id, attack);
  advance(match, .3, idle, humans);
  assert.equal(rival.hp, originalHp);
  humans.set(player.id, idle);
  advance(match, 1, idle, humans);
  match.obstacles = [];
  assert.equal(visibleFrom(match, player, rival), true);
  humans.set(player.id, attack);
  advance(match, .3, idle, humans);
  assert.ok(rival.hp < originalHp);
});


test('railings allow sight while blocking movement and direct attacks', () => {
  const { match, player, rival, humans } = duel('boom_frog');
  match.obstacles = [{ id: 'rail', kind: 'bars', x: 431, y: 420, w: 10, h: 80 }];
  const hp = rival.hp;
  assert.ok(visibleFrom(match, player, rival));
  humans.set(player.id, {...idle, attack: true, aimX: rival.x, aimY: rival.y});
  advance(match, .3, idle, humans);
  assert.equal(rival.hp, hp);
  humans.set(player.id, {x: 1, y: 0});
  advance(match, .6, idle, humans);
  assert.ok(player.x + player.radius < 431);
});

test('a carried pot has a committed throw wind-up and can only be picked up once', () => {
  const { match, player, humans } = duel('honk_goose');
  match.props = [{ id: 'pot', kind: 'pot', x: player.x + 20, y: player.y, radius: 13, active: true }];
  humans.set(player.id, { ...idle, interact: true });
  advance(match, .1, idle, humans);
  assert.equal(player.holding, 'pot');
  assert.equal(match.props[0].active, false);
  advance(match, .1, idle, humans);
  assert.equal(player.holding, 'pot');
  humans.set(player.id, idle);
  advance(match, .1, idle, humans);
  humans.set(player.id, { ...idle, interact: true, aimX: player.x, aimY: player.y - 150 });
  advance(match, .1, idle, humans);
  assert.equal(player.pending?.type, 'throw');
  assert.equal(player.holding, 'pot');
  humans.set(player.id, idle);
  advance(match, .25, idle, humans);
  assert.equal(player.holding, undefined);
  assert.equal(match.props[0].thrown, true);
});

test('a Moonwing decoy is a target that bursts when struck', () => {
  const { match, player, rival, humans } = duel('lantern_moth');
  rival.x = 900;
  humans.set(player.id, { ...idle, signature: true, aimX: 650, aimY: player.y });
  advance(match, .5, idle, humans);
  const decoy = match.fx.find(fx => fx.kind === 'decoy');
  assert.ok(decoy);
  humans.set(player.id, idle);
  rival.x = decoy.x + 60;
  rival.y = decoy.y;
  humans.set(rival.id, { ...idle, attack: true, aimX: decoy.x, aimY: decoy.y });
  advance(match, .3, idle, humans);
  assert.equal(match.fx.some(fx => fx.kind === 'decoy'), false);
});

test('two separate human seats accept independent controls', () => {
  const match = createMatch('honk_goose');
  const [one, two] = match.entities;
  const oldY = one.y;
  const oldX = two.x;
  advance(match, .2, idle, new Map([[one.id, { x: 0, y: 1 }], [two.id, { x: 1, y: 0 }]]));
  assert.ok(one.y > oldY);
  assert.ok(two.x > oldX);
  assert.equal(one.botControlled, false);
  assert.equal(two.botControlled, false);
  assert.ok(match.entities.slice(2).every(entity => entity.botControlled));
});

test('moving safe circles shrink, drift, preview the next ring and allow retreat back inside', () => {
  const {match,player,rival,humans}=duel('rock_tortoise');
  match.safePlan=[{x:640,y:460,radius:820},{x:750,y:460,radius:600},{x:850,y:460,radius:410},{x:925,y:460,radius:250},{x:1000,y:460,radius:96}];
  match.elapsed=PHASE_TIMES[0]-.01;
  player.x=80;player.y=100;
  advance(match,.04,idle,humans);
  assert.equal(match.zoneState,'shrinking');
  assert.equal(match.nextSafeRadius,600);
  match.elapsed=(PHASE_TIMES[0]+PHASE_TIMES[1])/2;
  advance(match,.04,idle,humans);
  assert.ok(match.safeRadius>600&&match.safeRadius<820);
  assert.ok(match.safeCenter.x>640&&match.safeCenter.x<750);
  const oldHp=player.hp;
  match.elapsed=PHASE_TIMES[1]+.02;
  advance(match,.1,idle,humans);
  assert.equal(match.zoneState,'waiting');
  assert.equal(match.safeRadius,600);
  assert.ok(player.hp<oldHp);
  const outsideHp=player.hp;
  player.x=750;player.y=460;
  advance(match,.1,idle,humans);
  assert.equal(player.hp,outsideHp);
  player.x=950;player.y=460;player.hp=.1;
  rival.x=1030;rival.y=460;rival.hp=.1;
  match.elapsed=BATTLE_DURATION;
  advance(match,.04,idle,humans);
  assert.equal(match.finished,true);
  assert.equal(match.winner,null);
});

test('entry choice controls the original spawn, and all twelve contestants have separate arrivals', () => {
  for(const arenaId of Object.keys(ARENA_MAPS) as ArenaId[]){
    const arena=ARENA_MAPS[arenaId];
    for(const entry of [0,5,11]){
      const match=createMatch('honk_goose',arenaId,entry);
      const player=match.entities[0];
      assert.equal(player.spawnIndex,entry);
      assert.equal(player.x,arena.spawnPoints[entry].x);
      assert.equal(player.y,arena.spawnPoints[entry].y);
      assert.equal(new Set(match.entities.map(e=>e.spawnIndex)).size,CONTESTANT_COUNT);
      assert.ok(match.loot.length>=35);
      const plaza=arena.rooms.find(room=>room.id==='ring')!;
      assert.ok(match.loot.filter(p=>p.x>=plaza.x&&p.x<=plaza.x+plaza.w&&p.y>=plaza.y&&p.y<=plaza.y+plaza.h).length>=5);
      assert.ok(match.concealments.length>=3);
      for(let i=1;i<match.safePlan.length;i++){
        const previous=match.safePlan[i-1], next=match.safePlan[i];
        assert.ok(Math.hypot(previous.x-next.x,previous.y-next.y)+next.radius<=previous.radius+.01);
      }
      advance(match,OPENING_GRACE-.1,{x:0,y:0,attack:true});
      assert.ok(match.entities.every(e=>e.hp===e.maxHp));
    }
  }
});

test('supplies automatically mutate attack, armor and movement with capped ranks, and heal only when useful', () => {
  const {match,player,humans}=duel('honk_goose');
  const spawnLoot=(kind:'fang'|'hide'|'haste'|'health')=>{
    match.loot=[{id:'supply',kind,x:player.x,y:player.y,active:true}];
    advance(match,1/30,idle,humans);
    return match.loot[0].active;
  };
  for(let i=0;i<3;i++)assert.equal(spawnLoot('fang'),false);
  assert.equal(player.mutations.attack,3);
  assert.equal(spawnLoot('fang'),true);
  assert.equal(spawnLoot('hide'),false);
  assert.equal(spawnLoot('haste'),false);
  assert.deepEqual(player.mutations,{attack:3,armor:1,speed:1});
  assert.equal(spawnLoot('hide'),true);
  assert.equal(spawnLoot('haste'),true);
  assert.equal(spawnLoot('health'),true);
  player.hp=45;
  assert.equal(spawnLoot('health'),false);
  assert.equal(player.hp,77);
});

test('concealed beasts are hidden at distance and revealed by an attack', () => {
  const {match,player,rival,humans}=duel('honk_goose');
  rival.x=560;
  match.concealments=[{id:'bush',x:player.x,y:player.y,radius:50}];
  advance(match,.04,idle,humans);
  assert.equal(player.concealed,true);
  assert.equal(visibleFrom(match,rival,player),false);
  humans.set(player.id,{x:0,y:0,attack:true,aimX:rival.x,aimY:rival.y});
  advance(match,.04,idle,humans);
  assert.equal(player.concealed,false);
  assert.equal(visibleFrom(match,rival,player),true);
});

test('a buffered attack auto-aims while the player moves and credits a KO with a reward', () => {
  const { match, player, rival, humans } = duel('honk_goose');
  player.hp=50;player.attackCd=.16;player.signatureCd=4;
  rival.hp=4;rival.x=450;
  // Step north during a tap; auto-aim still points toward the nearby rival.
  humans.set(player.id,{x:0,y:-.15,attack:true});
  advance(match,.04,idle,humans);
  humans.set(player.id,{x:0,y:0});
  advance(match,.3,idle,humans);
  assert.equal(rival.alive,false);
  assert.equal(player.kos,1);
  assert.equal(player.damageDealt,4);
  assert.equal(player.hp,50);
  assert.ok(player.signatureCd>3);
  assert.equal(match.feed.length,1);
  assert.equal(match.feed[0].attackerId,player.id);
  assert.equal(match.feed[0].victimId,rival.id);
  assert.ok(match.fx.some(f=>f.kind==='hit'&&f.owner===player.id&&f.damage===4));
  assert.ok(!match.fx.some(f=>f.kind==='heal'&&f.owner===player.id));
  assert.equal(match.loot.filter(l=>l.id.startsWith('ko-')).length,2);
  assert.ok(match.loot.some(l=>l.active&&l.kind==='health'&&l.x===rival.x&&l.y===rival.y));
});

test('a signature charge advances over time and stops at solid cover', () => {
  const {match,player,rival,humans}=duel('stretchy_ferret');
  rival.x=850;
  match.obstacles=[{id:'wall',kind:'wall',x:510,y:410,w:14,h:100}];
  humans.set(player.id,{x:0,y:0,signature:true,aimX:700,aimY:460});
  advance(match,.38,idle,humans);
  assert.ok(player.dashing);
  assert.ok(player.x>400&&player.x<500);
  humans.set(player.id,idle);
  advance(match,.45,idle,humans);
  assert.equal(player.dashing,undefined);
  assert.ok(player.x+player.radius<510);
});

test('a bot deals the same basic hit damage against a person and another bot', () => {
  const firstHit = (targetIsBot: boolean) => {
    const {match,player,rival}=duel('rock_tortoise');
    match.elapsed=OPENING_GRACE+.3;
    rival.x=438;
    // Establish a real confrontation; an unprovoked scavenger now avoids
    // combat in the first phase instead of automatically charging.
    player.lastDamagedBy=rival.id;player.lastDamagedAt=match.elapsed;
    player.signatureCd=10;player.defenceCd=10;
    rival.attackCd=10;rival.signatureCd=10;rival.defenceCd=10;
    const humans = new Map<string,Input>();
    if (!targetIsBot) humans.set(rival.id,idle);
    for (let i=0;i<30;i++) {
      advance(match,1/30,idle,humans);
      const hit=match.fx.find(f=>f.kind==='hit'&&f.owner===player.id);
      if (hit) return hit.damage;
    }
    assert.fail('bot did not hit the rival');
  };
  assert.equal(firstHit(true),firstHit(false));
});

test('committed attack exposes a stable windup, strike and recovery synchronized to damage', () => {
  const {match,player,rival,humans}=duel('rock_tortoise');
  rival.x=449;
  const hp=rival.hp;
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  advance(match,1/30,idle,humans);
  humans.set(player.id,idle);
  assert.equal(player.animation.action,'attack');
  assert.equal(player.animation.phase,'windup');
  assert.equal(player.animation.progress,0);
  const id=player.animation.id;
  advance(match,4/30,idle,humans);
  assert.ok(player.animation.progress>0&&player.animation.progress<1);
  assert.equal(rival.hp,hp);
  advance(match,2/30,idle,humans);
  assert.equal(player.animation.phase,'active');
  assert.ok(rival.hp<hp);
  assert.equal(player.animation.id,id);
  assert.equal(rival.animation.action,'hit');
  assert.ok(match.fx.some(f=>f.kind==='hit'&&f.owner===player.id&&f.target===rival.id));
  advance(match,3/30,idle,humans);
  assert.equal(player.animation.phase,'recovery');
  assert.equal(player.animation.id,id);
  advance(match,.2,idle,humans);
  assert.equal(player.animation.phase,'idle');
});

test('guard, dash, throw and KO expose animation state without changing action timing', () => {
  {
    const {match,player,humans}=duel('rock_tortoise');
    humans.set(player.id,{...idle,defence:true});
    advance(match,1/30,idle,humans);
    humans.set(player.id,idle);
    assert.equal(player.animation.action,'defence');
    advance(match,.4,idle,humans);
    assert.equal(player.animation.phase,'active');
    assert.ok(player.guard>0);
    advance(match,.17,idle,humans);
    assert.equal(player.animation.phase,'recovery');
    advance(match,.25,idle,humans);
    assert.equal(player.animation.phase,'idle');
  }
  {
    const {match,player,humans}=duel('stretchy_ferret');
    humans.set(player.id,{...idle,signature:true});
    advance(match,1/30,idle,humans);
    humans.set(player.id,idle);
    assert.equal(player.animation.phase,'windup');
    const id=player.animation.id;
    advance(match,.34,idle,humans);
    assert.equal(player.animation.phase,'active');
    assert.ok(player.dashing&&player.animation.progress>0);
    advance(match,.4,idle,humans);
    assert.equal(player.animation.id,id);
    assert.ok(['idle','recovery'].includes(player.animation.phase));
  }
  {
    const {match,player,rival,humans}=duel('rock_tortoise');
    const prop={id:'test-prop',kind:'weight' as const,x:player.x,y:player.y,radius:13,active:false};
    match.props=[prop];
    player.carriedId=prop.id;player.holding=prop.kind;
    rival.hp=1;
    // Keep the match alive so the KO pose can finish after the projectile hits.
    const third=match.entities[2];
    third.alive=true;third.x=730;third.y=460;
    humans.set(third.id,idle);
    humans.set(player.id,{...idle,interact:true,aimX:rival.x,aimY:rival.y});
    advance(match,1/30,idle,humans);
    humans.set(player.id,idle);
    assert.equal(player.animation.action,'throw');
    assert.equal(player.animation.phase,'windup');
    advance(match,.2,idle,humans);
    assert.ok(['active','recovery'].includes(player.animation.phase));
    assert.equal(player.holding,undefined);
    advance(match,1,idle,humans);
    assert.equal(rival.alive,false);
    assert.equal(rival.animation.action,'ko');
    assert.equal(rival.animation.progress,1);
  }
});

test('perfect guard opens a single-use counter while late guard only reduces damage', () => {
  const {match,player,rival,humans}=duel('rock_tortoise');
  rival.x=450;
  rival.beastId='rock_tortoise';rival.radius=22;
  const rivalHp=rival.hp;
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  advance(match,1/30,idle,humans);
  humans.set(player.id,idle);
  advance(match,2/30,idle,humans);
  humans.set(rival.id,{...idle,defence:true,aimX:player.x,aimY:player.y});
  advance(match,1/30,idle,humans);
  humans.set(rival.id,idle);
  advance(match,.14,idle,humans);
  assert.equal(rival.hp,rivalHp);
  assert.ok(player.exposed>1);
  assert.equal(rival.perfectGuard,0);
  assert.ok(match.fx.some(f=>f.kind==='parry'&&f.owner===rival.id&&f.target===player.id));
  const hp=player.hp;
  humans.set(rival.id,{...idle,attack:true,aimX:player.x,aimY:player.y});
  advance(match,.45,idle,humans);
  assert.ok(Math.abs((hp-player.hp)-17*1.3)<.001);
  assert.equal(player.exposed,0);
  assert.ok(match.fx.some(f=>f.kind==='counter'&&f.target===player.id&&f.owner===rival.id));

  // Guarding much too early still mitigates a blow but doesn't open a counter.
  const late=duel('rock_tortoise');
  late.rival.x=450;late.rival.beastId='rock_tortoise';late.rival.radius=22;
  late.humans.set(late.rival.id,{...idle,defence:true});
  advance(late.match,1/30,idle,late.humans);
  late.humans.set(late.rival.id,idle);
  advance(late.match,.3,idle,late.humans);
  assert.equal(late.rival.perfectGuard,0);
  const lateHp=late.rival.hp;
  late.humans.set(late.player.id,{...idle,attack:true});
  advance(late.match,.3,idle,late.humans);
  assert.ok(Math.abs((lateHp-late.rival.hp)-17*.32)<.001);
  assert.equal(late.player.exposed,0);
});

test('whiff punishment locks a committed attack, while hit recovery rewards contact', () => {
  const hit=duel('rock_tortoise'), miss=duel('rock_tortoise');
  hit.rival.x=450;miss.rival.x=900;
  for(const s of [hit,miss]){
    s.humans.set(s.player.id,{...idle,attack:true,aimX:s.rival.x,aimY:s.rival.y});
    advance(s.match,1/30,idle,s.humans);
    s.humans.set(s.player.id,idle);
    // Attempting to cancel once the windup is committed should not work.
    advance(s.match,3/30,idle,s.humans);
    s.humans.set(s.player.id,{...idle,defence:true});
    advance(s.match,1/30,idle,s.humans);
    s.humans.set(s.player.id,idle);
    advance(s.match,2/30,idle,s.humans);
    assert.equal(s.player.animation.action,'attack');
    assert.equal(s.player.defenceCd,0);
  }
  assert.ok(miss.player.actionTime>hit.player.actionTime+.07);
  assert.ok(miss.match.fx.some(f=>f.kind==='whiff'));
  assert.ok(!hit.match.fx.some(f=>f.kind==='whiff'));
});

test('directional dodge follows movement stick and arena hazards cannot be parried', () => {
  const {match,player,rival,humans}=duel('stretchy_ferret');
  humans.set(player.id,{x:0,y:-1,defence:true,aimX:rival.x,aimY:rival.y});
  advance(match,1/30,idle,humans);
  assert.ok(player.dashing);
  assert.ok(Math.abs(player.dashing.angle+Math.PI/2)<.001);
  assert.ok(player.y<460);
  const hazard=duel('rock_tortoise');
  const {player:guard,rival:owner}=hazard;
  hazard.match.props=[{id:'cask',kind:'cask',x:guard.x+15,y:guard.y,radius:17,active:true,owner:owner.id,fuse:.04}];
  hazard.rival.x=600;
  const hp=guard.hp;
  hazard.humans.set(guard.id,{...idle,defence:true});
  advance(hazard.match,3/30,idle,hazard.humans);
  assert.ok(guard.hp<hp);
  assert.ok(guard.perfectGuard>0);
  assert.equal(owner.exposed,0);
  assert.ok(!hazard.match.fx.some(f=>f.kind==='parry'));
});

test('static guard may be deliberately released by attacking after the initial commitment', () => {
  const {match,player,rival,humans}=duel('rock_tortoise');
  rival.x=450;
  humans.set(player.id,{...idle,defence:true});
  advance(match,1/30,idle,humans);
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  advance(match,.17,idle,humans);
  assert.equal(player.animation.action,'defence');
  assert.ok(player.guard>0);
  advance(match,.15,idle,humans);
  assert.equal(player.guard,0);
  assert.equal(player.animation.action,'attack');
  assert.equal(player.animation.phase,'windup');
});

test('Void Lunge rewards a confirmed dash hit with partial signature cooldown refund', () => {
  const hit=duel('stretchy_ferret'), miss=duel('stretchy_ferret');
  hit.rival.x=505;miss.rival.x=900;
  for(const s of [hit,miss]) {
    s.humans.set(s.player.id,{...idle,signature:true,aimX:700,aimY:460});
    advance(s.match,1/30,idle,s.humans);
    s.humans.set(s.player.id,idle);
    advance(s.match,.75,idle,s.humans);
  }
  assert.ok(hit.player.damageDealt>0);
  assert.equal(miss.player.damageDealt,0);
  assert.ok(miss.player.signatureCd-hit.player.signatureCd>1.5);
});

test('a perfect guard also prevents Ruinclaw signature displacement', () => {
  const {match,player,rival,humans}=duel('punch_crab');
  rival.beastId='rock_tortoise';rival.radius=22;rival.x=452;
  const hp=rival.hp;
  humans.set(player.id,{...idle,signature:true,aimX:rival.x,aimY:rival.y});
  advance(match,1/30,idle,humans);
  humans.set(player.id,idle);
  advance(match,.18,idle,humans);
  humans.set(rival.id,{...idle,defence:true});
  advance(match,1/30,idle,humans);
  humans.set(rival.id,idle);
  advance(match,.14,idle,humans);
  assert.equal(rival.hp,hp);
  assert.equal(rival.dashing,undefined);
  assert.ok(player.exposed>0);
});

test('XP levels unlock deliberate one-shot talent choices, and caps prevent unchecked snowball',()=>{
  const {match,player,humans}=duel('frost_wyrm');
  assert.equal(player.level,1);assert.equal(player.xp,0);
  gainXP(match,player,XP_THRESHOLDS[2]);
  assert.equal(player.level,3);assert.equal(player.talentPoints,2);
  humans.set(player.id,{...idle,talent:'power'});
  advance(match,.2,idle,humans);
  assert.equal(player.talents.power,1);assert.equal(player.talentPoints,1);
  humans.set(player.id,idle);advance(match,1/30,idle,humans);
  humans.set(player.id,{...idle,talent:'guard'});advance(match,1/30,idle,humans);
  assert.equal(player.talents.guard,1);assert.equal(player.talentPoints,0);
  gainXP(match,player,1000);
  assert.equal(player.level,5);assert.equal(player.xp,130);assert.equal(player.talentPoints,2);
  assert.ok(match.fx.some(f=>f.kind==='levelup'&&f.owner===player.id));
  assert.ok(match.fx.some(f=>f.kind==='talent'&&f.talent==='guard'&&f.damage===1));
});

test('movement accelerates responsively, brakes promptly, and explicit aim is independent of travel',()=>{
  const {match,player,rival,humans}=duel('lunar_wolf');
  rival.x=900;
  humans.set(player.id,{x:1,y:0,aimX:player.x,aimY:player.y-100});
  advance(match,1/30,idle,humans);
  assert.ok(player.moveVx>0&&player.moveVx<BEASTS.find(b=>b.id===player.beastId)!.speed*1.65);
  assert.ok(Math.abs(player.angle+Math.PI/2)<.08);
  advance(match,.12,idle,humans);
  assert.ok(player.x>417);
  const x=player.x;
  humans.set(player.id,idle);
  advance(match,.15,idle,humans);
  assert.ok(player.x-x<8&&Math.abs(player.moveVx)<2);
  assert.ok(Number.isFinite(player.angle));
});

test('Frostfang projectile applies chill, then Whiteout controls an area',()=>{
  const {match,player,rival,humans}=duel('frost_wyrm');
  rival.x=515;
  const hp=rival.hp;
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  advance(match,.4,idle,humans);
  assert.ok(rival.hp<hp&&rival.slow>0);
  humans.set(player.id,{...idle,signature:true,aimX:rival.x,aimY:rival.y});
  advance(match,.7,idle,humans);
  assert.ok(match.fx.some(f=>f.kind==='field'&&f.fieldType==='frost'));
  assert.ok(rival.slow>0);
});

test('Thunderhorn chains to separate rivals and Volt Rush moves forward',()=>{
  const {match,player,rival,humans}=duel('thunder_ram');
  const third=match.entities[2];third.alive=true;third.x=540;third.y=460;
  rival.x=490;
  humans.set(third.id,idle);
  const hp1=rival.hp,hp2=third.hp;
  humans.set(player.id,{...idle,signature:true,aimX:rival.x,aimY:rival.y});
  advance(match,.4,idle,humans);
  assert.ok(rival.hp<hp1&&third.hp<hp2);
  assert.ok(match.fx.filter(f=>f.kind==='chain').length>=2);
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  advance(match,.52,idle,humans);
  assert.ok(player.x>415);
});

test('Dunesting, Mireborn and Jadecoil create distinct zone and pull mechanics',()=>{
  for(const [id,field] of [['sand_scorpion','venom'],['mire_golem','mire']] as const){
    const {match,player,rival,humans}=duel(id);
    rival.x=510;const hp=rival.hp;
    humans.set(player.id,{...idle,signature:true,aimX:rival.x,aimY:rival.y});
    advance(match,1.2,idle,humans);
    assert.ok(match.fx.some(f=>f.kind==='field'&&f.fieldType===field));
    assert.ok(rival.hp<hp);
    assert.equal(player.hp,player.maxHp);
  }
  const {match,player,rival,humans}=duel('jade_serpent');
  rival.x=525;
  humans.set(player.id,{...idle,signature:true,aimX:rival.x,aimY:rival.y});
  advance(match,.65,idle,humans);
  assert.ok(rival.x<507&&rival.slow>0);
});

test('Prismback crystal burst, Ashwing dive and Nightfang mark all have distinctive effects',()=>{
  const prism=duel('crystal_drake');
  prism.rival.x=460;
  const hp=prism.rival.hp;
  prism.humans.set(prism.player.id,{...idle,signature:true});
  advance(prism.match,.5,idle,prism.humans);
  assert.ok(prism.rival.hp<hp&&prism.match.fx.some(f=>f.kind==='burst'));
  const ash=duel('ash_phoenix');
  ash.rival.x=545;
  ash.humans.set(ash.player.id,{...idle,signature:true});
  advance(ash.match,.8,idle,ash.humans);
  assert.ok(ash.player.x>500&&ash.rival.hp<ash.rival.maxHp);
  const wolf=duel('lunar_wolf');
  wolf.rival.x=455;
  wolf.humans.set(wolf.player.id,{...idle,signature:true});
  advance(wolf.match,.5,idle,wolf.humans);
  assert.equal(wolf.rival.markedBy,wolf.player.id);
  const before=wolf.rival.hp;
  wolf.humans.set(wolf.player.id,{...idle,attack:true});
  advance(wolf.match,.2,idle,wolf.humans);
  assert.ok(Math.abs(before-wolf.rival.hp-13*1.22)<.001);
  assert.equal(wolf.rival.markTime,0);
});

test('signature evolutions unlock automatically at levels three and five, independent of talents',()=>{
  const {match,player,humans}=duel('frost_wyrm');
  assert.deepEqual([1,2,3,4,5].map(signatureTier),[1,1,2,2,3]);
  assert.ok(BEASTS.every(b=>signatureEvolution(b.id).length>0));
  player.signatureCd=3;
  gainXP(match,player,55);
  assert.equal(player.level,3);assert.equal(player.signatureCd,3*.88);
  assert.deepEqual(player.talents,{power:0,guard:0,agility:0});
  player.signatureCd=0;
  humans.set(player.id,{...idle,signature:true});
  advance(match,1/30,idle,humans);
  assert.equal(player.signatureCd,signatureCooldownFor(player.beastId,3));
  assert.equal(player.signatureCd,6*.88);
  gainXP(match,player,75);
  assert.equal(player.level,5);
  assert.equal(signatureCooldownFor(player.beastId,5),6*.88);
});

test('tier III Whiteout has a larger telegraphed field and longer control, and Roar reaches farther',()=>{
  const normal=duel('frost_wyrm'), evolved=duel('frost_wyrm');
  gainXP(evolved.match,evolved.player,130);
  for(const s of [normal,evolved]){
    s.rival.x=550;
    s.humans.set(s.player.id,{...idle,signature:true,aimX:s.rival.x,aimY:s.rival.y});
    advance(s.match,1/30,idle,s.humans);
    const warning=s.match.fx.find(f=>f.kind==='warn');
    assert.ok(warning);
    assert.equal(warning.radius,s===evolved?104:92);
    advance(s.match,.33,idle,s.humans);
  }
  const field=(s:typeof evolved)=>s.match.fx.find(f=>f.kind==='field')!;
  assert.ok(field(evolved)&&field(normal));
  assert.ok(field(evolved).radius>field(normal).radius);
  assert.ok(field(evolved).maxTtl>field(normal).maxTtl);
  const short=duel('honk_goose'), long=duel('honk_goose');
  gainXP(long.match,long.player,130);
  for(const s of [short,long]){
    s.rival.x=600;s.rival.radius=22;
    s.humans.set(s.player.id,{...idle,signature:true,aimX:s.rival.x,aimY:s.rival.y});
    advance(s.match,.4,idle,s.humans);
  }
  assert.equal(short.player.damageDealt,0);
  assert.ok(long.player.damageDealt>0);
});

test('guard talent reduces cooldown while hostile area fields cannot generate a parry',()=>{
  const {match,player,rival,humans}=duel('rock_tortoise');
  gainXP(match,player,55);
  humans.set(player.id,{...idle,talent:'guard'});
  advance(match,1/30,idle,humans);
  humans.set(player.id,{...idle,defence:true});
  advance(match,1/30,idle,humans);
  assert.equal(player.defenceCd,4.5*.92);
  match.fx.push({id:999999,kind:'field',fieldType:'venom',owner:rival.id,x:player.x,y:player.y,radius:70,ttl:.3,maxTtl:.3});
  const hp=player.hp;
  humans.set(player.id,idle);
  advance(match,1/30,idle,humans);
  assert.ok(player.hp<hp);assert.equal(rival.exposed,0);assert.ok(player.perfectGuard>0);
  assert.ok(!match.fx.some(f=>f.kind==='parry'));
});

test('three consecutive confirmed attacks earn a finisher and signature recharge, then start a new chain',()=>{
  const {match,player,rival,humans}=duel('rock_tortoise');
  rival.x=442;rival.hp=rival.maxHp=240;
  player.signatureCd=5;
  const initialHP=rival.hp;
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  // Explicitly keep the opponent in reach to exercise the full hit-confirm loop.
  for(let i=0;i<90&&player.comboHits<3;i++){
    rival.x=442;rival.y=460;rival.vx=0;
    advance(match,1/30,idle,humans);
  }
  assert.equal(player.comboHits,3);
  assert.equal(player.comboBest,3);
  assert.equal(player.comboTarget,rival.id);
  assert.ok(player.comboTime>2);
  assert.ok(initialHP-rival.hp>17*3);
  const payoff=match.fx.find(f=>f.kind==='combo');
  assert.ok(payoff&&payoff.owner===player.id&&payoff.target===rival.id&&payoff.comboCount===3&&payoff.damage!>0);
  assert.ok(player.signatureCd<5-(match.elapsed-OPENING_GRACE)-.8);
  humans.set(player.id,idle);
  advance(match,2.6,idle,humans);
  assert.equal(player.comboHits,0);assert.equal(player.comboBest,3);
});

test('near-simultaneous mutually facing basic attacks clash, without damage or whiff punishment',()=>{
  const {match,player,rival,humans}=duel('rock_tortoise');
  Object.assign(rival,{beastId:'rock_tortoise',radius:22,x:453});
  const firstHP=player.hp,secondHP=rival.hp;
  humans.set(player.id,{...idle,attack:true,aimX:rival.x,aimY:rival.y});
  humans.set(rival.id,{...idle,attack:true,aimX:player.x,aimY:player.y});
  advance(match,1/30,idle,humans);
  humans.set(player.id,idle);humans.set(rival.id,idle);
  advance(match,.22,idle,humans);
  assert.equal(player.hp,firstHP);assert.equal(rival.hp,secondHP);
  assert.equal(player.pending,undefined);assert.equal(rival.pending,undefined);
  const clash=match.fx.find(f=>f.kind==='clash');
  assert.ok(clash&&clash.owner===player.id&&clash.target===rival.id);
  assert.ok(!match.fx.some(f=>f.kind==='whiff'));
  assert.equal(player.comboHits,0);
});

test('a sweep hitting multiple rivals cannot generate multiple combo links; a whiff clears momentum',()=>{
  const {match,player,rival,humans}=duel('rock_tortoise');
  rival.x=442;rival.y=443;
  const third=match.entities[2];third.alive=true;third.x=447;third.y=480;
  humans.set(third.id,idle);
  humans.set(player.id,{...idle,attack:true,aimX:500,aimY:460});
  advance(match,.25,idle,humans);
  assert.ok(rival.hp<rival.maxHp&&third.hp<third.maxHp);
  assert.equal(player.comboHits,1);
  humans.set(player.id,idle);
  rival.x=900;third.x=1000;
  advance(match,.38,idle,humans);
  humans.set(player.id,{...idle,attack:true,aimX:550,aimY:460});
  advance(match,.26,idle,humans);
  assert.ok(match.fx.some(f=>f.kind==='whiff'));
  assert.equal(player.comboHits,0);
});

test('perfect guard breaks the attackers chain while a signature cannot be neutralized by a basic clash',()=>{
  const parry=duel('rock_tortoise');
  parry.rival.x=450;parry.rival.beastId='rock_tortoise';parry.rival.radius=22;
  parry.player.comboHits=2;parry.player.comboTime=2;parry.player.comboTarget=parry.rival.id;
  parry.humans.set(parry.player.id,{...idle,attack:true});
  advance(parry.match,1/30,idle,parry.humans);
  parry.humans.set(parry.player.id,idle);
  advance(parry.match,2/30,idle,parry.humans);
  parry.humans.set(parry.rival.id,{...idle,defence:true});
  advance(parry.match,1/30,idle,parry.humans);
  parry.humans.set(parry.rival.id,idle);
  advance(parry.match,.14,idle,parry.humans);
  assert.ok(parry.match.fx.some(f=>f.kind==='parry'));
  assert.equal(parry.player.comboHits,0);

  const sig=duel('honk_goose');
  sig.rival.x=450;sig.rival.beastId='rock_tortoise';sig.rival.radius=22;
  sig.humans.set(sig.player.id,{...idle,signature:true});
  advance(sig.match,1/30,idle,sig.humans);
  sig.humans.set(sig.player.id,idle);advance(sig.match,.12,idle,sig.humans);
  sig.humans.set(sig.rival.id,{...idle,attack:true,aimX:sig.player.x,aimY:sig.player.y});
  advance(sig.match,.25,idle,sig.humans);
  assert.ok(sig.player.damageDealt>0);
  assert.ok(!sig.match.fx.some(f=>f.kind==='clash'));
});

test('ranged confirmed shots count toward combos; a later missed projectile clears the chain',()=>{
  const {match,player,rival,humans}=duel('frost_wyrm');
  rival.x=515;
  humans.set(player.id,{...idle,attack:true});
  advance(match,.42,idle,humans);
  assert.equal(player.comboHits,1);
  humans.set(player.id,idle);advance(match,.25,idle,humans);
  rival.x=900;
  humans.set(player.id,{...idle,attack:true,aimX:700,aimY:460});
  advance(match,1/30,idle,humans);
  humans.set(player.id,idle);
  advance(match,.9,idle,humans);
  assert.equal(player.comboHits,0);
});
