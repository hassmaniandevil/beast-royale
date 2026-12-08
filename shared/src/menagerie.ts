/** Local Menagerie match simulation. All distances are world pixels and times are seconds. */
import { updateCaches, type WildCache } from "./menagerie-events.js";
export type BeastId = 'rock_tortoise' | 'honk_goose' | 'stretchy_ferret' | 'boom_frog'
  | 'punch_crab' | 'lantern_moth' | 'bramble_boar' | 'ink_otter'
  | 'frost_wyrm' | 'thunder_ram' | 'sand_scorpion' | 'jade_serpent' | 'crystal_drake' | 'ash_phoenix' | 'lunar_wolf' | 'mire_golem';
export interface Beast {
  id: BeastId;
  name: string;
  color: string;
  hp: number;
  speed: number;
  basic: string;
  signature: string;
  defence: string;
  radius: number;
  signatureCooldown: number;
  defenceCooldown: number;
}
export const CONTESTANT_COUNT = 12;
export const OPENING_GRACE = 5;
export const WARNING_SECONDS = 15;
export const PHASE_TIMES = [30, 55, 70, 95, 110, 135, 150, 175] as const;
export const BATTLE_DURATION = 180;
const MAX_MUTATION = 3;
export const TOTAL_MUTATION_CAP = 5;
export const COMBO_WINDOW = 2.4;
export const COMBO_FINISHER = 3;
export const XP_THRESHOLDS = [0,24,55,90,130] as const;
export type Talent = 'power'|'guard'|'agility';
export type Talents = Record<Talent,number>;

export const BEASTS: Beast[] = [
  { id: 'rock_tortoise', name: 'Ironback', color: '#c4ad6a', hp: 140, speed: 75, basic: 'Stonebreaker', signature: 'Seismic Roll', defence: 'Titan Brace', radius: 22, signatureCooldown: 6.5, defenceCooldown: 4.5 },
  { id: 'honk_goose', name: 'Stormtalon', color: '#93d6ee', hp: 95, speed: 115, basic: 'Razor Beak', signature: 'Tempest Roar', defence: 'Gale Dash', radius: 17, signatureCooldown: 5, defenceCooldown: 3.5 },
  { id: 'stretchy_ferret', name: 'Riftstalker', color: '#b999ff', hp: 80, speed: 125, basic: 'Rift Rake', signature: 'Void Lunge', defence: 'Phase Step', radius: 16, signatureCooldown: 4.5, defenceCooldown: 3 },
  { id: 'boom_frog', name: 'Embermaw', color: '#f28452', hp: 110, speed: 90, basic: 'Cinder Snap', signature: 'Magma Burst', defence: 'Basalt Shell', radius: 21, signatureCooldown: 6.5, defenceCooldown: 4 },
  { id: 'punch_crab', name: 'Ruinclaw', color: '#e97664', hp: 125, speed: 90, basic: 'Iron Jab', signature: 'Crush Clamp', defence: 'Carapace Guard', radius: 23, signatureCooldown: 6.5, defenceCooldown: 4.5 },
  { id: 'lantern_moth', name: 'Moonwing', color: '#c8a7f4', hp: 85, speed: 105, basic: 'Lunar Bolt', signature: 'False Moon', defence: 'Moon Veil', radius: 17, signatureCooldown: 5.5, defenceCooldown: 4 },
  { id: 'bramble_boar', name: 'Bramblehorn', color: '#9ebd73', hp: 130, speed: 95, basic: 'Thorn Bash', signature: 'Wild Charge', defence: 'Rooted Guard', radius: 22, signatureCooldown: 6, defenceCooldown: 4.5 },
  { id: 'ink_otter', name: 'Inkfang', color: '#64c4d0', hp: 100, speed: 110, basic: 'Fin Lash', signature: 'Ink Rift', defence: 'Slipstream', radius: 18, signatureCooldown: 5, defenceCooldown: 3.5 },
  { id:'frost_wyrm', name:'Frostfang',color:'#a5ecff',hp:98,speed:101,basic:'Ice Lance',signature:'Whiteout',defence:'Ice Guard',radius:18,signatureCooldown:6,defenceCooldown:4.3 },
  { id:'thunder_ram',name:'Thunderhorn',color:'#fadd7a',hp:120,speed:100,basic:'Volt Rush',signature:'Chainstorm',defence:'Storm Ward',radius:21,signatureCooldown:6,defenceCooldown:4.2 },
  { id:'sand_scorpion',name:'Dunesting',color:'#daa65f',hp:104,speed:102,basic:'Stinger Thrust',signature:'Venom Pool',defence:'Burrow',radius:19,signatureCooldown:6,defenceCooldown:3.8 },
  { id:'jade_serpent',name:'Jadecoil',color:'#83e6a1',hp:98,speed:109,basic:'Serpent Lash',signature:'Constrict',defence:'Slither',radius:18,signatureCooldown:5.5,defenceCooldown:3.7 },
  { id:'crystal_drake',name:'Prismback',color:'#e1a9ff',hp:126,speed:86,basic:'Crystal Shard',signature:'Prismatic Burst',defence:'Refraction',radius:22,signatureCooldown:6.8,defenceCooldown:4.5 },
  { id:'ash_phoenix',name:'Ashwing',color:'#ff9669',hp:88,speed:113,basic:'Fire Feather',signature:'Phoenix Dive',defence:'Flight',radius:17,signatureCooldown:5.8,defenceCooldown:3.7 },
  { id:'lunar_wolf',name:'Nightfang',color:'#b7c5ed',hp:96,speed:122,basic:'Moon Claw',signature:'Pack Mark',defence:'Lunar Dodge',radius:18,signatureCooldown:5,defenceCooldown:3.4 },
  { id:'mire_golem',name:'Mireborn',color:'#a9bd78',hp:145,speed:77,basic:'Swamp Slam',signature:'Gravity Bog',defence:'Stone Brace',radius:23,signatureCooldown:7,defenceCooldown:4.6 },
];

/** Signatures evolve independently of the selected stat talents. */
export function signatureTier(level:number):1|2|3{return level>=5?3:level>=3?2:1;}
export function signatureCooldownFor(beastId:BeastId,level:number):number{
  return byId(beastId).signatureCooldown*(signatureTier(level)>=2?.88:1);
}
const SIGNATURE_EVOLUTIONS:Record<BeastId,string>={
  rock_tortoise:'Roll farther; larger seismic landing.',
  honk_goose:'Tempest Roar reaches farther.',
  stretchy_ferret:'Void Lunge covers more ground.',
  boom_frog:'Larger magma landing blast.',
  punch_crab:'Crush Clamp reaches and throws farther.',
  lantern_moth:'False Moon decoy lasts longer.',
  bramble_boar:'Wild Charge travels farther.',
  ink_otter:'Longer dash and smoke concealment.',
  frost_wyrm:'Whiteout covers more ground and lasts longer.',
  thunder_ram:'Chainstorm jumps farther, up to four rivals.',
  sand_scorpion:'Venom Pool covers more ground and lasts longer.',
  jade_serpent:'Constrict reaches farther and pulls harder.',
  crystal_drake:'Larger prismatic burst.',
  ash_phoenix:'Dive farther with a wider landing burst.',
  lunar_wolf:'Pack Mark lasts longer and amplifies the next strike.',
  mire_golem:'Gravity Bog covers more ground and lasts longer.',
};
export function signatureEvolution(beastId:BeastId):string{return SIGNATURE_EVOLUTIONS[beastId];}
type Point = {x: number; y: number};
export type ArenaId = 'zoo' | 'prison';
export type RoomId = 'glasshouse' | 'powder' | 'ticket' | 'boiler' | 'ring';
export interface Room {
  id: RoomId; name: string; x: number; y: number; w: number; h: number; color: string;
  outdoor: boolean; closeAt?: number;
}
export type ObstacleKind = 'wall' | 'planter' | 'counter' | 'booth' | 'boiler' | 'pillar' | 'crate' | 'fence' | 'bars' | 'rock';
export interface Obstacle {
  id: string; kind: ObstacleKind; x: number; y: number; w: number; h: number;
  breakable?: boolean; active?: boolean; skin?: string;
}
export interface ArenaProp extends Point {
  kind: PropKind; steamTarget?: Point;
}
export interface ArenaMap {
  id: ArenaId; name: string; width: number; height: number;
  rooms: Room[]; obstacles: Obstacle[]; spawnPoints: Point[]; props: ArenaProp[];
}

const width = 1280;
const height = 920;
const wall = (id: string, x: number, y: number, w: number, h: number, kind: ObstacleKind = 'wall'): Obstacle =>
  ({ id, x, y, w, h, kind });
const cover = (id: string, kind: ObstacleKind, x: number, y: number, w: number, h: number, breakable = false, skin?: string): Obstacle =>
  ({ id, kind, x, y, w, h, breakable, skin });

const zoo: ArenaMap = {
  id: 'zoo', name: 'The Shattered Menagerie', width, height,
  rooms: [
    {id: 'glasshouse', name: 'Canopy Aviary', x: 28, y: 28, w: 544, h: 322, color: '#486a4b', outdoor: true},
    {id: 'powder', name: 'Keeper Hall', x: 708, y: 28, w: 544, h: 322, color: '#694f3d', outdoor: false},
    {id: 'ticket', name: 'Verdant Grove', x: 28, y: 570, w: 544, h: 322, color: '#476147', outdoor: true},
    {id: 'boiler', name: 'Feeding Paddock', x: 708, y: 570, w: 544, h: 322, color: '#66714a', outdoor: true},
    {id: 'ring', name: 'Menagerie Plaza', x: 400, y: 350, w: 480, h: 220, color: '#826235', outdoor: true},
  ],
  obstacles: [
    wall('north-fence',0,0,576,28,'fence'), wall('north-keeper',576,0,704,28),
    wall('south-fence',0,892,width,28,'fence'), wall('west-fence',0,28,28,864,'fence'),
    wall('east-keeper',1252,28,28,322), wall('east-fence',1252,350,28,542,'fence'),
    // The pens have side gates and an open route directly into the plaza.
    wall('aviary-front-a',28,338,126,24,'fence'), wall('aviary-front-b',272,338,128,24,'fence'),
    wall('aviary-front-c',522,338,54,24,'fence'),
    wall('keeper-front-a',704,338,50,24), wall('keeper-front-b',876,338,172,24),
    wall('keeper-front-c',1166,338,86,24),
    wall('grove-front-a',28,558,138,24,'fence'), wall('grove-front-b',280,558,130,24,'fence'),
    wall('grove-front-c',520,558,56,24,'fence'),
    wall('paddock-front-a',704,558,58,24,'fence'), wall('paddock-front-b',882,558,156,24,'fence'),
    wall('paddock-front-c',1158,558,94,24,'fence'),
    wall('plaza-north-screen',576,338,128,24,'fence'), wall('plaza-south-screen',576,558,128,24,'fence'),
    wall('aviary-inner-a',560,28,24,88,'fence'), wall('aviary-inner-b',560,220,24,118,'fence'),
    wall('keeper-inner-a',696,28,24,74), wall('keeper-inner-b',696,230,24,108),
    wall('grove-inner-a',560,582,24,116,'fence'), wall('grove-inner-b',560,818,24,74,'fence'),
    wall('paddock-inner-a',696,582,24,118,'fence'), wall('paddock-inner-b',696,820,24,72,'fence'),
    wall('plaza-west-a',388,362,24,48,'fence'), wall('plaza-west-b',388,510,24,48,'fence'),
    wall('plaza-east-a',868,362,24,48,'fence'), wall('plaza-east-b',868,510,24,48,'fence'),
    cover('aviary-tree','rock',150,88,70,70,false,'decor-tree'),
    cover('aviary-cage','rock',305,120,88,80,false,'decor-cage'),
    cover('aviary-rock','rock',390,230,62,44),
    cover('keeper-desk','counter',808,96,150,48),
    cover('keeper-cage','rock',1068,106,118,70,false,'decor-cage'),
    cover('keeper-bench','booth',975,245,106,37,false,'decor-bench'),
    cover('keeper-crate','crate',912,195,48,48,true),
    cover('grove-tree-a','rock',120,673,70,78,false,'decor-tree'),
    cover('grove-tree-b','rock',320,775,80,68,false,'decor-tree'),
    cover('grove-rock','rock',360,640,66,48),
    cover('grove-bench','booth',225,735,92,32,false,'decor-bench'),
    cover('paddock-trough','planter',885,655,140,48),
    cover('paddock-rock','rock',1128,730,58,58),
    cover('paddock-tree','rock',790,788,66,66,false,'decor-tree'),
    cover('paddock-crate','crate',990,790,52,52,true),
    cover('plaza-rock','rock',486,377,54,44),
    cover('plaza-planter','planter',748,493,58,40),
  ],
  spawnPoints: [
    {x:110,y:190},{x:470,y:154},{x:274,y:255},
    {x:832,y:236},{x:1124,y:200},{x:823,y:657},
    {x:100,y:802},{x:490,y:760},{x:250,y:625},
    {x:1168,y:647},{x:590,y:450},{x:790,y:450},
  ],
  props: [
    {kind:'pot',x:190,y:250},{kind:'cask',x:120,y:285},{kind:'pot',x:484,y:280},
    {kind:'cask',x:1128,y:292},{kind:'weight',x:1040,y:218},{kind:'weight',x:820,y:188},
    {kind:'pot',x:215,y:625},{kind:'cask',x:224,y:822},{kind:'weight',x:475,y:654},
    {kind:'weight',x:1080,y:625},{kind:'pot',x:1160,y:695},
    {kind:'valve',x:1130,y:615,steamTarget:{x:1100,y:670}},
    {kind:'cask',x:582,y:408},{kind:'weight',x:705,y:450},{kind:'gong',x:640,y:516},
  ],
};

