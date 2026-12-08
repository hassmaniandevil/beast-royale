import type { AccountView } from './interface';
import type { Match } from './simulation';

const KEY='beast-royale.account.v1';
const STARTERS=['rock_tortoise','honk_goose','stretchy_ferret','boom_frog','punch_crab','lantern_moth','bramble_boar','ink_otter'];
export const BEAST_PRICES:Record<string,number>={frost_wyrm:200,thunder_ram:240,sand_scorpion:210,jade_serpent:260,crystal_drake:310,ash_phoenix:340,lunar_wolf:270,mire_golem:300};
export const ARMOR=[
  {id:'standard',name:'Natural Armour',description:'Your beast’s original finish',price:0,armorColor:'#f4d38c',hue:0},
  {id:'gilded',name:'Gilded Champion',description:'Warm golden trim and a victory sigil',price:90,armorColor:'#ffd065',hue:18},
  {id:'frostglass',name:'Frostglass Rune',description:'Ice-blue runic shimmer and silver crest',price:120,armorColor:'#92e4ff',hue:163},
  {id:'ember',name:'Emberforged',description:'Crimson runic finish with molten highlights',price:140,armorColor:'#ff795c',hue:-30},
  {id:'obsidian',name:'Obsidian Veil',description:'Violet rune trim and a dark fantasy sheen',price:180,armorColor:'#c1a0ff',hue:250},
] as const;
export const CONSUMABLES=[
  {id:'fang_prime',name:'Fang Primer',description:'Begin a solo match with one Attack mutation',price:30,stat:'attack'},
  {id:'hide_prime',name:'Hide Primer',description:'Begin a solo match with one Armour mutation',price:30,stat:'armor'},
  {id:'haste_prime',name:'Fleet Primer',description:'Begin a solo match with one Speed mutation',price:30,stat:'speed'},
] as const;

