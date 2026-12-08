import { BEASTS, MAP, mapFor, visibleFrom, type Entity, type Match, type Obstacle } from './simulation';
import { beastArt, drawBeastFrame, environmentArt, type BeastPose, type BeastView } from './art';

export { loadMenagerieArt } from './art';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const abilityColor = (id: string) => BEASTS.find(beast => beast.id === id)?.color;
const HONK_COLOR = abilityColor('honk_goose');
const EMBER_COLOR = abilityColor('boom_frog');
const STONE_COLOR = abilityColor('rock_tortoise');
const RIFT_COLOR = abilityColor('stretchy_ferret');
const CLAW_COLOR = abilityColor('punch_crab');
const THORN_COLOR = abilityColor('bramble_boar');
const PRISM_COLOR = abilityColor('crystal_drake');
const JADE_COLOR = abilityColor('jade_serpent');
const ASH_COLOR = abilityColor('ash_phoenix');
const NIGHT_COLOR = abilityColor('lunar_wolf');
const Y_SCALE = .84;
const ease = (v: number) => Math.max(0, Math.min(1, v));
const noise = (n: number) => (Math.sin(n * 127.1 + 311.7) * 43758.5453 % 1 + 1) % 1;
const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const smooth=(v:number)=>{const t=ease(v);return t*t*(3-2*t);};
function sparkStar(c:Ctx,x:number,y:number,r:number,inner:number,arms:number,angle:number,color:string) {
  c.beginPath();
  for(let i=0;i<arms*2;i++){
    const a=angle+i*Math.PI/arms, d=i%2?inner:r;
    const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d;
    if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
  }
  c.closePath();c.fillStyle=color;c.fill();
}


function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, stroke?: string, width = 1, rotation = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), rotation, 0, TAU);
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string, stroke?: string, width = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(w / 2, h / 2, r));
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function line(c: Ctx, points: [number, number][], color: string, width = 2) {
  c.beginPath();
  points.forEach(([x, y], index) => index ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
}

/** A soft projected shadow underneath a grounded sprite, independent of its gait. */
function groundShadow(c: Ctx, x: number, y: number, radius: number, opacity = .42, depth = .54) {
  c.save();
  c.translate(x, y);
  c.scale(1, depth);
  const gradient = c.createRadialGradient(0, 0, radius * .22, 0, 0, radius);
  gradient.addColorStop(0, `rgba(10,9,15,${opacity})`);
  gradient.addColorStop(.63, `rgba(14,12,21,${opacity * .65})`);
  gradient.addColorStop(1, 'rgba(14,12,21,0)');
  c.fillStyle = gradient;
  c.fillRect(-radius, -radius, radius * 2, radius * 2);
  c.restore();
}

function glow(c: Ctx, x: number, y: number, radius: number, stops: [string, string, string]) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, stops[0]);
  gradient.addColorStop(.36, stops[1]);
  gradient.addColorStop(1, stops[2]);
  c.fillStyle = gradient;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

interface Gait {
  height: number;
  stride: number;
  bounce: number;
  lean: number;
  hover?: number;
}

const GAITS: Record<string, Gait> = {
  rock_tortoise: { height: 61, stride: 75, bounce: 1.8, lean: .055 },
  honk_goose: { height: 69, stride: 85, bounce: 3.5, lean: .085 },
  stretchy_ferret: { height: 56, stride: 94, bounce: 4.1, lean: .09 },
  boom_frog: { height: 60, stride: 92, bounce: 7.5, lean: .053 },
  punch_crab: { height: 59, stride: 68, bounce: 2.7, lean: .052 },
  lantern_moth: { height: 66, stride: 68, bounce: 2.1, lean: .075, hover: 9 },
  bramble_boar: { height: 65, stride: 83, bounce: 4.2, lean: .065 },
  ink_otter: { height: 60, stride: 80, bounce: 4.4, lean: .09 },
  frost_wyrm: {height:68,stride:91,bounce:2.1,lean:.08,hover:5},
  thunder_ram: {height:65,stride:79,bounce:4.8,lean:.093},
  sand_scorpion: {height:57,stride:72,bounce:2.1,lean:.045},
  jade_serpent: {height:64,stride:96,bounce:1.9,lean:.12},
  crystal_drake: {height:68,stride:79,bounce:3.0,lean:.065},
  ash_phoenix: {height:72,stride:88,bounce:2.8,lean:.09,hover:11},
  lunar_wolf: {height:59,stride:92,bounce:4.4,lean:.11},
  mire_golem: {height:72,stride:71,bounce:2.5,lean:.067},
};

interface Facing { view: BeastView; flip: boolean; sector?:number }
function sectorOf(angle:number) {
  // 0 faces the viewer (+y), then proceed clockwise towards screen right.
  return (Math.round((Math.PI/2-angle)/(Math.PI/4))%8+8)%8;
}
function facing(angle: number, last?: Facing): Facing {
  let sector=sectorOf(angle);
  if(last?.sector!==undefined) {
    const centre=Math.PI/2-last.sector*Math.PI/4;
    // Five authored images plus mirrored diagonals/sides give eight true
    // facings. A 4.5-degree hysteresis prevents edge-to-edge sprite chatter.
    if(Math.abs(angleDelta(centre,angle))<Math.PI/8+.079) sector=last.sector;
  }
  const view=Math.min(sector,8-sector) as BeastView;
  return {view,flip:sector>4,sector};
}

interface Pose {
  x: number;
  y: number;
  phase: number;
  move: number;
  angle: number;
  direction: Facing;
  turn: number;
  turnRate: number;
  velX: number;
  velY: number;
  speed: number;
  accel: number;
  trailX?: number;
  trailY?: number;
  anim: Entity['animation'];
  forceFrame?: 'strike'|'hit'|'guard';
}

const MOTION: Record<string,{load:number;push:number;lift:number;lean:number;guard:number}> = {
  rock_tortoise: {load:.16,push:8,lift:1,lean:.035,guard:.16},
  honk_goose: {load:.05,push:9,lift:8,lean:.12,guard:.04},
  stretchy_ferret: {load:.14,push:16,lift:4,lean:.13,guard:.07},
  boom_frog: {load:.22,push:12,lift:19,lean:.035,guard:.17},
  punch_crab: {load:.10,push:9,lift:2,lean:.07,guard:.11},
  lantern_moth: {load:.06,push:5,lift:5,lean:.09,guard:.04},
  bramble_boar: {load:.13,push:12,lift:3,lean:.10,guard:.12},
  ink_otter: {load:.10,push:12,lift:7,lean:.15,guard:.07},
  frost_wyrm: {load:.08,push:8,lift:7,lean:.09,guard:.05},
  thunder_ram: {load:.17,push:15,lift:5,lean:.14,guard:.13},
  sand_scorpion: {load:.12,push:11,lift:2,lean:.07,guard:.10},
  jade_serpent: {load:.15,push:14,lift:3,lean:.17,guard:.09},
  crystal_drake: {load:.13,push:9,lift:5,lean:.08,guard:.14},
  ash_phoenix: {load:.10,push:15,lift:24,lean:.17,guard:.06},
  lunar_wolf: {load:.17,push:17,lift:8,lean:.16,guard:.08},
  mire_golem: {load:.19,push:9,lift:1,lean:.08,guard:.20},
};

// Contact / passing / opposite contact / opposite passing. Idle is a stop pose,
// not a substitute for an in-between stride.
const WALK_KEYS = ['walk-a','walk-c','walk-b','walk-d'] as const;
function walkFrame(phase: number, movement: number): BeastPose {
  return movement<.055?'idle':WALK_KEYS[Math.round(phase*4)%4];
}
interface WalkBlend { frame: BeastPose; neighbor: BeastPose; mix: number }
function sampleWalk(phase:number, movement:number):WalkBlend {
  if(movement<.055)return {frame:'idle',neighbor:'idle',mix:0};
  const key=phase*4, dominant=Math.round(key), offset=key-dominant;
  const frame=WALK_KEYS[(dominant+4)%4];
  const neighbor=WALK_KEYS[(dominant+(offset<0?-1:1)+4)%4];
  // A very short in-silhouette color transition eases the authored key poses.
  // It never draws a second translucent silhouette or floating duplicate legs.
  const mix=ease((Math.abs(offset)-.12)/.38)*.32*movement;
  // Introduce/retract a little of the stationary shape in the low-speed
  // band, so movement begins and ends on the same planted contact plane.
  if(movement<.19)return {frame,neighbor:'idle',mix:.28*(1-ease((movement-.055)/.135))};
  return {frame,neighbor,mix};
}
let gaitScratch:HTMLCanvasElement|undefined;
function gaitBlendImage(id:string,view:BeastView,blend:WalkBlend) {
  const main=beastArt(id,view,blend.frame);
  if(blend.mix<=.015||blend.frame===blend.neighbor)return undefined;
  const second=beastArt(id,view,blend.neighbor);
  const canvas=gaitScratch??(gaitScratch=document.createElement('canvas'));
  const scale=Math.min(1,192/Math.max(main.naturalHeight,main.naturalWidth));
  const w=Math.max(1,Math.round(main.naturalWidth*scale)),h=Math.max(1,Math.round(main.naturalHeight*scale));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d')!;
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,w,h);
  drawBeastFrame(ctx,main,0,0,w,h);
  ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=blend.mix;
  drawBeastFrame(ctx,second,0,0,w,h);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  return canvas;
}

function drawBeast(
  c: Ctx, id: string, direction: Facing, frame: BeastPose, height: number,
  alpha = 1, forwardContact = 5.5, blend?: WalkBlend,
) {
  const sprite = beastArt(id, direction.view, frame);
  const width = height * sprite.naturalWidth / sprite.naturalHeight;
  c.save();
  c.globalAlpha *= alpha;
  if (direction.flip) c.scale(-1, 1);
  // Extracted frames share a padded, bottom-aligned canvas. The forward
  // contact point in a steep 3/4 view sits slightly ahead of the hitbox centre.
  const footContact = height * .05 + forwardContact;
  const blended=blend?gaitBlendImage(id,direction.view,blend):undefined;
  if(blended)c.drawImage(blended,-width/2,-height+footContact,width,height);
  else drawBeastFrame(c,sprite,-width/2,-height+footContact,width,height);
  c.restore();
}

const portraitSizes = new WeakMap<HTMLCanvasElement, { width: number; height: number }>();
export function drawBeastPortrait(canvas: HTMLCanvasElement, beastId: string) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const bounds = canvas.getBoundingClientRect();
  const previousSize = portraitSizes.get(canvas);
  const w = bounds.width || previousSize?.width || canvas.width || 120;
  const h = bounds.height || previousSize?.height || canvas.height || 100;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  portraitSizes.set(canvas, { width: w, height: h });
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  glow(c, w * .5, h * .48, Math.min(w, h) * .55, ['#d9b8793e', '#8c745124', '#15172500']);
  if (canvas.classList.contains('mg-hud-portrait')) {
    const face = beastArt(beastId, 0, 'idle');
    const centerY: Record<string, number> = {
      honk_goose: .33, rock_tortoise: .43, boom_frog: .39, punch_crab: .44,
      lantern_moth: .34, stretchy_ferret: .35, bramble_boar: .43, ink_otter: .37,
      frost_wyrm:.34,thunder_ram:.39,sand_scorpion:.46,jade_serpent:.32,crystal_drake:.39,ash_phoenix:.34,lunar_wolf:.36,mire_golem:.38,
    };
    const scale = Math.min(w, h) / (Math.min(face.naturalWidth, face.naturalHeight) * .74);
    const imageW = face.naturalWidth * scale, imageH = face.naturalHeight * scale;
    drawBeastFrame(c,face,(w-imageW)/2,h/2-imageH*(centerY[beastId]??.42),imageW,imageH);
    return;
  }
  const sprite = beastArt(beastId, 1, 'idle');
  const height = Math.min(h * .89, w * .88 * sprite.naturalHeight / sprite.naturalWidth);
  c.translate(w * .5, h * .93);
  groundShadow(c, 0, -2, Math.min(w, h) * .32, .55, .28);
  drawBeast(c, beastId, { view: 1, flip: false }, 'idle', height, 1, 0);
}

const PROP_SIZES: Record<string, number> = { pot: 35, cask: 43, weight: 27, valve: 49, gong: 57 };

function drawProp(c: Ctx, kind: string, x: number, y: number, t: number, fuse?: number, thrown = false) {
  const sprite = environmentArt(`prop-${kind}`);
  const height = PROP_SIZES[kind] ?? 36;
  const width = height * sprite.naturalWidth / sprite.naturalHeight;
  c.save();
  c.translate(x, y);
  groundShadow(c, 0, 0, width * .57, .4, .46);
  c.scale(1, 1 / Y_SCALE);
  if (fuse !== undefined || thrown) c.rotate(Math.sin(t * (fuse !== undefined ? 32 : 15)) * .17);
  c.drawImage(sprite, -width / 2, -height, width, height);
  if (fuse !== undefined) {
    c.globalCompositeOperation = 'screen';
    glow(c, width * .16, -height + 3, 13 + Math.sin(t * 29) * 3, ['#fff8ba', '#ffc43d99', '#ef641d00']);
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 5; i++) {
      const phase = (t * 4 + i * .21) % 1;
      const angle = i * 2.39;
      ellipse(c, width * .16 + Math.cos(angle) * phase * 13, -height + 1 - phase * 15, 1, 1, '#fff4a6');
    }
  }
  c.restore();
}

type LootKind = Match['loot'][number]['kind'];

const LOOT_STYLE: Record<LootKind, { light: string; color: string; dark: string }> = {
  health: {light:'#d7ffce', color:'#73cf7e', dark:'#32654f'},
  fang: {light:'#ffd8a0', color:'#ee9855', dark:'#8c493d'},
  hide: {light:'#fff2cd', color:'#d6b46a', dark:'#796140'},
  haste: {light:'#e0fbff', color:'#7ad8f0', dark:'#326b94'},
};