const prison: ArenaMap = {
  id: 'prison', name: 'Blackstone Breakout', width, height,
  rooms: [
    {id: 'glasshouse', name: 'North Cellblock', x: 28, y: 28, w: 544, h: 322, color: '#454957', outdoor: false},
    {id: 'powder', name: 'Guard Hall', x: 708, y: 28, w: 544, h: 322, color: '#5e4c45', outdoor: false},
    {id: 'ticket', name: 'Exercise Yard', x: 28, y: 570, w: 544, h: 322, color: '#59605d', outdoor: true},
    {id: 'boiler', name: 'Quarry Yard', x: 708, y: 570, w: 544, h: 322, color: '#6f6557', outdoor: true},
    {id: 'ring', name: 'Central Checkpoint', x: 400, y: 350, w: 480, h: 220, color: '#68616c', outdoor: false},
  ],
  obstacles: [
    wall('north',0,0,width,28), wall('south',0,892,width,28,'fence'),
    wall('west-block',0,28,28,322), wall('west-yard',0,350,28,542,'fence'),
    wall('east-block',1252,28,28,322), wall('east-yard',1252,350,28,542,'fence'),
    // Offset barred gateways offer both long corridors and direct checkpoint routes.
    wall('cell-front-a',28,338,160,24,'bars'), wall('cell-front-b',314,338,110,24),
    wall('cell-front-c',536,338,40,24),
    wall('guard-front-a',704,338,24,24), wall('guard-front-b',850,338,168,24),
    wall('guard-front-c',1138,338,114,24),
    wall('exercise-front-a',28,558,98,24,'fence'), wall('exercise-front-b',252,558,214,24,'fence'),
    wall('quarry-front-a',704,558,56,24,'fence'), wall('quarry-front-b',890,558,130,24,'fence'),
    wall('quarry-front-c',1144,558,108,24,'fence'),
    wall('checkpoint-north',576,338,128,24,'bars'), wall('checkpoint-south',578,558,126,24,'bars'),
    wall('cell-inner-a',560,28,24,104), wall('cell-inner-b',560,244,24,94),
    wall('guard-inner-a',696,28,24,104), wall('guard-inner-b',696,244,24,94),
    wall('exercise-inner-a',560,582,24,92,'fence'), wall('exercise-inner-b',560,808,24,84,'fence'),
    wall('quarry-inner-a',696,582,24,92,'fence'), wall('quarry-inner-b',696,808,24,84,'fence'),
    wall('checkpoint-west-a',388,362,24,38), wall('checkpoint-west-b',388,520,24,38),
    wall('checkpoint-east-a',868,362,24,38), wall('checkpoint-east-b',868,520,24,38),
    wall('cell-north-a',112,84,128,16,'bars'), wall('cell-divider-a',240,84,16,104,'bars'),
    wall('cell-north-b',388,84,116,16,'bars'), wall('cell-divider-b',388,84,16,104,'bars'),
    cover('cell-bunk','booth',270,250,90,34,false,'decor-prison'),
    cover('guard-desk','counter',830,90,155,54),
    cover('guard-cupboard','counter',1088,100,48,115),
    wall('guard-screen',930,225,140,16,'bars'),
    cover('exercise-bench','booth',166,670,136,36,false,'decor-bench'),
    wall('exercise-divider',340,624,130,16,'fence'),
    cover('exercise-rock','rock',365,735,72,60),
    cover('exercise-crate','crate',120,775,49,49,true),
    cover('quarry-bank','rock',815,720,95,68),
    cover('quarry-boulder','rock',985,632,66,72),
    cover('quarry-rubble','rock',1138,786,62,66),
    cover('quarry-crate','crate',1085,737,48,48,true),
    cover('checkpoint-post-a','pillar',500,388,38,48),
    cover('checkpoint-post-b','pillar',748,485,38,48),
  ],
  spawnPoints: [
    {x:138,y:230},{x:450,y:230},{x:290,y:198},
    {x:1184,y:237},{x:830,y:230},{x:840,y:650},
    {x:102,y:710},{x:486,y:790},{x:255,y:620},
    {x:1160,y:635},{x:580,y:460},{x:820,y:445},
  ],
  props: [
    {kind:'weight',x:170,y:280},{kind:'cask',x:215,y:240},{kind:'pot',x:480,y:280},
    {kind:'cask',x:1155,y:290},{kind:'weight',x:1210,y:320},{kind:'pot',x:790,y:175},
    {kind:'weight',x:215,y:610},{kind:'cask',x:240,y:780},{kind:'pot',x:490,y:700},
    {kind:'cask',x:1112,y:664},{kind:'weight',x:1196,y:671},{kind:'valve',x:1158,y:702,steamTarget:{x:1090,y:610}},
    {kind:'cask',x:582,y:410},{kind:'weight',x:705,y:450},{kind:'gong',x:640,y:516},
  ],
};

