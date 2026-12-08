import './menagerie.css';
import { Menagerie } from '@beast-royale/shared';
import { ARENA_MAPS, CONTESTANT_COUNT, OPENING_GRACE } from './simulation';

export interface RosterCard {
  id: string;
  name: string;
  color: string;
  hp: number;
  speed: number;
  basic: string;
  signature: string;
  defence: string;
}

export type TalentKind = 'power' | 'guard' | 'agility';
export interface AccountView {
  coins: number; level: number; xp: number; xpNext?: number; wins: number; matches: number;
  unlocked: string[];
  armor: ReadonlyArray<{ id: string; name: string; description: string; price: number; owned: boolean; equipped: boolean; armorColor?: string; hue?:number }>;
  consumables: ReadonlyArray<{ id: string; name: string; description: string; price: number; stock: number; selected: boolean }>;
  beastPrices: Record<string, number>;
  mastery?: Record<string,{matches:number;wins:number;xp:number}>;
}
export interface MatchHUD {
  xp?: number;
  xpNext?: number;
  level?: number;
  talentPoints?: number;
  skillTier?: number;
  skillEvolution?: string;
  comboHits?: number;
  comboTime?: number;
  comboBest?: number;
  talents?: Record<TalentKind, number>;
  hp: number;
  maxHp: number;
  alive: number;
  time: number;
  phase: number;
  phaseRemaining?: number;
  attackCd: number;
  signatureCd: number;
  defenceCd: number;
  holding?: string;
  nearby?: string;
  room?: string;
  kos?: number;
  damageDealt?: number;
  feed?: ReadonlyArray<{ id: number; attacker?: string; victim: string; at: number; attackerId?: string; victimId?: string }>;
  reward?: string;
  mutations?: { attack: number; armor: number; speed: number };
  concealed?: boolean;
  zoneState?: 'waiting' | 'shrinking' | 'final';
  nearbyLoot?: 'health' | 'fang' | 'hide' | 'haste';
  cache?: { id: number; state: 'announced' | 'open' | 'claimed' | 'expired'; room: string; seconds: number; progress: number; contested: boolean; local: boolean; distance: number; restoredHp?: number };
  exposed?: number;
  perfectGuard?: number;
  combatEvent?: { kind: 'parry' | 'counter' | 'whiff'; id: number; local: boolean; actor?: boolean };
}

export interface MatchResultView {
  won: boolean;
  coinsEarned?: number;
  accountXpEarned?: number;
  comboBest?: number;
  draw?: boolean;
  survived: number;
  placement: number;
  winner?: string;
  kos?: number;
  damageDealt?: number;
}

export type BattleAction = 'attack' | 'signature' | 'defence' | 'interact';
export type ArenaId = 'zoo' | 'prison';

export interface MenagerieCallbacks {
  start(id: string, arenaId: ArenaId, entryIndex?: number): void;
  buyBeast?(id: string): void;
  buyArmor?(id: string): void;
  equipArmor?(id: string): void;
  buyConsumable?(id: string): void;
  selectConsumable?(id: string | null): void;
  investTalent?(kind: TalentKind): void;
  action(action: BattleAction): void;
  holdAttack?(held: boolean): void;
  move(x: number, y: number): void;
  returnToRoster(): void;
  drawPortrait?(canvas: HTMLCanvasElement, id: string): void;
  toggleSound?(enabled: boolean): void;
  joinOnline?(id: string, roomCode: string, arenaId: ArenaId, entryIndex?: number): void;
  cancelOnline?(): void;
}

const ARENAS: Record<ArenaId, { name: string; type: string; description: string; mapLabel: string }> = {
  zoo: {
    name: 'The Shattered Menagerie', type: 'Zoo',
    description: 'Keeper halls and open-air enclosures', mapLabel: 'Menagerie',
  },
  prison: {
    name: 'Blackstone Breakout', type: 'Jail',
    description: 'Cellblocks and outdoor exercise yard', mapLabel: 'Blackstone',
  },
};

const TALENT_COPIES: Record<TalentKind, {name:string;description:string;glyph:string}> = {
  power:{name:'Power',description:'Attack damage +7%',glyph:'✦'},
  guard:{name:'Guard',description:'Defence cooldown −8%',glyph:'⬢'},
  agility:{name:'Agility',description:'Move speed +5%',glyph:'ϟ'},
};

const PROFILES: Record<string, { role: string; summary: string }> = {
  rock_tortoise: { role: 'Brawler · Heavy', summary: 'A living iron fortress. Brace behind its armoured hide, then drive through rivals with unstoppable force.' },
  honk_goose: { role: 'Disruptor · Agile', summary: 'A winged storm beast whose thunderous roar hurls objects across the battlefield.' },
  stretchy_ferret: { role: 'Striker · Swift', summary: 'A shadowborne hunter. Lunge through gaps, strike quickly and slip away before enemies regroup.' },
  boom_frog: { role: 'Controller · Sturdy', summary: 'An ember-fed creature with explosive leaps. Send rivals flying with its devastating landing.' },
  punch_crab: { role: 'Grappler · Heavy', summary: 'A towering relic-born creature. Crush obstacles and control close quarters with its massive claws.' },
  lantern_moth: { role: 'Trickster · Agile', summary: 'A luminous moon spirit. Summon misleading light and strike across sightlines.' },
  bramble_boar: { role: 'Charger · Heavy', summary: 'A ferocious thorn-armoured guardian. Charge through clutter and send anything in its path scattering.' },
  frost_wyrm: { role: 'Controller · Agile', summary: 'An ice-bound wyrm that controls space with freezing magic.' },
  thunder_ram: { role: 'Charger · Heavy', summary: 'A thunderous horned guardian that crashes into enemy lines.' },
  sand_scorpion: { role: 'Striker · Swift', summary: 'A desert terror that exploits exposed foes.' },
  jade_serpent: { role: 'Controller · Agile', summary: 'A sinuous jade guardian that dominates the gaps between rivals.' },
  crystal_drake: { role: 'Brawler · Sturdy', summary: 'A crystalline drake that defends itself with hard-edged magic.' },
  ash_phoenix: { role: 'Disruptor · Swift', summary: 'An ember-winged spirit that turns movement into flame.' },
  lunar_wolf: { role: 'Striker · Swift', summary: 'A shadowy lunar hunter that pursues exposed beasts.' },
  mire_golem: { role: 'Brawler · Heavy', summary: 'A living mire fortress that commands the ground around it.' },
  ink_otter: { role: 'Scout · Agile', summary: 'A shapeshifting abyssal beast. Conjure a concealing cloud and glide into unexpected positions.' },
};

// Readable move effects matter more than their decorative names during selection.
const MOVE_EFFECTS: Record<string, Record<'attack' | 'signature' | 'defence', string>> = {
  frost_wyrm: { attack:'Ice bolt slows rivals', signature:'Freeze an area', defence:'Guard against attacks' },
  thunder_ram: { attack:'Rush and strike forward', signature:'Chain lightning among rivals', defence:'Ward against damage' },
  sand_scorpion: { attack:'Long narrow stinger thrust', signature:'Poison a damaging area', defence:'Burrow to evade' },
  jade_serpent: { attack:'Long narrow serpent lash', signature:'Pull a rival inward', defence:'Slither away' },
  crystal_drake: { attack:'Heavy crystal projectile', signature:'Radial crystal burst', defence:'Mitigate projectiles' },
  ash_phoenix: { attack:'Fast ranged fire feather', signature:'Dive and blast on landing', defence:'Fly out of reach' },
  lunar_wolf: { attack:'Fast melee claw', signature:'Mark rival for empowered hit', defence:'Dodge away' },
  mire_golem: { attack:'Wide heavy slam', signature:'Pull and slow rivals in bog', defence:'Brace against hits' },
  rock_tortoise: { attack: 'Wide stone strike', signature: 'Roll through rivals and slam', defence: 'Brace against hits and shoves' },
  honk_goose: { attack: 'Quick peck', signature: 'Roar shoves rivals and casks', defence: 'Dodge sideways, resist damage' },
  stretchy_ferret: { attack: 'Fast claw swipe', signature: 'Lunge through rivals', defence: 'Leap backward, resist damage' },
  boom_frog: { attack: 'Long-range snap', signature: 'Leap and blast an area', defence: 'Block shots, soften hits' },
  punch_crab: { attack: 'Heavy claw jab', signature: 'Grab and fling a rival', defence: 'Block most frontal damage' },
  lantern_moth: { attack: 'Fire a ranged bolt', signature: 'Send out a moving decoy', defence: 'Block a projectile' },
  bramble_boar: { attack: 'Wide thorn bash', signature: 'Charge through breakable crates', defence: 'Root in place against shoves' },
  ink_otter: { attack: 'Wide fin sweep', signature: 'Dash and leave ink smoke', defence: 'Slide aside, clear slows' },
};

const TACTICS: Record<string, string> = {
  frost_wyrm: 'Keep your distance · slow groups with Whiteout',
  thunder_ram: 'Chain lightning when rivals cluster',
  sand_scorpion: 'Poison chokepoints · burrow away',
  jade_serpent: 'Pull rivals into lash range · steer your evade',
  crystal_drake: 'Reflect pressure · blast foes surrounding you',
  ash_phoenix: 'Poke at range · dive into a cluster',
  lunar_wolf: 'Mark a rival, then land your next claw',
  mire_golem: 'Pull rivals together · follow with your slam',
  rock_tortoise: 'Brace before contact · roll through openings',
  honk_goose: 'Steer your dodge · roar into obstacles',
  stretchy_ferret: 'Strike, then steer away from the counter',
  boom_frog: 'Poke at range · leap when rivals cluster',
  punch_crab: 'Face the threat · clamp a close rival',
  lantern_moth: 'Fire from range · use your decoy to escape',
  bramble_boar: 'Root before impact · charge through clutter',
  ink_otter: 'Steer your slide · ink and flank',
};

const ART = {
  attack: ['ATTACK', 'Space'],
  signature: ['SKILL', 'Q'],
  defence: ['GUARD', 'Shift'],
  interact: ['OBJECT', 'E'],
} as const;

const shortSignatures: Record<string, string> = {
  rock_tortoise: 'ROLL', honk_goose: 'ROAR', stretchy_ferret: 'LUNGE', boom_frog: 'BURST',
  punch_crab: 'CLAMP', lantern_moth: 'MOON', bramble_boar: 'CHARGE', ink_otter: 'INK',
  frost_wyrm:'WHITEOUT', thunder_ram:'CHAIN', sand_scorpion:'VENOM', jade_serpent:'PULL', crystal_drake:'BURST', ash_phoenix:'DIVE', lunar_wolf:'MARK', mire_golem:'BOG',
};
const shortDefences: Record<string, string> = {
  rock_tortoise: 'BRACE', honk_goose: 'DASH', stretchy_ferret: 'PHASE', boom_frog: 'SHELL',
  punch_crab: 'GUARD', lantern_moth: 'VEIL', bramble_boar: 'ROOT', ink_otter: 'SLIDE',
  frost_wyrm:'ICE', thunder_ram:'WARD', sand_scorpion:'BURROW', jade_serpent:'SLITHER', crystal_drake:'REFRACT', ash_phoenix:'FLIGHT', lunar_wolf:'DODGE', mire_golem:'BRACE',
};

