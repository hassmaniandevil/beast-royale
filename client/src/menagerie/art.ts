import { BEASTS } from './simulation';

const ROOT = '/menagerie';
export type BeastPose = 'idle' | 'walk-a' | 'walk-b' | 'walk-c' | 'walk-d' | 'recover' | 'windup' | 'strike' | 'signature' | 'guard' | 'hit' | 'ko';
export type BeastView = 0 | 1 | 2 | 3 | 4;
const POSES:readonly BeastPose[]=['idle','walk-a','walk-b','windup','strike','signature','guard','hit','ko','walk-c','walk-d','recover'];
export interface BeastSprite {image:HTMLImageElement;sx:number;sy:number;naturalWidth:number;naturalHeight:number}
const spriteFrames=new Map<string,BeastSprite>();

const environments = [
  'floor-glasshouse', 'floor-powder', 'floor-ticket', 'floor-boiler', 'floor-ring', 'floor-passage',
  'cover-counter-h', 'cover-counter-v', 'cover-planter-h', 'cover-planter-v',
  'cover-booth-h', 'cover-booth-v', 'cover-boiler-h', 'cover-boiler-v',
  'cover-crate', 'cover-pillar', 'wall-h', 'wall-v',
  'prop-pot', 'prop-cask', 'prop-weight', 'prop-valve', 'prop-gong',
  'decor-lantern', 'decor-hearth', 'decor-shelf', 'decor-plant', 'arch-h',
  'floor-grass', 'floor-yard', 'floor-gravel', 'floor-cobble', 'wall-bars-h', 'wall-bars-v', 'wall-fence-h', 'wall-fence-v',
  'cover-rock', 'decor-tree', 'decor-bench', 'decor-cage', 'decor-prison',
] as const;

const images = new Map<string, HTMLImageElement>();
let loading: Promise<void> | undefined;

function beastKey(id: string, view: BeastView, pose: BeastPose): string {
  return `beasts/${id}/${view}-${pose}`;
}

async function load(key: string,version?:string): Promise<void> {
  const image = new Image();
  image.src = `${ROOT}/${key}.webp`+(version?'?v='+version:'');
  try {
    await image.decode();
    images.set(key, image);
  } catch {
    throw new Error(`Missing Menagerie artwork: ${image.src}`);
  }
}

async function loadBatch(queue:string[],concurrency=8,versions?:Record<string,string>){
  let next=0;
  await Promise.all(Array.from({length:concurrency},async()=>{
    while(next<queue.length){const key=queue[next++];if(!images.has(key))await load(key,versions?.[key]);}
  }));
}

/** Mount the roster as soon as its portraits and arena materials are ready.
 * Full action atlases warm up in parallel while the player makes choices. */
export function loadMenagerieArt():Promise<void>{
  if(loading)return loading;
  loading=(async()=>{
    const queue=environments.map(name=>'environment/'+name);
    for(const beast of BEASTS)for(const v of [0,1] as const)queue.push(beastKey(beast.id,v,'idle'));
    await loadBatch(queue);
    for(const beast of BEASTS)for(const v of [0,1] as const){
      const key=beastKey(beast.id,v,'idle'),image=imageAt(key);
      spriteFrames.set(key,{image,sx:0,sy:0,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight});
    }
  })().catch(error=>{loading=undefined;throw error;});
  return loading;
}
let combatLoading:Promise<void>|undefined;
export function loadCombatArt():Promise<void>{
  if(combatLoading)return combatLoading;
  combatLoading=(async()=>{
    const manifestResponse=await fetch(ROOT+'/beasts/atlas.json',{cache:'no-cache'});
    if(!manifestResponse.ok)throw new Error('Could not load beast atlas manifest');
    const manifest=await manifestResponse.json() as Record<string,{w:number;h:number;version?:string}>;
    await loadBatch(BEASTS.map(beast=>'beasts/'+beast.id+'/atlas'),6,Object.fromEntries(BEASTS.map(beast=>['beasts/'+beast.id+'/atlas',manifest[beast.id]?.version??''])));
    for(const beast of BEASTS){
      const dimensions=manifest[beast.id],image=imageAt('beasts/'+beast.id+'/atlas');
      if(!dimensions||image.naturalWidth!==dimensions.w*5||image.naturalHeight!==dimensions.h*POSES.length){images.delete('beasts/'+beast.id+'/atlas');throw new Error('Invalid atlas: '+beast.id);}
      for(const view of [0,1,2,3,4] as const)for(const [row,pose] of POSES.entries()){
        spriteFrames.set(beastKey(beast.id,view,pose),{image,sx:view*dimensions.w,sy:row*dimensions.h,naturalWidth:dimensions.w,naturalHeight:dimensions.h});
      }
    }
  })().catch(error=>{combatLoading=undefined;throw error;});
  return combatLoading;
}

function imageAt(key: string): HTMLImageElement {
  const image = images.get(key);
  if (!image) throw new Error(`Menagerie artwork was used before loading: ${key}`);
  return image;
}

export function beastArt(id: string, view: BeastView, pose: BeastPose): BeastSprite {
  const frame=spriteFrames.get(beastKey(id,view,pose));
  if(!frame)throw new Error('Missing beast frame '+id+'/'+view+'/'+pose);
  return frame;
}
export function drawBeastFrame(c:CanvasRenderingContext2D,sprite:BeastSprite,x:number,y:number,w:number,h:number){
  c.drawImage(sprite.image,sprite.sx,sprite.sy,sprite.naturalWidth,sprite.naturalHeight,x,y,w,h);
}

export function environmentArt(name: string): HTMLImageElement {
  return imageAt(`environment/${name}`);
}