export const ARENA_MAPS: Record<ArenaId, ArenaMap> = {zoo, prison};
/** Default arena for old match callers. */
export const MAP = ARENA_MAPS.zoo;
export function mapFor(match: Pick<Match, 'arenaId'>): ArenaMap {
  return ARENA_MAPS[match.arenaId] ?? MAP;
}
export interface Input { x: number; y: number; aimX?: number; aimY?: number; attack?: boolean; signature?: boolean; defence?: boolean; interact?: boolean; talent?: Talent }
export type Action = 'idle' | 'attack' | 'signature' | 'defence' | 'throw' | 'hit' | 'ko';
export interface ActionAnimation {
  id: number; action: Action; phase: 'idle' | 'windup' | 'active' | 'recovery';
  progress: number; duration: number; angle: number;
}
type BufferedAction = 'attack' | 'signature' | 'defence' | 'interact';
interface BufferedInput { until: number; aimX?: number; aimY?: number; repeat?:boolean }
interface DashState {
  angle: number; remaining: number; duration: number; speed: number;
  damage: number; smash: boolean; evade: boolean; hitIds: string[];
  finish?: 'roll' | 'lunge' | 'magma' | 'charge' | 'phoenix';
  evolved?:boolean; landed?:boolean;
}
export interface KOEvent {
  id: number; attacker?: string; victim: string; at: number; attackerId?: string; victimId: string;
}
export type PropKind = 'pot' | 'cask' | 'weight' | 'valve' | 'gong';
export type LootKind = 'health' | 'fang' | 'hide' | 'haste';
export interface Loot extends Point {
  id: string; kind: LootKind; active: boolean;
}
export interface Concealment extends Point { id: string; radius: number }
export interface Mutations { attack: number; armor: number; speed: number }
export interface SafeCircle extends Point { radius: number }
export interface Entity extends Point {
  id: string; beastId: BeastId; name: string; hp: number; maxHp: number; radius: number; angle: number; alive: boolean;
  attackCd: number; signatureCd: number; defenceCd: number; guard: number; perfectGuard: number; exposed: number; action: Action; actionTime: number; animation: ActionAnimation; holding?: PropKind;
  vx: number; vy: number; moveVx:number; moveVy:number; stun: number; immunity: number; slow: number;
  pending?: {type: 'attack' | 'signature' | 'throw'; delay: number; angle: number; assistTarget?:string};
  botThink: number; botGoal?: Point; botControlled?: boolean; botTarget?: string; interactHeld: boolean; attackHeld:boolean;signatureHeld:boolean;defenceHeld:boolean;
  carriedId?: string;
  kos: number; damageDealt: number; spawnIndex: number;
  xp:number;level:number;talentPoints:number;talents:Talents;talentHeld?:Talent;
  markTime:number;markedBy?:string;
  comboHits:number;comboTime:number;comboTarget?:string;comboBest:number;comboLastAction?:number;
  mutations: Mutations; concealed: boolean; revealUntil: number;
  lastDamagedBy?: string; lastDamagedAt?: number;
  buffered?: Partial<Record<BufferedAction, BufferedInput>>;
  dashing?: DashState;
}
export interface Prop extends Point {
  id: string; kind: PropKind; radius: number; active: boolean; thrown?: boolean; vx?: number; vy?: number; fuse?: number;
  owner?: string; travel?: number; steamTarget?: Point;
}
export interface FX extends Point {
  id: number; kind: 'swing' | 'burst' | 'projectile' | 'warn' | 'smoke' | 'slick' | 'hit' | 'decoy' | 'guard' | 'KO' | 'heal' | 'loot' | 'parry' | 'counter' | 'whiff' | 'field' | 'chain' | 'levelup' | 'talent' | 'combo' | 'clash';
  radius: number; ttl: number; maxTtl: number; angle?: number; arc?: number; color?: string;
  owner?: string; target?: string; vx?: number; vy?: number; damage?: number; travel?: number;
  fieldType?: 'frost'|'venom'|'mire'; pulseAt?:number; element?:'ice'|'fire'|'crystal'; talent?:Talent; comboCount?:number; actionId?:number;
  trigger?: 'cask' | 'steam'; pickupKind?: Exclude<LootKind, 'health'>;
}
export interface Match {
  arenaId: ArenaId;
  elapsed: number; entities: Entity[]; props: Prop[]; fx: FX[]; obstacles: Obstacle[];
  phase: number; phaseRemaining: number; winner: string | null; finished: boolean; safeRadius: number; safeCenter: Point;
  feed: KOEvent[]; nextEventId: number;
  loot: Loot[]; concealments: Concealment[]; caches: WildCache[];
  nextSafeCenter: Point; nextSafeRadius: number; safePlan: SafeCircle[];
  zoneState: 'waiting' | 'shrinking' | 'final';
}
const byId = (id: BeastId) => BEASTS.find(beast => beast.id === id)!;
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
const angleTo = (a: Point,b: Point) => Math.atan2(b.y-a.y,b.x-a.x);
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max,n));
const angleDiff = (a: number,b: number) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const pointAlong = (p: Point, angle: number, amount: number): Point => ({x:p.x+Math.cos(angle)*amount,y:p.y+Math.sin(angle)*amount});
const aRect = (p: Point,o: Obstacle,r = 0) => {
  const dx = p.x - clamp(p.x,o.x,o.x+o.w);
  const dy = p.y - clamp(p.y,o.y,o.y+o.h);
  return dx*dx+dy*dy <= r*r;
};
function collides(match: Match, p: Point, radius: number, sightOnly = false): boolean {
  return match.obstacles.some(o => o.active !== false &&
    (!sightOnly || o.kind !== 'fence' && o.kind !== 'bars') && aRect(p,o,radius));
}
function rayBlocked(match: Match, a: Point, b: Point, radius = 0, sightOnly = false): boolean {
  const steps = Math.max(1, Math.ceil(distance(a,b)/10));
  for (let i = 1; i <= steps; i++) {
    const p = {x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps};
    if (collides(match,p,radius,sightOnly)) return true;
  }
  return false;
}
function inSmoke(match: Match, p: Point): boolean {
  return match.fx.some(f => f.kind === 'smoke' && distance(f,p)<f.radius);
}
export function visibleFrom(match: Match, viewer: Entity, target: Point): boolean {
  const separation=distance(viewer,target);
  if (separation>480 || rayBlocked(match,viewer,target,0,true)) return false;
  if ('concealed' in target && (target as Entity).concealed && separation>82) {
    const shared=match.concealments.some(zone=>distance(zone,viewer)<zone.radius&&distance(zone,target)<zone.radius);
    if(!shared)return false;
  }
  if (separation<52) return true;
  const steps = Math.max(1,Math.ceil(distance(viewer,target)/25));
  for (let i=0;i<=steps;i++) {
    const p = {x:viewer.x+(target.x-viewer.x)*i/steps,y:viewer.y+(target.y-viewer.y)*i/steps};
    if (inSmoke(match,p)) return false;
  }
  return true;
}
function arenaClear(map:ArenaMap,p:Point,radius:number):boolean{
  return p.x>radius&&p.y>radius&&p.x<map.width-radius&&p.y<map.height-radius&&
    !map.obstacles.some(o=>aRect(p,o,radius));
}
function safeSchedule(map:ArenaMap):SafeCircle[]{
  const origin={x:map.width/2,y:map.height/2};
  // Pick a reachable open location in a different part of the arena each
  // match. A nested interpolation keeps every future safe area inside the one
  // before it, even when the circle shifts a long way across the map.
  const candidates=[origin,...map.spawnPoints].filter(p=>arenaClear(map,p,28)&&
    Array.from({length:12},(_,i)=>pointAlong(p,i*Math.PI/6,48)).filter(q=>arenaClear(map,q,24)).length>=7);
  const anchor=candidates[Math.floor(Math.random()*candidates.length)]??origin;
  const radii=[820,600,410,250,96];
  const drift=[0,.33,.60,.82,1];
  return radii.map((radius,i)=>({x:origin.x+(anchor.x-origin.x)*drift[i],y:origin.y+(anchor.y-origin.y)*drift[i],radius}));
}
function createConcealments(map:ArenaMap):Concealment[]{
  const points=map.id==='zoo'?
    [{x:115,y:260},{x:460,y:210},{x:125,y:645},{x:470,y:824},{x:810,y:752},{x:1080,y:860},{x:740,y:420}]:
    [{x:70,y:210},{x:504,y:250},{x:785,y:195},{x:1195,y:315},{x:245,y:812},{x:1080,y:840},{x:850,y:530}];
  return points.filter(p=>arenaClear(map,p,24)).map((p,i)=>({id:'cover-'+i,...p,radius:64}));
}
function createLoot(map:ArenaMap):Loot[]{
  const occupied:Point[]=[...map.spawnPoints,...map.props];
  const candidates:Point[]=[];
  for(let y=66;y<map.height-55;y+=64)for(let x=66;x<map.width-55;x+=64){
    const p={x,y};
    if(arenaClear(map,p,25)&&occupied.every(o=>distance(o,p)>35))candidates.push(p);
  }
  const loot:Loot[]=[];
  const types:LootKind[]=['fang','hide','haste','health'];
  const weightedKind=(p:Point):LootKind=>{
    const choices:LootKind[]=p.x<map.width/2&&p.y<map.height/2?['health','health','hide','fang','haste']:
      p.x>=map.width/2&&p.y<map.height/2?['fang','fang','haste','haste','health']:
      p.x<map.width/2?['hide','hide','health','haste','fang']:types;
    return choices[Math.floor(Math.random()*choices.length)];
  };
  const place=(p:Point,kind:LootKind)=>{
    loot.push({id:'loot-'+loot.length,kind,...p,active:true});occupied.push(p);
  };
  // Every arrival point has nearby resources. Shared supplies in the middle
  // and remaining rooms create a reason to move beyond the starting pocket.
  for(let i=0;i<map.spawnPoints.length;i++){
    const spawn=map.spawnPoints[i];
    for(let j=0;j<2;j++){
      const options=candidates.filter(p=>occupied.every(o=>distance(o,p)>42))
        .sort((a,b)=>distance(spawn,a)-distance(spawn,b));
      const p=options[0];
      if(p)place(p,weightedKind(p));
    }
  }
  const plaza=map.rooms.find(r=>r.id==='ring')!;
  // The exposed central plaza is the richest contested pocket.
  for(let i=0;i<7;i++){
    const options=candidates.filter(p=>p.x>=plaza.x+20&&p.x<=plaza.x+plaza.w-20&&p.y>=plaza.y+20&&p.y<=plaza.y+plaza.h-20&&
      occupied.every(o=>distance(o,p)>45));
    if(!options.length)break;
    place(options[Math.floor(Math.random()*options.length)],types[i%types.length]);
  }
  for(let i=0;i<24;i++){
    const options=candidates.filter(p=>occupied.every(o=>distance(o,p)>55));
    if(!options.length)break;
    const p=options[Math.floor(Math.random()*options.length)];
    place(p,weightedKind(p));
  }
  return loot;
}
export function createMatch(beastId: string, arenaId: ArenaId = 'zoo', entryIndex: number = 0): Match {
  const map = ARENA_MAPS[arenaId] ?? MAP;
  const selected = BEASTS.find(beast=>beast.id===beastId) ?? BEASTS[0];
  // Sample without replacement from the larger roster; twelve contestants remain.
  const alternatives=BEASTS.filter(beast=>beast!==selected);
  for(let i=alternatives.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[alternatives[i],alternatives[j]]=[alternatives[j],alternatives[i]];}
  const roster = [selected,...alternatives.slice(0,CONTESTANT_COUNT-1)];
  while(roster.length<CONTESTANT_COUNT)roster.push(BEASTS[Math.floor(Math.random()*BEASTS.length)]);
  const first=Number.isInteger(entryIndex)?clamp(entryIndex,0,map.spawnPoints.length-1):0;
  const spawnOrder=[first,...map.spawnPoints.map((_,i)=>i).filter(i=>i!==first)];
  const safePlan=safeSchedule(map);
  const firstCircle=safePlan[0],next=safePlan[1];
  return {
    arenaId: map.id, elapsed:0, phase:0, phaseRemaining:PHASE_TIMES[0], winner:null, finished:false,
    safeRadius:firstCircle.radius, safeCenter:{x:firstCircle.x,y:firstCircle.y},
    nextSafeCenter:{x:next.x,y:next.y},nextSafeRadius:next.radius,safePlan,zoneState:'waiting',
    loot:createLoot(map),concealments:createConcealments(map),caches:[],
    obstacles:map.obstacles.map(o=>({...o,active:true})),fx:[],feed:[],nextEventId:1,
    entities:roster.map((beast,i)=>({
      ...map.spawnPoints[spawnOrder[i]], spawnIndex:spawnOrder[i], id:i===0?'player':`bot-${i}`, beastId:beast.id, name:beast.name, hp:beast.hp,maxHp:beast.hp,
      radius:beast.radius, angle:angleTo(map.spawnPoints[spawnOrder[i]],{x:640,y:460}),alive:true,
      attackCd:0,signatureCd:0,defenceCd:0,guard:0,perfectGuard:0,exposed:0,action:'idle',actionTime:0,
      animation:{id:0,action:'idle',phase:'idle',progress:0,duration:0,angle:angleTo(map.spawnPoints[spawnOrder[i]],{x:640,y:460})},
      vx:0,vy:0,moveVx:0,moveVy:0,stun:0,immunity:0,slow:0,botThink:0,interactHeld:false,attackHeld:false,signatureHeld:false,defenceHeld:false,kos:0,damageDealt:0,
      xp:0,level:1,talentPoints:0,talents:{power:0,guard:0,agility:0},markTime:0,comboHits:0,comboTime:0,comboBest:0,
      mutations:{attack:0,armor:0,speed:0},concealed:false,revealUntil:0,
    })),
    props:map.props.map((prop,i)=>({...prop,steamTarget:prop.steamTarget&&{...prop.steamTarget},id:`prop-${i}`,radius:prop.kind==='cask'?17:13,active:true})),
  };
}
function effect(match: Match, kind: FX['kind'], p: Point, radius: number, ttl: number, extras: Partial<FX> = {}) {
  match.fx.push({id:match.nextEventId++,kind,x:p.x,y:p.y,radius,ttl,maxTtl:ttl,...extras});
}
export function gainXP(match:Match,e:Entity,amount:number){
  if(!e.alive||amount<=0)return;
  e.xp=Math.min(XP_THRESHOLDS[XP_THRESHOLDS.length-1],e.xp+amount);
  while(e.level<XP_THRESHOLDS.length&&e.xp>=XP_THRESHOLDS[e.level]){
    e.level++;e.talentPoints++;
    if(e.level===3)e.signatureCd*=.88;
    effect(match,'levelup',e,44,1.15,{owner:e.id,damage:e.level,color:'#f7d778'});
  }
}
function selectTalent(match:Match,e:Entity,talent:Talent) {
  if(!e.talentPoints||!['power','guard','agility'].includes(talent)||e.talents[talent]>=3)return;
  e.talentPoints--;e.talents[talent]++;
  effect(match,'talent',e,37,.85,{owner:e.id,talent,damage:e.talents[talent],color:'#f6dc98'});
}
function safePoint(match: Match,p: Point): boolean {
  return distance(p,match.safeCenter)<=match.safeRadius;
}
function updatePhase(match: Match) {
  const completed=PHASE_TIMES.filter(t=>match.elapsed>=t).length;
  match.phase=Math.min(PHASE_TIMES.length-1,completed);
  match.zoneState=completed===PHASE_TIMES.length?'final':completed%2===1?'shrinking':'waiting';
  match.phaseRemaining=Math.max(0,(PHASE_TIMES[completed]??BATTLE_DURATION)-match.elapsed);
  const stage=Math.min(4,Math.floor(completed/2));
  const previous=match.safePlan[stage];
  const next=match.safePlan[Math.min(4,stage+1)];
  const progress=match.zoneState==='shrinking'?
    clamp((match.elapsed-PHASE_TIMES[completed-1])/(PHASE_TIMES[completed]-PHASE_TIMES[completed-1]),0,1):0;
  match.safeCenter={x:previous.x+(next.x-previous.x)*progress,y:previous.y+(next.y-previous.y)*progress};
  match.safeRadius=previous.radius+(next.radius-previous.radius)*progress;
  match.nextSafeCenter={x:next.x,y:next.y};match.nextSafeRadius=next.radius;
}
function attackerFor(match: Match, from?: Point): Entity | undefined {
  if (!from) return undefined;
  const id = 'beastId' in from ? (from as Entity).id : 'owner' in from ? (from as Prop | FX).owner : undefined;
  return id ? match.entities.find(e=>e.id===id) : undefined;
}
// Rendering state follows the real committed action; it never gates inputs or damage.
function beginAnimation(e: Entity, action: Action, phase: ActionAnimation['phase'], duration: number, angle=e.angle) {
  e.animation={id:(e.animation?.id??0)+1,action,phase,progress:0,duration,angle};
}
function animationPhase(e: Entity, phase: ActionAnimation['phase'], duration: number) {
  e.animation.phase=phase;e.animation.duration=duration;e.animation.progress=0;
}
function advanceAnimation(e: Entity, dt: number) {
  const a=e.animation;
  if(a.phase==='idle'){a.angle=e.angle;return;}
  if(e.dashing)return; // dash motion owns its active phase progression
  if(a.action==='defence'&&a.phase==='active'&&e.guard<=0&&e.actionTime<=0)a.progress=1;
  a.progress=Math.min(1,a.progress+dt/Math.max(.001,a.duration));
  if(a.progress<1||a.action==='ko'||a.phase==='windup')return;
  if(a.phase==='active'){
    const remainder=Math.max(e.actionTime,a.action==='defence'?e.guard:0,a.action==='signature'?.14:0);
    if(remainder>0){animationPhase(e,'recovery',remainder);return;}
  }
  if(e.actionTime<=0||a.action==='defence') {
    a.action='idle';a.phase='idle';a.progress=0;a.duration=0;a.angle=e.angle;
  }
}
function kill(match: Match,target: Entity, source?: Entity) {
  if (!target.alive) return;
  const lastRival = target.lastDamagedBy && match.elapsed - (target.lastDamagedAt ?? -Infinity) <= 5
    ? match.entities.find(e=>e.id===target.lastDamagedBy) : undefined;
  const attacker = source && source.id!==target.id ? source : lastRival;
  target.hp=0; target.alive=false; target.action='ko'; target.actionTime=1; target.pending=undefined;target.dashing=undefined;target.buffered=undefined;breakCombo(target);clearWarn(match,target);
  beginAnimation(target,'ko','active',.75);
  effect(match,'KO',target,46,1.4,{color:byId(target.beastId).color,owner:attacker?.id,target:target.id});
  const event: KOEvent = {id:match.nextEventId++, at:match.elapsed, victim:target.name, victimId:target.id};
  if(attacker && attacker.id!==target.id){
    event.attacker=attacker.name;event.attackerId=attacker.id;
    attacker.kos++;gainXP(match,attacker,18);
    // A contested prize at the defeated beast, not an instant winner heal.
    const essence=['fang','hide','haste'] as const;
    match.loot.push({id:`ko-${event.id}-health`,kind:'health',x:target.x,y:target.y,active:true},
      {id:`ko-${event.id}-essence`,kind:essence[target.spawnIndex%essence.length],x:target.x,y:target.y,active:true});
  }
  match.feed.push(event);

  if (target.carriedId) {
    const p=match.props.find(prop=>prop.id===target.carriedId);
    if(p){p.active=true;p.x=target.x;p.y=target.y;p.thrown=false;p.fuse=undefined;p.owner=undefined;}
  }
  target.carriedId=undefined;target.holding=undefined;
}
function breakCombo(e:Entity){e.comboHits=0;e.comboTime=0;e.comboTarget=undefined;}
function clearWarn(match:Match,e:Entity){
  for(const f of match.fx)if(f.kind==='warn'&&f.owner===e.id&&!f.trigger)f.ttl=0;
}
/** Two nearly simultaneous, mutually aimed basic strikes deflect each other.
 * This rewards reading range and timing instead of endlessly trading damage. */