// A small set of game-control pictograms, drawn crisply at phone and desktop resolutions.
function paintActionIcon(canvas: HTMLCanvasElement, action: BattleAction, beastId: string): void {
  canvas.width = 96;
  canvas.height = 96;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.scale(2, 2);
  c.strokeStyle = '#f9e4b7';
  c.fillStyle = '#f9e4b7';
  c.lineWidth = 2.4;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const line = (points: Array<[number, number]>) => {
    c.beginPath();
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.stroke();
  };
  const shape = (points: Array<[number, number]>) => {
    c.beginPath();
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.closePath();
    c.fill();
  };
  if (action === 'attack') {
    shape([[8, 5], [16, 8], [37, 30], [31, 36], [10, 15]]);
    line([[25, 33], [34, 24]]);
    line([[31, 30], [39, 38]]);
    shape([[40, 6], [37, 16], [16, 37], [10, 31], [31, 10]]);
    line([[9, 25], [19, 35]]);
    line([[14, 33], [6, 41]]);
  } else if (action === 'signature' && beastId === 'honk_goose') {
    shape([[6, 17], [14, 17], [25, 8], [25, 40], [14, 31], [6, 31]]);
    for (const radius of [12, 18]) {
      c.beginPath();
      c.arc(22, 24, radius, -.8, .8);
      c.stroke();
    }
  } else if (action === 'signature') {
    shape([[24, 4], [28, 17], [42, 23], [28, 28], [24, 42], [19, 28], [6, 23], [19, 17]]);
    line([[38, 6], [38, 14]]);
    line([[34, 10], [42, 10]]);
    line([[9, 34], [9, 42]]);
    line([[5, 38], [13, 38]]);
  } else if (action === 'defence') {
    c.beginPath();
    c.moveTo(24, 5);
    c.quadraticCurveTo(33, 9, 40, 10);
    c.lineTo(39, 25);
    c.quadraticCurveTo(36, 35, 24, 43);
    c.quadraticCurveTo(12, 35, 9, 25);
    c.lineTo(8, 10);
    c.quadraticCurveTo(15, 9, 24, 5);
    c.closePath();
    c.stroke();
    line([[16, 23], [22, 29], [33, 17]]);
  } else {
    c.save();
    c.translate(24, 24);
    c.rotate(.32);
    c.beginPath();
    c.moveTo(-10, -15);
    c.quadraticCurveTo(-15, 0, -10, 15);
    c.quadraticCurveTo(0, 20, 10, 15);
    c.quadraticCurveTo(15, 0, 10, -15);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.ellipse(0, -14, 10, 3, 0, 0, Math.PI * 2);
    c.stroke();
    line([[-12, -6], [12, -6]]);
    line([[-12, 7], [12, 7]]);
    line([[-4, -11], [-6, 0], [-4, 15]]);
    line([[4, -11], [6, 0], [4, 15]]);
    c.restore();
  }
}

const phaseMessages = [
  'The arena is open',
  'First rooms closing! Head for the ring.',
  'First shutters have fallen',
  'Outer rooms closing! Head for the ring.',
  'The ring is your safe haven',
  'Final contraction! Stay in the ring.',
];

function formatTime(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
}

function elem<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, content?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(className: string, label: string): HTMLButtonElement {
  const node = elem('button', className, label);
  node.type = 'button';
  return node;
}

export class MenagerieUI {
  readonly canvas: HTMLCanvasElement;
  readonly minimap: HTMLCanvasElement;
  portraitBlocked = false;

  private readonly rosterScreen: HTMLDivElement;
  private readonly accountButton: HTMLButtonElement;
  private readonly storePanel: HTMLElement;
  private readonly storeContent: HTMLElement;
  private readonly storeHeading: HTMLElement;
  private readonly filterButtons = new Map<'starter'|'collection'|'owned',HTMLButtonElement>();
  private readonly cardBadges = new Map<string,HTMLElement>();
  private readonly purchaseBeastButton: HTMLButtonElement;
  private account?: AccountView;
  private filter: 'starter'|'collection'|'owned' = 'starter';
  private storeTab: 'collection'|'armor'|'boosts'|'progress' = 'collection';
  private readonly matchScreen: HTMLDivElement;
  private readonly resultScreen: HTMLDivElement;
  private readonly rotateScreen: HTMLDivElement;
  private readonly cards = new Map<string, HTMLButtonElement>();
  private readonly arenaCards = new Map<ArenaId, HTMLButtonElement>();
  private readonly arenaHeading: HTMLElement;
  private readonly entryMap: HTMLElement;
  private readonly entryModal: HTMLElement;
  private readonly entryOpener: HTMLButtonElement;
  private readonly entryThumbnail: HTMLElement;
  private readonly entryModalTitle: HTMLElement;
  private readonly entrySelectedLocation: HTMLElement;
  private readonly entrySelectedRisk: HTMLElement;
  private readonly entrySelectedNumber: HTMLElement;
  private readonly entryConfirm: HTMLButtonElement;
  private readonly entrySummary: HTMLElement;
  private readonly entryCards = new Map<number, HTMLButtonElement>();
  private readonly mapLabel: HTMLElement;
  private readonly actions = new Map<BattleAction, { button: HTMLButtonElement; name: HTMLElement; icon: HTMLCanvasElement; cooldown: HTMLElement; maxCooldown: number }>();
  private readonly detailPortrait: HTMLCanvasElement;
  private readonly detailName: HTMLElement;
  private readonly detailRole: HTMLElement;
  private readonly detailSummary: HTMLElement;
  private readonly detailMastery: HTMLElement;
  private readonly detailEvolution: HTMLElement;
  private readonly detailHp: HTMLElement;
  private readonly detailSpeed: HTMLElement;
  private readonly detailHpFill: HTMLElement;
  private readonly detailSpeedFill: HTMLElement;
  private readonly detailMoves: HTMLElement;
  private readonly startButton: HTMLButtonElement;
  private readonly rotateNote: HTMLElement;
  private readonly joinButton?: HTMLButtonElement;
  private readonly codeField?: HTMLInputElement;
  private readonly cancelButton?: HTMLButtonElement;
  private readonly onlineStatus?: HTMLElement;
  private readonly hudPortrait: HTMLCanvasElement;
  private readonly hudName: HTMLElement;
  private readonly hudHp: HTMLElement;
  private readonly hudHpFill: HTMLElement;
  private readonly hudHealth: HTMLElement;
  private readonly hudAlive: HTMLElement;
  private readonly hudTimer: HTMLElement;
  private readonly hudPhase: HTMLElement;
  private readonly hudRoom: HTMLElement;
  private readonly matchLevelPanel: HTMLElement;
  private readonly matchLevelLabel: HTMLElement;
  private readonly matchXpFill: HTMLElement;
  private readonly matchTalentSummary: HTMLElement;
  private readonly skillTierBadge: HTMLElement;
  private lastSkillTier=1;
  private skillTierNoticeUntil=0;
  private skillTierNotice='';
  private readonly talentPanel: HTMLElement;
  private readonly talentHeading: HTMLElement;
  private readonly talentButtons = new Map<TalentKind, {button:HTMLButtonElement;level:HTMLElement}>();
  private talentPendingUntil = 0;
  private lastTalentPoints = -1;
  private readonly mutationPanel: HTMLElement;
  private readonly mutationTotal: HTMLElement;
  private readonly cachePanel: HTMLElement;
  private readonly cacheHeading: HTMLElement;
  private readonly cacheDetail: HTMLElement;
  private readonly cacheProgress: HTMLElement;
  private readonly cacheProgressTrack: HTMLElement;
  private readonly mutationLevels: Record<'attack' | 'armor' | 'speed', HTMLElement>;
  private readonly concealmentBadge: HTMLElement;
  private readonly lootHint: HTMLElement;
  private readonly hudScore: HTMLElement;
  private readonly hudFeed: HTMLElement;
  private readonly hudReward: HTMLElement;
  private readonly hudHolding: HTMLElement;
  private readonly combatHint: HTMLElement;
  private readonly tacticalStatus: HTMLElement;
  private readonly comboMeter: HTMLElement;
  private readonly comboText: HTMLElement;
  private readonly comboTimeFill: HTMLElement;
  private readonly comboPips: HTMLElement[];
  private lastCombatEvent = -1;
  private combatEventUntil = 0;
  private combatEventText = '';
  private combatEventDanger = false;
  private readonly spectator: HTMLElement;
  private readonly spectatorHeading: HTMLElement;
  private readonly resultHeading: HTMLElement;
  private readonly resultSummary: HTMLElement;
  private readonly resultStats: HTMLElement;
  private readonly resultPortrait: HTMLCanvasElement;
  private readonly joystick: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly touchControls: HTMLElement;
  private readonly orientation = window.matchMedia('(orientation: portrait)');
  private selected: RosterCard;
  private selectedArena: ArenaId = 'zoo';
  private selectedEntry = 0;
  private entryBeforeModal = 0;
  private drawnEntryArena?: ArenaId;
  private mode: 'roster' | 'match' | 'result' = 'roster';
  private movePointer: number | null = null;
  private attackPointer: number | null = null;
  private feedKey = '';
  private lastKos = 0;
  private active = true;
  private soundEnabled = true;
  private onlineWaiting = false;

