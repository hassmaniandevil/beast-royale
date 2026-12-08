import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch} from '../../shared/src/menagerie';
import {initialAccount,loadAccount,saveAccount,buyBeast,buyArmor,equipArmor,buyConsumable,selectConsumable,applySoloBoost,earnMatch,accountView} from '../src/menagerie/progression';

test('earned coins unlock a beast once, and purchase/equip cosmetics persist',()=>{
  let value='';
  const storage={getItem:()=>value||null,setItem:(_key:string,v:string)=>{value=v}};
  const account=loadAccount(storage);
  assert.equal(account.unlocked.length,8);
  assert.equal(buyBeast(account,'frost_wyrm'),true);
  assert.equal(buyBeast(account,'frost_wyrm'),false);
  assert.equal(buyBeast(account,'mire_golem'),false);
  assert.equal(account.coins,25);
  const reward=earnMatch(account,{beastId:'frost_wyrm',survived:125,placement:1,won:true,kos:3,damage:190,matchXp:100});
  assert.ok(reward.coinsEarned>90&&reward.accountXpEarned>100);
  assert.equal(buyArmor(account,'gilded'),true);
  assert.equal(equipArmor(account,'obsidian'),false);
  saveAccount(account,storage);
  const restored=loadAccount(storage);
  assert.deepEqual(restored,account);
  assert.equal(accountView(restored).armor.find(a=>a.equipped)?.id,'gilded');
  assert.equal(restored.mastery.frost_wyrm.wins,1);
});

test('solo primers are expendable, selected explicitly, and do not alter an online-style fresh match',()=>{
  const a=initialAccount();
  assert.equal(buyConsumable(a,'fang_prime'),true);
  assert.equal(selectConsumable(a,'fang_prime'),true);
  const solo=createMatch('rock_tortoise');
  assert.equal(applySoloBoost(a,solo),'Fang Primer');
  assert.equal(solo.entities[0].mutations.attack,1);
  assert.equal(a.stock.fang_prime,0);
  assert.equal(applySoloBoost(a,solo),undefined);
  const fresh=createMatch('rock_tortoise');
  assert.equal(fresh.entities[0].mutations.attack,0);
});

test('corrupt saved profile falls back to a safe playable account',()=>{
  assert.equal(loadAccount({getItem:()=>'{bad',setItem:()=>{}}).unlocked.length,8);
});
