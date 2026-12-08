import {gainXP, type ArenaMap, type Entity, type Match, type LootKind} from './menagerie.js';

/** Shared, authoritative mid-match objectives. The same state is serialized to room clients. */
export interface WildCache {
  id: number;
  x: number;
  y: number;
  radius: number;
  announceAt: number;
  openAt: number;
  expiresAt: number;
  state: 'announced' | 'open' | 'claimed' | 'expired';
  progress: number;
  claimant?: string;
  contested: boolean;
  claimedAt?: number;
  restoredHp?: number;
}

type Point = {x: number; y: number};
const SCHEDULE = [
  {announceAt:22, openAt:32, expiresAt:60},
  {announceAt:68, openAt:78, expiresAt:108},
] as const;
const CLAIM_SECONDS=1.55;
const RADIUS=59;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

function clear(match:Match,map:ArenaMap,p:Point,r:number):boolean {
  if(p.x<r+28||p.y<r+28||p.x>map.width-r-28||p.y>map.height-r-28)return false;
  return !match.obstacles.some(o=>{
    if(o.active===false)return false;
    const x=p.x-clamp(p.x,o.x,o.x+o.w), y=p.y-clamp(p.y,o.y,o.y+o.h);
    return x*x+y*y<=r*r;
  });
}
function connected(match:Match,map:ArenaMap,from:Point,to:Point):boolean {
  const steps=Math.max(1,Math.ceil(distance(from,to)/12));
  for(let i=1;i<steps;i++){
    if(!clear(match,map,{x:from.x+(to.x-from.x)*i/steps,y:from.y+(to.y-from.y)*i/steps},2))return false;
  }
  return true;
}
function chooseSite(match:Match,map:ArenaMap):Point {
  const locations:Point[]=[];
  const alive=match.entities.filter(e=>e.alive);
  for(let y=78;y<map.height-64;y+=48)for(let x=78;x<map.width-64;x+=48){
    const p={x,y};
    if(distance(p,match.nextSafeCenter)>match.nextSafeRadius-RADIUS-18||
       distance(p,match.safeCenter)>match.safeRadius-RADIUS||
       !clear(match,map,p,37))continue;
    if(!map.rooms.some(room=>p.x>room.x+30&&p.x<room.x+room.w-30&&p.y>room.y+30&&p.y<room.y+room.h-30))continue;
    if(match.caches.some(c=>distance(p,c)<155))continue;
    locations.push(p);
  }
  // Sites with multiple plausible visitors generate a contest. Selection is
  // randomized among valid sites, never biased toward the human player's seat.
  const reachable=locations.filter(p=>alive.filter(e=>distance(e,p)<420).length>=2);
  const options=reachable.length?reachable:locations;
  if(options.length)return options[Math.floor(Math.random()*options.length)];
  // Narrow later circles may straddle a passage. Find the closest uncluttered point.
  for(let r=0;r<=Math.max(50,match.nextSafeRadius-30);r+=20){
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,p={x:match.nextSafeCenter.x+Math.cos(a)*r,y:match.nextSafeCenter.y+Math.sin(a)*r};
      if(clear(match,map,p,29))return p;
    }
  }
  return {...match.nextSafeCenter};
}

function spawnPrize(match:Match,map:ArenaMap,cache:WildCache,kind:LootKind,index:number){
  const choices=[35,49,25,14];
  for(const radius of choices){
    for(let j=0;j<10;j++){
      const a=index*2*Math.PI/3+j*Math.PI/5;
      const p={x:cache.x+Math.cos(a)*radius,y:cache.y+Math.sin(a)*radius};
      if(!clear(match,map,p,13)||!connected(match,map,cache,p)||
         match.loot.some(l=>l.active&&distance(p,l)<22))continue;
      match.loot.push({id:'wild-cache-'+cache.id+'-'+kind,kind,active:true,...p});return;
    }
  }
  // The capture itself still grants recovery and a refreshed skill.
}

function claim(match:Match,map:ArenaMap,cache:WildCache,winner:Entity){
  cache.state='claimed';cache.claimedAt=match.elapsed;cache.progress=1;cache.contested=false;
  cache.claimant=winner.id;
  const recovered=Math.min(24,winner.maxHp-winner.hp);
  winner.hp+=recovered;cache.restoredHp=recovered;gainXP(match,winner,12);
  winner.signatureCd=Math.min(winner.signatureCd,.15);
  winner.defenceCd=Math.min(winner.defenceCd,1);
  // The claimant gets immediate recovery, then has to choose which essence
  // to collect. Rivals can still steal the dropped choices or third-party.
  (['fang','hide','haste'] as const).forEach((kind,index)=>spawnPrize(match,map,cache,kind,index));
  match.fx.push({id:match.nextEventId++,kind:'burst',x:cache.x,y:cache.y,radius:72,ttl:.9,maxTtl:.9,color:'#f7d787',owner:winner.id});
  if(recovered>0)match.fx.push({id:match.nextEventId++,kind:'heal',x:winner.x,y:winner.y,radius:30,ttl:.9,maxTtl:.9,color:'#a4ea8d',owner:winner.id,damage:recovered});
}

/** Announce in advance; hold the claim area alone for 1.55s. Rival presence contests the cache. */
export function updateCaches(match:Match,dt:number,map:ArenaMap){
  for(let i=0;i<SCHEDULE.length;i++){
    const schedule=SCHEDULE[i];
    if(match.elapsed>=schedule.announceAt&&!match.caches.some(c=>c.id===i+1)){
      const site=chooseSite(match,map);
      match.caches.push({id:i+1,...site,radius:RADIUS,...schedule,state:'announced',progress:0,contested:false});
    }
  }
  for(const cache of match.caches){
    if(cache.state==='claimed'||cache.state==='expired')continue;
    if(match.elapsed>=cache.expiresAt){cache.state='expired';cache.claimant=undefined;cache.progress=0;cache.contested=false;continue;}
    if(cache.state==='announced'){
      if(match.elapsed<cache.openAt)continue;
      cache.state='open';
    }
    const contenders=match.entities.filter(e=>e.alive&&distance(e,cache)<cache.radius&&connected(match,map,e,cache));
    cache.contested=contenders.length>1;
    if(contenders.length===1){
      const beast=contenders[0];
      if(cache.claimant!==beast.id){cache.claimant=beast.id;cache.progress=0;}
      cache.progress=Math.min(1,cache.progress+dt/CLAIM_SECONDS);
      if(cache.progress>=1)claim(match,map,cache,beast);
    }else{
      // A rival stops the claim. Leaving or getting knocked away loses progress.
      cache.progress=Math.max(0,cache.progress-dt*.7);
      if(cache.progress===0)cache.claimant=undefined;
    }
  }
}