function tryClash(match:Match,attacker:Entity,target:Entity){
  const incoming=target.pending;
  if(attacker.animation.action!=='attack'||attacker.dashing||RANGED_BEASTS[attacker.beastId]||!incoming||
    incoming.type!=='attack'||RANGED_BEASTS[target.beastId]||incoming.delay>.075||
    attacker.exposed>0||target.exposed>0)return false;
  const stats=basicStats[target.beastId];
  if(distance(attacker,target)>stats.range+attacker.radius||
    angleDiff(incoming.angle,angleTo(target,attacker))>stats.arc||rayBlocked(match,target,attacker))return false;
  target.pending=undefined;clearWarn(match,target);
  target.actionTime=.17;animationPhase(target,'active',.055);
  const axis=angleTo(attacker,target);
  for(const e of [attacker,target]){
    const sign=e===attacker?-1:1;
    e.vx+=Math.cos(axis)*78*sign;e.vy+=Math.sin(axis)*78*sign;
    e.attackCd=Math.max(.18,e.attackCd-.09);
    e.signatureCd=Math.max(0,e.signatureCd-.22);
  }
  effect(match,'clash',{x:(attacker.x+target.x)/2,y:(attacker.y+target.y)/2},38,.60,
    {owner:attacker.id,target:target.id,color:'#fff0b4',angle:axis});
  return true;
}
function confirmedCombo(match:Match,attacker:Entity,target:Entity,actionId:number):boolean{
  if(!attacker.alive||attacker.comboLastAction===actionId)return false;
  attacker.comboLastAction=actionId;
  const continuing=attacker.comboTime>0&&attacker.comboTarget===target.id&&attacker.comboHits<COMBO_FINISHER;
  attacker.comboHits=continuing?attacker.comboHits+1:1;
  attacker.comboBest=Math.max(attacker.comboBest,attacker.comboHits);
  attacker.comboTime=COMBO_WINDOW;attacker.comboTarget=target.id;
  // Hit-confirmed follow-ups are quicker, but misses cannot accelerate a chain.
  attacker.attackCd=Math.max(.10,attacker.attackCd-.045);
  return attacker.comboHits===COMBO_FINISHER;
}
function hurt(match: Match, target: Entity, amount: number, from?: Point, shove = 0, stun = .12, projectile = false, source?: Entity) {
  if (!target.alive || (from && match.elapsed < OPENING_GRACE)) return;
  const attacker=source??attackerFor(match,from);
  // Bots fight by the same rules against every rival. A small global bot
  // handicap leaves room for deliberate player combos without protecting bots from each other.
  // A tight, single-use perfect guard opens an actual counterattack window.
  // Arena explosions, steam, thrown furniture and the storm are not parryable.
  const directAttack=!!from&&!!attacker&&attacker.id!==target.id&&
    (from===attacker||(!!source&&'beastId' in from)||('kind' in from&&(from as FX).kind==='projectile'));
  const front=!!from&&angleDiff(target.angle,angleTo(target,from))<Math.PI*.6;
  const parryReady=target.perfectGuard>0&&(target.dashing?.evade||
    (target.guard>0&&(target.beastId!=='punch_crab'||front)));
  if(directAttack&&attacker&&parryReady){
    target.perfectGuard=0;
    breakCombo(attacker);attacker.comboLastAction=attacker.animation.id;
    target.signatureCd=Math.max(0,target.signatureCd-.35);
    attacker.exposed=Math.max(attacker.exposed,1.3);
    target.guard=0;
    if(!target.dashing){target.actionTime=Math.min(target.actionTime,.10);animationPhase(target,'recovery',.10);}
    target.defenceCd=Math.max(.2,target.defenceCd-.7);
    effect(match,'parry',target,42,.72,{owner:target.id,target:attacker.id,color:'#e2faff'});
    return false;
  }
  if(from===attacker&&attacker&&tryClash(match,attacker,target))return true;
  let hit=amount*(attacker?.botControlled ? .62 : 1);
  if(attacker&&attacker!==target)hit*=1+attacker.mutations.attack*.12+attacker.talents.power*.07;
  if(from)hit*=1-target.mutations.armor*.09;
  if (from && target.dashing?.evade) {hit*=.25;shove*=.15;}
  if (from && target.guard>0) {
    const front=angleDiff(target.angle,angleTo(target,from))<Math.PI*.6;
    switch (target.beastId) {
      case 'rock_tortoise': hit*=.32; shove*=.25; break;
      case 'punch_crab': if(front){hit*=.3;shove*=.25;} break;
      case 'boom_frog': if(projectile)return; else hit*=.65; break;
      case 'lantern_moth': if(projectile){target.guard=0;return;} else hit*=.8; break;
      case 'bramble_boar': shove=0;hit*=.72;break;
      case 'frost_wyrm':hit*=.48;break;
      case 'thunder_ram':hit*=.52;shove*=.4;break;
      case 'crystal_drake':if(projectile){hit*=.15;shove=0;}else hit*=.6;break;
      case 'mire_golem':hit*=.42;shove=0;break;
    }
  }
  if(directAttack&&attacker&&target.exposed>0){
    hit*=1.3;target.exposed=0;
    effect(match,'counter',target,38,.7,{owner:attacker.id,target:target.id,color:'#ffd57b'});
  }
  if(directAttack&&attacker&&target.markTime>0&&target.markedBy===attacker.id){
    hit*=attacker.level>=5?1.28:1.22;target.markTime=0;target.markedBy=undefined;
    attacker.signatureCd=Math.max(.5,attacker.signatureCd-.7);
    effect(match,'counter',target,32,.55,{owner:attacker.id,target:target.id,color:'#d6dafa'});
  }
  // Confirm each unique attack once. Area ticks, props, grazing an evade and
  // secondary hits from the same sweep never farm extra combo links.
  const actionId=from&&'actionId'in from&&typeof from.actionId==='number'?from.actionId:attacker?.animation.id;
  const finisher=!!(directAttack&&attacker&&actionId!==undefined&&!target.dashing?.evade&&hit>=4&&
    confirmedCombo(match,attacker,target,actionId));
  if(finisher&&attacker){
    const bonus=hit*.18;hit+=bonus;shove*=1.3;
    attacker.signatureCd=Math.max(0,attacker.signatureCd-.9);
    gainXP(match,attacker,3);
    effect(match,'combo',target,42,.86,{owner:attacker.id,target:target.id,comboCount:COMBO_FINISHER,
      damage:Math.min(Math.max(0,target.hp-(hit-bonus)),bonus),color:'#ffe29b'});
  }
  const damage=Math.min(target.hp,hit);
  target.hp=Math.max(0,target.hp-damage);
  if(attacker&&attacker.id!==target.id){
    attacker.damageDealt+=damage;gainXP(match,attacker,damage*.30);
    attacker.revealUntil=match.elapsed+1.8;attacker.concealed=false;
    target.revealUntil=match.elapsed+1.4;target.concealed=false;
    target.lastDamagedBy=attacker.id;target.lastDamagedAt=match.elapsed;
  }
  if (from) {
    const angle=angleTo(from,target);
    const resistance=target.beastId==='rock_tortoise'?(target.dashing?.finish==='roll'?.30:.56):target.beastId==='bramble_boar'?.78:1;
    target.vx+=Math.cos(angle)*shove*resistance; target.vy+=Math.sin(angle)*shove*resistance;
    if(target.immunity<=0&&!target.dashing?.evade){
      target.stun=Math.min(stun,.22);target.immunity=.42;
      // Ordinary jabs don't eat an already committed action.
      if(stun>=.3&&!target.dashing&&target.pending){
        clearWarn(match,target);target.pending=undefined;
        target.action='hit';target.actionTime=Math.max(.17,Math.min(target.actionTime,.25));
        beginAnimation(target,'hit','active',.075,angleTo(target,from));
      }
    }
    if (!target.pending&&!target.dashing&&target.actionTime<=.12) {target.action='hit';target.actionTime=.12;beginAnimation(target,'hit','active',.065,angleTo(target,from));}
    effect(match,'hit',target,26,.7,{color:'#fff2cf',damage,owner:attacker?.id,target:target.id});
  }
  if(target.hp<=0)kill(match,target,attacker);
  return damage>0;
}
function move(match: Match, entity: Entity, dx: number, dy: number, smash = false) {
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/8));
  for(let i=0;i<steps;i++){
    for(const axis of ['x','y'] as const){
      const candidate={x:entity.x+(axis==='x'?dx/steps:0),y:entity.y+(axis==='y'?dy/steps:0)};
      if(smash){
        for(const o of match.obstacles){
          if(o.active!==false&&o.breakable&&aRect(candidate,o,entity.radius)){
            o.active=false;effect(match,'burst',{x:o.x+o.w/2,y:o.y+o.h/2},32,.4,{color:'#c9a477'});
          }
        }
      }
      if(!collides(match,candidate,entity.radius))entity[axis]=candidate[axis];
      else if(axis==='x')entity.vx=0;else entity.vy=0;
    }
  }
}
function burstDecoy(match: Match, decoy: FX) {
  decoy.ttl=0;
  effect(match,'burst',decoy,30,.32,{color:'#d4eab4'});
}
function sweep(match:Match,e:Entity,angle:number,range:number,arc:number,damage:number,shove:number,stun=.15){
  effect(match,'swing',e,range,.28,{angle,arc,color:byId(e.beastId).color,owner:e.id});
  // A breakable crate absorbs the strike that destroys it.
  let connected=false;
  const targets=match.entities.filter(target=>
    target.id!==e.id&&target.alive&&distance(e,target)<=range+target.radius&&
    angleDiff(angle,angleTo(e,target))<=arc&&!rayBlocked(match,e,target))
    .sort((a,b)=>(distance(e,a)+angleDiff(angle,angleTo(e,a))*30)-(distance(e,b)+angleDiff(angle,angleTo(e,b))*30));
  for(const o of match.obstacles){
    const center={x:o.x+o.w/2,y:o.y+o.h/2};
    const approach=pointAlong(center,angleTo(center,e),Math.max(o.w,o.h)*.7);
    if(o.active!==false&&o.breakable&&distance(e,center)<range+20&&
      angleDiff(angle,angleTo(e,center))<arc&&!rayBlocked(match,e,approach)){
      connected=true;o.active=false;effect(match,'burst',center,32,.3,{color:'#c9a477'});
    }
  }
  for(const target of targets)if(hurt(match,target,damage,e,shove,stun))connected=true;
  for(const f of match.fx){
    if(f.kind==='decoy'&&f.ttl>0&&f.owner!==e.id&&distance(e,f)<=range+f.radius&&
      angleDiff(angle,angleTo(e,f))<=arc&&!rayBlocked(match,e,f)){burstDecoy(match,f);connected=true;}
  }
  return connected;
}
function area(match: Match,p:Point,radius:number,damage:number,shove:number,color:string,exclude?:string,source?:Entity){
  effect(match,'burst',p,radius,.45,{color,owner:source?.id??attackerFor(match,p)?.id});
  for(const f of match.fx){
    if(f.kind==='decoy'&&f.ttl>0&&f.owner!==exclude&&distance(p,f)<=radius+f.radius&&!rayBlocked(match,p,f))burstDecoy(match,f);
  }
  for(const target of match.entities){
    if(target.alive&&target.id!==exclude&&distance(target,p)<=radius+target.radius&&!rayBlocked(match,p,target))hurt(match,target,damage,p,shove,.18,false,source);
  }
}
function startDash(e:Entity,angle:number,length:number,damage=0,smash=false,evade=false,finish?:DashState['finish']){
  const duration=.18+length/950;
  e.dashing={angle,remaining:duration,duration,speed:length/duration,damage,smash,evade,hitIds:[],finish,evolved:!!finish&&e.level>=5};
  e.actionTime=Math.max(e.actionTime,duration+.08);
  if(e.animation.action==='idle')beginAnimation(e,e.action==='idle'?'hit':e.action,'active',duration);
  else animationPhase(e,'active',duration);
}
function advanceDash(match:Match,e:Entity,dt:number){
  const d=e.dashing;
  if(!d)return;
  const seconds=Math.min(dt,d.remaining);
  const step=d.speed*seconds;
  const before={x:e.x,y:e.y};
  move(match,e,Math.cos(d.angle)*step,Math.sin(d.angle)*step,d.smash);
  const blocked=distance(before,e)<step*.35;
  if(d.damage){
    for(const target of match.entities){
      if(target.alive&&target.id!==e.id&&!d.hitIds.includes(target.id)&&
        distance(e,target)<e.radius+target.radius+12&&!rayBlocked(match,e,target)){
        const landed=hurt(match,target,d.damage,e,195);
        if(landed)d.landed=true;
        if(landed&&d.finish==='lunge'&&d.hitIds.length===0)
          e.signatureCd=Math.max(.4,e.signatureCd-signatureCooldownFor(e.beastId,e.level)*.37);
        d.hitIds.push(target.id);
      }
    }
  }
  d.remaining-=seconds;
  e.animation.progress=Math.min(1,1-d.remaining/d.duration);
  if(d.remaining>1e-5&&!blocked)return;
  e.animation.progress=1;
  e.dashing=undefined;
  const color=byId(e.beastId).color;
  if(e.animation.action==='attack'&&d.damage&&!d.landed){
    breakCombo(e);e.actionTime=Math.max(e.actionTime,.25);e.attackCd=Math.max(e.attackCd,.28);
    effect(match,'whiff',e,32,.48,{owner:e.id,color:'#c9c2b8',angle:d.angle});
  }
  if(d.finish==='roll')area(match,e,d.evolved?74:60,9,120,color,e.id,e);
  if(d.finish==='phoenix')area(match,e,d.evolved?96:83,25,135,color,e.id,e);
  if(d.finish==='magma')area(match,e,d.evolved?120:105,33,240,color,e.id,e);
  if(d.finish==='lunge'||d.finish==='charge'){
    effect(match,'swing',e,d.finish==='charge'?76:64,.28,{angle:d.angle,color,owner:e.id});
    if(blocked&&d.finish==='charge'){
      e.stun=.16;
      area(match,e,58,8,110,color,e.id,e);
    }
  }
}
const basicStats: Record<BeastId,{range:number;arc:number;damage:number;cooldown:number;push:number}> = {
  rock_tortoise:{range:63,arc:1.08,damage:17,cooldown:.58,push:70},
  honk_goose:{range:65,arc:.85,damage:13,cooldown:.44,push:92},
  stretchy_ferret:{range:61,arc:.92,damage:12,cooldown:.39,push:82},
  boom_frog:{range:98,arc:.5,damage:15,cooldown:.61,push:95},
  punch_crab:{range:68,arc:.95,damage:19,cooldown:.59,push:75},
  lantern_moth:{range:230,arc:.5,damage:12,cooldown:.54,push:60},
  bramble_boar:{range:73,arc:1.05,damage:17,cooldown:.56,push:85},
  ink_otter:{range:76,arc:1.15,damage:13,cooldown:.49,push:105},
  frost_wyrm:{range:208,arc:.38,damage:11,cooldown:.64,push:36},
  thunder_ram:{range:90,arc:.72,damage:16,cooldown:.55,push:85},
  sand_scorpion:{range:106,arc:.42,damage:16,cooldown:.52,push:65},
  jade_serpent:{range:91,arc:.66,damage:13,cooldown:.44,push:60},
  crystal_drake:{range:208,arc:.4,damage:19,cooldown:.78,push:100},
  ash_phoenix:{range:225,arc:.40,damage:12,cooldown:.47,push:45},
  lunar_wolf:{range:68,arc:.9,damage:13,cooldown:.39,push:65},
  mire_golem:{range:84,arc:1.27,damage:19,cooldown:.66,push:75},
};
function attackWindup(beastId:BeastId,type:'attack'|'signature'|'throw'):number{
  if(type==='throw')return .15;
  if(type==='signature')return ['boom_frog','mire_golem','crystal_drake'].includes(beastId)?.36:.30;
  if(beastId==='rock_tortoise'||beastId==='punch_crab'||beastId==='bramble_boar'||beastId==='mire_golem'||beastId==='crystal_drake')return .19;
  if(beastId==='stretchy_ferret'||beastId==='honk_goose'||beastId==='lunar_wolf'||beastId==='ash_phoenix')return .15;
  return .17;
}
const FIELD_SIGNATURES:Partial<Record<BeastId,{length:number;radius:number;type:NonNullable<FX['fieldType']>;duration:number}>>={
  frost_wyrm:{length:112,radius:92,type:'frost',duration:3.2},
  sand_scorpion:{length:100,radius:75,type:'venom',duration:3.7},
  mire_golem:{length:106,radius:90,type:'mire',duration:3.3},
};
function fieldSignatureFor(e:Entity){
  const base=FIELD_SIGNATURES[e.beastId];
  return base&&e.level>=5?{...base,radius:base.radius+(e.beastId==='sand_scorpion'?10:12),duration:base.duration+.8}:base;
}
function diveDimensions(e:Entity){
  return e.beastId==='ash_phoenix'?{length:e.level>=5?170:152,radius:e.level>=5?96:83}:
    {length:88,radius:e.level>=5?120:105};
}
function projectedCenter(match:Match,e:Entity,angle:number,length:number,radius:number):Point{
  let pos:Point=e;
  for(let d=8;d<=length;d+=8){const p=pointAlong(e,angle,d);if(collides(match,p,radius))break;pos=p;}
  return pos;
}
function beginAttack(match:Match,e:Entity,type:'attack'|'signature',allowAssist=false){
  const beast=byId(e.beastId);
  if(type==='attack'&&e.attackCd>0||type==='signature'&&e.signatureCd>0)return;
  const delay=attackWindup(e.beastId,type);
  if(type==='attack')e.attackCd=basicStats[e.beastId].cooldown*(e.botControlled?1.85:1);
  else e.signatureCd=signatureCooldownFor(e.beastId,e.level)*(e.botControlled?1.35:1);
  e.revealUntil=match.elapsed+1.8;e.concealed=false;
  e.action=type;e.actionTime=delay+.17;const assistTarget=allowAssist&&type==='attack'?match.entities.filter(t=>t.id!==e.id&&t.alive&&
    visibleFrom(match,e,t)&&!rayBlocked(match,e,t)&&distance(e,t)<Math.max(120,basicStats[e.beastId].range+40)&&
    angleDiff(e.angle,angleTo(e,t))<.7).sort((a,b)=>distance(e,a)-distance(e,b))[0]:undefined;
  e.pending={type,delay,angle:e.angle,assistTarget:assistTarget?.id};
  beginAnimation(e,type,'windup',delay);
  if(type==='attack'){
    const stats=basicStats[e.beastId];
    effect(match,'warn',e,stats.range,delay,{angle:e.angle,arc:stats.arc,color:beast.color,owner:e.id});
  }else if(e.beastId==='boom_frog'||e.beastId==='ash_phoenix'){
    const dive=diveDimensions(e);
    const landing=projectedCenter(match,e,e.angle,dive.length,e.radius);
    effect(match,'warn',landing,dive.radius,delay,{color:beast.color,owner:e.id});
  }else if(fieldSignatureFor(e)){
    const field=fieldSignatureFor(e)!;
    effect(match,'warn',projectedCenter(match,e,e.angle,field.length,8),field.radius,delay,{color:beast.color,owner:e.id});
  }else if(e.beastId==='crystal_drake'){
    effect(match,'warn',e,e.level>=5?125:109,delay,{color:beast.color,owner:e.id});
  }else{
    const aim:Record<Exclude<BeastId,'boom_frog'|'ash_phoenix'>,{range:number;arc:number}>={
      rock_tortoise:{range:145,arc:.24}, honk_goose:{range:164,arc:.78},
      stretchy_ferret:{range:165,arc:.22}, punch_crab:{range:77,arc:.6},
      lantern_moth:{range:105,arc:.15}, bramble_boar:{range:175,arc:.22},
      ink_otter:{range:100,arc:.24},
      frost_wyrm:{range:155,arc:.6},thunder_ram:{range:175,arc:.5},
      sand_scorpion:{range:115,arc:.65},jade_serpent:{range:142,arc:.52},
      crystal_drake:{range:110,arc:Math.PI},lunar_wolf:{range:137,arc:.55},
      mire_golem:{range:145,arc:.65},
    };
    const boost:Partial<Record<BeastId,number>>={rock_tortoise:20,honk_goose:21,stretchy_ferret:20,punch_crab:12,bramble_boar:20,ink_otter:15,jade_serpent:16};
    effect(match,'warn',e,aim[e.beastId].range+(e.level>=5?(boost[e.beastId]??0):0),delay,{angle:e.angle,arc:aim[e.beastId].arc,color:beast.color,owner:e.id});
  }
}
const RANGED_BEASTS: Partial<Record<BeastId,{speed:number;radius:number;element?:FX['element']}>>={
  lantern_moth:{speed:390,radius:8},frost_wyrm:{speed:350,radius:9,element:'ice'},
  crystal_drake:{speed:325,radius:12,element:'crystal'},ash_phoenix:{speed:455,radius:8,element:'fire'},
};
function directedRival(match:Match,e:Entity,angle:number,range:number,arc:number){
  return match.entities.filter(t=>t.alive&&t.id!==e.id&&distance(e,t)<=range+t.radius&&
    angleDiff(angle,angleTo(e,t))<=arc&&!rayBlocked(match,e,t)).sort((a,b)=>distance(e,a)-distance(e,b))[0];
}
function fieldAt(match:Match,e:Entity,angle:number,length:number,radius:number,fieldType:NonNullable<FX['fieldType']>,duration:number){
  // Place the center before solid cover; effects cannot hit through walls.
  const pos=projectedCenter(match,e,angle,length,8);
  effect(match,'field',pos,radius,duration,{owner:e.id,fieldType,pulseAt:match.elapsed,color:byId(e.beastId).color});
}
function resolveAttack(match:Match,e:Entity,type:'attack'|'signature',angle:number){
  const beast=byId(e.beastId);
  if(type==='attack'){
    const b=basicStats[e.beastId];
    const ranged=RANGED_BEASTS[e.beastId];
    if(e.beastId==='thunder_ram'){
      startDash(e,angle,49,b.damage,false,false); // brief committed horn rush, not a long signature
    }else if(ranged){
      effect(match,'projectile',pointAlong(e,angle,e.radius+7),ranged.radius,b.range/ranged.speed+.10,{owner:e.id,angle,
        vx:Math.cos(angle)*ranged.speed,vy:Math.sin(angle)*ranged.speed,damage:b.damage,travel:b.range,color:beast.color,element:ranged.element,actionId:e.animation.id});
    }else if(sweep(match,e,angle,b.range,b.arc,b.damage,b.push*.88)){
      e.attackCd=Math.max(.13,e.attackCd-.08);
    }else{
      // The long recovery is the risk of swinging into thin air.
      e.actionTime=Math.max(e.actionTime,.25);
      e.attackCd=Math.max(e.attackCd,.28);
      breakCombo(e);
      effect(match,'whiff',e,32,.48,{owner:e.id,color:'#c9c2b8',angle});
    }
    return;
  }
  const evolved=e.level>=5;
  switch(e.beastId){
    case 'rock_tortoise':
      startDash(e,angle,evolved?165:145,28,true,false,'roll');break;
    case 'honk_goose':
      sweep(match,e,angle,evolved?185:164,.78,24,390,.24);
      for(const prop of match.props)if(prop.active&&!prop.thrown&&prop.fuse===undefined&&prop.kind==='cask'&&distance(e,prop)<(evolved?185:164)&&angleDiff(angle,angleTo(e,prop))<.78&&!rayBlocked(match,e,prop))launchProp(prop,e,angle);
      break;
    case 'stretchy_ferret':
      startDash(e,angle,evolved?185:165,30,false,false,'lunge');break;
    case 'boom_frog':
      startDash(e,angle,88,0,false,false,'magma');break;
    case 'punch_crab': {
      const target=match.entities.filter(t=>t.alive&&t.id!==e.id&&distance(e,t)<(evolved?89:77)+t.radius&&angleDiff(angle,angleTo(e,t))<.6&&!rayBlocked(match,e,t)&&t.immunity<=0).sort((a,b)=>distance(e,a)-distance(e,b))[0];
      if(target){const landed=hurt(match,target,33,e,115,.3);if(landed&&target.alive){startDash(target,angle+Math.PI/2,evolved?92:78);target.immunity=.75;}}
      effect(match,'swing',e,evolved?98:86,.4,{angle,color:beast.color,owner:e.id});break;
    }
    case 'lantern_moth':
      effect(match,'decoy',pointAlong(e,angle,e.radius+10),18,evolved?4.2:3,{owner:e.id,angle,vx:Math.cos(angle)*105,vy:Math.sin(angle)*105,color:beast.color});e.immunity=Math.max(e.immunity,.25);break;
    case 'bramble_boar': {
      startDash(e,angle,evolved?195:175,34,true,false,'charge');break;
    }
    case 'frost_wyrm':case 'sand_scorpion':case 'mire_golem':{
      const field=fieldSignatureFor(e)!;
      fieldAt(match,e,angle,field.length,field.radius,field.type,field.duration);break;
    }
    case 'thunder_ram':{
      let point:Point=e;
      const struck=new Set<string>();
      let target=directedRival(match,e,angle,165,.6);
      for(let i=0;i<(evolved?4:3)&&target;i++){
        effect(match,'chain',point,32,.42,{owner:e.id,target:target.id,color:beast.color});
        hurt(match,target,i===0?25:17,point,75,.14,false,e);
        struck.add(target.id);point=target;
        target=match.entities.filter(t=>t.alive&&t.id!==e.id&&!struck.has(t.id)&&distance(point,t)<=(evolved?145:125)&&!rayBlocked(match,point,t))
          .sort((a,b)=>distance(point,a)-distance(point,b))[0];
      }
      if(!struck.size)effect(match,'swing',e,165,.3,{angle,arc:.6,owner:e.id,color:beast.color});
      break;
    }
    case 'jade_serpent':{
      const target=directedRival(match,e,angle,evolved?158:142,.56);
      if(target&&hurt(match,target,22,e,evolved?-340:-280,.21)){target.slow=Math.max(target.slow,1.1);}
      effect(match,'swing',e,evolved?158:142,.40,{angle,arc:.54,color:beast.color,owner:e.id});break;
    }
    case 'crystal_drake':area(match,e,evolved?125:109,29,180,beast.color,e.id,e);break;
    case 'ash_phoenix':startDash(e,angle,evolved?170:152,10,false,false,'phoenix');break;
    case 'lunar_wolf':{
      const target=directedRival(match,e,angle,137,.62);
      if(target&&hurt(match,target,10,e,45,.10)){target.markTime=evolved?5.5:4;target.markedBy=e.id;target.revealUntil=Math.max(target.revealUntil,match.elapsed+target.markTime);target.concealed=false;}
      effect(match,'swing',e,137,.42,{angle,arc:.62,owner:e.id,color:beast.color});break;
    }
    case 'ink_otter':
      for(let i=0;i<4;i++){
        const p=pointAlong(e,angle+Math.PI,i*40);
        if(rayBlocked(match,e,p))break;
        effect(match,'smoke',p,42,evolved?8:6,{color:'#1b2234',owner:e.id});
      }
      startDash(e,angle,evolved?115:100,13);break;
  }
}
function defend(match:Match,e:Entity,moveAngle?:number){
  if(e.defenceCd>0)return;
  const beast=byId(e.beastId);
  e.defenceCd=beast.defenceCooldown*(1-e.talents.guard*.08);e.action='defence';e.actionTime=.5;e.perfectGuard=.20;
  beginAnimation(e,'defence','active',.38);
  switch(e.beastId){
    case 'honk_goose':startDash(e,moveAngle??e.angle+Math.PI/2,110,0,false,true);e.guard=.2;break;
    case 'stretchy_ferret':startDash(e,moveAngle??e.angle+Math.PI,125,0,false,true);break;
    case 'sand_scorpion':e.slow=0;startDash(e,moveAngle??e.angle+Math.PI,105,0,false,true);break;
    case 'jade_serpent':startDash(e,moveAngle??e.angle+Math.PI/2,118,0,false,true);break;
    case 'ash_phoenix':startDash(e,moveAngle??e.angle,138,0,false,true);break;
    case 'lunar_wolf':startDash(e,moveAngle??e.angle+Math.PI,115,0,false,true);break;
    case 'ink_otter':e.slow=0;startDash(e,moveAngle??e.angle+Math.PI/2,120,0,false,true);break;
    default:e.guard=.72;e.actionTime=.27;animationPhase(e,'active',.54);break;
  }
  effect(match,'guard',e,e.radius+9,.55,{color:beast.color,owner:e.id});
}
function launchProp(prop:Prop,e:Entity,angle:number){
  prop.active=true;prop.thrown=true;prop.owner=e.id;prop.vx=Math.cos(angle)*460;prop.vy=Math.sin(angle)*460;prop.travel=320;prop.fuse=undefined;
}
function resolveThrow(match: Match, e: Entity, angle: number) {
  const prop=match.props.find(p=>p.id===e.carriedId);
  if(prop){
    prop.x=e.x;prop.y=e.y;launchProp(prop,e,angle);
  }
  e.carriedId=undefined;e.holding=undefined;
}
function interact(match:Match,e:Entity){
  if(e.carriedId){
    e.revealUntil=match.elapsed+1.8;e.concealed=false;
    e.pending={type:'throw',delay:.15,angle:e.angle};
    e.action='throw';e.actionTime=.26;
    beginAnimation(e,'throw','windup',.15);
    effect(match,'warn',e,96,.15,{angle:e.angle,arc:.23,color:'#e6bf85',owner:e.id});
    return;
  }
  const prop=match.props.filter(p=>p.active&&!p.thrown&&p.fuse===undefined&&distance(e,p)<62&&!rayBlocked(match,e,p)).sort((a,b)=>distance(e,a)-distance(e,b))[0];
  if(!prop)return;
  if(prop.kind==='valve'){
    effect(match,'warn',prop.steamTarget ?? prop,104,.65,{color:'#b8dce8',trigger:'steam',angle:0,owner:e.id});
    prop.active=false;
  } else if(prop.kind==='gong'){
    sweep(match,e,e.angle,195,.9,17,420);prop.active=false;
  } else {
    e.carriedId=prop.id;e.holding=prop.kind;prop.active=false;
  }
}
function settleProp(match:Match,p:Prop){
  p.thrown=false;p.vx=0;p.vy=0;
  if(p.kind==='cask'){
    p.fuse=.48;
    effect(match,'warn',p,112,.48,{color:'#ff9465',trigger:'cask',owner:p.owner});
  } else {
    p.active=false;
    if(p.kind==='pot')effect(match,'slick',p,42,3,{color:'#b5a37b'});
  }
}
function updateProps(match:Match,dt:number){
  for(const p of match.props){
    if(!p.active)continue;
    if(p.fuse!==undefined){
      p.fuse-=dt;
      if(p.fuse<=0){p.active=false;p.fuse=undefined;area(match,p,112,34,260,'#ff975b');}
    }else if(p.thrown){
      const next={x:p.x+(p.vx??0)*dt,y:p.y+(p.vy??0)*dt};
      const obstacle=match.obstacles.find(o=>o.active!==false&&aRect(next,o,p.radius));
      if(obstacle){if(obstacle.breakable){obstacle.active=false;effect(match,'burst',next,28,.35,{color:'#c9a477'});}settleProp(match,p);continue;}
      p.travel=(p.travel??0)-distance(p,next);p.x=next.x;p.y=next.y;
      const target=match.entities.find(t=>t.alive&&t.id!==p.owner&&distance(t,p)<t.radius+p.radius);
      if(target){if(p.kind!=='cask')hurt(match,target,p.kind==='pot'?18:24,p,150,.23,true);if(p.kind==='pot')target.slow=2;settleProp(match,p);}
      else if(p.travel<=0)settleProp(match,p);
    }
  }
}
function projectileMiss(match:Match,f:FX){
  const owner=match.entities.find(e=>e.id===f.owner);
  if(owner&&owner.comboTime>0&&f.actionId!==undefined&&f.actionId>(owner.comboLastAction??-1))breakCombo(owner);
}
function updateEffects(match:Match,dt:number){
  const current=[...match.fx];
  for(const f of current){
    f.ttl-=dt;
    if(f.kind==='field'&&f.ttl>0){
      const source=match.entities.find(e=>e.id===f.owner);
      const pulse=match.elapsed>=(f.pulseAt??0);
      if(pulse)f.pulseAt=match.elapsed+.56;
      for(const target of match.entities){
        if(!target.alive||target.id===f.owner||distance(target,f)>f.radius+target.radius*.5||rayBlocked(match,f,target))continue;
        if(f.fieldType==='frost')target.slow=Math.max(target.slow,.36);
        if(f.fieldType==='mire'){
          target.slow=Math.max(target.slow,.20);
          const angle=angleTo(target,f);
          target.vx+=Math.cos(angle)*dt*185;target.vy+=Math.sin(angle)*dt*185;
        }
        if(pulse&&source){hurt(match,target,f.fieldType==='venom'?6:f.fieldType==='mire'?5:4,f,0,.04,false,source);}
      }
    }
    if(f.trigger==='steam'&&f.ttl<=0)area(match,f,104,28,190,'#b8dce8');
    if(f.kind==='projectile'||f.kind==='decoy'){
      const next={x:f.x+(f.vx??0)*dt,y:f.y+(f.vy??0)*dt};
      if(collides(match,next,f.radius*.6)){if(f.kind==='projectile'){projectileMiss(match,f);f.ttl=0;}else {f.vx=0;f.vy=0;}continue;}
      f.travel=(f.travel??Infinity)-distance(f,next);f.x=next.x;f.y=next.y;
      if(f.kind==='projectile'){
        const decoy=match.fx.find(other=>other.kind==='decoy'&&other.ttl>0&&other.owner!==f.owner&&distance(other,f)<other.radius+f.radius);
        if(decoy){burstDecoy(match,decoy);projectileMiss(match,f);f.ttl=0;continue;}
        const target=match.entities.find(t=>t.alive&&t.id!==f.owner&&distance(t,f)<t.radius+f.radius);
        if(target){
          const landed=hurt(match,target,f.damage??10,f,f.element==='crystal'?100:50,.1,true);
          if(landed&&f.element==='ice')target.slow=Math.max(target.slow,.85);
          const owner=match.entities.find(e=>e.id===f.owner);
          if(landed&&owner)owner.attackCd=Math.max(.10,owner.attackCd-.06);
          if(!landed)projectileMiss(match,f);
          f.ttl=0;
        }
        if(!target&&((f.travel??Infinity)<=0||f.ttl<=0)){projectileMiss(match,f);f.ttl=0;}
      }
    }
  }
  match.fx=match.fx.filter(f=>f.ttl>0);
}

