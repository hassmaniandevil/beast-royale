const {spawn}=require('node:child_process'), fs=require('node:fs'), os=require('node:os'), path=require('node:path'), assert=require('node:assert/strict'), WS=require('ws');
const out=os.tmpdir();
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'beast-rebuild-'));
const chrome=spawn(process.env.BR_TEST_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--autoplay-policy=no-user-gesture-required','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket;
async function run(){
  const endpoint=await new Promise((resolve,reject)=>{let log='';chrome.stderr.on('data',chunk=>{log+=chunk;const m=log.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m)resolve(m[1]);});chrome.on('error',reject);});
  socket=new WS(endpoint);await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  let seq=0;const pending=new Map();socket.on('message',raw=>{const p=JSON.parse(raw),r=pending.get(p.id);if(r){pending.delete(p.id);p.error?r.reject(new Error(p.error.message)):r.resolve(p.result);}});
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params,sessionId}));});
  const {targetId}=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  await call('Page.enable',{},sessionId);
  await call('Page.bringToFront',{},sessionId);
  const evalJS=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  async function size(width,height) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenOrientation:{type:width>height?'landscapePrimary':'portraitPrimary',angle:width>height?90:0}},sessionId);
    await sleep(200);
  }
  const click=selector=>evalJS('document.querySelector('+JSON.stringify(selector)+').click()');
  const step=(n,ms=50)=>evalJS('for(let i=0;i<'+n+';i++)window.testStep('+ms+')');
  const screenshot=async name=>{const {data}=await call('Page.captureScreenshot',{format:'png',fromSurface:true},sessionId);fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));console.log('Screenshot',name);};
  await size(844,390);
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5},sessionId);
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
    let testTime=performance.now();
    Object.defineProperty(performance,'now',{value:()=>testTime});
    const callbacks=[];
    window.requestAnimationFrame=callback=>{callbacks.push(callback);return callbacks.length;};
    window.testStep=(delta=50)=>{for(const cb of callbacks.splice(0)){testTime+=delta;cb(testTime);}};
  `},sessionId);
  await call('Page.navigate',{url:process.env.BR_TEST_URL||'http://127.0.0.1:5197/'},sessionId);
  for(let i=0;i<80;i++){if(await evalJS("!!document.querySelector('.mg-account-button')"))break;await sleep(300);}
  assert.equal(await evalJS("document.querySelectorAll('.mg-card').length"),16);
  assert.equal(await evalJS("Array.from(document.querySelectorAll('.mg-card')).filter(c=>!c.hidden).length"),8);
  console.log('Initial menu geometry:', await evalJS("(()=>{const r=document.querySelector('.mg-primary:not(.mg-buy-beast)').getBoundingClientRect();return {bottom:r.bottom,screen:innerHeight,top:r.top}})()"));
  const tap=async(x,y,id=1)=>{
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id}]},sessionId);
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},sessionId);
  };
  assert.equal(await evalJS("getComputedStyle(document.querySelector('.mg-card')).touchAction"),'manipulation');
  await click('.mg-primary:not(.mg-buy-beast)');
  for(let i=0;i<80;i++){if(await evalJS("!document.querySelector('.mg-match-screen').hidden"))break;await sleep(150);}
  await step(1,33);await sleep(500);
  assert.equal(await evalJS("document.querySelector('.mg-alive').textContent"),'12 ALIVE');
  const point=await evalJS("(()=>{const b=document.querySelector('.mg-action-attack'),r=b.getBoundingClientRect();window.attackTouches={down:0,up:0,cancel:0};for(const [type,k] of [['pointerdown','down'],['pointerup','up'],['pointercancel','cancel']])b.addEventListener(type,()=>window.attackTouches[k]++);return {x:r.x+r.width/2,y:r.y+r.height/2,action:getComputedStyle(b).touchAction}})()");
  assert.equal(point.action,'none');
  const before=await evalJS("({scale:visualViewport.scale,w:visualViewport.width,h:visualViewport.height})");
  for(let i=0;i<12;i++){await tap(point.x,point.y);await step(1,33);await sleep(45);}
  const after=await evalJS("({scale:visualViewport.scale,w:visualViewport.width,h:visualViewport.height,events:attackTouches,held:document.querySelector('.mg-action-attack').classList.contains('mg-action-held')})");
  console.log('Rapid actual browser touch input',before,after);
  assert.equal(after.scale,1);assert.equal(after.w,before.w);assert.equal(after.h,before.h);assert.equal(after.events.down,12);assert.equal(after.events.up,12);assert.equal(after.events.cancel,0);assert.equal(after.held,false);
  const center=await evalJS("(()=>{const r=document.querySelector('.mg-arena-canvas').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
  for(let i=0;i<6;i++){await tap(center.x,center.y);await step(1,33);await sleep(45);}
  assert.equal(await evalJS("visualViewport.scale"),1);
  assert.ok(await evalJS("document.querySelector('meta[name=viewport]').content.includes('user-scalable=no')"));
  console.log('Arena double-tap stays at 1×; all attack press/release events delivered.');
  await screenshot('br-zoom-fixed-rapid-touch');

}
const deadline=setTimeout(()=>{console.error('Browser test timed out');chrome.kill();process.exit(1)},90000);
run().catch(err=>{console.error(err);process.exitCode=1}).finally(async()=>{clearTimeout(deadline);socket?.close();chrome.kill();await sleep(500);try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