function drawLoot(c: Ctx, kind: LootKind, x: number, y: number, t: number, motion: boolean) {
  const style=LOOT_STYLE[kind];
  const bob=motion ? Math.sin(t*3+x*.023+y*.01)*2.2 : 0;
  c.save();
  c.translate(x,y);
  groundShadow(c,0,1,15,.44,.62);
  glow(c,0,-2,25,[style.color+'52',style.color+'25',style.color+'00']);
  ellipse(c,0,0,11,11,'#252b31a8',style.color,1.25);
  ellipse(c,0,0,7,7,'#ffffff00','#f0d9a78c',.8);
  c.scale(1,1/Y_SCALE);
  c.translate(0,-15+bob);
  const gem=c.createLinearGradient(-9,-9,8,10);
  gem.addColorStop(0,style.light);gem.addColorStop(.53,style.color);gem.addColorStop(1,style.dark);
  c.beginPath();
  c.moveTo(-10,-7);c.lineTo(-5,-12);c.lineTo(6,-12);c.lineTo(10,-7);c.lineTo(9,6);c.lineTo(0,11);c.lineTo(-9,6);c.closePath();
  c.fillStyle=gem;c.fill();c.lineWidth=1.35;c.strokeStyle='#2f302b';c.stroke();
  c.beginPath();c.moveTo(-10,-7);c.lineTo(10,-7);c.lineTo(6,-12);c.lineTo(-5,-12);c.closePath();c.fillStyle=style.light+'a8';c.fill();
  line(c,[[-8,-6],[-8,5],[0,9]],style.light+'b8',.85);
  c.strokeStyle='#fff8e6';c.fillStyle='#fff8e6';c.lineWidth=2;c.lineCap='round';c.lineJoin='round';
  if(kind==='health'){
    line(c,[[-4,-1],[4,-1]],'#fff8e6',2.3);line(c,[[0,-5],[0,3]],'#fff8e6',2.3);
  } else if(kind==='fang'){
    c.beginPath();c.moveTo(-4,-5);c.quadraticCurveTo(4,-7,5,-2);c.quadraticCurveTo(5,2,0,6);c.lineTo(1,-1);c.lineTo(-1,-2);c.closePath();c.fill();
  } else if(kind==='hide'){
    c.beginPath();c.moveTo(-4,-5);c.lineTo(4,-5);c.lineTo(4,0);c.quadraticCurveTo(3,4,0,6);c.quadraticCurveTo(-3,4,-4,0);c.closePath();c.stroke();
  } else {
    c.beginPath();c.moveTo(1,-6);c.lineTo(-4,0);c.lineTo(0,0);c.lineTo(-1,6);c.lineTo(5,-2);c.lineTo(1,-2);c.closePath();c.fill();
  }
  c.restore();
}

type Arena = ReturnType<typeof mapFor>;
interface Gate { x: number; y: number; w: number; h: number }
interface Fixture { sprite: string; x: number; y: number; width: number; light?: boolean }
interface SceneDecor { fixtures: Fixture[]; gates: Gate[] }

const wallKind = (kind: Obstacle['kind']) => kind === 'wall' || kind === 'fence' || kind === 'bars';
const isHorizontal = (o: Obstacle) => o.w >= o.h;

function backWallFor(arena: Arena, wall: Obstacle) {
  return arena.rooms.find(room =>
    Math.abs(room.y - (wall.y + wall.h)) <= 22 &&
    Math.min(room.x + room.w, wall.x + wall.w) - Math.max(room.x, wall.x) > 20);
}

function buildDecor(arena: Arena, arenaId: string): SceneDecor {
  const fixtures: Fixture[] = [];
  const gates: Gate[] = [];
  const zoo = arenaId === 'zoo';
  for (const room of arena.rooms) {
    // Mount decor only on actual wall/fence footprints, so decorative artwork cannot
    // accidentally imply collision in a traversable lane.
    const rear = arena.obstacles.filter(o => wallKind(o.kind) && isHorizontal(o) && o.w >= 40 &&
      Math.abs(room.y - (o.y + o.h)) <= 22 &&
      Math.min(room.x + room.w, o.x + o.w) - Math.max(room.x, o.x) > 30);
    let fixtureIndex = 0;
    for (const wall of rear) {
      const left = Math.max(room.x, wall.x), right = Math.min(room.x + room.w, wall.x + wall.w);
      const span = right - left;
      const count = Math.max(1, Math.floor(span / (room.outdoor ? 150 : 105)));
      for (let index = 0; index < count; index++) {
        const x = left + (index + .5) * span / count;
        const y = wall.y + wall.h - .5;
        if (room.outdoor) {
          // Outdoor foliage and fixtures root on the far edge of the boundary.
          if (fixtureIndex % 2 === 0) {
            const sprite = zoo ? (fixtureIndex % 4 === 0 ? 'decor-tree' : 'decor-plant') : 'decor-lantern';
            fixtures.push({sprite, x, y: zoo ? wall.y + 3 : y, width: zoo ? 52 : 18, light: !zoo});
          }
          fixtureIndex++;
        } else {
          const decor = fixtureIndex++ % 3 === 1 && span / count >= 85;
          if (decor) {
            const sprite = room.id === 'powder' || room.id === 'boiler' ? 'decor-hearth' :
              room.id === 'glasshouse' && zoo ? 'decor-plant' : zoo ? 'decor-shelf' : 'decor-prison';
            fixtures.push({sprite, x, y, width: 65, light: sprite === 'decor-hearth'});
          } else fixtures.push({sprite: 'decor-lantern', x, y: y - 3, width: 20, light: true});
        }
      }
    }
    if (room.outdoor) continue;
    // Find genuine doorway gaps in the foreground boundaries. Outdoor entrances
    // use their fence/cage segments and have no stone arch overhead.
    const boundary = room.y + room.h;
    const edges = arena.obstacles.filter(o => o.kind === 'wall' && isHorizontal(o) &&
      Math.abs(o.y + o.h / 2 - boundary) <= 24 &&
      Math.min(room.x + room.w, o.x + o.w) > Math.max(room.x, o.x))
      .sort((a, b) => a.x - b.x);
    for (let i = 0; i + 1 < edges.length; i++) {
      const a = edges[i], b = edges[i + 1];
      const left = a.x + a.w, right = b.x, gap = right - left;
      if (gap < 68 || gap > 155 || left < room.x - 4 || right > room.x + room.w + 4) continue;
      gates.push({x: left, y: a.y, w: gap, h: Math.min(a.h, b.h)});
    }
  }
  return {fixtures, gates};
}

function drawFixture(c: Ctx, item: Fixture, t: number) {
  const sprite = environmentArt(item.sprite);
  const width = item.width;
  const height = width * sprite.naturalHeight / sprite.naturalWidth / Y_SCALE;
  const baseline = item.y + .5;
  c.drawImage(sprite, item.x - width / 2, baseline - height, width, height);
  if (item.light) {
    c.save();
    c.globalCompositeOperation = 'screen';
    glow(c, item.x, baseline - height * (item.sprite === 'decor-hearth' ? .23 : .42), item.sprite === 'decor-hearth' ? 29 : 18 + Math.sin(t * 3.7 + item.x) * 2,
      ['#ffd488aa', '#e6893e38', '#a85d1d00']);
    c.restore();
  }
}

function drawArch(c: Ctx, gate: Gate, me: Entity) {
  const image = environmentArt('arch-h');
  const width = gate.w + 20;
  const height = Math.min(85, width * image.naturalHeight / image.naturalWidth / Y_SCALE);
  const x = gate.x - 10, y = gate.y + gate.h;
  c.save();
  if (me.x > x && me.x < x + width && Math.abs(me.y - y) < 78) c.globalAlpha = .46;
  c.drawImage(image, x, y - height, width, height);
  c.restore();
}

function coverImage(obstacle: Obstacle): string {
  if (obstacle.skin) return obstacle.skin;
  if (obstacle.kind === 'crate' || obstacle.kind === 'pillar' || obstacle.kind === 'rock') return `cover-${obstacle.kind}`;
  return `cover-${obstacle.kind}-${obstacle.w >= obstacle.h ? 'h' : 'v'}`;
}

const COVER_HEIGHT: Record<string, number> = {
  counter: 36, planter: 42, booth: 52, boiler: 64, pillar: 46, crate: 27, rock: 28,
  'decor-tree': 88, 'decor-bench': 34, 'decor-cage': 58, 'decor-prison': 48,
};

interface DepthItem { y: number; draw: () => void }

interface ImageCrop { x: number; y: number; w: number; h: number }
const wallCrops = new WeakMap<HTMLImageElement, ImageCrop>();

/** Art sheets retain transparent safety padding. Trim that padding before tiling continuous walls. */
function wallCrop(image: HTMLImageElement): ImageCrop {
  const existing = wallCrops.get(image);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width, top = canvas.height, right = 0, bottom = 0;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] < 24) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  const valid = right >= left && bottom >= top;
  const crop = valid ? { x: left, y: top, w: right - left + 1, h: bottom - top + 1 } :
    { x: 0, y: 0, w: canvas.width, h: canvas.height };
  wallCrops.set(image, crop);
  return crop;
}

function wallArt(c: Ctx, arena: Arena, o: Obstacle, me: Entity, objects: DepthItem[]) {
  const horizontal = isHorizontal(o);
  const suffix = horizontal ? 'h' : 'v';
  const image = environmentArt(o.skin ?? (
    o.kind === 'fence' || o.kind === 'bars' ? `wall-${o.kind}-${suffix}` : `wall-${suffix}`));
  const crop = wallCrop(image);
  const rear = horizontal ? backWallFor(arena, o) : undefined;
  const isOuterEdge = horizontal && o.y + o.h > arena.height - 40;
  // Walls keep high faces on indoor far edges; outdoor fences and prison bars
  // keep their see-through height, while front stone walls are cut away.
  const projection = o.kind === 'fence' ? 26 : o.kind === 'bars' ? 42 :
    horizontal ? (rear && !rear.outdoor ? 52 : isOuterEdge ? 8 : 14) : 33;
  const length = horizontal ? o.w : o.h;
  const count = Math.max(1, Math.ceil(length / (horizontal ? 108 : 100)));
  for (let i = 0; i < count; i++) {
    const x = horizontal ? o.x + length / count * i : o.x;
    const y = horizontal ? o.y : o.y + length / count * i;
    const width = horizontal ? length / count : o.w;
    const height = horizontal ? o.h : length / count;
    const bottom = y + height;
    objects.push({ y: bottom, draw: () => {
      c.save();
      if (me.x > x - 10 && me.x < x + width + 10 && me.y < bottom && me.y > y - projection - 16) c.globalAlpha = .52;
      if (!horizontal && x > arena.width / 2) {
        c.translate(x + width / 2, 0);
        c.scale(-1, 1);
        c.drawImage(image, crop.x, crop.y, crop.w, crop.h,
          -width / 2 - 1.3, y - projection, width + 2.6, height + projection);
      } else c.drawImage(image, crop.x, crop.y, crop.w, crop.h,
        x - 1.3, y - projection, width + 2.6, height + projection);
      c.restore();
    }});
  }
}

function obstacleArt(c: Ctx, o: Obstacle, me: Entity) {
  const image = environmentArt(coverImage(o));
  const projection = COVER_HEIGHT[o.skin ?? o.kind] ?? COVER_HEIGHT[o.kind] ?? 32;
  c.save();
  const obstructsLocal = me.x > o.x - 12 && me.x < o.x + o.w + 12 && me.y < o.y + o.h && me.y > o.y - projection - 20;
  if (obstructsLocal) c.globalAlpha = .57;
  c.drawImage(image, o.x, o.y - projection, o.w, o.h + projection);
  c.restore();
}

function tileArea(c: Ctx, image: HTMLImageElement, x: number, y: number, width: number, height: number, patch = 176, mirror = false) {
  c.save();
  c.beginPath();
  c.rect(x, y, width, height);
  c.clip();
  const border = mirror ? 0 : Math.max(1, Math.round(Math.min(image.naturalWidth, image.naturalHeight) * .007));
  const sourceWidth = image.naturalWidth - border * 2;
  const sourceHeight = image.naturalHeight - border * 2;
  for (let iy = 0; iy < height; iy += patch) {
    for (let ix = 0; ix < width; ix += patch) {
      if (mirror) {
        const flipX = (Math.round(ix / patch) + Math.floor(x / patch)) % 2 !== 0;
        const flipY = (Math.round(iy / patch) + Math.floor(y / patch)) % 2 !== 0;
        c.save();
        c.translate(x + ix + (flipX ? patch : 0), y + iy + (flipY ? patch : 0));
        c.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        c.drawImage(image, border, border, sourceWidth, sourceHeight, 0, 0, patch, patch);
        c.restore();
      } else c.drawImage(image, border, border, sourceWidth, sourceHeight, x + ix, y + iy, patch, patch);
    }
  }
  c.restore();
}