  constructor(private root: HTMLElement, private roster: RosterCard[], private callbacks: MenagerieCallbacks) {
    if (!roster.length) throw new Error('The menagerie roster is empty.');
    this.selected = roster[0];
    root.classList.add('menagerie-ui');
    root.replaceChildren();

    this.rosterScreen = elem('div', 'mg-roster-screen');
    const top = elem('header', 'mg-lobby-heading');
    const brand = elem('div', 'mg-brand');
    const brandMark = elem('span', 'mg-brand-mark', '✦');
    const wordmark = elem('div', 'mg-wordmark');
    wordmark.append(elem('span', 'mg-brand-top', 'BEAST'), elem('span', 'mg-brand-bottom', 'ROYALE'));
    brand.append(brandMark, wordmark);
    const online = elem('a', 'mg-online', 'Online classic ↗');
    online.href = '/online.html';
    this.arenaHeading = elem('div', 'mg-lobby-arena', ARENAS[this.selectedArena].name);
    this.accountButton = button('mg-account-button', '✦ Collection');
    this.accountButton.hidden = true;
    this.accountButton.addEventListener('click', () => this.openStore('progress'));
    const lobbyTools=elem('div','mg-lobby-tools');
    lobbyTools.append(this.accountButton);
    if(callbacks.joinOnline)lobbyTools.append(online);
    top.append(brand, this.arenaHeading, lobbyTools);
    this.rosterScreen.append(top);

    const lobby = elem('main', 'mg-lobby');
    const picker = elem('section', 'mg-picker');
    const heading = elem('div', 'mg-picker-heading');
    heading.append(elem('h1', '', 'Choose your beast'), elem('p', '', CONTESTANT_COUNT + ' beasts enter. One leaves the ring.'));
    picker.append(heading);
    const filters = elem('div','mg-roster-filter');
    for (const [id,label] of [['starter','Starter 8'],['collection','Unlockables'],['owned','Owned']] as const) {
      const btn=button('mg-filter-btn',label);
      btn.addEventListener('click',()=>this.setFilter(id));
      this.filterButtons.set(id,btn); filters.append(btn);
    }
    picker.append(filters);
    const cards = elem('div', 'mg-cards');
    for (const beast of roster) {
      const card = button('mg-card', '');
      card.dataset.beast = beast.id;
      card.setAttribute('aria-pressed', 'false');
      card.style.setProperty('--beast-color', beast.color);
      const portrait = elem('canvas', 'mg-card-portrait');
      portrait.width = 160;
      portrait.height = 160;
      this.drawPortrait(portrait, beast.id);
      const role = PROFILES[beast.id]?.role.split(' · ')[0] ?? 'Fighter';
      const badge=elem('span','mg-card-badge');
      badge.hidden=true; this.cardBadges.set(beast.id,badge);
      card.append(portrait, elem('span', 'mg-card-role', role), elem('strong', 'mg-card-name', beast.name),badge);
      card.addEventListener('click', () => this.select(beast));
      this.cards.set(beast.id, card);
      cards.append(card);
    }
    picker.append(cards);

    const arenaPicker = elem('section', 'mg-arena-picker');
    const arenaTitle = elem('h2', 'mg-arena-heading', 'Choose your arena');
    arenaTitle.id = 'menagerie-arena-heading';
    const arenaChoices = elem('div', 'mg-arena-choices');
    arenaChoices.setAttribute('role', 'group');
    arenaChoices.setAttribute('aria-labelledby', arenaTitle.id);
    for (const arenaId of Object.keys(ARENAS) as ArenaId[]) {
      const arena = ARENAS[arenaId];
      const choice = button('mg-arena-choice', '');
      choice.dataset.arena = arenaId;
      choice.setAttribute('aria-pressed', 'false');
      const copy = elem('span', 'mg-arena-copy');
      copy.append(
        elem('span', 'mg-arena-type', arena.type),
        elem('strong', 'mg-arena-name', arena.name),
        elem('span', 'mg-arena-description', arena.description),
      );
      choice.append(copy);
      choice.addEventListener('click', () => this.selectArena(arenaId));
      this.arenaCards.set(arenaId, choice);
      arenaChoices.append(choice);
    }
    arenaPicker.append(arenaTitle, arenaChoices);
    picker.append(arenaPicker);

    const entryPicker = elem('section', 'mg-entry-picker');
    const entryTitle = elem('h2', 'mg-entry-heading', 'Entry point');
    this.entryOpener=button('mg-entry-opener','');
    this.entryOpener.setAttribute('aria-haspopup','dialog');
    this.entryOpener.setAttribute('aria-expanded','false');
    this.entryThumbnail=elem('span','mg-entry-thumbnail');
    const openerText=elem('span','mg-entry-opener-copy');
    this.entrySummary = elem('strong', 'mg-entry-summary');
    this.entrySummary.setAttribute('aria-live', 'polite');
    openerText.append(elem('span','mg-entry-opener-label','Choose drop location'),this.entrySummary);
    this.entryOpener.append(this.entryThumbnail,openerText,elem('span','mg-entry-opener-arrow','›'));
    this.entryOpener.addEventListener('click',()=>this.openEntryMap());
    entryPicker.append(entryTitle,this.entryOpener);

    this.entryModal=elem('section','mg-entry-modal');
    this.entryModal.hidden=true;
    this.entryModal.setAttribute('role','dialog');
    this.entryModal.setAttribute('aria-modal','true');
    this.entryModal.setAttribute('aria-labelledby','menagerie-entry-heading');
    const entryBody=elem('div','mg-entry-modal-body');
    const mapSection=elem('div','mg-entry-map-section');
    this.entryMap = elem('div', 'mg-entry-map');
    this.entryMap.setAttribute('role', 'group');
    this.entryMap.setAttribute('aria-label','Available entry points');
    mapSection.append(this.entryMap);
    const entryAside=elem('aside','mg-entry-aside');
    const close=button('mg-entry-close','← Back');
    close.addEventListener('click',()=>this.closeEntryMap(true,true));
    this.entryModalTitle=elem('h2','mg-entry-modal-title');
    this.entryModalTitle.id='menagerie-entry-heading';
    const selected=elem('div','mg-entry-selected');
    this.entrySelectedNumber=elem('span','mg-entry-selected-number');
    this.entrySelectedLocation=elem('strong','mg-entry-selected-location');
    this.entrySelectedRisk=elem('span','mg-entry-selected-risk');
    selected.append(this.entrySelectedNumber,this.entrySelectedLocation,this.entrySelectedRisk);
    const legend=elem('div','mg-entry-legend');
    legend.append(elem('span','mg-entry-legend-normal','● Standard entry'),elem('span','mg-entry-legend-hot','◆ Hot zone'),elem('span','mg-entry-legend-selected','✦ Your entry'));
    this.entryConfirm=button('mg-primary mg-entry-confirm','Confirm entry');
    this.entryConfirm.addEventListener('click',()=>this.closeEntryMap());
    entryAside.append(close,elem('span','mg-entry-eyebrow','TACTICAL DROP MAP'),this.entryModalTitle,elem('p','mg-entry-instruction','Tap any numbered entry. Central hot drops offer more loot but draw rivals.'),selected,legend,this.entryConfirm);
    entryBody.append(mapSection,entryAside);
    this.entryModal.append(entryBody);
    this.entryModal.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();this.closeEntryMap(true,true);return;}
      if(event.key==='Tab'){
        const focusable=[...this.entryModal.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const first=focusable[0],last=focusable[focusable.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      }
    });


    const detail = elem('section', 'mg-detail');
    const detailTop = elem('div', 'mg-detail-top');
    const portraitStage = elem('div', 'mg-detail-stage');
    portraitStage.append(elem('span', 'mg-stage-star mg-stage-left', '✦'), elem('span', 'mg-stage-star mg-stage-right', '✧'));
    this.detailPortrait = elem('canvas', 'mg-detail-portrait');
    this.detailPortrait.width = 256;
    this.detailPortrait.height = 256;
    portraitStage.append(this.detailPortrait);
    const detailText = elem('div', 'mg-detail-text');
    this.detailRole = elem('div', 'mg-detail-role');
    this.detailName = elem('h2', 'mg-detail-name');
    this.detailSummary = elem('p', 'mg-detail-summary');
    this.detailMastery=elem('span','mg-detail-mastery');
    this.detailMastery.hidden=true;
    detailText.append(this.detailRole, this.detailName, this.detailSummary,this.detailMastery);
    detailTop.append(portraitStage, detailText);
    detail.append(detailTop);

    const stats = elem('div', 'mg-stats');
    [this.detailHp, this.detailHpFill] = this.addStat(stats, 'Health');
    [this.detailSpeed, this.detailSpeedFill] = this.addStat(stats, 'Speed');
    detail.append(stats);
    this.detailMoves = elem('div', 'mg-moves');
    this.detailEvolution=elem('span','mg-detail-evolution');
    detail.append(this.detailMoves,this.detailEvolution);
    detail.append(entryPicker);

    const ready = elem('div', 'mg-ready');
    this.startButton = button('mg-primary', 'Enter the arena  ›');
    this.startButton.addEventListener('click', () => {
      if (this.portraitBlocked || !this.isUnlocked(this.selected.id)) return;
      this.callbacks.start(this.selected.id, this.selectedArena, this.selectedEntry);
    });
    this.purchaseBeastButton = button('mg-primary mg-buy-beast','Unlock beast');
    this.purchaseBeastButton.hidden=true;
    this.purchaseBeastButton.addEventListener('click',()=>this.callbacks.buyBeast?.(this.selected.id));
    this.rotateNote = elem('p', 'mg-rotate-note', 'Rotate to landscape to enter.');
    ready.append(elem('p', 'mg-match-type', 'Solo battle • ' + (CONTESTANT_COUNT - 1) + ' bot rivals'), this.startButton,this.purchaseBeastButton);
    if (callbacks.joinOnline) {
      const onlineForm = elem('form', 'mg-online-form');
      const code = elem('input', 'mg-room-code');
      this.codeField = code;
      code.type = 'text';
      code.setAttribute('aria-label', 'Room code');
      code.placeholder = 'Room code';
      code.minLength = 3;
      code.maxLength = 12;
      code.pattern = '[A-Za-z0-9]{3,12}';
      code.required = true;
      code.autocomplete = 'off';
      code.spellcheck = false;
      code.setAttribute('autocapitalize', 'characters');
      this.joinButton = button('mg-join', 'Join room');
      this.joinButton.type = 'submit';
      this.onlineStatus = elem('p', 'mg-online-status');
      this.onlineStatus.setAttribute('role', 'status');
      this.onlineStatus.hidden = true;
      onlineForm.append(code, this.joinButton);
      if (callbacks.cancelOnline) {
        this.cancelButton = button('mg-join mg-cancel', 'Cancel');
        this.cancelButton.hidden = true;
        this.cancelButton.addEventListener('click', () => this.callbacks.cancelOnline?.());
        onlineForm.append(this.cancelButton);
      }
      onlineForm.addEventListener('submit', event => {
        event.preventDefault();
        if (this.portraitBlocked || this.onlineWaiting || !this.isUnlocked(this.selected.id) || !onlineForm.reportValidity()) return;
        this.callbacks.joinOnline?.(this.selected.id, code.value.trim().toUpperCase(), this.selectedArena, this.selectedEntry);
      });
      ready.append(onlineForm, this.onlineStatus);
    }
    ready.append(this.rotateNote);
    detail.append(ready);
    lobby.append(picker, detail);
    this.rosterScreen.append(lobby);
    this.storePanel=elem('section','mg-store-panel');
    this.storePanel.hidden=true;
    const storeTop=elem('header','mg-store-top');
    this.storeHeading=elem('h2','','Your collection');
    const closeStore=button('mg-secondary','Back to battle');
    closeStore.addEventListener('click',()=>this.storePanel.hidden=true);
    storeTop.append(this.storeHeading,closeStore);
    const storeNav=elem('nav','mg-store-nav');
    for(const [id,label] of [['collection','Beasts'],['armor','Armour'],['boosts','Boosts'],['progress','Progress']] as const){
      const btn=button('mg-filter-btn',label);
      btn.dataset.storeTab=id;
      btn.addEventListener('click',()=>this.openStore(id));
      storeNav.append(btn);
    }
    this.storeContent=elem('div','mg-store-content');
    const legalFooter=elem('footer','mg-store-legal');
    const privacyButton=button('mg-secondary','Privacy & beta help');
    const privacy=elem('dialog','mg-privacy-dialog') as HTMLDialogElement;
    const privacyTitle=elem('h2','','Privacy & beta help');
    privacyTitle.tabIndex=-1;
    privacyTitle.setAttribute('autofocus','');
    const closePrivacy=button('mg-secondary','Back');
    closePrivacy.addEventListener('click',()=>privacy.close());
    privacy.append(privacyTitle,elem('p','','Beast Royale’s offline beta does not require an account, show ads, track you, or transmit your game profile. Beast unlocks, victories, experience, armour and coins are stored locally on this device.'),elem('p','','Coins are earned in the game; there are no real-money purchases. Removing the app or clearing its storage can erase progress. Platform-provided beta feedback and crash reports are handled by Apple or Google according to their own settings and privacy policies.'),elem('p','','For beta support, use TestFlight feedback or the Google Play internal-test feedback channel supplied by your testing coordinator. Include the app version, device model and description of the issue, but no sensitive personal information.'),elem('p','','Beast Royale · version 3.1.1 · internal beta'),closePrivacy);
    privacyButton.addEventListener('click',()=>{privacy.showModal();privacyTitle.focus({preventScroll:true});privacy.scrollTop=0;});
    legalFooter.append(privacyButton,elem('span','','Beast Royale 3.1.1'));
    this.storePanel.append(storeTop,storeNav,this.storeContent,legalFooter,privacy);
    this.rosterScreen.append(this.storePanel,this.entryModal);