export interface Account {
  coins:number;xp:number;wins:number;matches:number;
  unlocked:string[];armorOwned:string[];armorEquipped:string;
  stock:Record<string,number>;selected:string|null;
  mastery:Record<string,{matches:number;wins:number;xp:number}>;
}
type StoragePort=Pick<Storage,'getItem'|'setItem'>;
const safeNumber=(v:unknown,min=0,max=10_000_000)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,Math.floor(v))):min;
export function initialAccount():Account {
  return {coins:225,xp:0,wins:0,matches:0,unlocked:[...STARTERS],armorOwned:['standard'],armorEquipped:'standard',
    stock:Object.fromEntries(CONSUMABLES.map(c=>[c.id,0])),selected:null,mastery:{}};
}
function sanitize(raw:unknown):Account {
  const fresh=initialAccount();
  if(!raw||typeof raw!=='object')return fresh;
  const r=raw as Partial<Account>;
  const allowed=new Set([...STARTERS,...Object.keys(BEAST_PRICES)]);
  const unlocked=[...new Set([...STARTERS,...(Array.isArray(r.unlocked)?r.unlocked.filter(x=>typeof x==='string'&&allowed.has(x)):[])])];
  const armorOwned=[...new Set(['standard',...(Array.isArray(r.armorOwned)?r.armorOwned.filter(x=>ARMOR.some(a=>a.id===x)):[])])];
  const stock=Object.fromEntries(CONSUMABLES.map(c=>[c.id,safeNumber(r.stock?.[c.id],0,99)]));
  const mastery:Account['mastery']={};
  if(r.mastery&&typeof r.mastery==='object')for(const id of allowed){
    const m=r.mastery[id];if(m&&typeof m==='object')mastery[id]={matches:safeNumber(m.matches),wins:safeNumber(m.wins),xp:safeNumber(m.xp)};
  }
  return {coins:typeof r.coins==='number'?safeNumber(r.coins):fresh.coins,xp:safeNumber(r.xp),wins:safeNumber(r.wins),matches:safeNumber(r.matches),
    unlocked,armorOwned,armorEquipped:typeof r.armorEquipped==='string'&&armorOwned.includes(r.armorEquipped)?r.armorEquipped:'standard',
    stock,selected:typeof r.selected==='string'&&stock[r.selected]>0?r.selected:null,mastery};
}
export function loadAccount(storage?:StoragePort):Account {
  try {const value=storage?.getItem(KEY);return value?sanitize(JSON.parse(value)):initialAccount();}catch{return initialAccount();}
}
export function saveAccount(account:Account,storage?:StoragePort):void {
  try{storage?.setItem(KEY,JSON.stringify(account));}catch{/* Private browsing still permits the current session. */}
}
function rank(xp:number){let level=1,next=100;while(xp>=next&&level<100){level++;next+=100+level*35;}return {level,xpNext:next};}
export function accountView(account:Account):AccountView {
  return {coins:account.coins,xp:account.xp,...rank(account.xp),wins:account.wins,matches:account.matches,
    unlocked:[...account.unlocked],beastPrices:BEAST_PRICES,mastery:{...account.mastery},
    armor:ARMOR.map(a=>({...a,owned:account.armorOwned.includes(a.id),equipped:account.armorEquipped===a.id})),
    consumables:CONSUMABLES.map(c=>({...c,stock:account.stock[c.id]??0,selected:account.selected===c.id}))};
}
export function buyBeast(account:Account,id:string):boolean {
  const price=BEAST_PRICES[id];if(typeof price!=='number'||!price||account.unlocked.includes(id)||account.coins<price)return false;
  account.coins-=price;account.unlocked.push(id);return true;
}
export function buyArmor(account:Account,id:string):boolean {
  const armor=ARMOR.find(a=>a.id===id);
  if(!armor||account.armorOwned.includes(id)||account.coins<armor.price)return false;
  account.coins-=armor.price;account.armorOwned.push(id);account.armorEquipped=id;return true;
}
export function equipArmor(account:Account,id:string):boolean{
  if(!account.armorOwned.includes(id)||!ARMOR.some(a=>a.id===id))return false;
  account.armorEquipped=id;return true;
}
export function buyConsumable(account:Account,id:string):boolean{
  const item=CONSUMABLES.find(c=>c.id===id);if(!item||account.coins<item.price||(account.stock[id]??0)>=99)return false;
  account.coins-=item.price;account.stock[id]=(account.stock[id]??0)+1;return true;
}
export function selectConsumable(account:Account,id:string|null):boolean{
  if(id!==null&&(!CONSUMABLES.some(c=>c.id===id)||!(account.stock[id]>0)))return false;
  account.selected=id;return true;
}
export function applySoloBoost(account:Account,match:Match):string|undefined{
  const item=CONSUMABLES.find(c=>c.id===account.selected);
  if(!item||!(account.stock[item.id]>0))return;
  account.stock[item.id]--;account.selected=null;
  const player=match.entities[0];player.mutations[item.stat]=Math.max(1,player.mutations[item.stat]);
  return item.name;
}
export interface Reward {coinsEarned:number; accountXpEarned:number}
export function earnMatch(account:Account,stats:{beastId:string;survived:number;placement:number;won:boolean;kos:number;damage:number;matchXp:number}):Reward{
  const seconds=safeNumber(stats.survived,0,210),kos=safeNumber(stats.kos,0,11),damage=safeNumber(stats.damage,0,1600);
  // Award once per completed personal run. Fast losses still earn a little,
// while survival, action and first place make progress satisfying.
  const xp= Math.round(8+seconds*.30+kos*12+damage*.10+safeNumber(stats.matchXp,0,130)*.25+(stats.won?55:stats.placement<=3?18:0));
  const coins=Math.round(8+seconds*.18+kos*13+damage*.025+(stats.won?60:stats.placement<=3?16:0));
  account.xp+=xp;account.coins+=coins;account.matches++;if(stats.won)account.wins++;
  const m=account.mastery[stats.beastId]??{matches:0,wins:0,xp:0};m.matches++;m.wins+=Number(stats.won);m.xp+=xp;account.mastery[stats.beastId]=m;
  return {coinsEarned:coins,accountXpEarned:xp};
}