/** Coarse local pathfinding for bots, with exact collision checks for each grid edge. */
const GRID=32;
const COLS=Math.floor(width/GRID);
const ROWS=Math.floor(height/GRID);
const cellPoint=(cell:number):Point=>({x:(cell%COLS+.5)*GRID,y:(Math.floor(cell/COLS)+.5)*GRID});
function routePoint(match:Match,e:Entity,goal:Point):Point{
  if(!rayBlocked(match,e,goal,e.radius))return goal;
  let start=-1,end=-1,startDist=Infinity,endDist=Infinity;
  const pass=new Uint8Array(COLS*ROWS);
  for(let i=0;i<pass.length;i++){
    const p=cellPoint(i);
    if(collides(match,p,e.radius))continue;
    pass[i]=1;
    const d=distance(e,p);
    if(d<startDist&&!rayBlocked(match,e,p,e.radius)){start=i;startDist=d;}
    const g=distance(goal,p);
    if(g<endDist){end=i;endDist=g;}
  }
  if(start===-1||end===-1)return goal;
  const parent=new Int32Array(pass.length).fill(-1);
  parent[start]=start;
  const queue=[start];
  for(let k=0;k<queue.length;k++){
    const cell=queue[k];
    if(cell===end)break;
    const x=cell%COLS;
    const neighbors=[x>0?cell-1:-1,x<COLS-1?cell+1:-1,cell-COLS,cell+COLS];
    for(const next of neighbors){
      if(next<0||next>=pass.length||!pass[next]||parent[next]!==-1)continue;
      if(rayBlocked(match,cellPoint(cell),cellPoint(next),e.radius))continue;
      parent[next]=cell;queue.push(next);
    }
  }
  if(parent[end]===-1)return goal;
  const path=[end];
  while(path[path.length-1]!==start)path.push(parent[path[path.length-1]]);
  path.reverse();
  // Select the furthest reachable waypoint, so paths don't wobble along every tile.
  for(let i=path.length-1;i>=0;i--){
    const candidate=cellPoint(path[i]);
    if(!rayBlocked(match,e,candidate,e.radius))return candidate;
  }
  return cellPoint(start);
}
const mutationKey:Record<Exclude<LootKind,'health'>,keyof Mutations>={fang:'attack',hide:'armor',haste:'speed'};
function usefulLoot(e:Entity,loot:Loot):boolean{
  return loot.active&&(loot.kind==='health'?e.hp<=e.maxHp-16:
    e.mutations.attack+e.mutations.armor+e.mutations.speed<TOTAL_MUTATION_CAP&&e.mutations[mutationKey[loot.kind]]<MAX_MUTATION);
}
function gatherLoot(match:Match,e:Entity){
  const loot=match.loot.filter(item=>usefulLoot(e,item)&&distance(e,item)<e.radius+15&&!rayBlocked(match,e,item))
    .sort((a,b)=>distance(e,a)-distance(e,b))[0];
  if(!loot)return;
  loot.active=false;gainXP(match,e,loot.kind==='health'?6:8);
  if(loot.kind==='health'){
    const recovered=Math.min(32,e.maxHp-e.hp);e.hp+=recovered;
    effect(match,'heal',e,30,.9,{owner:e.id,damage:recovered,color:'#a4ea8d'});
  }else{
    const key=mutationKey[loot.kind];
    e.mutations[key]=Math.min(MAX_MUTATION,e.mutations[key]+1);
    effect(match,'loot',e,29,.9,{owner:e.id,pickupKind:loot.kind,damage:e.mutations[key],color:loot.kind==='fang'?'#f08a71':loot.kind==='hide'?'#b5d4ff':'#c8e68f'});
  }
}
function botSafeGoal(match:Match,e:Entity):Point{
  const outside=distance(e,match.safeCenter)>match.safeRadius-16;
  const center=outside?match.safeCenter:match.nextSafeCenter;
  const radius=outside?match.safeRadius:match.nextSafeRadius;
  const map=mapFor(match);
  const angle=outside?angleTo(center,e):e.spawnIndex*Math.PI*2/CONTESTANT_COUNT+Math.floor(match.elapsed/18)*.55;
  for(const fraction of outside?[.78,.6,.38,0]:[.62,.4,.2,0]){
    const target=pointAlong(center,angle,radius*fraction);
    if(arenaClear(map,target,e.radius+2))return target;
  }
  return center;
}
function botInput(match: Match,e:Entity,dt:number):Input{
  const index=e.spawnIndex;
  const score=(target:Entity)=>{
    const competition=match.entities.filter(other=>other!==e&&other.alive&&other.botTarget===target.id).length;
    return distance(e,target)+competition*90+(rayBlocked(match,e,target)?50:0)-
      (target.exposed>0?55:0)-(target.id===e.comboTarget&&e.comboTime>0?40:0)-(target.id===e.botTarget?30:0)-(target.id===e.lastDamagedBy&&match.elapsed-(e.lastDamagedAt??-Infinity)<5?80:0);
  };
  const visible=match.entities.filter(t=>t.id!==e.id&&t.alive&&visibleFrom(match,e,t)).sort((a,b)=>score(a)-score(b));
  const decoy=match.fx.filter(f=>f.kind==='decoy'&&f.ttl>0&&f.owner!==e.id&&visibleFrom(match,e,f)).sort((a,b)=>distance(e,a)-distance(e,b))[0];
  const target=decoy&&(!visible[0]||distance(e,decoy)<distance(e,visible[0]))?decoy:visible[0];
  const basic=basicStats[e.beastId];
  const dist=target?distance(e,target):Infinity;
  const clearShot=!!target&&!rayBlocked(match,e,target);
  const attackReach=target?basic.range+target.radius:basic.range;
  const survivors=match.entities.filter(t=>t.alive).length;
  const cautious=survivors<=5&&match.elapsed<100;
  const lowHealth=e.hp<e.maxHp*(cautious?.57:.43);
  const telegraph=target&&'pending' in target&&target.pending&&clearShot&&dist<(target.pending.type==='signature'?185:115)&&
    angleDiff(target.pending.angle,angleTo(target,e))<
    (target.pending.type==='attack'?basicStats[target.beastId].arc:target.pending.type==='throw'?.30:
      target.beastId==='boom_frog'?1.05:target.beastId==='honk_goose'?.78:target.beastId==='punch_crab'?.6:.45)
    ?target.pending:undefined;
  const supply=match.loot.filter(l=>usefulLoot(e,l)&&distance(e,l)<(l.kind==='health'&&lowHealth?440:280)&&
    distance(l,match.safeCenter)<match.safeRadius-10)
    .sort((a,b)=>(distance(e,a)-(a.kind==='health'&&lowHealth?140:0))-(distance(e,b)-(b.kind==='health'&&lowHealth?140:0)))[0];
  const prop=match.props.filter(p=>p.active&&!p.thrown&&p.fuse===undefined&&distance(e,p)<125&&!rayBlocked(match,e,p))
    .sort((a,b)=>distance(e,a)-distance(e,b))[0];
  const urgent=distance(e,match.safeCenter)>match.safeRadius-20||
    (match.elapsed>=PHASE_TIMES[0]-6&&distance(e,match.nextSafeCenter)>match.nextSafeRadius-25&&
      (match.zoneState==='shrinking'||match.phaseRemaining<7));
  const retaliation=match.elapsed-(e.lastDamagedAt??-Infinity)<4;
  const hasPower=e.mutations.attack+e.mutations.armor+e.mutations.speed>0||!!e.holding;
  // Early priorities are resources and positioning. Later circles naturally
  // create skirmishes, with short individual hunting windows instead of
  // everyone charging the first rival continuously.
  const huntLength=match.elapsed<12?0:match.elapsed<30?3:match.elapsed<70?6:match.elapsed<110?9:match.elapsed<150?14:24;
  const hunting=(match.elapsed+index*3.7)%24<huntLength;
  const continuing=!!(target&&'beastId' in target&&e.botTarget===target.id&&dist<190);
  const encounterRange=match.elapsed<13?(index%3===0?69:40):match.elapsed<30?72:cautious?65:match.elapsed<90?90:110;
  const hostile=match.elapsed>=OPENING_GRACE&&!!target&&!urgent&&
    ((!lowHealth&&(continuing||retaliation||dist<encounterRange))||
      (hunting&&hasPower&&dist<(cautious?150:235)&&!lowHealth)||
      (match.elapsed>150&&dist<250));
  const cache=index%2===0&&!urgent&&!lowHealth&&!(target&&'exposed' in target&&target.exposed>0)?
    match.caches.filter(c=>(c.state==='open'||(c.state==='announced'&&c.openAt-match.elapsed<=15))&&
      distance(c,e)<430&&safePoint(match,c)).sort((a,b)=>distance(e,a)-distance(e,b))[0]:undefined;
  e.botTarget=hostile&&target&&'beastId' in target?target.id:undefined;
  let goal:Point;
  if(urgent) {
    goal=botSafeGoal(match,e);
  } else if(hostile&&target) {
    if(telegraph?.type==='signature'&&e.defenceCd>.2&&!e.pending){
      goal=pointAlong(e,angleTo(target,e)+(index%2===0?.55:-.55),90);
    }else if(clearShot&&RANGED_BEASTS[e.beastId]&&dist<135&&!e.pending){
      goal=pointAlong(e,angleTo(target,e),75);
    }else if(clearShot&&dist<attackReach*.92){
      if(e.attackCd<.13||e.pending||e.signatureCd<.12)goal=e;
      else {
        const side=index%2===0?1:-1;
        goal=pointAlong(e,angleTo(e,target)+side*Math.PI/2,35);
      }
    }else goal=target;
  } else if(cache){
    goal=distance(e,cache)<cache.radius*.65?e:cache;
  } else if(supply&&(!lowHealth||dist>=100||(supply.kind==='health'&&distance(e,supply)<48))) {
    goal=supply;
  } else if(dist<100&&target) {
    // A low-health or unprepared beast breaks contact instead of endlessly
    // trading blows. Cover lets it disappear from the rival's vision.
    const conceal=match.concealments.filter(c=>distance(e,c)<250&&distance(c,target)>distance(e,target))
      .sort((a,b)=>distance(e,a)-distance(e,b))[0];
    goal=conceal??pointAlong(e,angleTo(target,e),115);
  } else if(prop&&!e.carriedId&&match.elapsed<110) {
    goal=prop;
  } else {
    const center=match.elapsed<PHASE_TIMES[0]?mapFor(match).spawnPoints[index]:botSafeGoal(match,e);
    const orbit=match.elapsed<PHASE_TIMES[0]?80:Math.min(75,match.nextSafeRadius*.24);
    goal=pointAlong(center,match.elapsed*.3+index*1.7,orbit);
    goal={x:clamp(goal.x,55,1225),y:clamp(goal.y,55,865)};
  }
  e.botThink-=dt;
  if(goal===e){e.botGoal={x:e.x,y:e.y};e.botThink=0;}
  else if(e.botThink<=0||!e.botGoal){
    const direct=distance(e,goal)<20;
    e.botThink=direct?.65:.45+index*.018;
    e.botGoal=routePoint(match,e,goal);
  }
  const waypoint=e.botGoal??goal;
  const distanceToWaypoint=distance(e,waypoint);
  const attack=hostile&&!!target&&clearShot&&dist<attackReach&&
    (match.elapsed*1.1+index*.37)%1<.8;
  const sigRange=e.beastId==='punch_crab'?94:e.beastId==='lantern_moth'?185:e.beastId==='ink_otter'?115:e.beastId==='crystal_drake'?118:e.beastId==='jade_serpent'?155:e.beastId==='lunar_wolf'?150:180;
  const targetGuarding=!!(target&&'guard' in target&&target.guard>0);
  const gap=dist>75;
  const cask=target&&e.beastId==='honk_goose'&&match.props.some(p=>p.active&&p.kind==='cask'&&
    !p.thrown&&p.fuse===undefined&&distance(e,p)<150&&angleDiff(angleTo(e,p),angleTo(e,target))<.75&&!rayBlocked(match,e,p));
  const situational=!!target&&(e.beastId==='rock_tortoise'?gap:
    e.beastId==='stretchy_ferret'?gap:e.beastId==='bramble_boar'?gap:
    e.beastId==='honk_goose'?dist>70||!!cask:e.beastId==='boom_frog'?dist<155:
    e.beastId==='lantern_moth'?dist<130:e.beastId==='punch_crab'?dist<95:e.beastId==='ash_phoenix'?dist>70:e.beastId==='crystal_drake'?dist<115:e.beastId==='lunar_wolf'?dist>60:true);
  const disengage=!!target&&!urgent&&lowHealth&&dist<115&&e.beastId==='ink_otter'&&!e.pending;
  const signature=e.signatureCd<=.05&&(disengage||hostile&&!!target&&clearShot&&
    dist<sigRange&&situational&&!targetGuarding&&(e.comboHits===2||(match.elapsed*1.3+index*.43)%1<.72));
  const reaction=target&&'beastId' in target&&telegraph?
    attackWindup(target.beastId,telegraph.type)-telegraph.delay:0;
  const defence=!!telegraph&&reaction>=.12+(index%3)*.02&&telegraph.delay<=.14&&e.defenceCd<=.05&&
    (match.elapsed*.9+index*.2)%1<.66;
  const interact=(!e.carriedId&&!urgent&&!!prop&&distance(prop,e)<62)||
    (!!e.carriedId&&hostile&&!!target&&clearShot&&dist<245);
  const aim=disengage&&target?pointAlong(e,angleTo(target,e),110):target??waypoint;
  const evadeDirection=defence&&target&&['honk_goose','stretchy_ferret','ink_otter','sand_scorpion','jade_serpent','ash_phoenix','lunar_wolf'].includes(e.beastId)?
    angleTo(target,e)+(index%2===0?.60:-.60):undefined;
  return {x:evadeDirection!==undefined?Math.cos(evadeDirection):distanceToWaypoint>2?(waypoint.x-e.x)/distanceToWaypoint:0,
    y:evadeDirection!==undefined?Math.sin(evadeDirection):distanceToWaypoint>2?(waypoint.y-e.y)/distanceToWaypoint:0,
    aimX:aim.x,aimY:aim.y,attack,signature,defence,interact:interact&&!e.interactHeld};
}
function bufferAction(e:Entity,type:BufferedAction,input:Input,now:number,repeat=false){
  e.buffered??={};
  // Preserve a deliberate tap, but never queue a repeat after a held button
  // is released. This makes disengaging from auto-repeat immediate.
  const previous=e.buffered[type];
  if(repeat&&previous&&!previous.repeat&&previous.until>=now)return;
  e.buffered[type]={until:now+.32,aimX:input.aimX,aimY:input.aimY,repeat};
}
function aimAction(match:Match,e:Entity,type:BufferedAction,queued:BufferedInput,input:Input){
  if(queued.aimX!==undefined&&queued.aimY!==undefined&&distance(e,{x:queued.aimX,y:queued.aimY})>3){
    e.angle=angleTo(e,{x:queued.aimX,y:queued.aimY});return;
  }
  // A directional dodge follows its steer, while a touch attack locks the
  // nearest clear rival even if the movement stick remains pressed.
  if(type==='defence'){if(Math.hypot(input.x,input.y)>.1)e.angle=Math.atan2(input.y,input.x);return;}
  const targets: Array<Entity|FX>=[
    ...match.entities.filter(t=>t.id!==e.id&&t.alive),
    ...match.fx.filter(f=>f.kind==='decoy'&&f.ttl>0&&f.owner!==e.id),
  ];
  const range=type==='attack'?Math.max(120,basicStats[e.beastId].range+40):245;
  const nearest=targets.filter(t=>distance(e,t)<range&&visibleFrom(match,e,t)&&!rayBlocked(match,e,t))
    .sort((a,b)=>distance(e,a)-distance(e,b))[0];
  if(nearest)e.angle=angleTo(e,nearest);
  else if(Math.hypot(input.x,input.y)>.1)e.angle=Math.atan2(input.y,input.x);
}
function tickEntity(match:Match,e:Entity,input:Input,dt:number){
  if(!e.alive)return;
  e.attackCd=Math.max(0,e.attackCd-dt);
  e.signatureCd=Math.max(0,e.signatureCd-dt);
  e.defenceCd=Math.max(0,e.defenceCd-dt);
  e.guard=Math.max(0,e.guard-dt);
  e.perfectGuard=Math.max(0,e.perfectGuard-dt);
  e.exposed=Math.max(0,e.exposed-dt);
  e.comboTime=Math.max(0,e.comboTime-dt);if(!e.comboTime)breakCombo(e);
  e.markTime=Math.max(0,e.markTime-dt);if(!e.markTime)e.markedBy=undefined;
  if(input.talent&&input.talent!==e.talentHeld)selectTalent(match,e,input.talent);
  e.talentHeld=input.talent;
  if(e.botControlled&&e.talentPoints>0){const choices:Talent[]=e.hp<e.maxHp*.5?['guard','agility','power']:['power','agility','guard'];selectTalent(match,e,choices.find(t=>e.talents[t]<3)!);}
  e.stun=Math.max(0,e.stun-dt);
  e.immunity=Math.max(0,e.immunity-dt);
  e.slow=Math.max(0,e.slow-dt);
  if(match.fx.some(f=>f.kind==='slick'&&distance(e,f)<f.radius))e.slow=Math.max(e.slow,.25);
  e.actionTime=Math.max(0,e.actionTime-dt);
  advanceAnimation(e,dt);
  if(e.actionTime<=0&&!e.dashing)e.action='idle';
  for(const type of ['attack','signature','defence'] as const){
    const heldKey=`${type}Held` as const;
    if(input[type])bufferAction(e,type,input,match.elapsed,e[heldKey]);
    else if(e[heldKey]&&e.buffered?.[type]?.repeat)delete e.buffered[type];
    e[heldKey]=!!input[type];
  }
  if(input.interact&&!e.interactHeld)bufferAction(e,'interact',input,match.elapsed);
  e.interactHeld=!!input.interact;
  if(e.buffered){
    for(const type of ['attack','signature','defence','interact'] as const){
      if((e.buffered[type]?.until??Infinity)<match.elapsed)delete e.buffered[type];
    }
  }
  // A feint can cancel the first third of windup, but the committed swing
  // and recovery leave an opponent a real opening.
  const queuedDefence=e.buffered?.defence;
  if(queuedDefence&&e.defenceCd<=0&&e.stun<=.1&&!e.dashing&&
    (e.actionTime<=0||(e.pending&&e.animation.progress<.34))){
    aimAction(match,e,'defence',queuedDefence,input);if(e.pending)clearWarn(match,e);e.pending=undefined;
    delete e.buffered!.defence;defend(match,e,Math.hypot(input.x,input.y)>.1?Math.atan2(input.y,input.x):undefined);
  }
  if(e.pending){
    // Explicit aim can fine-tune early windup. Lock committed aim later so
    // opponents can still read the telegraph and dodge.
    if(e.animation.progress<.48){
      const assist=e.pending.assistTarget?match.entities.find(t=>t.id===e.pending!.assistTarget&&t.alive&&
        visibleFrom(match,e,t)&&!rayBlocked(match,e,t)):undefined;
      const explicit=input.aimX!==undefined&&input.aimY!==undefined;
      const point=explicit?{x:input.aimX!,y:input.aimY!}:assist;
      if(point&&distance(e,point)>3){
        const desired=angleTo(e,point);
        const delta=Math.atan2(Math.sin(desired-e.pending.angle),Math.cos(desired-e.pending.angle));
        if(explicit||Math.abs(delta)<.85)e.pending.angle+=clamp(delta,-dt*5,dt*5);
        e.animation.angle=e.pending.angle;e.angle=e.pending.angle;
      }
    }
    const warn=match.fx.find(f=>f.kind==='warn'&&f.owner===e.id&&f.ttl>0&&!f.trigger);
    if(warn){
      let center:Point=e;
      if(warn.angle!==undefined)warn.angle=e.pending.angle;
      else if(e.pending.type==='signature'){
        const field=fieldSignatureFor(e);
        if(field)center=projectedCenter(match,e,e.pending.angle,field.length,8);
        else if(e.beastId==='boom_frog'||e.beastId==='ash_phoenix')
          center=projectedCenter(match,e,e.pending.angle,diveDimensions(e).length,e.radius);
      }
      warn.x=center.x;warn.y=center.y;
    }
    e.pending.delay-=dt;
    if(e.pending.delay<=0){
      const pending=e.pending;e.pending=undefined;
      animationPhase(e,'active',pending.type==='signature'?.18:pending.type==='throw'?.05:.075);
      if(pending.type==='throw')resolveThrow(match,e,pending.angle);
      else resolveAttack(match,e,pending.type,pending.angle);
    }
  }
  if(!e.pending&&!e.dashing&&e.stun<=0) {
    if(input.aimX!==undefined&&input.aimY!==undefined&&distance(e,{x:input.aimX,y:input.aimY})>3){
      e.angle=angleTo(e,{x:input.aimX,y:input.aimY});
    }else if(Math.hypot(input.x,input.y)>.1)e.angle=Math.atan2(input.y,input.x);
    if(e.actionTime<=0&&(e.guard<=0||e.animation.action==='defence')){
      const next = e.buffered?.signature&&e.signatureCd<=0?'signature':
        e.buffered?.interact?'interact':e.buffered?.attack&&e.attackCd<=0?'attack':undefined;
      if(next&&e.buffered?.[next]){
        if(e.animation.action==='defence'){e.guard=0;e.perfectGuard=0;}
        const queued=e.buffered[next]!;
        aimAction(match,e,next,queued,input);
        delete e.buffered[next];
        if(next==='interact')interact(match,e);
        else beginAttack(match,e,next,queued.aimX===undefined||queued.aimY===undefined);
      }
    }
  }
  const length=Math.max(1,Math.hypot(input.x,input.y));
  let speed=byId(e.beastId).speed*1.65*(1+e.mutations.speed*.08+e.talents.agility*.05);
  if(e.pending)speed*=e.pending.type==='signature'?.52:.8;
  if(e.guard>0&&e.beastId!=='honk_goose')speed*=.5;
  if(e.stun>0)speed*=.25;
  if(e.slow>0)speed*=.6;
  if(e.holding)speed*=.98;
  const decay=Math.exp(-dt*8);
  const oldX=e.x,oldY=e.y;
  // Ground acceleration is quick and bounded; release brakes faster than inertia.
  const steer=Math.hypot(input.x,input.y)>.06;
  const response=1-Math.exp(-dt*(steer?25:36));
  const wantX=steer?input.x/length*speed:0,wantY=steer?input.y/length*speed:0;
  e.moveVx+=(wantX-e.moveVx)*response;e.moveVy+=(wantY-e.moveVy)*response;
  if(!steer&&Math.hypot(e.moveVx,e.moveVy)<1){e.moveVx=0;e.moveVy=0;}
  if(e.dashing){e.moveVx=0;e.moveVy=0;advanceDash(match,e,dt);}else{
    move(match,e,(e.moveVx+e.vx)*dt,(e.moveVy+e.vy)*dt);
    if(Math.abs(e.x-oldX)<.01)e.moveVx=0;
    if(Math.abs(e.y-oldY)<.01)e.moveVy=0;
  }
  e.vx*=decay;e.vy*=decay;
  // Push apart overlapping beasts without overriding solid cover.
  for(const t of match.entities){
    if(!t.alive||t.id===e.id)continue;
    const d=distance(e,t);
    const min=(e.radius+t.radius)*.78;
    if(d<min){
      const angle=d>.1?angleTo(t,e):e.angle+Math.PI;
      const amount=Math.min(12,(min-d)*.5);
      move(match,e,Math.cos(angle)*amount,Math.sin(angle)*amount);
    }
  }
  if(!Number.isFinite(e.x)||!Number.isFinite(e.y)){e.x=oldX;e.y=oldY;}
  e.concealed=match.elapsed>=e.revealUntil&&!e.dashing&&match.concealments.some(zone=>distance(zone,e)<zone.radius);
  if(e.alive)gatherLoot(match,e);
  // Outside the moving zone is dangerous, but a beast can cross its edge
  // and escape back to safety. Mutation armor cannot absorb storm damage.
  if(!safePoint(match,e))hurt(match,e,(5+match.phase*1.8)*dt);
  if(match.elapsed>=BATTLE_DURATION)hurt(match,e,(35+(match.elapsed-BATTLE_DURATION)*16)*dt);
}
const EMPTY_INPUT:Input={x:0,y:0};
/** dt is seconds. A human input map controls room seats while empty seats use bots. */
export function stepMatch(match:Match,input:Input,dt:number,humanInputs?:ReadonlyMap<string,Input>){
  if(match.finished||!Number.isFinite(dt)||dt<=0)return;
  // Bounded substeps keep throws, narrow passages and knockback consistent at low FPS.
  let remaining=Math.min(dt,.25);
  while(remaining>0&&!match.finished){
    const tick=Math.min(remaining,1/30);
    remaining-=tick;
    match.elapsed+=tick;updatePhase(match);
    for(const e of match.entities){
      const human=humanInputs ? humanInputs.get(e.id) : e.id==='player' ? input : undefined;
      e.botControlled=human===undefined;
    }
    for(const e of match.entities){
      if(!e.alive){advanceAnimation(e,tick);continue;}
      const human=humanInputs ? humanInputs.get(e.id) : e.id==='player' ? input : undefined;
      const controls=human??botInput(match,e,tick);
      tickEntity(match,e,controls??EMPTY_INPUT,tick);
    }
    updateProps(match,tick);updateEffects(match,tick);updateCaches(match,tick,mapFor(match));
    const survivors=match.entities.filter(e=>e.alive);
    if(survivors.length<=1){match.finished=true;match.winner=survivors[0]?.id??null;}
  }
}