    this.matchScreen = elem('div', 'mg-match-screen');
    this.canvas = elem('canvas', 'mg-arena-canvas');
    this.canvas.setAttribute('aria-label', ARENAS[this.selectedArena].name + ' battlefield');
    this.matchScreen.append(this.canvas);

    const hud = elem('div', 'mg-hud');
    const upperHud = elem('header', 'mg-hud-upper');
    const player = elem('section', 'mg-hud-player');
    this.hudPortrait = elem('canvas', 'mg-hud-portrait');
    this.hudPortrait.width = 96;
    this.hudPortrait.height = 96;
    this.hudPortrait.setAttribute('aria-hidden', 'true');
    const playerLabel = elem('div', 'mg-hud-player-label');
    this.hudName = elem('strong', 'mg-hud-name');
    this.hudHp = elem('span', 'mg-hud-hp');
    this.hudHealth = elem('div', 'mg-health-track');
    this.hudHealth.setAttribute('role', 'progressbar');
    this.hudHealth.setAttribute('aria-label', 'Health');
    this.hudHealth.setAttribute('aria-valuemin', '0');
    this.hudHpFill = elem('div', 'mg-health-fill');
    this.hudHealth.append(this.hudHpFill, this.hudHp);
    this.hudRoom = elem('span', 'mg-room');
    const playerMeta = elem('div', 'mg-player-meta');
    this.hudScore = elem('span', 'mg-score');
    this.hudScore.hidden = true;
    playerMeta.append(this.hudRoom, this.hudScore);
    playerLabel.append(this.hudName, this.hudHealth, playerMeta);
    player.append(this.hudPortrait, playerLabel);
    this.matchLevelPanel=elem('div','mg-match-level');
    this.matchLevelPanel.hidden=true;
    this.matchLevelLabel=elem('strong','mg-match-level-label','LV 1');
    const xpTrack=elem('div','mg-match-xp-track');
    this.matchXpFill=elem('div','mg-match-xp-fill');
    xpTrack.append(this.matchXpFill);
    this.matchTalentSummary=elem('span','mg-match-talent-summary');
    this.matchTalentSummary.setAttribute('aria-label','Talent ranks');
    this.matchLevelPanel.append(this.matchLevelLabel,xpTrack,this.matchTalentSummary);
    this.talentPanel=elem('div','mg-talent-panel');
    this.talentPanel.hidden=true;
    this.talentHeading=elem('strong','mg-talent-heading','Spend talent point');
    const talentChoices=elem('div','mg-talent-choices');
    for(const kind of ['power','guard','agility'] as const){
      const copy=TALENT_COPIES[kind];
      const btn=button('mg-talent-button','');
      btn.title=copy.description;
      const badge=elem('span','mg-talent-level','0');
      btn.append(elem('span','mg-talent-glyph',copy.glyph),elem('strong','',copy.name),badge,elem('small','mg-talent-desc',copy.description));
      btn.setAttribute('aria-label','Invest in '+copy.name+' – '+copy.description);
      btn.addEventListener('click',()=>{
        if (!this.canAct() || this.talentPendingUntil>performance.now()) return;
        this.talentPendingUntil=performance.now()+450;
        btn.disabled=true;
        this.callbacks.investTalent?.(kind);
      });
      this.talentButtons.set(kind,{button:btn,level:badge});
      talentChoices.append(btn);
    }
    this.talentPanel.append(this.talentHeading,talentChoices);
    this.mutationPanel = elem('div', 'mg-mutations');
    this.mutationPanel.setAttribute('aria-label', 'Mutation levels');
    this.mutationPanel.hidden = true;
    const mutationRows = {} as Record<'attack' | 'armor' | 'speed', HTMLElement>;
    for (const [kind, label, glyph] of [['attack', 'Attack', '✦'], ['armor', 'Armour', '⬢'], ['speed', 'Speed', 'ϟ']] as const) {
      const chip = elem('div', 'mg-mutation mg-mutation-' + kind);
      const level = elem('span', 'mg-mutation-level', '0/3');
      chip.setAttribute('aria-label', label + ' mutation');
      chip.append(elem('span', 'mg-mutation-glyph', glyph), elem('span', 'mg-mutation-name', label), level);
      this.mutationPanel.append(chip);
      mutationRows[kind] = level;
    }
    this.mutationLevels = mutationRows;
    this.mutationTotal = elem('span', 'mg-mutation-total', '0/5');
    this.mutationTotal.setAttribute('aria-label', 'Total mutation slots');
    this.mutationPanel.append(this.mutationTotal);
    this.concealmentBadge = elem('div', 'mg-concealment', 'Concealed in cover');
    this.concealmentBadge.hidden = true;
    this.concealmentBadge.setAttribute('role', 'status');

    const status = elem('section', 'mg-hud-status');
    const statusRow = elem('div', 'mg-status-row');
    this.hudAlive = elem('span', 'mg-alive');
    const crown = elem('span', 'mg-status-crown', '♛');
    crown.setAttribute('aria-hidden', 'true');
    this.hudTimer = elem('span', 'mg-timer');
    statusRow.append(this.hudAlive, crown);
    this.hudPhase = elem('span', 'mg-phase');
    this.hudReward = elem('span', 'mg-ko-reward');
    this.hudReward.hidden = true;
    this.hudReward.setAttribute('role', 'status');
    this.cachePanel = elem('section', 'mg-wild-cache');
    this.cachePanel.hidden = true;
    this.cacheHeading = elem('strong', 'mg-cache-heading');
    this.cacheDetail = elem('span', 'mg-cache-detail');
    this.cacheProgressTrack = elem('div', 'mg-cache-track');
    this.cacheProgressTrack.hidden = true;
    this.cacheProgress = elem('div', 'mg-cache-progress');
    this.cacheProgressTrack.append(this.cacheProgress);
    this.cachePanel.append(this.cacheHeading, this.cacheDetail, this.cacheProgressTrack);
    status.append(statusRow, this.hudTimer, this.hudPhase, this.hudReward, this.cachePanel);

    const map = elem('section', 'mg-map-area');
    const miniHeader = elem('div', 'mg-map-header');
    this.mapLabel = elem('span', '', ARENAS[this.selectedArena].mapLabel);
    miniHeader.append(this.mapLabel);
    const toolbar = elem('div', 'mg-map-toolbar');
    if (callbacks.toggleSound) {
      const sound = button('mg-icon-btn', '♪');
      sound.title = 'Toggle sound';
      sound.setAttribute('aria-label', 'Toggle sound');
      sound.setAttribute('aria-pressed', 'true');
      sound.addEventListener('click', () => {
        this.soundEnabled = !this.soundEnabled;
        sound.setAttribute('aria-pressed', String(this.soundEnabled));
        sound.textContent = this.soundEnabled ? '♪' : '×';
        this.callbacks.toggleSound?.(this.soundEnabled);
      });
      toolbar.append(sound);
    }
    const exit = button('mg-icon-btn', '↩');
    exit.title = 'Return to roster';
    exit.setAttribute('aria-label', 'Return to roster');
    exit.addEventListener('click', () => {
      this.clearInputs();
      this.callbacks.returnToRoster();
    });
    toolbar.append(exit);
    miniHeader.append(toolbar);
    this.minimap = elem('canvas', 'mg-minimap');
    this.minimap.width = 220;
    this.minimap.height = 146;
    this.minimap.setAttribute('aria-label', 'Arena minimap');
    map.append(miniHeader, this.minimap);
    const playerColumn = elem('div', 'mg-player-column');
    this.hudFeed = elem('div', 'mg-feed');
    this.hudFeed.setAttribute('aria-label', 'Recent knockouts');
    this.hudFeed.setAttribute('aria-live', 'polite');
    this.hudFeed.hidden = true;
    playerColumn.append(player, this.matchLevelPanel, this.talentPanel, this.mutationPanel, this.concealmentBadge, this.hudFeed);
    upperHud.append(playerColumn, status, map);
    hud.append(upperHud);

    this.spectator = elem('div', 'mg-spectator');
    this.spectatorHeading = elem('strong', '', 'Knocked out');
    this.spectator.append(this.spectatorHeading, elem('span', 'mg-spectator-note', 'Spectating the remaining beasts.'));
    const quickRematch = button('mg-primary mg-quick-rematch', 'Quick solo rematch');
    quickRematch.addEventListener('click', () => {
      if (!this.portraitBlocked) this.callbacks.start(this.selected.id, this.selectedArena, this.selectedEntry);
    });
    const leaveMatch = button('mg-secondary mg-spectator-leave', 'Roster');
    leaveMatch.addEventListener('click', () => {
      this.clearInputs();
      this.callbacks.returnToRoster();
    });
    const spectatorActions = elem('div', 'mg-spectator-actions');
    spectatorActions.append(quickRematch, leaveMatch);
    this.spectator.append(spectatorActions);
    this.spectator.hidden = true;
    hud.append(this.spectator);