export class MenagerieView {
  private readonly ctx: Ctx;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private cx = MAP.width / 2;
  private cy = MAP.height / 2;
  private zoom = 1;
  private t = 0;
  private fresh = true;
  private lastElapsed = 0;
  private localPlayerId = '';
  private armorStyle?:{id:string;armorColor:string;hue:number};
  private lastPlayerHp?: number;
  private lastPlayerDamage?: number;
  private lastPlayerKos?: number;
  private shake = 0;
  private shakeAngle=0;
  private impactPulse=0;
  private hurtFlash = 0;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly strides = new Map<string, Pose>();
  private readonly hitStops = new Map<string,{until:number;started:boolean;role:'strike'|'hit'|'guard'}>();
  private readonly impactStops = new Map<number,number>();
  private seenHit = 0;
  private arenaId = '';
  private readonly floorCache = new Map<string, HTMLCanvasElement>();
  private readonly decorCache = new Map<string, SceneDecor>();
  private concealPlant?: HTMLCanvasElement;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d', { alpha: false });
    if (!c) throw new Error('A 2D canvas is required for the Menagerie.');
    this.ctx = c;
    c.imageSmoothingQuality = 'high';
  }

  setArmorStyle(style?:{id:string;armorColor:string;hue:number}){this.armorStyle=style?.id==='standard'?undefined:style;}

  screenToWorld(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: this.cx + (clientX - rect.left - this.width / 2 - this.viewOffsetX) / this.zoom,
      y: this.cy + (clientY - rect.top - this.height / 2 - this.viewOffsetY) / (this.zoom * Y_SCALE),
    };
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.width * this.dpr), h = Math.round(this.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx.imageSmoothingQuality = 'high';
    }
    // At 16:9, frame one room plus the adjacent threshold. Keep combat scale on ultrawide phones.
    this.zoom = Math.max(this.width / 730, this.height / 420);
  }

  private drawFloor(arena: Arena, arenaId: string, decor: SceneDecor) {
    let art = this.floorCache.get(arenaId);
    if (!art) {
      const scale = 1.5;
      const floor = document.createElement('canvas');
      floor.width = Math.round(arena.width * scale);
      floor.height = Math.round(arena.height * scale);
      const c = floor.getContext('2d')!;
      c.scale(scale, scale);
      c.imageSmoothingQuality = 'high';
      const outdoor = arenaId === 'zoo' ? 'floor-grass' : 'floor-yard';
      // Cobblestone paths visibly connect the roofless pens and indoor halls.
      tileArea(c, environmentArt('floor-cobble'), 0, 0, arena.width, arena.height, 208, true);
      c.fillStyle = '#11132324';
      c.fillRect(0, 0, arena.width, arena.height);

      for (const room of arena.rooms) {
        const floorName = room.outdoor
          ? room.id === 'ring' ? 'floor-cobble' : room.id === 'boiler' ? 'floor-gravel' : outdoor
          : arenaId === 'prison' && room.id === 'glasshouse' ? 'floor-passage' : `floor-${room.id}`;
        const patch = floorName === 'floor-grass' ? 322 : room.outdoor ? 262 : 176;
        const roomTexture = environmentArt(floorName);
        tileArea(c, roomTexture, room.x, room.y, room.w, room.h, patch, room.outdoor);
        if (room.outdoor && floorName !== 'floor-cobble') {
          // Two gently mixed scales and mirrored edges break the repeating tiling
          // without introducing seams on grass, packed earth or gravel.
          c.save();
          c.globalAlpha = .22;
          c.globalCompositeOperation = 'soft-light';
          tileArea(c, roomTexture, room.x, room.y, room.w, room.h, patch * .67, true);
          c.restore();
        }
        c.save();
        c.beginPath();
        c.rect(room.x, room.y, room.w, room.h);
        c.clip();
        const shade = c.createLinearGradient(room.x, room.y, room.x, room.y + room.h);
        shade.addColorStop(0, room.outdoor ? '#18334a10' : '#17213534');
        shade.addColorStop(.21, '#17213500');
        shade.addColorStop(.77, '#17213500');
        shade.addColorStop(1, room.outdoor ? '#152a3015' : '#12152638');
        c.fillStyle = shade;
        c.fillRect(room.x, room.y, room.w, room.h);
        if (arenaId === 'prison' && floorName === 'floor-gravel') {
          c.fillStyle = '#25354927';
          c.fillRect(room.x, room.y, room.w, room.h);
        }
        if (room.outdoor) {
          const radius = Math.max(room.w, room.h) * .73;
          const colors: [string, string, string] = arenaId === 'zoo'
            ? ['#fff3ba32', '#d6df9121', '#89945500']
            : ['#b9c9e225', '#8398b216', '#778fa300'];
          c.globalCompositeOperation = 'screen';
          glow(c, room.x + room.w * .36, room.y + room.h * .31, radius, colors);
          c.globalCompositeOperation = 'source-over';
        }
        // Gold inlay marks entrances, while the open floor remains available for movement.
        if (!room.outdoor) {
          c.strokeStyle = '#bdb28c37';
          c.lineWidth = 1.2;
          c.strokeRect(room.x + 8, room.y + 8, room.w - 16, room.h - 16);
        }
        if (room.id === 'ring') {
          const x = room.x + room.w / 2, y = room.y + room.h / 2, radius = room.h * .39;
          c.strokeStyle = '#dabc75aa';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(x, y, radius, 0, TAU);
          c.stroke();
          c.lineWidth = 1.2;
          c.beginPath();
          c.arc(x, y, radius + 9, 0, TAU);
          c.stroke();
          for (let i = 0; i < 8; i++) {
            const angle = i * TAU / 8;
            c.save();
            c.translate(x, y);
            c.rotate(angle);
            c.fillStyle = '#c8a46590';
            c.beginPath();
            c.moveTo(radius - 7, 0);
            c.lineTo(radius + 14, -5);
            c.lineTo(radius + 7, 0);
            c.lineTo(radius + 14, 5);
            c.closePath();
            c.fill();
            c.restore();
          }
        }
        c.restore();
      }

      // Warm, broad pools of light spilling from actual lanterns.
      for (const fixture of decor.fixtures) {
        if (!fixture.light) continue;
        c.save();
        c.globalCompositeOperation = 'screen';
        glow(c, fixture.x, fixture.y + 44, 107, ['#ffc2714e', '#e4a26829', '#b5734200']);
        c.restore();
      }

      // Broad canopy shadows give the roofless enclosures a different sense of light.
      for (const obstacle of arena.obstacles) {
        if (obstacle.skin !== 'decor-tree') continue;
        groundShadow(c, obstacle.x + obstacle.w * .68, obstacle.y + obstacle.h * .75,
          obstacle.w * .94, .17, .72);
      }
      // Soft architectural contact shade reads the thickness of wall and furniture footprints.
      for (const obstacle of arena.obstacles) {
        if (!wallKind(obstacle.kind)) continue;
        const shadow = c.createLinearGradient(obstacle.x, obstacle.y + obstacle.h, obstacle.x, obstacle.y + obstacle.h + 18);
        shadow.addColorStop(0, '#0b0d1e55');
        shadow.addColorStop(1, '#0b0d1e00');
        c.fillStyle = shadow;
        c.fillRect(obstacle.x - 1, obstacle.y + obstacle.h, obstacle.w + 2, 18);
      }
      for (const gate of decor.gates) {
        tileArea(c, environmentArt('floor-passage'), gate.x, gate.y, gate.w, gate.h, 176);
        c.fillStyle = '#bba67d15';
        c.fillRect(gate.x, gate.y, gate.w, gate.h);
        c.strokeStyle = '#a68f6155';
        c.lineWidth = 1;
        c.strokeRect(gate.x + 1, gate.y + 1, gate.w - 2, gate.h - 2);
      }
      // Fade the level's rim into its dark miniature-diorama surroundings.
      const edgeWidth = 55;
      const edges = [
        { x: 0, y: 0, w: arena.width, h: edgeWidth, gx: 0, gy: edgeWidth },
        { x: 0, y: arena.height - edgeWidth, w: arena.width, h: edgeWidth, gx: 0, gy: -edgeWidth },
        { x: 0, y: 0, w: edgeWidth, h: arena.height, gx: edgeWidth, gy: 0 },
        { x: arena.width - edgeWidth, y: 0, w: edgeWidth, h: arena.height, gx: -edgeWidth, gy: 0 },
      ];
      for (const edge of edges) {
        const x = edge.gx < 0 ? edge.x + edge.w : edge.x;
        const y = edge.gy < 0 ? edge.y + edge.h : edge.y;
        const g = c.createLinearGradient(x, y, x + edge.gx, y + edge.gy);
        g.addColorStop(0, '#111523a0');
        g.addColorStop(1, '#11152300');
        c.fillStyle = g;
        c.fillRect(edge.x, edge.y, edge.w, edge.h);
      }
      this.floorCache.set(arenaId, floor);
      art = floor;
    }
    this.ctx.drawImage(art, 0, 0, arena.width, arena.height);
  }
  private effects(fx: Match['fx'][number], match: Match, viewer:Entity) {
    const c=this.ctx, p=1-ease(fx.ttl/Math.max(.001,fx.maxTtl)),r=fx.radius||16;
    c.save();c.translate(fx.x,fx.y);c.globalAlpha=Math.min(1,fx.ttl/.12);
    const a=fx.angle??0;
    const kind = fx.kind;
    const color = fx.color ?? '#f8bd78';
    if(kind==='field') {
      const frost=fx.fieldType==='frost', venom=fx.fieldType==='venom';
      const turn=this.reduceMotion?0:this.t*.35;
      const hue=frost?'#b5efff':venom?'#bbdf67':'#9cae7c';
      const core=frost?'#568bb84a':venom?'#5b873c66':'#3b4d3b99';
      const rim=frost?'#a2e4ff':venom?'#9acb65':'#c2d092';
      c.globalAlpha*=ease(fx.ttl/.48);
      glow(c,0,0,r,[core,core,hue+'05']);
      ellipse(c,0,0,r,r,frost?'#a5ecff0b':venom?'#71953f20':'#2d423a33',rim+'b5',1.8);
      c.save();c.strokeStyle=rim+'9c';c.setLineDash([8,6]);c.lineWidth=1.5;
      c.beginPath();c.arc(0,0,r-5,0,TAU);c.stroke();c.restore();
      if(frost) {
        // Six crystalline spokes, broken out near the outer rim.
        for(let i=0;i<6;i++){
          c.save();c.rotate(i*TAU/6+Math.PI/6);
          line(c,[[r*.17,0],[r*.77,0]],'#d8f9ff75',2);
          for(const j of [.48,.67]) line(c,[[r*(j-.12),-r*.10],[r*j,0],[r*(j-.12),r*.10]],'#d8f9ff9d',1.65);
          c.restore();
        }
      } else if(venom) {
        // Acid bubbles breathe rather than flash; distinct toxic green pools.
        for(let i=0;i<10;i++){
          const a=i*TAU/10+noise(i+fx.id), dist=r*(.25+noise(i*13+fx.id)*.58);
          const bob=this.reduceMotion?1:.75+.25*Math.sin(this.t*2.3+i*1.9);
          const x=Math.cos(a)*dist,y=Math.sin(a)*dist;
          ellipse(c,x,y,(3+noise(i+3)*5)*bob,3.3*bob,'#87c35336','#e3e6a76a',1);
        }
      } else {
        // Curving lines spiral inward for the pulling bog; arrows are
        // anchored to the actual trap center.
        for(let i=0;i<4;i++){
          c.save();c.rotate(i*TAU/4+turn);
          c.beginPath();c.moveTo(r*.82,0);c.quadraticCurveTo(r*.60,r*.32,r*.20,r*.10);
          c.strokeStyle='#c1c99485';c.lineWidth=2.3;c.stroke();
          line(c,[[r*.30,r*.04],[r*.20,r*.10],[r*.32,r*.18]],'#e5e6b4a5',2);
          c.restore();
        }
        ellipse(c,0,0,r*.22,r*.22,'#263729a9','#a8b4768d',1.4);
      }
      c.restore();return;
    }
    if(kind==='chain') {
      const target=match.entities.find(e=>e.id===fx.target);
      // A hidden target never becomes visible just because the effect has a
      // network target ID. Render the link only to a legitimately visible one.
      if(!target||!visibleFrom(match,viewer,target)){c.restore();return;}
      const dx=target.x-fx.x,dy=target.y-fx.y,dist=Math.hypot(dx,dy);
      c.rotate(Math.atan2(dy,dx));c.translate(0,-12);
      const points:[number,number][]=[[0,0]];
      for(let i=1;i<8;i++){
        const jitter=(noise(fx.id*29+i*11+(this.reduceMotion?0:Math.floor(this.t*25)))-.5)*20;
        points.push([dist*i/8,jitter*Math.sin(i*Math.PI/8)]);
      }
      points.push([dist,0]);
      c.globalAlpha*=ease(1-p*.65);
      line(c,points,'#dda34d69',8);
      line(c,points,'#fee69a',4);
      line(c,points,'#fff9dc',1.9);
      glow(c,dist,0,23,['#fff9c9b0','#f9cd6e65','#ffc76a00']);
      c.restore();return;
    }
    if(kind==='levelup'||kind==='talent') {
      const personal=fx.owner===this.localPlayerId;
      if(!personal&&kind==='talent'){c.restore();return;}
      const rank=Math.round(fx.damage??1);
      const tint=kind==='levelup'?'#ffe6a2':fx.talent==='power'?'#ffc591':fx.talent==='agility'?'#c5f7ff':'#c7efb1';
      c.globalAlpha*=ease(fx.ttl/.24);
      const span=r*(.45+.66*p);
      c.strokeStyle=tint;c.lineWidth=2.5*(1-p*.55);
      c.beginPath();c.arc(0,0,span,0,TAU);c.stroke();
      for(let i=0;i<8;i++){
        const a=i*TAU/8,x=Math.cos(a)*span,y=Math.sin(a)*span;
        line(c,[[x,y],[x,y-(this.reduceMotion?7:14+8*p)]],tint,1.7);
      }
      c.scale(1,1/Y_SCALE);c.translate(0,-r-25-p*10);
      c.font=personal?'900 16px system-ui, sans-serif':'800 11px system-ui,sans-serif';
      c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#28202a';c.lineWidth=4;
      const label=kind==='levelup'?'LEVEL '+rank:fx.talent!.toUpperCase()+' '+['','I','II','III'][Math.min(3,rank)];
      c.strokeText(label,0,0);c.fillStyle=tint;c.fillText(label,0,0);
      c.restore();return;
    }
    if(kind==='combo'||kind==='clash') {
      const personal=fx.owner===this.localPlayerId||fx.target===this.localPlayerId;
      const combo=kind==='combo';
      const elapsed=fx.maxTtl-fx.ttl;
      const age=(this.impactStops.get(fx.id)??0)>this.t?.026:elapsed;
      const impact=ease(1-age/.34);
      const span=r*(.62+(1-impact)*.42);
      // The bonus and simultaneous strike use different silhouettes: three
      // hooked gold edges versus two opposing silver-gold blade lines.
      if(impact>0) {
        c.save();c.globalAlpha*=impact; c.translate(0,-10);
        const color=combo?'#ffc772':'#f7e6a9';
        glow(c,0,0,span*.8,['#fffbe9c4',combo?'#ffc15d62':'#e9da9c64','#ffe0a000']);
        const source=match.entities.find(e=>e.id===fx.owner);
        const tangent=source?Math.atan2(fx.y-source.y,fx.x-source.x):a;
        c.rotate(tangent);
        if(combo) {
          for(let i=-1;i<=1;i++) {
            const y=i*span*.24;
            c.beginPath();c.moveTo(-span*.57,y-span*.2);
            c.quadraticCurveTo(-span*.02,y+span*.31,span*.61,y-span*.05);
            c.strokeStyle='#6d4732';c.lineWidth=5.1;c.stroke();
            c.strokeStyle=color;c.lineWidth=3.1;c.stroke();
            c.strokeStyle='#fff6cf';c.lineWidth=1.25;c.stroke();
          }
        }else{
          line(c,[[-span*.75,-span*.42],[span*.70,span*.4]],'#755e3d',7);
          line(c,[[-span*.75,span*.42],[span*.70,-span*.4]],'#755e3d',7);
          line(c,[[-span*.75,-span*.42],[span*.70,span*.4]],'#ffdf9c',4);
          line(c,[[-span*.75,span*.42],[span*.70,-span*.4]],'#fff6dc',4);
          sparkStar(c,0,0,span*.52,span*.085,4,.3,'#fffbe8');
        }
        for(let i=0;i<(this.reduceMotion?5:9);i++){
          const a=i*TAU/9+fx.id*.29;
          const distance=span*(.42+.76*(1-impact));
          const x=Math.cos(a)*distance,y=Math.sin(a)*distance;
          line(c,[[x,y],[x+Math.cos(a)*(4+8*impact),y+Math.sin(a)*(4+8*impact)]],i%2?'#fff4c5':color,1.7);
        }
        c.restore();
      }
      if(personal) {
        c.scale(1,1/Y_SCALE);
        c.translate(0,combo?-r-54-p*11:-r-32-p*16);
        const scale=this.reduceMotion?1:1+.20*Math.sin(Math.PI*ease(elapsed/.16))*(elapsed<.16?1:0);
        c.scale(scale,scale);c.globalAlpha*=ease(fx.ttl/.18);
        c.font='900 15px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#332422';c.lineWidth=4;
        const label=combo?(fx.comboCount??3)+' HIT COMBO':'CLASH!';
        c.strokeText(label,0,0);c.fillStyle=combo?'#ffe09a':'#fff3ce';c.fillText(label,0,0);
        if(combo&&(fx.damage??0)>0){
          c.font='800 10px system-ui,sans-serif';c.lineWidth=3;
          const bonus='+'+Math.round(fx.damage!)+' BONUS';
          c.strokeText(bonus,0,13);c.fillStyle='#ffe9b5';c.fillText(bonus,0,13);
        }
      }
      c.restore();return;
    }
    if(kind==='parry'||kind==='counter'||kind==='whiff') {
      const personal=fx.owner===this.localPlayerId||fx.target===this.localPlayerId;
      const parry=kind==='parry';
      const whiff=kind==='whiff';
      if(whiff&&!personal){c.restore();return;}
      const elapsed=fx.maxTtl-fx.ttl;
      const sparkAge=(this.impactStops.get(fx.id)??0)>this.t?.035:elapsed;
      const peak=ease(1-sparkAge/.28);
      const tint=parry?'#d5fff4':whiff?'#e2d4a9':'#ffca80';
      if(peak>0&&!whiff) {
        c.save();c.globalAlpha*=peak;
        const span=r*(.82+(1-peak)*.62);
        const ringCol=parry?'#87e6d5':'#ff9862';
        glow(c,0,-r*.12,span,[tint+'d0',ringCol+'55',ringCol+'00']);
        c.strokeStyle=ringCol;
        c.lineWidth=2.8;
        c.beginPath();c.arc(0,0,span,0,TAU);c.stroke();
        if(parry) {
          // A brass-edged shield silhouette blooms for the successful timing,
          // distinct from the continuous pale guard ring.
          c.scale(1,1/Y_SCALE);c.translate(0,-r*.53);
          c.beginPath();c.moveTo(0,-15);c.lineTo(12,-9);c.lineTo(10,4);
          c.quadraticCurveTo(7,11,0,15);c.quadraticCurveTo(-7,11,-10,4);
          c.lineTo(-12,-9);c.closePath();c.fillStyle='#428d80d9';c.fill();
          c.strokeStyle='#fff4cd';c.lineWidth=2;c.stroke();
          line(c,[[-5,0],[-1,4],[6,-4]],'#e0fff5',2.5);
        } else {
          for(let i=0;i<5;i++){
            c.save();c.rotate(a+i*TAU/5+.15);
            const x=span*.55; const end=span*1.12;
            c.beginPath();c.moveTo(x,0);c.lineTo(x+7,-5);c.lineTo(end,0);c.lineTo(x+7,3);c.closePath();
            c.fillStyle=i%2?tint:'#fff4d0';c.fill();c.restore();
          }
        }
        c.restore();
      }
      if(whiff || personal || parry) {
        c.scale(1,1/Y_SCALE);
        c.translate(0,whiff?r+8+p*6:parry?-r-33-p*9:-r-58-p*9);
        c.globalAlpha*=ease(fx.ttl/.18)*(whiff?.69:1);
        c.font=whiff?'700 10px system-ui, sans-serif':personal?'900 15px system-ui, sans-serif':'800 11px system-ui, sans-serif';
        c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#19201d';c.lineWidth=3.7;
        const label=whiff?'MISS':parry?'PERFECT GUARD':'COUNTER';
        c.strokeText(label,0,0);c.fillStyle=tint;c.fillText(label,0,0);
      }
      c.restore();return;
    }
    if(kind==='hit') {
      const elapsed=Math.max(0,fx.maxTtl-fx.ttl);
      const outgoing=fx.owner===this.localPlayerId,incoming=fx.target===this.localPlayerId;
      const amount=fx.damage??0,heavy=amount>=25,small=amount<8;
      const source=match.entities.find(e=>e.id===fx.owner);
      const sourceColor=source?abilityColor(source.beastId):undefined;
      const tint=sourceColor??'#f5be7a';
      const hitAngle=source?Math.atan2(fx.y-source.y,fx.x-source.x):a;
      const sparkAge=(this.impactStops.get(fx.id)??0)>this.t?.026:elapsed;
      const duration=heavy?.30:small?.12:.20;
      const time=ease(sparkAge/duration),impact=1-time;
      if(impact>0) {
        c.save();c.globalAlpha*=impact;
        c.translate(0,-12);c.rotate(hitAngle);
        const size=heavy?r*1.3:small?r*.45:r*.77;
        glow(c,0,-r*.12,size,['#fff7ddd0',tint+'7b',tint+'00']);
        // Tiny chip hits stay quiet. Heavy contact has a directional star,
        // fan of sparks, and a thin ground ripple, never a big white flash.
        sparkStar(c,0,0,size*(.43+.23*impact),size*.11,heavy?5:4,.1,'#fff9e4');
        const particles=this.reduceMotion?4:heavy?10:small?3:7;
        for(let i=0;i<particles;i++){
          const theta=(i/(particles-1)-.5)*(heavy?Math.PI*1.58:Math.PI*1.9)+(noise(fx.id*7+i)-.5)*.31;
          const distance=(r*.24+size*.94*smooth(time))*(.72+noise(i*11+fx.id)*.48);
          const x=Math.cos(theta)*distance,y=Math.sin(theta)*distance;
          const length=(heavy?11:6)*(.48+impact*.7);
          line(c,[[x,y],[x+Math.cos(theta)*length,y+Math.sin(theta)*length]],i%3?'#fff2cc':tint,heavy?2.5:1.8);
        }
        if(heavy&&time>.04) {
          c.save();c.globalAlpha*=.55; c.strokeStyle=tint;c.lineWidth=2.1;
          const ring=r*(.48+time*.93);
          c.beginPath();c.arc(0,0,ring,-1.1,1.1);c.stroke();
          c.restore();
        }
        c.restore();
      }
      if(amount>0) {
        c.scale(1,1/Y_SCALE);
        c.globalAlpha=ease(fx.ttl/.16)*(small&&!outgoing&&!incoming?.68:1);
        c.translate((noise(fx.id*7)-.5)*(heavy?18:14)*p,-35-(heavy?32:24)*p);
        const grow=this.reduceMotion?1:1+(heavy?.5:.24)*Math.sin(Math.PI*ease(elapsed/.18))*(elapsed<.18?1:0);
        c.scale(grow,grow);
        const font=heavy?(outgoing||incoming?21:17):outgoing||incoming?16:small?11:13;
        c.font='900 '+font+'px system-ui, sans-serif';
        c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#22191b';c.lineWidth=heavy?4.7:3.7;c.lineJoin='round';
        const label=String(Math.max(1,Math.round(amount)));
        c.strokeText(label,0,0);
        c.fillStyle=incoming?'#ffb59d':heavy||outgoing?'#fff1a3':'#fff4e2';c.fillText(label,0,0);
      }
      c.restore();return;
    }
    if(kind==='loot' && fx.pickupKind) {
      const style=LOOT_STYLE[fx.pickupKind];
      if(!style){c.restore();return;}
      const personal=fx.owner===this.localPlayerId;
      c.globalAlpha *= ease(fx.ttl/.25);
      c.strokeStyle=style.light;c.lineWidth=personal?2.5:1.5;
      c.beginPath();c.arc(0,0,r*(.45+p*.72),0,TAU);c.stroke();
      glow(c,0,-r*.32,r*.8,[style.color+'a0',style.color+'50',style.color+'00']);
      for(let i=0;i<6;i++){
        const angle=i*TAU/6;const dist=r*(.4+p*.64);
        const x=Math.cos(angle)*dist,y=Math.sin(angle)*dist;
        ellipse(c,x,y,2.3*(1-p)+.8,2.3*(1-p)+.8,style.light);
      }
      c.scale(1,1/Y_SCALE);c.translate(0,-35-p*22);
      c.font=personal?'900 15px system-ui, sans-serif':'800 12px system-ui, sans-serif';
      c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#252320';c.lineWidth=4;c.lineJoin='round';
      const rank=['','I','II','III'][Math.max(1,Math.min(3,Math.round(fx.damage??1)))]!;
      const label=fx.pickupKind.toUpperCase()+' '+rank;
      c.strokeText(label,0,0);c.fillStyle=style.light;c.fillText(label,0,0);
      c.restore();
      return;
    }
    if(kind==='heal') {
      c.globalAlpha *= ease(fx.ttl/.22);
      c.strokeStyle = '#a7f7bb';
      c.lineWidth = 2;
      c.beginPath();c.arc(0,0,r*(.44+p*.7),0,TAU);c.stroke();
      for(let i=0;i<5;i++) {
        const angle=i*TAU/5+p*1.2;
        const x=Math.cos(angle)*r*.58, y=Math.sin(angle)*r*.58-p*12;
        line(c,[[x-3,y],[x+3,y]],'#b3f6b8',1.8);line(c,[[x,y-3],[x,y+3]],'#b3f6b8',1.8);
      }
      c.scale(1,1/Y_SCALE);c.translate(0,-36-p*18);
      c.font='900 14px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#133123';c.lineWidth=3.5;
      const label=(fx.damage??0)>0?'+'+Math.round(fx.damage!):'RECHARGED';
      c.strokeText(label,0,0);c.fillStyle='#aaffb6';c.fillText(label,0,0);
      c.restore();
      return;
    }
    if(kind==='KO') {
      const personal=fx.owner===this.localPlayerId||fx.target===this.localPlayerId;
      const elapsed=fx.maxTtl-fx.ttl;
      const fade=ease(fx.ttl/.38);
      const burst=ease(1-elapsed/.42);
      c.globalAlpha*=fade;
      if(burst>0){
        c.save();c.globalAlpha*=burst;c.translate(0,-9);
        glow(c,0,0,r*1.2,['#fff5cbbc','#e8bc6970','#f1bb6a00']);
        const spread=r*(.42+(1-burst)*1.08);
        c.strokeStyle='#f7d993';c.lineWidth=3*burst+.8;
        c.beginPath();c.arc(0,0,spread,0,TAU);c.stroke();
        const pieces=this.reduceMotion?6:12;
        for(let i=0;i<pieces;i++){
          c.save();c.rotate(i*TAU/pieces+fx.id*.54);
          const d=spread*(.7+noise(i+fx.id)*.38);
          const size=4+8*burst;
          c.beginPath();c.moveTo(d-size,0);c.lineTo(d,-size*.35);c.lineTo(d+size,0);c.lineTo(d,size*.35);c.closePath();
          c.fillStyle=i%3===0?'#fff8cc':'#eab66e';c.fill();c.restore();
        }
        sparkStar(c,0,0,r*.44,r*.085,6,.08,'#fff4cb');
        c.restore();
      }
      c.scale(1,1/Y_SCALE);c.translate(0,-49-(personal?18:11)*p);
      const grow=this.reduceMotion?1:1+.36*Math.sin(Math.PI*ease(elapsed/.25))*(elapsed<.25?1:0);
      c.scale(grow,grow);
      c.font='900 '+(personal?23:18)+'px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#23191f';c.lineWidth=4.5;
      c.strokeText('KO!',0,0);c.fillStyle='#ffdd84';c.fillText('KO!',0,0);
      c.restore();return;
    }
    const isHonk = (fx.kind === 'warn' || fx.kind === 'swing') && fx.color === HONK_COLOR && r > 100;
    if (isHonk) {
      const arc = fx.arc ?? .64;
      c.rotate(a);
      const color = fx.kind === 'warn' ? '#9de8f5' : '#d9faff';
      const g = c.createRadialGradient(0, 0, 6, 0, 0, r);
      g.addColorStop(0, '#8be3f00f');
      g.addColorStop(.5, '#8adff044');
      g.addColorStop(1, '#8aeaff11');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, -arc, arc); c.closePath(); c.fill();
      c.strokeStyle = color;
      c.lineWidth = 1.6;
      c.globalAlpha *= fx.kind === 'warn' ? .7 : 1 - p * .6;
      c.stroke();
      c.save();
      c.shadowBlur = 9;
      c.shadowColor = '#80dbfb';
      c.lineWidth = 2.2;
      for (let index = 0; index < 3; index++) {
        const distance = r * (.28 + index * .24 + p * .095);
        c.beginPath();
        c.arc(0, 0, distance, -arc * .91, arc * .91);
        c.stroke();
        if(fx.kind==='swing'){
          const tooth=distance*.13;
          line(c,[[distance-tooth,-tooth],[distance+tooth*.25,-tooth*.45],[distance-tooth*.3,tooth*.18],[distance+tooth,tooth]],'#f4fcff',2.6);
        }
      }
      c.restore();
    } else if(fx.kind==='warn'||fx.kind==='guard'){
      const color=fx.kind==='warn'?(fx.color??'#ffb55a'):'#a9dfda';
      const arc=fx.kind==='warn'&&fx.arc!==undefined?fx.arc:Math.PI;
      c.rotate(a);
      if(fx.kind==='warn' && arc<.32 && r>110 && [STONE_COLOR,RIFT_COLOR,THORN_COLOR].includes(fx.color)){
        // Dash and heavy charge use arrowheads pointing along their actual lane.
        for(let i=0;i<3;i++){
          const x=r*(.27+i*.25), span=Math.tan(arc)*x*.62;
          c.globalAlpha=.45+.35*p;
          line(c,[[x-12,-span],[x,0],[x-12,span]],color,2);
        }
        c.globalAlpha=Math.min(1,fx.ttl/.12);
      }
      c.fillStyle=color+'22';c.beginPath();if(arc<Math.PI)c.moveTo(0,0);c.arc(0,0,r,-arc,arc);c.closePath();c.fill();
      c.setLineDash([8,5]);c.lineDashOffset=-p*24;c.strokeStyle=color;c.lineWidth=2.5;c.stroke();c.setLineDash([]);
      if(fx.kind==='warn'){
        c.beginPath();c.arc(0,0,r*.89,-arc,-arc+2*arc*p);c.lineWidth=3.2;c.stroke();
      }
    }else if(fx.kind==='swing'){
      c.rotate(a);const arc=fx.arc??.73;
      const g=c.createRadialGradient(0,0,r*.25,0,0,r);g.addColorStop(0,'#fff2bf00');g.addColorStop(.75,color+'66');g.addColorStop(1,'#fff9e1');
      c.beginPath();c.arc(0,0,r,-arc,arc);c.arc(0,0,r*.53,arc,-arc,true);c.closePath();c.fillStyle=g;c.fill();
      c.strokeStyle=color;c.lineWidth=3.2*(1-p*.55);c.beginPath();c.arc(0,0,r,-arc,arc);c.stroke();
      c.strokeStyle='#fff7da';c.lineWidth=1.3;c.beginPath();c.arc(0,0,r*.96,-arc,arc);c.stroke();
      if((fx.color===RIFT_COLOR || fx.color===CLAW_COLOR) && r>58){
        // Rift and clamp leave a second, smaller scything edge.
        c.strokeStyle=fx.color===RIFT_COLOR?'#d7c1ff':'#ffb8a1';
        c.lineWidth=1.8;c.beginPath();c.arc(0,0,r*.69,-arc*.78,arc*.78);c.stroke();
      }
      if(fx.color===JADE_COLOR&&r>100) {
        // Jadecoil's lasso curls toward the caster, rather than looking like
        // an ordinary outward weapon swing.
        c.strokeStyle='#c9fbd2';c.lineWidth=2.8;
        c.beginPath();c.moveTo(0,0);
        c.bezierCurveTo(r*.62,-r*.48,r*.96,-r*.35,r*.92,0);
        c.bezierCurveTo(r*.84,r*.43,r*.32,r*.2,r*.40,0);c.stroke();
        c.beginPath();c.arc(r*.73,0,r*.21,0,TAU);c.stroke();
      }else if(fx.color===NIGHT_COLOR&&r>100) {
        for(let i=-1;i<=1;i++){
          c.beginPath();c.moveTo(r*.50,i*10-7);
          c.quadraticCurveTo(r*.72,i*13-13,r*.99,i*16+4);
          c.strokeStyle='#ecf0ff';c.lineWidth=2.2;c.stroke();
        }
      }
      // Traced arc tips supply a crisp impact without filling the whole attack range.
      for(let j=0;j<4;j++){
        const angle=-arc+(j+.5)*arc/2;
        const start=r*.84, end=r*(1.02+p*.10);
        line(c,[[Math.cos(angle)*start,Math.sin(angle)*start],[Math.cos(angle)*end,Math.sin(angle)*end]],color,1.4);
      }
    }else if(fx.kind==='projectile'){
      c.rotate(a);
      glow(c,-r,0,r*2.8,[color+'bc',color+'66',color+'00']);
      if(fx.element==='ice'||fx.element==='crystal') {
        c.beginPath();c.moveTo(r*1.75,0);c.lineTo(-r*.45,r*.65);c.lineTo(-r*1.3,0);
        c.lineTo(-r*.45,-r*.65);c.closePath();
        c.fillStyle=fx.element==='ice'?'#d7faff':'#f2ceff';c.fill();c.strokeStyle=color;c.lineWidth=1.6;c.stroke();
        line(c,[[-r*.45,-r*.65],[0,0],[r*1.75,0]],'#ffffff',1.35);
        if(fx.element==='crystal')line(c,[[-r*.45,r*.65],[0,0],[-r*1.3,0]],'#bd7bdb',1.1);
      }else if(fx.element==='fire'){
        c.beginPath();c.moveTo(r*1.25,0);c.quadraticCurveTo(r*.2,-r,-r*2,-r*.3);
        c.lineTo(-r*.65,.1);c.lineTo(-r*2.4,r*.45);c.quadraticCurveTo(r*.45,r,r*1.25,0);
        c.fillStyle='#ffc66f';c.fill();c.strokeStyle='#f39954';c.lineWidth=1.8;c.stroke();
        line(c,[[-r*1.25,0],[r*.9,0]],'#fff2c7',1.8);
      }else ellipse(c,0,0,r+3,r*.64,'#fff2c7',color,1.3);
      for(let i=0;i<4;i++) line(c,[[-r*(1+i*.48),Math.sin(i*2.4)*2],[-r*(2+i*.65),Math.sin(i*2.4)*4]],color+'a0',1.8-i*.2);
    }else if(fx.kind==='slick'){
      ellipse(c,0,0,r,r*.68,'#bd995b55','#ecbf7588',1.2);
      for(let i=0;i<6;i++){const a=i*TAU/6;ellipse(c,Math.cos(a)*r*.6,Math.sin(a)*r*.37,4+noise(i)*4,2.1,'#e2b67a99','',0,a);}
    }else if(fx.kind==='smoke'){
      glow(c,0,0,r,['#1a253db8','#2c536994','#3a9eae00']);
      for(let i=0;i<7;i++){
        const ang=i*TAU/7+this.t*.14,dist=r*(.3+.3*noise(i*11));
        glow(c,Math.cos(ang)*dist,Math.sin(ang)*dist,r*.43,['#33526360','#38687942','#56c5cf00']);
      }
    }else if(fx.kind==='decoy'){
      c.scale(1,1/Y_SCALE);
      c.globalAlpha*=.69+.17*Math.sin(this.t*14);
      ellipse(c,0,2,r,5,'#c6e4a833','#dbf1bd',1);
      c.translate(0, -8);
      drawBeast(c,'lantern_moth',facing(fx.angle??0),walkFrame(this.t*2%1,1),GAITS.lantern_moth.height*.83);
    }else{
      c.globalAlpha*=1-p;
      const col=fx.color??'#f8bd78';
      const rad=r*(.48+p*.7),g=c.createRadialGradient(0,0,0,0,0,rad);g.addColorStop(0,'#fffae9b0');g.addColorStop(.35,col+'88');g.addColorStop(1,col+'00');
      c.fillStyle=g;c.fillRect(-rad,-rad,rad*2,rad*2);
      c.strokeStyle=col;c.lineWidth=2.5;c.beginPath();c.arc(0,0,Math.max(1,rad*.85),0,TAU);c.stroke();
      for(let i=0;i<9;i++){const b=i*TAU/9+p*.25,dist=rad*(.66+noise(i)*.4);line(c,[[Math.cos(b)*dist,Math.sin(b)*dist],[Math.cos(b)*(dist+7*(1-p)),Math.sin(b)*(dist+7*(1-p))]],col,2.4);}
      if(fx.kind==='burst' && fx.color===EMBER_COLOR && r>70){
        // Magma Burst reads as fiery ground fractures and a full blast pulse.
        c.strokeStyle='#ffb04f';c.lineWidth=3;c.beginPath();c.arc(0,0,r*(.35+p*.75),0,TAU);c.stroke();
        for(let i=0;i<7;i++){
          const angle=TAU*i/7, radial=rad*(.6+p*.2);
          c.save();c.rotate(angle);
          line(c,[[radial*.12,0],[radial*.42,-7],[radial*.55,4],[radial*.91,0]],'#ffd36d',2.5);
          ellipse(c,radial*.83,-5-p*19,3,4,'#ffb34c');
          c.restore();
        }
      }else if(fx.kind==='burst' && fx.color===PRISM_COLOR && r>80) {
        // Radial crystalline blades from a single clear common origin.
        for(let i=0;i<10;i++){
          const a=i*TAU/10+fx.id*.4;
          c.save();c.rotate(a);const d=rad*(.42+p*.25),sz=14+noise(i+fx.id)*9;
          c.beginPath();c.moveTo(d-sz*.52,0);c.lineTo(d+sz*.3,-sz*.29);
          c.lineTo(d+sz,0);c.lineTo(d+sz*.3,sz*.29);c.closePath();
          c.fillStyle=i%2?'#f7e0ff':'#a98ce9';c.fill();c.strokeStyle='#fff1d7';c.lineWidth=1.3;c.stroke();
          line(c,[[d-sz*.52,0],[d+sz,0]],'#fff2fa',1);
          c.restore();
        }
      }else if(fx.kind==='burst' && fx.color===ASH_COLOR&&r>60) {
        for(let i=0;i<9;i++){
          c.save();c.rotate(i*TAU/9+p*.3);
          const x=rad*(.34+p*.62);
          c.beginPath();c.moveTo(x-9,0);c.quadraticCurveTo(x+4,-9,x+13,-2);
          c.quadraticCurveTo(x+8,8,x-9,0);c.fillStyle=i%2?'#f6a75d':'#ffda8d';c.fill();
          line(c,[[x-8,0],[x+9,-2]],'#fff4cf',1.3);c.restore();
        }
      }else if(fx.kind==='burst' && fx.color===STONE_COLOR){
        // Ironback's slam scatters chunky stone-colored sparks and a heavy second ripple.
        c.strokeStyle='#f6d66d';c.lineWidth=2.1;c.beginPath();c.arc(0,0,r*(.24+p*.63),0,TAU);c.stroke();
        for(let i=0;i<7;i++){
          c.save();c.rotate(i*TAU/7+p*.24);
          const x=rad*(.45+p*.35), size=4+noise(i+4)*4;
          c.fillStyle='#dfbf83';c.fillRect(x,-p*8,size,size*.7);
          c.restore();
        }
      }
    }
    c.restore();
  }

  private pose(entity: Entity, dt: number, local: boolean): Pose {
    const gait = GAITS[entity.beastId];
    const freeze = this.hitStops.get(entity.id);
    let pose = this.strides.get(entity.id);
    if (!pose) {
      pose = {
        x: entity.x, y: entity.y, phase: 0, move: 0,
        angle: entity.angle, direction: facing(entity.angle), turn: 0, turnRate:0, velX:0,velY:0,speed:0,accel:0, anim: {...entity.animation},
      };
      this.strides.set(entity.id, pose);
    }
    const holdingImpact=!!(freeze&&freeze.until>this.t&&freeze.started&&entity.alive);
    if(!holdingImpact) {
      pose.forceFrame=undefined;
      const anim=entity.animation;
      if(pose.anim.id!==anim.id || pose.anim.phase!==anim.phase) pose.anim={...anim};
      else pose.anim={...anim,progress:anim.duration>0 ? Math.max(anim.progress,ease(pose.anim.progress+dt/anim.duration)) : anim.progress};
      if(freeze&&freeze.until>this.t) {
        freeze.started=true;
        if(entity.alive)pose.forceFrame=freeze.role;
      }else if(freeze)this.hitStops.delete(entity.id);
    }
    // A hit accent holds the authored contact pose, never the player position.
    // This keeps movement responsive even on long signature/KO sparks.
    const oldX=pose.x,oldY=pose.y;
    const jump=Math.hypot(entity.x-oldX,entity.y-oldY)>115;
    // The local player settles in roughly 1 frame; remote snapshots retain
    // short interpolation. Animation stays based on actual travelled distance.
    const positionMix=jump?1:1-Math.exp(-dt*(local?64:35));
    pose.x+=(entity.x-pose.x)*positionMix;
    pose.y+=(entity.y-pose.y)*positionMix;
    const dx=jump?0:pose.x-oldX,dy=jump?0:pose.y-oldY;
    const speed=entity.alive?Math.hypot(dx,dy)/Math.max(dt,.001):0;
    const oldSpeed=pose.speed;
    const filtering=1-Math.exp(-dt*18);
    pose.speed+=(speed-pose.speed)*filtering;
    pose.velX+=(dx/Math.max(dt,.001)-pose.velX)*filtering;
    pose.velY+=(dy/Math.max(dt,.001)-pose.velY)*filtering;
    pose.accel+=((pose.speed-oldSpeed)/Math.max(dt,.001)-pose.accel)*(1-Math.exp(-dt*10));
    pose.trailX=dx;pose.trailY=dy;
    const normal=BEASTS.find(b=>b.id===entity.beastId)?.speed??100;
    const movement=entity.alive?ease((pose.speed-4)/(normal*.9)):0;
    pose.move+=(movement-pose.move)*(1-Math.exp(-dt*20));
    // One forward gait cycle covers a natural body-length stride, independent
    // of 30/60/120Hz panels and packet cadence. Idle wings have their own cadence.
    if(pose.move>.04)pose.phase=(pose.phase+Math.min(pose.speed,normal*2.2)*dt/gait.stride)%1;
    else if(gait.hover)pose.phase=(pose.phase+dt*1.7)%1;
    else {
      const neutral=Math.round(pose.phase*2)/2;
      pose.phase=(pose.phase+(neutral-pose.phase)*(1-Math.exp(-dt*21))+1)%1;
    }
    const locked=pose.anim.phase==='windup'||pose.anim.phase==='active'||(pose.anim.phase==='recovery'&&pose.anim.progress<.65);
    const aim=locked?pose.anim.angle:entity.angle;
    const delta=angleDelta(pose.angle,aim);
    const turn=delta*(1-Math.exp(-dt*(locked?55:local?42:34)));
    pose.angle+=turn;
    pose.turnRate+=(turn/Math.max(.001,dt)-pose.turnRate)*(1-Math.exp(-dt*24));
    const direction=facing(pose.angle,pose.direction);
    if(direction.sector!==pose.direction.sector) {
      pose.direction=direction;
      pose.turn=.075;
    }
    pose.turn=Math.max(0,pose.turn-dt);
    return pose;
  }

  private drawEntity(entity: Entity, pose: Pose, local: boolean, showName: boolean) {
    const c = this.ctx, r = entity.radius;
    const gait = GAITS[entity.beastId];
    const motion=MOTION[entity.beastId];
    const {action,phase,progress:p}=pose.anim;
    const attack=action==='attack'||action==='signature'||action==='throw';
    const guard=action==='defence' && phase!=='idle';
    const windup=attack&&phase==='windup';
    const strike=attack&&phase==='active';
    const recovery=phase==='recovery';
    const hurt=action==='hit';
    const idle=phase==='idle';
    const strength=action==='signature'?1:action==='throw'?.7:.72;
    const anticipation=windup? Math.sin(p*Math.PI*.5):0;
    const follow=pose.forceFrame==='strike'?1:strike?1-.28*p:attack&&recovery?Math.pow(1-p,2):0;
    const hit=pose.forceFrame==='hit'?1:hurt?(phase==='active'?1-p*.3:1-p):0;
    const step=Math.sin(pose.phase*TAU);
    const footfall=Math.abs(step);
    const gaitBlend=sampleWalk(pose.phase,gait.hover?Math.max(.76,pose.move):pose.move);
    const flight=entity.alive&&gait.hover?gait.hover+Math.sin(this.t*5+r)*2.3:0;
    const travelHop=entity.dashing && phase==='active' ? Math.sin(Math.PI*p) : strike?Math.sin(Math.PI*ease(p+.15)) : 0;
    const wingHop=guard&&entity.beastId==='honk_goose'?Math.sin(Math.PI*p)*9:0;
    const lift=flight+(idle?Math.abs(step)*gait.bounce*pose.move:0)+(this.reduceMotion?0:travelHop*motion.lift*strength+wingHop);
    let frame:BeastPose=gaitBlend.frame;
    let actionBlend:WalkBlend|undefined;
    const strikeFrame:BeastPose=action==='signature'?'signature':'strike';
    // Anticipation settles into its own authored shape, the active frame
    // snaps decisively on impact, then the body returns to its neutral gait.
    // In particular, recovery must not read as a second windup.
    const transition=(from:BeastPose,to:BeastPose,t:number)=>{
      const dominant=t<.5?from:to;
      frame=dominant;
      actionBlend={frame:dominant,neighbor:t<.5?to:from,mix:ease(1-Math.abs(t-.5)*2)*.28};
    };
    if(!entity.alive || action==='ko') frame='ko';
    else if(pose.forceFrame) frame=pose.forceFrame==='strike'&&action==='signature'?'signature':pose.forceFrame;
    else if(hurt) {
      if(!recovery||p<.54)frame='hit';
      else transition('hit',gaitBlend.frame,ease((p-.54)/.38));
    }else if(guard) {
      if(!recovery||p<.55)frame='guard';
      else transition('guard',gaitBlend.frame,ease((p-.55)/.4));
    }else if(windup) transition(gaitBlend.frame,'windup',ease(p*5.4));
    else if(strike) frame=strikeFrame;
    else if(attack&&recovery){
      const held=action==='signature'?.23:.13;
      if(p<held)frame=strikeFrame;
      else if(p<.52)transition(strikeFrame,'recover',ease((p-held)/(.52-held)));
      else if(p<.67)frame='recover';
      else transition('recover',gaitBlend.frame,ease((p-.67)/.31));
    }

    c.save();
    c.translate(pose.x, pose.y);
    const dash = entity.dashing;
    if(entity.alive && dash && !this.reduceMotion) {
      const behind= Math.atan2(pose.trailY??0,pose.trailX??0);
      const angle = Math.abs(pose.trailX??0)+Math.abs(pose.trailY??0)>.01 ? behind : dash.angle;
      const tint=BEASTS.find(b=>b.id===entity.beastId)?.color??'#f4ce91';
      const phantom=['stretchy_ferret','ink_otter','lantern_moth','lunar_wolf','jade_serpent','ash_phoenix'].includes(entity.beastId);
      const heavy=['rock_tortoise','bramble_boar','boom_frog','thunder_ram','mire_golem','crystal_drake','sand_scorpion'].includes(entity.beastId);
      if(phantom&&!entity.concealed) {
        c.save();
        c.translate(-Math.cos(angle)*22,-Math.sin(angle)*22);
        c.scale(1,1/Y_SCALE);
        drawBeast(c,entity.beastId,pose.direction,frame,gait.height,.17);
        c.restore();
      }
      c.save();
      c.rotate(angle);
      for(let i=0;i<5;i++){
        const spread = 6+i*5;
        const y=(noise(i+entity.radius)-.5)*r*1.4;
        const alpha=(1-i/5)*.65;
        c.globalAlpha=alpha;
        if(heavy){
          ellipse(c,-r-spread,y,5+i*.7,3+i*.6,entity.beastId==='boom_frog'?'#df9c59':'#ba9876');
          line(c,[[-r-spread,y],[-r-spread-7,y+1]],tint,2.4);
        }else{
          line(c,[[-r-spread,y],[-r-spread-12,y+1]],tint,phantom?2.8:1.7);
          ellipse(c,-r-spread-10,y,2+i*.4,1.6,'#f4d9a7');
        }
      }
      c.restore();
    }
    if (local) {
      c.save();
      const crest=this.armorStyle?.armorColor??'#ffd581';
      c.shadowColor = crest;
      c.shadowBlur = 8;
      if(entity.concealed) c.setLineDash([6,5]);
      ellipse(c, 0, 0, r + 7, r + 7, entity.concealed?'#99d9bf15':'#f1c76214', entity.concealed?'#b0efcf':crest, 2);
      if(this.armorStyle&&!entity.concealed){
        for(let i=0;i<4;i++){const a=i*TAU/4+Math.PI/4;const x=Math.cos(a)*(r+7),y=Math.sin(a)*(r+7);c.fillStyle=crest;c.beginPath();c.moveTo(x,y-4);c.lineTo(x+3,y);c.lineTo(x,y+4);c.lineTo(x-3,y);c.closePath();c.fill();}
      }
      c.restore();
    }
    groundShadow(c, 1, 4, r * 1.52, flight ? .38 : .63, entity.alive?.52:.23);
    if (entity.guard>0 && entity.alive) {
      const precise=entity.perfectGuard>0;
      ellipse(c,0,-1,r+8,r+8,precise?'#bcffea26':'#83d3d51a',precise?'#e3ffe8':'#abe4ddae',precise?2.8:1.6);
      if(precise) {
        c.save();c.beginPath();
        const arc=ease(entity.perfectGuard/.20)*TAU;
        c.arc(0,-1,r+11,-Math.PI/2,-Math.PI/2+arc);
        c.strokeStyle='#f7e2a8';c.lineWidth=2.3;c.stroke();c.restore();
      }
    }
    if(entity.alive&&entity.exposed>0) {
      // Four separated marks read as an opening, not a second HP meter.
      c.save();c.strokeStyle='#ffaf72';c.lineWidth=2;
      c.globalAlpha=.88;
      for(let i=0;i<4;i++){
        const a=i*TAU/4+Math.PI/4;
        c.beginPath();c.arc(0,0,r+4,a-.18,a+.18);c.stroke();
      }
      c.restore();
    }
    if(entity.alive&&entity.markTime>0&&(local||entity.markedBy===this.localPlayerId)) {
      c.save();c.strokeStyle='#d2dfff';c.lineWidth=2.2;
      c.beginPath();c.arc(0,0,r+11,-Math.PI/2,-Math.PI/2+TAU*ease(entity.markTime/4));c.stroke();
      c.restore();
    }
    if(local&&entity.alive&&entity.holding&&!windup&&!entity.dashing) {
      // A short guide follows the actual throw-facing direction, not the
      // interpolated sprite facing; it is not a full predicted trajectory.
      c.save();c.rotate(entity.angle);c.globalAlpha=.7;
      const start=r+9,end=r+42;
      c.setLineDash([3,5]);
      line(c,[[start,0],[end-6,0]],'#f9dc9e',1.65);
      c.setLineDash([]);
      line(c,[[end-8,-4],[end,0],[end-8,4]],'#f9dc9e',1.65);
      c.restore();
    }
    if(entity.alive&&action==='signature'&&(windup||strike)) {
      // A compact shoulder/ground charge makes the big move readable on the
      // body as well as its larger tactical telegraph. It stays under the
      // sprite and clears before recovery so the opening remains visible.
      const tint=abilityColor(entity.beastId)??'#f3d59a';
      const charge=windup?anticipation:ease(1-p);
      c.save();c.globalAlpha=(windup?.52:.38)*charge;
      glow(c,0,0,r*1.45,[tint+'55',tint+'28',tint+'00']);
      const radius=r+(windup?8:8+p*10);
      for(let i=0;i<3;i++){
        const rotation=windup?(this.reduceMotion?0:-p*.55):p*.40;
        const a=i*TAU/3+rotation;
        c.beginPath();c.arc(0,0,radius,a,a+.68);
        c.strokeStyle=tint;c.lineWidth=windup?2.3:2.0*(1-p)+.7;c.stroke();
        if(windup&&charge>.4){
          const d=radius+3*(1-charge),x=Math.cos(a+.68)*d,y=Math.sin(a+.68)*d;
          sparkStar(c,x,y,2.2+charge*1.5,1.1,4,a,tint);
        }
      }
      c.restore();
    }
    if(entity.alive&&windup) {
      // The short point is tied to committed aim, not camera-facing or movement.
      // Large abilities retain their existing full-size ground warning.
      c.save();c.rotate(pose.anim.angle);c.globalAlpha=.65+.35*anticipation;
      const x=r+11;
      const color=action==='signature'?'#ffd391':'#f6eee0';
      c.beginPath();c.moveTo(x+11,0);c.lineTo(x-1,-6);c.lineTo(x+2,0);c.lineTo(x-1,6);c.closePath();
      c.fillStyle=color;c.strokeStyle='#392e2a';c.lineWidth=1.5;c.stroke();c.fill();
      c.restore();
    }
    c.scale(1, 1 / Y_SCALE);
    c.save();
    const side = Math.cos(pose.angle);
    const motionScale=this.reduceMotion?.25:1;
    const moveLean=idle?Math.max(-1,Math.min(1,pose.velX/140)):0;
    const camYaw=Math.PI/2-(pose.direction.sector??0)*Math.PI/4;
    const residual=angleDelta(camYaw,pose.angle);
    const yawLean=Math.max(-1,Math.min(1,residual/(Math.PI/4)));
    const turnBank=Math.max(-1,Math.min(1,pose.turnRate/18));
    const brake=idle?Math.max(-1,Math.min(1,pose.accel/1000)):0;
    const lunge = (follow*motion.push*strength-anticipation*motion.push*.34-hit*6)*motionScale;
    c.translate(side*lunge+moveLean*1.8*motionScale,-lift+Math.sin(pose.angle)*lunge*.48);
    // Grounded movement compresses on footfall and stretches through lift;
    // heading interpolation contributes bank and yaw, without crossfading views.
    const idleBreath=idle&&!this.reduceMotion?(1-pose.move)*Math.sin(this.t*2.6+r)*.012:0;
    const squash = 1-motionScale*(anticipation*motion.load+(guard?motion.guard*(recovery?1-p:1):0))+
      (idle?(footfall-.4)*pose.move*.038+idleBreath+brake*.025:0);
    const stretch = (entity.beastId==='stretchy_ferret'||entity.beastId==='ink_otter')?follow*.12*motionScale:0;
    c.rotate((idle?gait.lean*step*pose.move+moveLean*.065*motionScale+turnBank*.06*motionScale:0)+side*motionScale*(-anticipation*motion.lean+follow*motion.lean-hit*.10));
    const turningSqueeze=this.reduceMotion?0:Math.min(.075,Math.abs(turnBank)*.06+pose.turn*.35);
    c.transform(1,0,yawLean*.055*motionScale,1,0,0);
    c.scale(1+stretch+(1-squash)*.24-turningSqueeze,squash);
    if (!entity.alive) {
      c.globalAlpha = .85-.34*p;
      c.translate(0,3*p);
    } else if (hit>0) {
      if(hit>.64) c.filter='brightness(1.36) saturate(.8)';
    }
    if(local&&this.armorStyle&&entity.alive&&hit<=.64)c.filter='hue-rotate('+this.armorStyle.hue+'deg) saturate(1.12)';
    if(entity.concealed) c.globalAlpha *= local ? .66 : .8;
    // Ironback's signature is a curled boulder, so it physically rolls around
    // its centre rather than sliding an upright pose across the floor.
    if(entity.beastId==='rock_tortoise'&&frame==='signature'&&strike&&!this.reduceMotion){
      const centre=-gait.height*.43;
      c.translate(0,centre); c.rotate(p*TAU*(side<0?-1:1)); c.translate(0,-centre);
    }
    const blend=this.reduceMotion?undefined:actionBlend??(idle&&frame===gaitBlend.frame?gaitBlend:undefined);
    drawBeast(c,entity.beastId,pose.direction,frame,gait.height,1,5.5,blend);
    c.restore();

    if (entity.alive && entity.holding) {
      // Held items remain independent, preserving their own readable material silhouette.
      const held = environmentArt(`prop-${entity.holding}`);
      const h = 25, w = h * held.naturalWidth / held.naturalHeight;
      c.drawImage(held, side * r - w / 2, -gait.height * .44 - h / 2, w, h);
    }
    if (entity.alive) {
      c.translate(0, -gait.height - lift - 6);
      const ratio = ease(entity.hp / Math.max(1, entity.maxHp));
      const width = Math.max(33, r * 2 + 5);
      c.font = 'bold 10px system-ui, sans-serif';
      c.textBaseline = 'bottom';
      c.textAlign = 'center';
      c.strokeStyle = '#161621';
      c.lineWidth = 3;
      c.lineJoin = 'round';
      if (showName) {
        c.strokeText(entity.name.toUpperCase()+' · L'+entity.level, 0, -6);
        c.fillStyle = '#fff2d4';
        c.fillText(entity.name.toUpperCase()+' · L'+entity.level, 0, -6);
      }
      round(c, -width / 2, -4, width, 5, 2, '#1b1c24', '#c1ad817f', .75);
      round(c, -width / 2 + 1, -3.2, Math.max(.1, (width - 2) * ratio), 3.3, 1.5,
        ratio > .45 ? '#89bc70' : '#e38557');
      if(local&&entity.concealed) this.drawHiddenGlyph(c,width/2+10,-1.3,'#beffde',.92);
      if(!local&&showName) {
        // One compact facet per active mutation type. Size conveys its rank,
        // hue follows the existing Fang / Hide / Haste essence vocabulary.
        const upgrades=[
          {rank:entity.mutations.attack,tint:LOOT_STYLE.fang.light},
          {rank:entity.mutations.armor,tint:LOOT_STYLE.hide.light},
          {rank:entity.mutations.speed,tint:LOOT_STYLE.haste.light},
        ].filter(u=>u.rank>0);
        for(let i=0;i<upgrades.length;i++){
          const {rank,tint}=upgrades[i],x=width/2+6+i*7,y=-1.3;
          const radius=1.7+Math.min(3,rank)*.45;
          c.beginPath();c.moveTo(x,y-radius);c.lineTo(x+radius,y);
          c.lineTo(x,y+radius);c.lineTo(x-radius,y);c.closePath();
          c.fillStyle=tint;c.strokeStyle='#25212b';c.lineWidth=1.0;c.stroke();c.fill();
        }
      }
      if(entity.markTime>0&&(local||entity.markedBy===this.localPlayerId)) {
        const x=-width/2-(entity.exposed>0?20:8),y=-1.4;
        c.beginPath();c.arc(x,y,5,-1.1,4.2);
        c.arc(x+2.3,y-1.5,4,3.7,-1.1,true);c.closePath();
        c.fillStyle='#dae4ff';c.strokeStyle='#253048';c.lineWidth=.7;c.stroke();c.fill();
      }
      if(entity.exposed>0) {
        const x=-width/2-8, y=-1.3;
        c.beginPath();c.moveTo(x,y-6);c.lineTo(x+5,y);c.lineTo(x,y+6);c.lineTo(x-5,y);c.closePath();
        c.fillStyle='#2e211a';c.fill();c.strokeStyle='#ffb176';c.lineWidth=1.2;c.stroke();
        line(c,[[x,y-3],[x,y+1]],'#ffdda1',1.4);ellipse(c,x,y+3,1,1,'#ffdda1');
      }
    }
    c.restore();
  }

  private foliageCanvas() {
    if(this.concealPlant) return this.concealPlant;
    const leaf=environmentArt('decor-plant');
    const canvas=document.createElement('canvas');
    canvas.width=128;canvas.height=88;
    const c=canvas.getContext('2d')!;
    c.drawImage(leaf,0,0,leaf.naturalWidth,Math.floor(leaf.naturalHeight*.58),0,0,canvas.width,canvas.height);
    c.globalCompositeOperation='destination-in';
    const fade=c.createLinearGradient(0,0,0,canvas.height);
    fade.addColorStop(0,'#ffffff');fade.addColorStop(.72,'#ffffff');fade.addColorStop(1,'#ffffff00');
    c.fillStyle=fade;c.fillRect(0,0,canvas.width,canvas.height);
    this.concealPlant=canvas;
    return canvas;
  }

  private drawConcealments(match: Match, arena: Arena) {
    const c=this.ctx;
    const leaf=this.foliageCanvas();
    const halfWidth=this.width/(2*this.zoom),halfHeight=this.height/(2*this.zoom*Y_SCALE);
    for(const patch of match.concealments) {
      if(Math.abs(patch.x-this.cx)>halfWidth+patch.radius||Math.abs(patch.y-this.cy)>halfHeight+patch.radius) continue;
      const area=arena.rooms.find(room=>patch.x>=room.x&&patch.x<=room.x+room.w&&patch.y>=room.y&&patch.y<=room.y+room.h);
      const outdoor=area?.outdoor??true;
      const r=patch.radius;
      c.save();c.translate(patch.x,patch.y);
      c.beginPath();c.arc(0,0,r,0,TAU);c.clip();
      if(outdoor) {
        // Dense foliage is built from the same rendered fern used in the arena.
        glow(c,0,0,r,['#234b3490','#29483180','#4b623c30']);
        const count=Math.max(7,Math.round(r*.19));
        for(let i=0;i<count;i++) {
          const angle=i*TAU/count+.3;
          const distance=r*(.48+noise(i*17+patch.x)*.29);
          const x=Math.cos(angle)*distance,y=Math.sin(angle)*distance;
          const size=r*(.65+noise(i*11+patch.y)*.25);
          c.save();c.translate(x,y);
          if(i%2)c.scale(-1,1);
          c.globalAlpha=.68+noise(i+9)*.23;
          c.drawImage(leaf,-size/2,-size*.42,size,size*.63);
          c.restore();
        }
      } else {
        // Interior hiding places read as cool shadowed recesses, not extra walls.
        glow(c,0,0,r,['#1b202fbd','#26334694','#35496324']);
        for(let i=0;i<5;i++) {
          const angle=i*TAU/5;
          glow(c,Math.cos(angle)*r*.47,Math.sin(angle)*r*.47,r*.54,['#24334638','#3b4a6628','#3b4a6600']);
        }
      }
      c.restore();
      c.save();c.translate(patch.x,patch.y);
      c.globalAlpha=.68;
      c.strokeStyle=outdoor?'#d9e69a':'#9cbacc';
      c.lineWidth=1.7;c.setLineDash([5,6]);
      c.beginPath();c.arc(0,0,r-1,0,TAU);c.stroke();
      c.setLineDash([]);
      // Compact eye-slash mark makes the interaction learnable at a glance.
      c.scale(1,1/Y_SCALE);this.drawHiddenGlyph(c,0,0,outdoor?'#dceab0':'#b7d1df',.9);
      c.restore();
    }
  }

  private drawHiddenGlyph(c: Ctx, x: number, y: number, color: string, scale=1) {
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.lineWidth=1.6;c.strokeStyle=color;c.lineCap='round';
    c.beginPath();c.moveTo(-6,0);c.quadraticCurveTo(0,-6,6,0);c.quadraticCurveTo(0,6,-6,0);c.stroke();
    ellipse(c,0,0,1.8,1.8,color);
    line(c,[[-7,5],[7,-5]],color,1.6);
    c.restore();
  }

  private drawZones(match: Match, arena: Arena) {
    const c=this.ctx;
    const {safeCenter:current,safeRadius:radius,nextSafeCenter:next,nextSafeRadius:nextRadius}=match;
    const moving=match.zoneState==='shrinking';
    c.save();
    c.beginPath();c.rect(0,0,arena.width,arena.height);c.clip();
    // Tint only the actual dangerous area. The texture and traversable terrain
    // stay legible, and the outer edge is unmistakable during the contraction.
    c.beginPath();c.rect(0,0,arena.width,arena.height);
    c.moveTo(current.x+Math.max(.1,radius),current.y);
    c.arc(current.x,current.y,Math.max(.1,radius),0,TAU,true);
    c.fillStyle='#5b294575';c.fill('evenodd');
    c.save();
    c.beginPath();c.rect(0,0,arena.width,arena.height);
    c.moveTo(current.x+Math.max(.1,radius),current.y);
    c.arc(current.x,current.y,Math.max(.1,radius),0,TAU,true);
    c.clip('evenodd');
    // Long angled contours identify danger even to color-blind players.
    c.strokeStyle='#be71472b';c.lineWidth=1.5;
    for(let x=-arena.height;x<arena.width;x+=39)line(c,[[x,0],[x+arena.height,arena.height]],'#e0a36a25',1.2);
    c.restore();

    const distinct=Math.hypot(next.x-current.x,next.y-current.y)>3||Math.abs(radius-nextRadius)>3;
    if(nextRadius>0&&distinct&&match.zoneState!=='final') {
      // Thin, pale dashed preview is deliberately distinct from the live edge.
      c.save();c.strokeStyle='#f7f1d6b9';c.lineWidth=2;
      c.setLineDash([10,7]);c.beginPath();c.arc(next.x,next.y,nextRadius,0,TAU);c.stroke();
      c.setLineDash([]);
      // Slight inside tint is unnecessary: it would disguise cover and props.
      c.restore();
    }

    // The actual edge has a continuous dark backing and warm, energized rim.
    c.beginPath();c.arc(current.x,current.y,Math.max(.1,radius),0,TAU);
    c.strokeStyle='#372235b5';c.lineWidth=7;c.stroke();
    c.strokeStyle=moving?'#ffae64':'#efc993';c.lineWidth=3;
    c.shadowColor='#ed935f';c.shadowBlur=this.reduceMotion?3:8;c.stroke();c.shadowBlur=0;
    c.restore();
  }

  private drawCacheGround(cache: Match['caches'][number], match: Match) {
    if(cache.state==='expired') return;
    const announced=cache.state==='announced', claimed=cache.state==='claimed';
    const age=match.elapsed-(cache.claimedAt??match.elapsed);
    if(claimed&&age>1) return;
    const c=this.ctx,r=cache.radius;
    const pulse=this.reduceMotion?1:.82+.18*Math.sin(this.t*4.2+cache.id);
    const color=claimed?'#fce7a2':cache.contested?'#f9ad79':announced?'#e6c37d':'#f3d88d';
    c.save();c.translate(cache.x,cache.y);
    c.globalAlpha=claimed?ease(1-age):1;
    // Thin double boundary and engraved ticks mark capture space without
    // disguising the arena texture or competing with attack telegraphs.
    glow(c,0,0,r,['#eacb7828','#d5ac5930','#d5ac5900']);
    ellipse(c,0,0,r,r,cache.contested?'#dd865617':'#d5bc6810','#211b24a0',4);
    c.save();
    if(announced) c.setLineDash([5,7]);
    else if(cache.contested) c.setLineDash([12,7]);
    c.globalAlpha*=announced?pulse:.9;
    c.strokeStyle=color;c.lineWidth=announced?2:2.2;
    c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
    c.restore();
    for(let i=0;i<8;i++) {
      const a=i*TAU/8;
      const len=i%2===0?8:4;
      line(c,[[Math.cos(a)*(r-len),Math.sin(a)*(r-len)],[Math.cos(a)*r,Math.sin(a)*r]],color,1.35);
    }
    if(!announced&&!claimed&&cache.progress>0) {
      const progressColor=cache.contested?'#ffb378':cache.claimant===this.localPlayerId?'#cbffe8':'#fff1b0';
      c.beginPath();c.arc(0,0,r-4,-Math.PI/2,-Math.PI/2+TAU*ease(cache.progress));
      c.strokeStyle='#45392b';c.lineWidth=6;c.stroke();
      c.strokeStyle=progressColor;c.lineWidth=4;c.stroke();
    }
    c.restore();
  }

  private drawCacheRelic(cache: Match['caches'][number], match: Match) {
    if(cache.state!=='announced'&&cache.state!=='open') return;
    const c=this.ctx,announced=cache.state==='announced';
    const breath=this.reduceMotion?0:Math.sin(this.t*4.2+cache.id);
    c.save();c.translate(cache.x,cache.y);
    c.scale(1,1/Y_SCALE);
    const brass='#d5ab63', pale='#ffe9ad', shade='#704e30';
    // An engraved brass pedestal is purely ceremonial: the marker does not
    // resemble a blocking prop, leaving the capture area free to fight over.
    groundShadow(c,0,2,22,.35,.46);
    ellipse(c,0,1,16,7,'#3d342b',shade,1.5);
    ellipse(c,0,-2,16,6,'#70573a',brass,1.5);
    ellipse(c,0,-2,11,3.8,'#2c2826',pale,1);
    c.translate(0,-14-(announced?1:3)-breath*1.8);
    const r=18;
    glow(c,0,0,r+8,[announced?'#f4ba4d90':'#fff1a0c0','#e7b75350','#f4bb4200']);
    // Faceted golden essence with copper ribs; visual family of arena loot,
    // but larger and hexagonal so nobody mistakes it for a single pickup.
    c.beginPath();c.moveTo(0,-17);c.lineTo(12,-8);c.lineTo(14,5);
    c.lineTo(0,15);c.lineTo(-14,5);c.lineTo(-12,-8);c.closePath();
    c.fillStyle=announced?'#9e713a':'#c99c4c';c.fill();
    c.strokeStyle=pale;c.lineWidth=1.6;c.stroke();
    c.beginPath();c.moveTo(0,-17);c.lineTo(6,-3);c.lineTo(0,15);c.lineTo(-6,-3);c.closePath();
    c.fillStyle=announced?'#e3ab56':'#fff0a5';c.fill();
    line(c,[[-12,-8],[-6,-3],[0,15],[6,-3],[12,-8]],'#f6ce79',1.4);
    c.beginPath();c.moveTo(0,-13);c.lineTo(2,-3);c.lineTo(-3,-2);c.closePath();
    c.fillStyle='#fff9d8';c.fill();
    const status=announced?'OPENS '+Math.max(0,Math.ceil(cache.openAt-match.elapsed))+'s':cache.contested?'CONTESTED':cache.progress>0?'CLAIMING':'WILD CACHE';
    c.translate(0,-27);
    c.font='900 10px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
    const w=c.measureText(status).width+12;
    round(c,-w/2,-8,w,16,4,'#20202ce6',cache.contested?'#eaa370':'#d9bf7b',1);
    c.fillStyle=cache.contested?'#ffd7bc':'#fff2bd';c.fillText(status,0,0);
    c.restore();
  }

  private drawCacheDirection(match: Match, player: Entity) {
    if(!player.alive||Math.hypot(player.x-match.safeCenter.x,player.y-match.safeCenter.y)>match.safeRadius) return;
    const candidates=match.caches.filter(cache=>(cache.state==='announced'||cache.state==='open')&&
      Math.hypot(cache.x-match.safeCenter.x,cache.y-match.safeCenter.y)<=match.safeRadius);
    const cache=candidates.sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0];
    if(!cache) return;
    const hw=this.width/(2*this.zoom),hh=this.height/(2*this.zoom*Y_SCALE);
    if(Math.abs(cache.x-this.cx)<=hw-25&&Math.abs(cache.y-this.cy)<=hh-25) return;
    // One quiet, single gold rune points toward the off-screen objective;
    // the existing pair of warm safety arrows always takes priority.
    const c=this.ctx,angle=Math.atan2(cache.y-player.y,cache.x-player.x);
    c.save();c.translate(player.x,player.y);c.rotate(angle);
    const x=player.radius+24;
    c.globalAlpha=this.reduceMotion?.9:.78+.12*Math.sin(this.t*4);
    c.beginPath();c.moveTo(x+9,0);c.lineTo(x,-7);c.lineTo(x-7,0);c.lineTo(x,7);c.closePath();
    c.fillStyle='#433420';c.fill();c.strokeStyle='#f8d899';c.lineWidth=1.8;c.stroke();
    line(c,[[x-2,-4],[x+3,0],[x-2,4]],'#f8d899',2);
    c.restore();
  }

  private drawSafeDirection(match: Match, player: Entity) {
    if(!player.alive) return;
    const target=match.safeCenter;
    if(Math.hypot(target.x-player.x,target.y-player.y)<=match.safeRadius) return;
    const angle=Math.atan2(target.y-player.y,target.x-player.x);
    const c=this.ctx, pulse=this.reduceMotion?1:.83+Math.sin(this.t*5)*.17;
    c.save();c.translate(player.x,player.y);c.rotate(angle);
    const dist=player.radius+18;
    c.globalAlpha=pulse;
    c.shadowColor='#ffbc70';c.shadowBlur=5;
    line(c,[[dist-9,-8],[dist,0],[dist-9,8]],'#fff0be',3);
    line(c,[[dist+1,-8],[dist+10,0],[dist+1,8]],'#ffac70',2.3);
    c.restore();
  }

  draw(match: Match, elapsedFrame: number) {
    this.resize();
    const dt = Math.min(Math.max(elapsedFrame, 0), .1);
    const arena = mapFor(match);
    const arenaId = match.arenaId ?? 'zoo';
    if (match.elapsed < this.lastElapsed || this.arenaId !== arenaId) {
      this.strides.clear();this.hitStops.clear();this.impactStops.clear();this.seenHit=0;
      this.lastPlayerHp=undefined;this.lastPlayerDamage=undefined;this.lastPlayerKos=undefined;
      this.shake=0;this.shakeAngle=0;this.impactPulse=0;this.hurtFlash=0;this.viewOffsetX=0;this.viewOffsetY=0;
      this.fresh = true;
      this.arenaId = arenaId;
    }
    let decor = this.decorCache.get(arenaId);
    if (!decor) {
      decor = buildDecor(arena, arenaId);
      this.decorCache.set(arenaId, decor);
    }
    this.lastElapsed = match.elapsed;
    this.t += dt;
    const player = match.entities[0];
    const me = player?.alive ? player : match.entities.find(entity => entity.alive) ?? player;
    if (!me) return;
    this.localPlayerId=player.id;
    if(!this.reduceMotion) {
      for(const fx of match.fx) {
        if(!['hit','parry','counter','combo','clash','KO'].includes(fx.kind)||fx.id<=this.seenHit) continue;
        this.seenHit=Math.max(this.seenHit,fx.id);
        if(fx.maxTtl-fx.ttl>.20||(!fx.target&&fx.owner!==player.id)||!visibleFrom(match,me,fx)) continue;
        if(fx.owner!==player.id && fx.target!==player.id) continue;
        if(fx.kind==='hit'&&(fx.damage??0)<8) continue;
        const duration=fx.kind==='clash'?.082:fx.kind==='combo'?.092:fx.kind==='KO'?.105:
          fx.kind==='parry'?.075:fx.kind==='counter'?.087:Math.min(.078,.026+(fx.damage??0)*.00145);
        const until=this.t+duration;
        this.impactStops.set(fx.id,until);
        const special=fx.kind!=='hit'&&fx.kind!=='parry';
        const strength=fx.kind==='KO'?6.8:fx.kind==='combo'?6:fx.kind==='clash'?4.5:fx.kind==='counter'?4.6:fx.kind==='parry'?3.1:Math.min(5,1.0+(fx.damage??0)*.12);
        if(strength>=this.shake){
          const source=match.entities.find(e=>e.id===fx.owner);
          const target=match.entities.find(e=>e.id===fx.target);
          this.shakeAngle=source&&target?Math.atan2(target.y-source.y,target.x-source.x):Math.atan2(fx.y-player.y,fx.x-player.x);
          this.shake=Math.max(this.shake,strength);
        }
        if(special||((fx.damage??0)>=25))this.impactPulse=Math.max(this.impactPulse,fx.kind==='KO'?.64:fx.kind==='combo'?.42:.28);
        for(const [id,role] of [[fx.owner,fx.kind==='parry'?'guard':'strike'],[fx.target,fx.kind==='clash'?'strike':'hit']] as const) {
          if(id&&match.entities.some(e=>e.id===id&&(e===me||visibleFrom(match,me,e)))) {
            const prior=this.hitStops.get(id);
            if(!prior||prior.until<until) this.hitStops.set(id,{until,started:false,role});
          }
        }
      }
      for(const [id,until] of this.impactStops) if(until<=this.t) this.impactStops.delete(id);
    }
    const damage = player.damageDealt;
    const kos = player.kos;
    if(player.alive && !this.reduceMotion) {
      if(this.lastPlayerHp!==undefined && this.lastPlayerHp-player.hp>.75) {
        const loss=this.lastPlayerHp-player.hp;
        if(loss>=8)this.shake=Math.max(this.shake,Math.min(6,1+(loss)*.12));
        this.hurtFlash=Math.max(this.hurtFlash,loss>=8?.5:.16);
      }
      // Camera feedback for dealt damage only if a local-source impact is visible.
      // Concealed opponents remain concealed; no off-screen hit marker.
      const visibleHit = match.fx.some(f=>f.kind==='hit' && f.owner===player.id && visibleFrom(match,me,f));
      if(this.lastPlayerDamage!==undefined && damage-this.lastPlayerDamage>=8 && visibleHit) this.shake=Math.max(this.shake,Math.min(4,1.4+(damage-this.lastPlayerDamage)*.09));
      if(this.lastPlayerKos!==undefined && kos>this.lastPlayerKos) this.shake=Math.max(this.shake,5.5);
    }
    this.lastPlayerHp=player.hp;this.lastPlayerDamage=damage;this.lastPlayerKos=kos;
    this.shake*=Math.exp(-dt*14);
    this.impactPulse*=Math.exp(-dt*7.5);
    this.hurtFlash*=Math.exp(-dt*8);
    const vibration=Math.sin(this.t*70)*this.shake;
    const kick=Math.cos(this.t*53)*this.shake*.22;
    this.viewOffsetX=Math.cos(this.shakeAngle)*vibration-Math.sin(this.shakeAngle)*kick;
    this.viewOffsetY=(Math.sin(this.shakeAngle)*vibration+Math.cos(this.shakeAngle)*kick)*Y_SCALE;
    const c = this.ctx;
    const hw = this.width / (2 * this.zoom), hh = this.height / (2 * this.zoom * Y_SCALE);
    // Allow a small margin of deep exterior void above the high back wall.
    const clamp = (n: number, size: number, half: number, margin: number) =>
      size + margin * 2 <= half * 2 ? size / 2 : Math.max(half - margin, Math.min(size + margin - half, n));
    const tx = clamp(me.x, arena.width, hw, 30);
    const ty = clamp(me.y - 38, arena.height, hh, 56);
    if (this.fresh || Math.hypot(this.cx - tx, this.cy - ty) > 420) {
      this.cx = tx;
      this.cy = ty;
      this.fresh = false;
    } else {
      const mix = 1 - Math.exp(-dt * 9);
      this.cx += (tx - this.cx) * mix;
      this.cy += (ty - this.cy) * mix;
    }

    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#111523';
    c.fillRect(0, 0, this.width, this.height);
    c.save();
    c.translate(this.width / 2 + this.viewOffsetX, this.height / 2 + this.viewOffsetY);
    c.scale(this.zoom, this.zoom * Y_SCALE);
    c.translate(-this.cx, -this.cy);
    this.drawFloor(arena, arenaId, decor);
    this.drawConcealments(match,arena);
    this.drawZones(match, arena);
    for(const cache of match.caches) this.drawCacheGround(cache,match);

    // Effects stay underneath world actors where they represent ground contact.
    const ground = ['warn', 'guard', 'slick', 'field'];
    for (const fx of match.fx) {
      if ((ground.includes(fx.kind) && visibleFrom(match, me, fx)) ||
        (fx.kind === 'smoke' && Math.hypot(fx.x - me.x, fx.y - me.y) < 500)) this.effects(fx,match,me);
    }

    const objects: DepthItem[] = [];
    for (const obstacle of match.obstacles) {
      if (obstacle.active === false) continue;
      if (wallKind(obstacle.kind)) {
        wallArt(c, arena, obstacle, me, objects);
      } else {
        const x = obstacle.x + obstacle.w / 2, y = obstacle.y + obstacle.h / 2;
        groundShadow(c, x + 3, y + 4, obstacle.w * .68, .28,
          obstacle.h / Math.max(1, obstacle.w));
        objects.push({ y: obstacle.y + obstacle.h, draw: () => obstacleArt(c, obstacle, me) });
      }
    }
    for (const fixture of decor.fixtures) {
      objects.push({ y: fixture.y + .8, draw: () => drawFixture(c, fixture, this.t) });
    }
    for (const gate of decor.gates) {
      objects.push({ y: gate.y + gate.h + .1, draw: () => drawArch(c, gate, me) });
    }
    const nearestProp=player.alive&&!player.holding?match.props.filter(prop=>{
      if(!prop.active||prop.thrown||prop.fuse!==undefined||!visibleFrom(match,player,prop))return false;
      const distance=Math.hypot(player.x-prop.x,player.y-prop.y);
      if(distance>=62)return false;
      // Selection mirrors the authoritative interaction ray: bars and fences
      // permit sight but not reaching through them to grab a prop.
      const steps=Math.max(1,Math.ceil(distance/10));
      for(let i=1;i<=steps;i++){
        const x=player.x+(prop.x-player.x)*i/steps,y=player.y+(prop.y-player.y)*i/steps;
        if(match.obstacles.some(o=>o.active!==false&&x>=o.x&&x<=o.x+o.w&&y>=o.y&&y<=o.y+o.h))return false;
      }
      return true;
    }).sort((a,b)=>Math.hypot(player.x-a.x,player.y-a.y)-Math.hypot(player.x-b.x,player.y-b.y))[0]:undefined;
    for (const prop of match.props) {
      if (!prop.active || !visibleFrom(match, me, prop)) continue;
      objects.push({ y: prop.y, draw: () => {
        if (prop===nearestProp) {
          c.save();
          c.shadowColor = '#ffd481';
          c.shadowBlur = 8;
          ellipse(c, prop.x, prop.y, prop.radius + 7, prop.radius + 7, '#f1cc6d1e', '#f8d98d', 1.7);
          c.restore();
        }
        drawProp(c, prop.kind, prop.x, prop.y, this.t, prop.fuse, prop.thrown);
      }});
    }
    for(const cache of match.caches) {
      if((cache.state==='announced'||cache.state==='open')&&Math.abs(cache.x-this.cx)<hw+48&&Math.abs(cache.y-this.cy)<hh+48)
        objects.push({y:cache.y,draw:()=>this.drawCacheRelic(cache,match)});
    }
    for(const loot of match.loot) {
      if(!loot.active||!visibleFrom(match,me,loot)) continue;
      objects.push({y:loot.y, draw:()=>drawLoot(c,loot.kind,loot.x,loot.y,this.t,!this.reduceMotion)});
    }
    for (const fx of match.fx) {
      if (fx.kind === 'decoy' && visibleFrom(match, me, fx)) objects.push({ y: fx.y, draw: () => this.effects(fx,match,me) });
    }
    // Players keep their full name when space allows. In crowded melee,
    // overlapping rivals keep their health bars and distinct creature silhouettes.
    const labelBounds: Array<{left:number;right:number;top:number;bottom:number}> = [];
    const sortedEntities = [...match.entities].sort((a, b) => {
      if (a === player) return -1;
      if (b === player) return 1;
      return Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y);
    });
    for (const entity of sortedEntities) {
      const pose = this.pose(entity, dt, entity===player);
      if (entity !== me && !visibleFrom(match, me, entity)) continue;
      const labelWidth = Math.max(entity.name.length * 6.4, entity.radius * 2 + 5);
      const labelY = pose.y * Y_SCALE - GAITS[entity.beastId].height - 16;
      const bounds = {left:pose.x-labelWidth/2-4,right:pose.x+labelWidth/2+4,top:labelY-9,bottom:labelY+10};
      const showName = entity.alive && !labelBounds.some(other =>
        bounds.left < other.right && bounds.right > other.left && bounds.top < other.bottom && bounds.bottom > other.top);
      if (showName) labelBounds.push(bounds);
      objects.push({ y: pose.y, draw: () => this.drawEntity(entity, pose, entity === player, showName) });
    }
    objects.sort((a, b) => a.y - b.y);
    for (const object of objects) object.draw();

    for (const fx of match.fx) {
      if (!['warn', 'smoke', 'guard', 'slick', 'decoy', 'field'].includes(fx.kind) && visibleFrom(match, me, fx)) this.effects(fx,match,me);
    }
    this.drawCacheDirection(match,player);
    this.drawSafeDirection(match,player);
    c.restore();

    const vignette = c.createRadialGradient(this.width / 2, this.height / 2, this.height * .27,
      this.width / 2, this.height / 2, this.width * .72);
    vignette.addColorStop(0, '#10132100');
    vignette.addColorStop(.7, '#1013210b');
    vignette.addColorStop(1, '#10132175');
    c.fillStyle = vignette;
    c.fillRect(0, 0, this.width, this.height);
    if(this.impactPulse>.015) {
      // Short warm peripheral emphasis only; no zoom, screen flash or
      // slowdown. The playfield stays clear and aim remains world-accurate.
      const edge=c.createRadialGradient(this.width/2,this.height/2,this.height*.36,this.width/2,this.height/2,this.width*.69);
      edge.addColorStop(0,'#f6c77500');edge.addColorStop(.77,'#f6c77500');edge.addColorStop(1,'#e8b06148');
      c.save();c.globalAlpha=this.impactPulse;c.fillStyle=edge;c.fillRect(0,0,this.width,this.height);c.restore();
    }
    if(this.hurtFlash>.01){
      const danger=c.createRadialGradient(this.width/2,this.height/2,this.height*.34,this.width/2,this.height/2,this.width*.67);
      danger.addColorStop(0,'#f14b3000');danger.addColorStop(1,'#e85b3866');
      c.save();c.globalAlpha=this.hurtFlash;c.fillStyle=danger;c.fillRect(0,0,this.width,this.height);c.restore();
    }
  }
}