    const lowerHud = elem('div', 'mg-hud-lower');
    this.touchControls = lowerHud;
    const movement = elem('div', 'mg-movement');
    this.joystick = elem('div', 'mg-joystick');
    this.joystick.setAttribute('aria-label', 'Movement joystick');
    this.joystick.append(elem('span', 'mg-joystick-tick mg-joy-top', '▲'), elem('span', 'mg-joystick-tick mg-joy-left', '◀'), elem('span', 'mg-joystick-tick mg-joy-right', '▶'), elem('span', 'mg-joystick-tick mg-joy-bottom', '▼'));
    this.joystickKnob = elem('span', 'mg-joystick-knob');
    this.joystick.append(this.joystickKnob);
    movement.append(this.joystick, elem('span', 'mg-move-keys', 'WASD / ↑ ↓ ← →'));
    this.bindJoystick();
    const actionInfo = elem('div', 'mg-action-info');
    this.hudHolding = elem('span', 'mg-held');
    this.lootHint = elem('span', 'mg-loot-hint');
    this.lootHint.hidden = true;
    this.combatHint = elem('span', 'mg-combat-hint');
    this.tacticalStatus = elem('span', 'mg-tactical-status');
    this.tacticalStatus.hidden = true;
    this.tacticalStatus.setAttribute('role', 'status');
    this.comboMeter=elem('div','mg-combo-meter');
    this.comboMeter.hidden=true;
    this.comboText=elem('strong','mg-combo-text','1/3 COMBO');
    this.comboText.setAttribute('role','status');
    const pips=elem('div','mg-combo-pips');
    this.comboPips=Array.from({length:Menagerie.COMBO_FINISHER},()=>elem('span','mg-combo-pip','◆'));
    pips.append(...this.comboPips);
    const comboTrack=elem('div','mg-combo-track');
    this.comboTimeFill=elem('div','mg-combo-fill');
    comboTrack.append(this.comboTimeFill);
    this.comboMeter.append(pips,this.comboText,comboTrack);
    actionInfo.append(this.tacticalStatus, this.comboMeter, this.lootHint, this.hudHolding, this.combatHint);
    const actionPanel = elem('div', 'mg-action-panel');
    this.skillTierBadge=elem('span','mg-skill-tier','I');
    this.skillTierBadge.hidden=true;
    for (const action of ['defence', 'signature', 'interact', 'attack'] as const) {
      const actionButton = button('mg-action mg-action-' + action, '');
      const icon = elem('canvas', 'mg-action-icon');
      icon.setAttribute('aria-hidden', 'true');
      paintActionIcon(icon, action, this.selected.id);
      const label = elem('span', 'mg-action-label', ART[action][0]);
      const cooldown = elem('span', 'mg-action-cooldown');
      const key = elem('kbd', 'mg-action-key', ART[action][1]);
      actionButton.append(icon, label, key, cooldown);
      if(action==='signature')actionButton.append(this.skillTierBadge);
      actionButton.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !this.canAct()) return;
        event.preventDefault();
        if (action === 'attack' && this.callbacks.holdAttack) {
          if (this.attackPointer !== null) return;
          this.attackPointer = event.pointerId;
          try { actionButton.setPointerCapture(event.pointerId); } catch { /* Synthetic pointer events have no active capture. */ }
          this.callbacks.holdAttack(true);
          actionButton.classList.add('mg-action-held');
        }
        this.callbacks.action(action);
      });
      if (action === 'attack') {
        const release = (event: PointerEvent) => {
          if (this.attackPointer === event.pointerId) this.clearAttack();
        };
        actionButton.addEventListener('pointerup', release);
        actionButton.addEventListener('pointercancel', release);
        actionButton.addEventListener('lostpointercapture', release);
      }
      actionButton.addEventListener('click', event => {
        if (event.detail === 0 && this.canAct()) this.callbacks.action(action);
      });
      actionPanel.append(actionButton);
      this.actions.set(action, { button: actionButton, name: label, icon, cooldown, maxCooldown: 0 });
    }
    lowerHud.append(movement, actionInfo, actionPanel);
    hud.append(lowerHud);
    this.matchScreen.append(hud);

    this.rotateScreen = elem('div', 'mg-rotate-screen');
    const rotateBox = elem('div', 'mg-rotate-box');
    rotateBox.append(elem('div', 'mg-rotate-glyph', '⤾'), elem('h2', '', 'Rotate your device'), elem('p', '', 'Landscape gives you the room to survive. Your round continues while your controls are paused.'));
    this.rotateScreen.append(rotateBox);

    this.resultScreen = elem('div', 'mg-result-screen');
    const resultPanel = elem('div', 'mg-result-panel');
    const resultArt = elem('div', 'mg-result-art');
    resultArt.append(elem('span', 'mg-result-rays', '✧'));
    this.resultPortrait = elem('canvas', 'mg-result-portrait');
    this.resultPortrait.width = 256;
    this.resultPortrait.height = 256;
    resultArt.append(this.resultPortrait);
    this.resultHeading = elem('h2', 'mg-result-heading');
    this.resultSummary = elem('p', 'mg-result-summary');
    this.resultStats = elem('div', 'mg-result-stats');
    this.resultStats.hidden = true;
    const playAgain = button('mg-primary', 'Play again  ›');
    playAgain.addEventListener('click', () => {
      if (this.portraitBlocked) {
        this.callbacks.returnToRoster();
        return;
      }
      this.callbacks.start(this.selected.id, this.selectedArena, this.selectedEntry);
    });
    const change = button('mg-secondary', 'Choose another beast');
    change.addEventListener('click', this.callbacks.returnToRoster);
    const resultActions = elem('div', 'mg-result-actions');
    resultActions.append(playAgain, change);
    resultPanel.append(resultArt, this.resultHeading, this.resultSummary, this.resultStats, resultActions);
    this.resultScreen.append(resultPanel);
    root.append(this.rosterScreen, this.matchScreen, this.rotateScreen, this.resultScreen);

    this.orientation.addEventListener('change', this.syncOrientation);
    window.addEventListener('blur', () => this.clearInputs());
    const releaseAttack = (event: PointerEvent) => {
      if (this.attackPointer === event.pointerId) this.clearAttack();
    };
    window.addEventListener('pointerup', releaseAttack);
    window.addEventListener('pointercancel', releaseAttack);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearInputs();
    });
    this.setFilter('starter');
    this.select(this.selected);
    this.selectArena(this.selectedArena);
    this.showRoster();
    this.syncOrientation();
  }

  private addStat(parent: HTMLElement, title: string): [HTMLElement, HTMLElement] {
    const stat = elem('div', 'mg-stat');
    const info = elem('div', 'mg-stat-info');
    const value = elem('span', 'mg-stat-value');
    info.append(elem('span', '', title), value);
    const track = elem('div', 'mg-stat-track');
    const fill = elem('div', 'mg-stat-fill');
    track.append(fill);
    stat.append(info, track);
    parent.append(stat);
    return [value, fill];
  }

  private drawPortrait(canvas: HTMLCanvasElement, id: string): void {
    if (this.callbacks.drawPortrait) {
      this.callbacks.drawPortrait(canvas, id);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold ${canvas.width * 0.29}px serif`;
    ctx.fillStyle = '#f1d5a3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const beast = this.roster.find(candidate => candidate.id === id);
    ctx.fillText(beast?.name.slice(0, 2).toUpperCase() ?? '?', canvas.width / 2, canvas.height / 2);
  }

  private isUnlocked(id: string): boolean {
    return !this.account || this.account.unlocked.includes(id);
  }

  setAccount(account: AccountView): void {
    this.account = account;
    this.accountButton.hidden=false;
    this.accountButton.textContent='◈ '+Math.floor(account.coins)+' · Store';
    this.accountButton.title='Account level '+account.level;
    if (this.filter==='owned') this.setFilter('owned');
    for(const [id,card] of this.cards){
      const locked=!this.isUnlocked(id);
      card.classList.toggle('mg-card-locked',locked);
      const badge=this.cardBadges.get(id);
      if (badge) {badge.hidden=!locked;badge.textContent='◈ '+(account.beastPrices[id]??0);}
    }
    this.updateSelectedLock();
    this.updateMastery();
    if(!this.storePanel.hidden) this.renderStore();
  }

  private setFilter(filter: 'starter'|'collection'|'owned'): void {
    this.filter=filter;
    const shown=this.roster.filter((beast,index)=>filter==='starter'?index<8:filter==='collection'?index>=8:this.isUnlocked(beast.id));
    for(const [id,button] of this.filterButtons) button.setAttribute('aria-pressed',String(id===filter));
    for(const beast of this.roster){
      const card=this.cards.get(beast.id);
      if(card) card.hidden=!shown.includes(beast);
    }
    if(shown.length&&!shown.includes(this.selected))this.select(shown[0]);
  }

  private updateSelectedLock(): void {
    const locked=!this.isUnlocked(this.selected.id);
    this.startButton.hidden=locked;
    this.purchaseBeastButton.hidden=!locked;
    const price=this.account?.beastPrices[this.selected.id]??0;
    this.purchaseBeastButton.disabled=!locked||!this.callbacks.buyBeast||!this.account||this.account.coins<price||this.onlineWaiting;
    this.purchaseBeastButton.textContent='Unlock · ◈ '+price;
    if(this.joinButton)this.joinButton.disabled=locked||this.onlineWaiting||this.portraitBlocked;
  }

  private openStore(tab: 'collection'|'armor'|'boosts'|'progress'):void {
    if(!this.account)return;
    this.storeTab=tab;
    this.storePanel.hidden=false;
    this.storePanel.scrollTop=0;
    for(const btn of this.storePanel.querySelectorAll<HTMLButtonElement>('[data-store-tab]'))btn.setAttribute('aria-pressed',String(btn.dataset.storeTab===tab));
    this.renderStore();
  }

  private renderStore():void {
    const account=this.account;
    if(!account)return;
    this.storeHeading.textContent='Vault · ◈ '+Math.floor(account.coins);
    this.storeContent.replaceChildren();
    const heading=elem('div','mg-store-intro');
    const intros={collection:'Unlock new beasts with coins earned from matches.',armor:'Cosmetic armour only · no combat advantage.',boosts:'Optional one-match training boosts · solo only, never in online matches.',progress:'Your account progress · earn coins and XP by playing.'};
    heading.append(elem('h3','',intros[this.storeTab]));
    this.storeContent.append(heading);
    const grid=elem('div','mg-store-grid');
    this.storeContent.append(grid);
    const row=(name:string,description:string,glyph:string):HTMLElement=>{
      const node=elem('article','mg-store-item');
      node.append(elem('span','mg-store-glyph',glyph),elem('strong','mg-store-item-name',name),elem('p','mg-store-item-description',description));
      grid.append(node);return node;
    };
    const purchase=(node:HTMLElement,label:string,action:()=>void,disabled=false)=>{
      const btn=button('mg-store-buy',label);btn.disabled=disabled;btn.addEventListener('click',action);node.append(btn);
    };
    if(this.storeTab==='collection'){
      for(const beast of this.roster){
        const owned=this.isUnlocked(beast.id),price=account.beastPrices[beast.id]??0;
        const node=row(beast.name,PROFILES[beast.id]?.role??'Fighter','');
        const portrait=elem('canvas','mg-store-portrait');portrait.width=120;portrait.height=120;
        this.drawPortrait(portrait,beast.id);node.firstElementChild?.replaceWith(portrait);
        purchase(node,owned?'Owned':'◈ '+price+' · Unlock',()=>this.callbacks.buyBeast?.(beast.id),owned||account.coins<price||!this.callbacks.buyBeast);
      }
    }else if(this.storeTab==='armor'){
      for(const armor of account.armor){
        const node=row(armor.name,armor.description,'⬢');
        const preview=elem('canvas','mg-store-armor-preview');preview.width=130;preview.height=100;
        this.drawPortrait(preview,this.selected.id);
        preview.style.filter='hue-rotate('+(armor.hue??0)+'deg) saturate('+(armor.id==='standard'?1:1.12)+')';
        node.style.setProperty('--armor-accent',armor.armorColor??'#f4d38c');
        node.classList.add('mg-store-armor-card');node.firstElementChild?.replaceWith(preview);
        purchase(node,armor.equipped?'Equipped':armor.owned?'Equip':'◈ '+armor.price+' · Buy',
          ()=>armor.owned?this.callbacks.equipArmor?.(armor.id):this.callbacks.buyArmor?.(armor.id),
          armor.equipped||(!armor.owned&&account.coins<armor.price));
      }
    }else if(this.storeTab==='boosts'){
      for(const item of account.consumables){
        const node=row(item.name,item.description+' · '+item.stock+' in stock',item.id==='fang_prime'?'✦':item.id==='hide_prime'?'⬢':'ϟ');
        node.classList.add('mg-store-boost-card');node.style.setProperty('--boost-accent',item.id==='fang_prime'?'#f6a76f':item.id==='hide_prime'?'#bedcfb':'#e6e38a');
        purchase(node,'◈ '+item.price+' · Buy',()=>this.callbacks.buyConsumable?.(item.id),account.coins<item.price);
        purchase(node,item.selected?'Selected · remove':'Use next solo match',()=>this.callbacks.selectConsumable?.(item.selected?null:item.id),item.stock<=0&&!item.selected);
      }
    }else {
      for(const [name,value,glyph] of [['Account level',account.level,'✦'],['Account XP',account.xp,'✹'],['Wins',account.wins,'♛'],['Matches',account.matches,'⚑'],['Beasts unlocked',account.unlocked.length,'◆']] as const)row(String(value),name,glyph);
      if(account.xpNext!==undefined)heading.append(elem('p','',account.xp+' / '+account.xpNext+' XP to next level'));
      if(account.mastery){
        const title=elem('h3','mg-mastery-heading','Beast mastery');
        this.storeContent.append(title);
        const mastery=elem('div','mg-mastery-list');
        for(const beast of this.roster.filter(b=>this.isUnlocked(b.id))){
          const record=account.mastery[beast.id]??{matches:0,wins:0,xp:0};
          const node=elem('div','mg-mastery-row');
          const portrait=elem('canvas','mg-mastery-portrait');portrait.width=80;portrait.height=80;
          this.drawPortrait(portrait,beast.id);
          node.append(portrait,elem('strong','',beast.name),elem('span','mg-mastery-score',record.xp+' XP'),elem('small','',record.wins+' wins · '+record.matches+' matches'));
          mastery.append(node);
        }
        this.storeContent.append(mastery);
      }
    }
  }

  private updateMastery():void {
    const mastery=this.account?.mastery?.[this.selected.id];
    this.detailMastery.hidden=!this.account?.mastery||!this.isUnlocked(this.selected.id);
    this.detailMastery.textContent='Mastery · '+(mastery?.xp??0)+' XP · '+(mastery?.wins??0)+' wins';
  }

  private select(beast: RosterCard): void {
    this.selected = beast;
    this.updateSelectedLock();
    for (const [id, card] of this.cards) card.setAttribute('aria-pressed', String(id === beast.id));
    const profile = PROFILES[beast.id];
    this.root.style.setProperty('--selected-color', beast.color);
    this.detailName.textContent = beast.name;
    this.detailRole.textContent = profile?.role ?? 'Fighter';
    this.detailSummary.textContent = profile?.summary ?? '';
    this.updateMastery();
    const evolution=Menagerie.signatureEvolution(beast.id as Menagerie.BeastId);
    this.detailEvolution.textContent='LV3 · −12% skill cooldown  /  LV5 · '+evolution;
    this.detailHp.textContent = String(beast.hp);
    this.detailHpFill.style.width = Math.min(100, beast.hp / 140 * 100) + '%';
    const speed = beast.speed < 3 ? beast.speed * 100 : beast.speed;
    this.detailSpeed.textContent = String(Math.round(speed));
    this.detailSpeedFill.style.width = Math.min(100, speed / 125 * 100) + '%';
    this.drawPortrait(this.detailPortrait, beast.id);
    this.detailMoves.replaceChildren();
    for (const [action, name] of [['attack', beast.basic], ['signature', beast.signature], ['defence', beast.defence]] as const) {
      const move = elem('div', 'mg-move');
      move.append(elem('span', 'mg-move-type', ART[action][0]), elem('strong', '', name));
      const description = MOVE_EFFECTS[beast.id]?.[action];
      if (description) move.append(elem('span', 'mg-move-effect', description));
      this.detailMoves.append(move);
    }
  }

  private selectArena(arenaId: ArenaId): void {
    this.selectedArena = arenaId;
    const arena = ARENAS[arenaId];
    for (const [id, choice] of this.arenaCards) choice.setAttribute('aria-pressed', String(id === arenaId));
    this.arenaHeading.textContent = arena.name;
    this.mapLabel.textContent = arena.mapLabel;
    this.canvas.setAttribute('aria-label', arena.name + ' battlefield');
    if (this.drawnEntryArena !== arenaId) {
      this.drawnEntryArena = arenaId;
      this.selectedEntry = 0;
      this.renderEntryMap(arenaId);
    }
  }

  private openEntryMap():void {
    if(this.onlineWaiting)return;
    this.entryBeforeModal=this.selectedEntry;
    this.entryModal.hidden=false;
    this.entryOpener.setAttribute('aria-expanded','true');
    this.entryCards.get(this.selectedEntry)?.focus({preventScroll:true});
  }

  private closeEntryMap(restoreFocus=true,cancel=false):void {
    if(this.entryModal.hidden)return;
    if(cancel)this.selectEntry(this.entryBeforeModal);
    this.entryModal.hidden=true;
    this.entryOpener.setAttribute('aria-expanded','false');
    if(restoreFocus)this.entryOpener.focus({preventScroll:true});
  }

  private renderEntryMap(arenaId: ArenaId): void {
    const arena=ARENA_MAPS[arenaId];
    this.entryCards.clear();
    this.entryMap.replaceChildren();
    this.entryMap.dataset.arena=arenaId;
    this.entryThumbnail.dataset.arena=arenaId;
    this.entryModalTitle.textContent=arena.name;
    // These percentages use the full world image dimensions; no flex grouping or
    // artificial grids can move a pin away from its authoritative spawn.
    const coordinate=(node:HTMLElement,x:number,y:number)=>{
      node.style.left=x/arena.width*100+'%';
      node.style.top=y/arena.height*100+'%';
    };
    for(const room of arena.rooms){
      const label=elem('span','mg-entry-zone-label',room.name);
      label.setAttribute('aria-hidden','true');
      if(room.id==='ring'){
        label.classList.add('mg-entry-zone-hot');
        label.append(elem('small','','◆ HOT ZONE'));
      }
      coordinate(label,room.x+room.w*.5,room.y+32);
      this.entryMap.append(label);
    }
    const compass=elem('div','mg-entry-compass','N');
    compass.append(elem('span','','▲'));
    compass.setAttribute('aria-hidden','true');
    this.entryMap.append(compass);
    for(const [index,point] of arena.spawnPoints.entries()){
      const room=arena.rooms.find(r=>point.x>=r.x&&point.x<=r.x+r.w&&point.y>=r.y&&point.y<=r.y+r.h);
      const name=room?.name??'Passage';
      const hot=room?.id==='ring';
      const dot=button('mg-entry-dot'+(hot?' mg-entry-pin-hot':''),String(index+1));
      dot.dataset.entry=String(index);
      dot.dataset.location=name;
      dot.dataset.hot=String(Boolean(hot));
      dot.title=name+' · Entry '+(index+1)+(hot?' · Hot drop':'');
      dot.setAttribute('aria-label',dot.title);
      dot.setAttribute('aria-pressed','false');
      dot.disabled=this.onlineWaiting;
      coordinate(dot,point.x,point.y);
      dot.addEventListener('click',()=>this.selectEntry(index));
      this.entryCards.set(index,dot);
      this.entryMap.append(dot);
    }
    this.selectEntry(Math.min(this.selectedEntry,arena.spawnPoints.length-1));
  }

  private selectEntry(index:number):void {
    const dot=this.entryCards.get(index);
    if(!dot)return;
    this.selectedEntry=index;
    for(const [id,pin] of this.entryCards)pin.setAttribute('aria-pressed',String(id===index));
    const location=dot.dataset.location??'Entry';
    const hot=dot.dataset.hot==='true';
    this.entrySummary.textContent=(index+1)+' · '+location;
    this.entrySelectedNumber.textContent='ENTRY '+(index+1);
    this.entrySelectedLocation.textContent=location;
    this.entrySelectedRisk.textContent=hot?'◆ Hot drop · High competition':'● Standard drop · Find cover';
    this.entrySelectedRisk.classList.toggle('mg-entry-risk-hot',hot);
    this.entryConfirm.textContent='Use entry '+(index+1)+' ›';
    const point=ARENA_MAPS[this.selectedArena].spawnPoints[index];
    if(point){
      this.entryThumbnail.style.setProperty('--pin-x',point.x/ARENA_MAPS[this.selectedArena].width*100+'%');
      this.entryThumbnail.style.setProperty('--pin-y',point.y/ARENA_MAPS[this.selectedArena].height*100+'%');
    }
  }

  showRoster(): void {
    this.closeEntryMap(false);
    this.storePanel.hidden=true;
    this.mode = 'roster';
    this.clearInputs();
    this.rosterScreen.hidden = false;
    this.matchScreen.hidden = true;
    this.resultScreen.hidden = true;
    this.syncOrientation();
  }

  showMatch(arenaId: ArenaId = this.selectedArena, entryIndex?: number): void {
    this.selectArena(arenaId);
    if (entryIndex !== undefined) this.selectEntry(entryIndex);
    this.closeEntryMap(false);
    this.mode = 'match';
    this.clearInputs();
    this.active = true;
    this.lastKos = 0;
    this.feedKey = '';
    this.lastCombatEvent = -1;
    this.combatEventUntil = 0;
    this.combatEventText = '';
    this.combatEventDanger = false;
    this.tacticalStatus.hidden = true;
    this.comboMeter.hidden=true;
    this.combatHint.hidden = false;
    this.combatHint.textContent = 'Tap ATK to time strikes · hold to repeat';
    this.hudScore.hidden = true;
    this.matchLevelPanel.hidden=true;
    this.skillTierBadge.hidden=true;
    this.lastSkillTier=1;
    this.skillTierNoticeUntil=0;
    this.skillTierNotice='';
    this.talentPanel.hidden=true;
    this.lastTalentPoints=-1;
    this.talentPendingUntil=0;
    this.mutationPanel.hidden = true;
    this.cachePanel.hidden = true;
    this.concealmentBadge.hidden = true;
    this.lootHint.hidden = true;
    this.hudFeed.replaceChildren();
    this.hudFeed.hidden = true;
    this.hudReward.textContent = '';
    this.hudReward.hidden = true;
    this.rosterScreen.hidden = true;
    this.matchScreen.hidden = false;
    this.resultScreen.hidden = true;
    this.spectator.hidden = true;
    this.touchControls.classList.remove('mg-eliminated-controls');
    this.hudName.textContent = this.selected.name;
    this.drawPortrait(this.hudPortrait, this.selected.id);
    for (const [action, label] of [['attack', this.selected.basic], ['signature', this.selected.signature], ['defence', this.selected.defence], ['interact', 'Object']] as const) {
      const view = this.actions.get(action);
      if (!view) continue;
      view.name.textContent = action === 'attack' ? 'ATK'
        : action === 'signature' ? shortSignatures[this.selected.id] ?? 'SKILL'
        : action === 'defence' ? shortDefences[this.selected.id] ?? 'GUARD'
        : 'OBJECT';
      view.button.setAttribute('aria-label', label + ' (' + ART[action][1] + ')');
      view.button.title = label + ' (' + ART[action][1] + ')';
      paintActionIcon(view.icon, action, this.selected.id);
      view.button.disabled = false;
      view.cooldown.textContent = '';
      view.maxCooldown = 0;
      view.button.classList.remove('mg-on-cooldown', 'mg-perfect-window', 'mg-exposed-action');
      view.button.style.setProperty('--cooldown-turn', '0deg');
    }
    this.syncOrientation();
  }

  update(hud: MatchHUD): void {
    const hp = Math.max(0, Math.ceil(hud.hp));
    const active = hp > 0;
    if (!active && this.active) this.clearInputs();
    this.active = active;
    this.hudHp.textContent = hp + ' / ' + hud.maxHp;
    this.hudHealth.setAttribute('aria-valuemax', String(hud.maxHp));
    this.hudHealth.setAttribute('aria-valuenow', String(hp));
    const fraction = Math.max(0, Math.min(1, hud.hp / Math.max(1, hud.maxHp)));
    this.hudHpFill.style.width = fraction * 100 + '%';
    this.hudHpFill.classList.toggle('mg-health-low', fraction < 0.33);
    this.hudAlive.textContent = hud.alive + ' ALIVE';
    this.hudTimer.textContent = formatTime(hud.time);
    this.hudRoom.textContent = hud.room ?? '';
    this.updateCombatFeedback(hud);
    this.updateProgression(hud);
    this.updateTalents(hud);
    this.updateCombo(hud);
    this.updateCache(hud);
    this.updateTactics(hud);
    const phaseText = phaseMessages[hud.phase] ?? phaseMessages[0];
    this.hudPhase.textContent = hud.phaseRemaining !== undefined && hud.phaseRemaining > 0 && (hud.phase === 1 || hud.phase === 3 || hud.phase === 5)
      ? phaseText + ' ' + Math.ceil(hud.phaseRemaining) + 's'
      : phaseText;
    this.hudPhase.classList.toggle('mg-danger-phase', hud.phase === 1 || hud.phase === 3 || hud.phase >= 5);
    if (hud.time < OPENING_GRACE) {
      this.hudPhase.textContent = 'Get ready · ' + Math.ceil(OPENING_GRACE - hud.time) + 's';
    }
    this.hudPhase.hidden = hud.phase === 0 && hud.time >= OPENING_GRACE;
    if (hud.zoneState && hud.time >= OPENING_GRACE) {
      const remaining = hud.phaseRemaining === undefined ? '' : ' · ' + formatTime(Math.ceil(Math.max(0, hud.phaseRemaining)));
      this.hudPhase.textContent = (hud.zoneState === 'waiting' ? 'Next shrink' : hud.zoneState === 'shrinking' ? 'Zone shrinking!' : 'Final circle!') + remaining;
      this.hudPhase.classList.toggle('mg-danger-phase', hud.zoneState !== 'waiting');
      this.hudPhase.hidden = false;
    }
    const names: Record<string, string> = {pot: 'clay pot', cask: 'powder cask', weight: 'ticket weight', valve: 'steam valve', gong: 'gong'};
    const held = hud.holding ? names[hud.holding] ?? hud.holding : undefined;
    const nearby = hud.nearby ? names[hud.nearby] ?? hud.nearby : undefined;
    const activate = hud.nearby === 'valve' || hud.nearby === 'gong';
    this.hudHolding.textContent = held ? 'Holding ' + held : nearby ? (activate ? 'Activate ' : 'Pick up ') + nearby : '';
    this.hudHolding.hidden = !held && !nearby;
    const objectAction = this.actions.get('interact');
    if (objectAction) {
      const label = held ? 'Throw ' + held : nearby ? (activate ? 'Activate ' : 'Pick up ') + nearby : 'Interact with object';
      objectAction.name.textContent = held ? 'THROW' : nearby ? (activate ? 'USE' : 'PICK UP') : 'OBJECT';
      objectAction.button.setAttribute('aria-label', label + ' (E)');
      objectAction.button.title = label + ' (E)';
      objectAction.button.classList.toggle('mg-object-ready', Boolean(held || nearby));
    }
    this.spectator.hidden = active;
    this.touchControls.classList.toggle('mg-eliminated-controls', !active);

    const cooldowns = { attack: hud.attackCd, signature: hud.signatureCd, defence: hud.defenceCd, interact: 0 };
    for (const [action, view] of this.actions) {
      const cooldown = Math.max(0, cooldowns[action]);
      view.button.disabled = !active || this.portraitBlocked;
      view.cooldown.textContent = cooldown > 0 ? cooldown.toFixed(cooldown < 1 ? 1 : 0) + 's' : '';
      view.maxCooldown = cooldown > 0 ? Math.max(cooldown, view.maxCooldown) : 0;
      const turn = view.maxCooldown > 0 ? cooldown / view.maxCooldown * 360 : 0;
      view.button.style.setProperty('--cooldown-turn', turn + 'deg');
      view.button.classList.toggle('mg-on-cooldown', cooldown > 0);
    }
  }

  setSpectating(spectating: boolean, placement?: number): void {
    this.spectator.hidden = !spectating || this.mode !== 'match';
    if (spectating) this.spectatorHeading.textContent = placement ? 'Placed #' + placement : 'Knocked out';
  }

  showResult(result: MatchResultView): void {
    this.mode = 'result';
    this.clearInputs();
    this.resultScreen.classList.toggle('mg-winner', result.won);
    this.resultHeading.textContent = result.draw ? 'A standstill!' : result.won ? 'Last beast standing!' : 'Placed #' + result.placement;
    const winner = result.winner ? ' • ' + result.winner + ' wins' : '';
    this.resultSummary.textContent = 'Survived ' + formatTime(result.survived) + (result.draw ? ' • Both finalists fell' : result.won ? '' : winner);
    this.resultStats.replaceChildren();
    for (const [label, score] of [['Knockouts', result.kos], ['Damage', result.damageDealt], ['Best combo',result.comboBest], ['Coins earned', result.coinsEarned], ['Account XP', result.accountXpEarned]] as const) {
      if (score === undefined) continue;
      const stat = elem('div', 'mg-result-stat');
      stat.append(elem('strong', '', String(Math.round(Math.max(0, score)))), elem('span', '', label));
      this.resultStats.append(stat);
    }
    this.resultStats.hidden = !this.resultStats.hasChildNodes();
    this.drawPortrait(this.resultPortrait, this.selected.id);
    this.resultScreen.hidden = false;
    this.syncOrientation();
  }

  setOnlineWaiting(waiting: boolean): void {
    this.onlineWaiting = waiting;
    for (const card of this.cards.values()) card.disabled = waiting;
    for (const btn of this.filterButtons.values()) btn.disabled=waiting;
    for (const card of this.arenaCards.values()) card.disabled = waiting;
    for (const dot of this.entryCards.values()) dot.disabled = waiting;
    this.updateSelectedLock();
    if (this.codeField) this.codeField.disabled = waiting;
    if (this.cancelButton) this.cancelButton.hidden = !waiting;
    this.startButton.textContent = waiting ? 'Play solo instead  ›' : 'Enter the arena  ›';
    this.accountButton.disabled=waiting;
    this.entryOpener.disabled=waiting;
    if(waiting)this.closeEntryMap(false);
  }

  showOnlineStatus(message: string): void {
    if (!this.onlineStatus) return;
    this.onlineStatus.textContent = message;
    this.onlineStatus.hidden = !message;
  }

  private syncOrientation = (): void => {
    this.portraitBlocked = this.orientation.matches;
    this.startButton.disabled = this.portraitBlocked;
    this.updateSelectedLock();
    this.rotateNote.hidden = !this.portraitBlocked;
    this.rotateScreen.hidden = !this.portraitBlocked || this.mode !== 'match';
    if (this.portraitBlocked) this.clearInputs();
    for (const view of this.actions.values()) view.button.disabled = this.portraitBlocked || !this.active;
  };

  private bindJoystick(): void {
    const update = (event: PointerEvent): void => {
      if (this.movePointer !== event.pointerId) return;
      const rect = this.joystick.getBoundingClientRect();
      const radius = Math.max(1, rect.width * 0.32);
      let x = (event.clientX - rect.left - rect.width / 2) / radius;
      let y = (event.clientY - rect.top - rect.height / 2) / radius;
      const magnitude = Math.max(1, Math.hypot(x, y));
      x /= magnitude;
      y /= magnitude;
      this.joystickKnob.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
      this.callbacks.move(x, y);
    };
    this.joystick.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.movePointer !== null || !this.canAct()) return;
      event.preventDefault();
      this.movePointer = event.pointerId;
      try { this.joystick.setPointerCapture(event.pointerId); } catch { /* Synthetic pointer events have no active capture. */ }
      update(event);
    });
    this.joystick.addEventListener('pointermove', update);
    const release = (event: PointerEvent) => {
      if (this.movePointer === event.pointerId) this.clearMovement();
    };
    this.joystick.addEventListener('pointerup', release);
    this.joystick.addEventListener('pointercancel', release);
    this.joystick.addEventListener('lostpointercapture', release);
  }

  private canAct(): boolean {
    return this.mode === 'match' && !this.portraitBlocked && this.active;
  }

  private clearAttack(): void {
    const pointer = this.attackPointer;
    this.attackPointer = null;
    const attack = this.actions.get('attack')?.button;
    attack?.classList.remove('mg-action-held');
    if (pointer !== null && attack?.hasPointerCapture(pointer)) attack.releasePointerCapture(pointer);
    if (pointer !== null) this.callbacks.holdAttack?.(false);
  }

  private clearInputs(): void {
    this.clearMovement();
    this.clearAttack();
  }

  private updateTalents(hud:MatchHUD):void {
    this.matchLevelPanel.hidden=hud.level===undefined||hud.hp<=0;
    if(hud.level!==undefined){
      this.matchLevelLabel.textContent='LV '+hud.level;
      const levels = Menagerie.XP_THRESHOLDS;
      const floor=levels[Math.max(0,hud.level-1)]??0;
      const ceiling=hud.xpNext??levels[hud.level]??floor;
      this.matchXpFill.style.width=(hud.level>=levels.length?100:Math.min(100,Math.max(0,100*((hud.xp??0)-floor)/Math.max(1,ceiling-floor))))+'%';
      this.matchLevelPanel.title=hud.level>=levels.length?'Maximum level':(hud.xp??0)+' / '+ceiling+' XP';
    }
    const tier=hud.skillTier??Menagerie.signatureTier(hud.level??1);
    const evolution=hud.skillEvolution??Menagerie.signatureEvolution(this.selected.id as Menagerie.BeastId);
    if(tier>this.lastSkillTier){
      this.skillTierNotice=tier>=3?'SKILL III · '+evolution:'SKILL II · Faster cooldown';
      this.skillTierNoticeUntil=hud.time+3;
    }
    this.lastSkillTier=tier;
    this.skillTierBadge.hidden=hud.level===undefined||hud.hp<=0;
    this.skillTierBadge.textContent=['','I','II','III'][tier]??String(tier);
    const signature=this.actions.get('signature')?.button;
    signature?.classList.toggle('mg-skill-evolved',tier>=2);
    signature?.classList.toggle('mg-skill-max',tier>=3);
    if(signature){
      const detail=tier>=3?evolution:tier>=2?'12% shorter cooldown':'Evolves at level 3';
      signature.title=this.selected.signature+' · Tier '+tier+' · '+detail;
      signature.setAttribute('aria-label',signature.title);
    }
    this.skillTierBadge.title=tier>=3?evolution:tier>=2?'12% shorter cooldown':'Evolves at level 3';
    const points=hud.talentPoints??0;
    const ranks=hud.talents;
    this.matchTalentSummary.hidden=!ranks||(!ranks.power&&!ranks.guard&&!ranks.agility);
    if(ranks) this.matchTalentSummary.textContent='✦'+ranks.power+' ⬢'+ranks.guard+' ϟ'+ranks.agility;
    this.talentPanel.hidden=!points||hud.hp<=0||!this.callbacks.investTalent;
    if(points!==this.lastTalentPoints){this.talentPendingUntil=0;this.lastTalentPoints=points;}
    this.talentHeading.textContent=points+' talent '+(points===1?'point':'points')+' · choose';
    for(const [kind,view] of this.talentButtons){
      const level=hud.talents?.[kind]??0;
      view.level.textContent=String(level);
      view.button.disabled=level>=3||!points||this.portraitBlocked||hud.hp<=0||performance.now()<this.talentPendingUntil;
    }
  }

  private updateProgression(hud: MatchHUD): void {
    this.mutationPanel.hidden = !hud.mutations;
    let total = 0;
    if (hud.mutations) {
      total = Math.max(0, hud.mutations.attack) + Math.max(0, hud.mutations.armor) + Math.max(0, hud.mutations.speed);
      this.mutationTotal.textContent = Math.min(total, 5) + '/5';
      this.mutationTotal.classList.toggle('mg-mutation-capped', total >= 5);
      this.mutationTotal.title = total >= 5 ? 'Mutation slots full' : 'Total mutation slots';
      for (const key of ['attack', 'armor', 'speed'] as const) {
        const level = Math.max(0, Math.min(3, hud.mutations[key]));
        const text = level + '/3';
        if (this.mutationLevels[key].textContent !== text) {
          this.mutationLevels[key].textContent = text;
          this.mutationLevels[key].parentElement?.classList.toggle('mg-mutation-active', level > 0);
        }
      }
    }
    this.concealmentBadge.hidden = !hud.concealed || hud.hp <= 0;
    const lootNames = {
      health: 'Health fruit · Heal',
      fang: 'Fang · Attack mutation',
      hide: 'Hide · Armour mutation',
      haste: 'Haste · Speed mutation',
    };
    this.lootHint.hidden = !hud.nearbyLoot || hud.hp <= 0;
    if (hud.nearbyLoot) {
      const stat = hud.nearbyLoot === 'fang' ? 'attack' : hud.nearbyLoot === 'hide' ? 'armor' : hud.nearbyLoot === 'haste' ? 'speed' : undefined;
      this.lootHint.textContent = stat && total >= 5 ? 'Mutation slots full · 5/5'
        : stat && (hud.mutations?.[stat] ?? 0) >= 3 ? 'Mutation maxed · choose another'
        : hud.nearbyLoot === 'health' && hud.hp >= hud.maxHp ? 'Health full'
        : 'Move over ' + lootNames[hud.nearbyLoot];
    }
  }

  private updateCache(hud: MatchHUD): void {
    const cache = hud.cache;
    this.cachePanel.hidden = !cache || hud.hp <= 0 || cache.state === 'expired' || (cache.state === 'claimed' && !cache.local);
    if (!cache || this.cachePanel.hidden) return;
    const announced = cache.state === 'announced';
    const open = cache.state === 'open';
    const claimed = cache.state === 'claimed';
    const localCapture = open && (cache.local || cache.progress > 0);
    const contested = localCapture && cache.contested;
    this.cachePanel.classList.toggle('mg-cache-contested', contested);
    this.cachePanel.classList.toggle('mg-cache-claimed', claimed);
    const seconds = Math.max(0, Math.ceil(cache.seconds));
    const heading = claimed ? '◆ CACHE CLAIMED' : announced ? '◆ WILD CACHE · ' + seconds + 's' : '◆ WILD CACHE OPEN · ' + seconds + 's';
    const detail = claimed ? ((cache.restoredHp??0)>0?'+'+Math.ceil(cache.restoredHp??0)+' HP · ':'')+'Skills refreshed'
      : announced ? cache.room + ' · marked on map'
      : contested ? 'CONTESTED · Clear the circle'
      : localCapture ? 'Hold ground to claim'
      : cache.room + ' · stand alone in circle';
    if (heading !== this.cacheHeading.textContent) this.cacheHeading.textContent = heading;
    if (detail !== this.cacheDetail.textContent) this.cacheDetail.textContent = detail;
    this.cacheProgressTrack.hidden = !localCapture;
    this.cacheProgress.style.width = Math.max(0, Math.min(1, cache.progress)) * 100 + '%';
  }

  private updateCombo(hud:MatchHUD):void {
    const hits=Math.max(0,Math.min(Menagerie.COMBO_FINISHER,hud.comboHits??0));
    const time=Math.max(0,hud.comboTime??0);
    this.comboMeter.hidden=hits===0||time===0||hud.hp<=0;
    if(this.comboMeter.hidden)return;
    const complete=hits===Menagerie.COMBO_FINISHER;
    const text=complete?'3/3 · SKILL REFRESHED':hits+'/3 COMBO';
    if(this.comboText.textContent!==text)this.comboText.textContent=text;
    this.comboMeter.classList.toggle('mg-combo-complete',complete);
    for(let i=0;i<this.comboPips.length;i++)this.comboPips[i].classList.toggle('mg-combo-pip-lit',i<hits);
    this.comboTimeFill.style.width=Math.min(100,time/Menagerie.COMBO_WINDOW*100)+'%';
  }

  private updateTactics(hud: MatchHUD): void {
    const exposed = (hud.exposed ?? 0) > 0;
    const perfect = (hud.perfectGuard ?? 0) > 0;
    const alive = hud.hp > 0;
    this.hudHealth.classList.toggle('mg-exposed-health', exposed && alive);
    this.actions.get('defence')?.button.classList.toggle('mg-perfect-window', perfect && alive);
    this.actions.get('attack')?.button.classList.toggle('mg-exposed-action', exposed && alive);
    if (hud.combatEvent?.local && hud.combatEvent.id !== this.lastCombatEvent) {
      this.lastCombatEvent = hud.combatEvent.id;
      this.combatEventUntil = hud.time + 1.7;
      const actor = hud.combatEvent.actor;
      this.combatEventText = hud.combatEvent.kind === 'whiff' ? 'MISS · Recover'
        : hud.combatEvent.kind === 'parry' ? actor === false ? 'PARRIED · Retreat' : 'PERFECT GUARD · Strike back!'
        : actor === false ? 'COUNTERED' : 'COUNTER HIT';
      this.combatEventDanger = actor === false || hud.combatEvent.kind === 'whiff';
    }
    const eventActive = hud.time < this.combatEventUntil;
    const skillEvolved=hud.time<this.skillTierNoticeUntil;
    const text = eventActive ? this.combatEventText
      : exposed ? 'EXPOSED · move away'
      : perfect ? 'PERFECT WINDOW' : skillEvolved ? this.skillTierNotice : '';
    this.tacticalStatus.hidden = !alive || !text;
    const danger = eventActive ? this.combatEventDanger : exposed;
    this.tacticalStatus.classList.toggle('mg-tactical-danger', danger);
    this.tacticalStatus.classList.toggle('mg-tactical-perfect', !danger && (perfect || eventActive || skillEvolved));
    if (text !== this.tacticalStatus.textContent) this.tacticalStatus.textContent = text;
    const hint = hud.time < 5 ? 'Tap ATK to time strikes · hold to repeat'
      : hud.time < 10 ? 'Guard just before impact · counter quickly'
      : hud.time < 15 ? TACTICS[this.selected.id] ?? 'Steer while dodging'
      : hud.time < 20 ? 'Walk over loot to heal or mutate' : '';
    this.combatHint.hidden = !alive || !hint || Boolean(text) || Boolean(hud.nearbyLoot || hud.nearby || hud.holding) || !this.comboMeter.hidden;
    if (hint !== this.combatHint.textContent) this.combatHint.textContent = hint;
  }

  private updateCombatFeedback(hud: MatchHUD): void {
    if (hud.kos !== undefined) {
      const kos = Math.max(0, Math.round(hud.kos));
      this.hudScore.hidden = false;
      this.hudScore.textContent = kos + (kos === 1 ? ' KO' : ' KOs');
      if (kos > this.lastKos) {
        this.hudScore.classList.remove('mg-score-pulse');
        void this.hudScore.offsetWidth;
        this.hudScore.classList.add('mg-score-pulse');
      }
      this.lastKos = kos;
    }
    const feed = hud.feed?.filter(event => hud.time - event.at < 6).slice(-2).reverse() ?? [];
    const key = feed.map(event => event.id).join(',');
    if (key !== this.feedKey) {
      this.feedKey = key;
      this.hudFeed.replaceChildren(...feed.map(event => {
        const row = elem('div', 'mg-feed-row');
        if (event.attacker) {
          row.append(elem('strong', '', event.attacker), elem('span', 'mg-feed-ko', ' KO '), elem('span', '', event.victim));
        } else {
          row.append(elem('span', '', event.victim), elem('span', 'mg-feed-ko', ' eliminated'));
        }
        return row;
      }));
      this.hudFeed.hidden = feed.length === 0;
    }
    const reward = hud.reward ?? '';
    if (this.hudReward.textContent !== reward) {
      this.hudReward.textContent = reward;
      this.hudReward.hidden = !reward;
      if (reward) {
        this.hudReward.classList.remove('mg-reward-pop');
        void this.hudReward.offsetWidth;
        this.hudReward.classList.add('mg-reward-pop');
      }
    }
  }

  private clearMovement(): void {
    const pointer = this.movePointer;
    this.movePointer = null;
    if (pointer !== null && this.joystick.hasPointerCapture(pointer)) this.joystick.releasePointerCapture(pointer);
    this.joystickKnob.style.transform = '';
    this.callbacks.move(0, 0);
  }
}
