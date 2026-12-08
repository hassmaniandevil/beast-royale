// Scoped Apple signing automation for Beast Royale. Only official Apple endpoints.
// Reads the existing team's ASC key without printing or copying it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
const bundle='com.aceunit.beastroyale', profileName='Beast Royale App Store Distribution';
const envfile=process.env.BR_ASC_CONFIG_FILE;
if(!envfile)throw Error('BR_ASC_CONFIG_FILE required (path only)');
const cfg=Object.fromEntries(fs.readFileSync(envfile,'utf8').split(/\r?\n/).filter(l=>/^(ASC_KEY_ID|ASC_ISSUER_ID|FASTLANE_TEAM_ID)=/.test(l)).map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
if(cfg.FASTLANE_TEAM_ID!=='MASW2GZK55')throw Error('Unexpected Apple team; stop');
if(!cfg.ASC_KEY_ID||!cfg.ASC_ISSUER_ID)throw Error('Missing API identifiers');
const keyFile=path.join(os.homedir(),'.appstoreconnect/private_keys','AuthKey_'+cfg.ASC_KEY_ID+'.p8');
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const now=Math.floor(Date.now()/1000);
const unsigned=b64({alg:'ES256',kid:cfg.ASC_KEY_ID,typ:'JWT'})+'.'+b64({iss:cfg.ASC_ISSUER_ID,iat:now,exp:now+600,aud:'appstoreconnect-v1'});
const signature=crypto.sign('sha256',Buffer.from(unsigned),{key:fs.readFileSync(keyFile),dsaEncoding:'ieee-p1363'}).toString('base64url');
const token=unsigned+'.'+signature;
async function request(route, method='GET', data){
 const r=await fetch('https://api.appstoreconnect.apple.com'+route,{method,signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
 const j=await r.json();if(!r.ok)throw Error(r.status+' '+(j.errors??[]).map(e=>e.code+' '+e.detail).join('; ').slice(0,600));
 return j.data;
}
const q=encodeURIComponent(bundle);
const action=process.argv[2];
const apps=await request('/v1/apps?filter[bundleId]='+q);
console.log('App Store Connect app record:',apps.length?apps.map(a=>({id:a.id,name:a.attributes.name,bundle:a.attributes.bundleId})): 'not found');
if(action==='check')process.exit(0);
if(action==='assign-update'){
 if(apps.length!==1||apps[0].attributes.bundleId!==bundle)throw Error('Unexpected app record');
 const desired=process.env.BR_BUILD_NUMBER;
 const expectedEmail=process.env.BR_TESTER_EMAIL?.trim().toLowerCase();
 if(!desired||!expectedEmail)throw Error('Build number and authorized tester required');
 const appID=apps[0].id;
 const groups=await request('/v1/betaGroups?filter[app]='+appID+'&limit=50');
 const group=groups.find(g=>g.attributes.name==='Beast Royale Internal'&&g.attributes.isInternalGroup);
 if(!group)throw Error('Matching internal group missing');
 const members=await request('/v1/betaGroups/'+group.id+'/betaTesters?limit=100');
 if(members.length!==1||members[0].attributes.email?.toLowerCase()!==expectedEmail)throw Error('Internal tester list differs from the authorized recipient; stop before assigning update.');
 const uploads=await request('/v1/apps/'+appID+'/buildUploads?limit=20');
 const upload=uploads.find(u=>u.attributes.cfBundleVersion===desired);
 console.log('Requested upload status:',upload?.attributes.state??'not visible yet');
 const builds=await request('/v1/builds?filter[app]='+appID+'&limit=20&sort=-uploadedDate');
 const b=builds.find(b=>b.attributes.version===desired);
 if(!b||b.attributes.processingState!=='VALID'||b.attributes.expired){console.log('Build not valid yet.');process.exit(3);}
 const detail=await request('/v1/builds/'+b.id+'/buildBetaDetail');
 console.log('Requested build state:',detail.attributes.internalBuildState,'external:',detail.attributes.externalBuildState,'encryption:',b.attributes.usesNonExemptEncryption);
 if(b.attributes.usesNonExemptEncryption!==false||!['READY_FOR_BETA_TESTING','IN_BETA_TESTING'].includes(detail.attributes.internalBuildState)||detail.attributes.externalBuildState!=='NOT_APPLICABLE'){console.log('Waiting for internal test readiness.');process.exit(3);}
 const linked=await request('/v1/betaGroups/'+group.id+'/builds?limit=50');
 if(linked.some(x=>x.id===b.id)){console.log('Update already linked to internal group.');process.exit(0);}
 const r=await fetch('https://api.appstoreconnect.apple.com/v1/betaGroups/'+group.id+'/relationships/builds',{method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:[{type:'builds',id:b.id}]})});
 if(!r.ok)throw Error(r.status+' '+(await r.text()).slice(0,600));
 const confirm=await request('/v1/betaGroups/'+group.id+'/builds?limit=50');
 if(!confirm.some(x=>x.id===b.id))throw Error('Update assignment not verified');
 console.log('Verified update assigned to authorized existing internal tester group.');
 process.exit(0);
}

if(action==='invite'||action==='tester-check'){
 if(apps.length!==1||apps[0].attributes.bundleId!==bundle)throw Error('Unexpected app record');
 const email=process.env.BR_TESTER_EMAIL?.trim().toLowerCase();
 if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('BR_TESTER_EMAIL required');
 const appID=apps[0].id;
 const users=await request('/v1/users?filter[username]='+encodeURIComponent(email));
 const user=users.find(u=>u.attributes.username?.toLowerCase()===email);
 if(!user)throw Error('Requested email is not an existing App Store Connect team user. No invitation or account permission changes made.');
 const groups=await request('/v1/betaGroups?filter[app]='+appID+'&limit=50');
 const group=groups.find(g=>g.attributes.name==='Beast Royale Internal'&&g.attributes.isInternalGroup);
 if(!group)throw Error('Matching internal group missing');
 const builds=await request('/v1/betaGroups/'+group.id+'/builds?limit=50');
 if(!builds.some(b=>b.attributes.version==='1'&&b.attributes.processingState==='VALID'&&!b.attributes.expired))throw Error('No valid Beast Royale build in group');
 const testers=await request('/v1/betaTesters?filter[email]='+encodeURIComponent(email)+'&limit=50');
 let tester;
 for(const t of testers.filter(t=>t.attributes.email?.toLowerCase()===email)){
   const related=await request('/v1/betaTesters/'+t.id+'/apps?limit=100');
   if(related.some(a=>a.id===appID)){tester=t;break;}
 }
 if(action==='tester-check'){
  console.log('Requested user is an existing team user:',{roles:user.attributes.roles,allAppsVisible:user.attributes.allAppsVisible});
  console.log('Matching tester records:',testers.filter(t=>t.attributes.email?.toLowerCase()===email).map(t=>({id:t.id,state:t.attributes.state,inviteType:t.attributes.inviteType})));
  for(const t of testers.filter(t=>t.attributes.email?.toLowerCase()===email)){
   const gs=await request('/v1/betaTesters/'+t.id+'/betaGroups?limit=100');
   console.log('Matching tester internal memberships:',gs.filter(g=>g.attributes.isInternalGroup).length,'external memberships:',gs.filter(g=>!g.attributes.isInternalGroup).length);
  }
  process.exit(0);
 }
 let members=await request('/v1/betaGroups/'+group.id+'/betaTesters?limit=100');
 if(members.some(t=>t.attributes.email?.toLowerCase()===email)){console.log('Requested account is already a member of Beast Royale Internal.');process.exit(0);}
 if(tester){
  const r=await fetch('https://api.appstoreconnect.apple.com/v1/betaGroups/'+group.id+'/relationships/betaTesters',{method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:[{type:'betaTesters',id:tester.id}]})});
  if(!r.ok)throw Error(r.status+' '+(await r.text()).slice(0,600));
 }else {
  tester=await request('/v1/betaTesters','POST',{data:{type:'betaTesters',attributes:{email},relationships:{betaGroups:{data:[{type:'betaGroups',id:group.id}]}}}});
 }
 members=await request('/v1/betaGroups/'+group.id+'/betaTesters?limit=100');
 if(!members.some(t=>t.attributes.email?.toLowerCase()===email))throw Error('Apple accepted request, but membership could not be confirmed');
 const member=members.find(t=>t.attributes.email?.toLowerCase()===email);
 console.log('Verified requested account in Beast Royale Internal TestFlight group:',{inviteType:member.attributes.inviteType,state:member.attributes.state});
 process.exit(0);
}

if(action==='builds'||action==='internal-group'||action==='compliance'){
 if(apps.length!==1)throw Error('Expected one Beast Royale app record');
 const appID=apps[0].id;
 const uploads=await request('/v1/apps/'+appID+'/buildUploads?limit=20');
 console.log('Build uploads:',uploads.map(u=>({id:u.id,version:u.attributes.cfBundleShortVersionString,build:u.attributes.cfBundleVersion,state:u.attributes.state,uploaded:u.attributes.uploadedDate})));
 const builds=await request('/v1/builds?filter[app]='+appID+'&limit=20&sort=-uploadedDate');
 console.log('Builds:',builds.map(b=>({id:b.id,version:b.attributes.version,uploaded:b.attributes.uploadedDate,state:b.attributes.processingState,expired:b.attributes.expired,usesNonExemptEncryption:b.attributes.usesNonExemptEncryption})));
 if(builds.length){
  const b=builds.find(b=>b.attributes.version==='1');
  if(b){
   const detail=await request('/v1/builds/'+b.id+'/buildBetaDetail');
   console.log('Build beta state:',detail.attributes);
  }
 }
 if(action==='compliance'){
  const b=builds.find(b=>b.attributes.version==='1'&&b.attributes.processingState==='VALID'&&!b.attributes.expired);
  if(!b)throw Error('Build 1 is not valid yet');
  if(b.attributes.usesNonExemptEncryption===null){
   const r=await request('/v1/builds/'+b.id,'PATCH',{data:{type:'builds',id:b.id,attributes:{usesNonExemptEncryption:false}}});
   console.log('Build 1 non-exempt encryption:',r.attributes.usesNonExemptEncryption);
  }else console.log('Encryption determination already set:',b.attributes.usesNonExemptEncryption);
  process.exit(0);
 }
 let groups=await request('/v1/betaGroups?filter[app]='+appID+'&limit=50');
 console.log('Beta groups:',groups.map(g=>({id:g.id,name:g.attributes.name,internal:g.attributes.isInternalGroup,auto:g.attributes.hasAccessToAllBuilds})));
 if(action==='internal-group'){
  const groupName='Beast Royale Internal';
  let g=groups.find(g=>g.attributes.name===groupName&&g.attributes.isInternalGroup);
  if(!g){
   g=await request('/v1/betaGroups','POST',{data:{type:'betaGroups',attributes:{name:groupName,isInternalGroup:true,hasAccessToAllBuilds:false},relationships:{app:{data:{type:'apps',id:appID}}}}});
   console.log('Created empty internal tester group:',g.id);
  }
  const b=builds.find(b=>b.attributes.version==='1'&&b.attributes.processingState==='VALID'&&!b.attributes.expired);
  if(b){
   const testers=await request('/v1/betaGroups/'+g.id+'/betaTesters?limit=5');
   if(testers.length)throw Error('Group contains people; stop before distributing without confirming recipients');
   const linked=await request('/v1/betaGroups/'+g.id+'/builds?limit=50');
   if(!linked.some(x=>x.id===b.id)){
    const r=await fetch('https://api.appstoreconnect.apple.com/v1/betaGroups/'+g.id+'/relationships/builds',{method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:[{type:'builds',id:b.id}]})});
    if(!r.ok)throw Error(r.status+' '+(await r.text()).slice(0,600));
    console.log('Added build 1 to empty internal group');
   }else console.log('Build 1 already linked');
  }else console.log('Build not yet VALID; wait for Apple processing.');
 }
 process.exit(0);
}
let b=await request('/v1/bundleIds?filter[identifier]='+q);
console.log('Registered bundle ID:',b.length?b.map(a=>({id:a.id,identifier:a.attributes.identifier})): 'not found');
if(action!=='profile')throw Error('Use check or profile');
if(b.length===0){
 const created=await request('/v1/bundleIds','POST',{data:{type:'bundleIds',attributes:{identifier:bundle,name:'Beast Royale',platform:'IOS'}}});
 b=[created];console.log('Registered Beast Royale bundle ID:',created.id);
}
if(b.length!==1)throw Error('Unexpected bundle id result');
const certs=await request('/v1/certificates?filter[certificateType]=DISTRIBUTION,IOS_DISTRIBUTION&limit=200');
const expected=process.env.BR_APPLE_CERT_SHA1?.toUpperCase();
if(!expected||!/^[0-9A-F]{40}$/.test(expected))throw Error('Existing local certificate fingerprint required');
const cert=certs.find(c=>{if(!c.attributes.certificateContent)return false;return new crypto.X509Certificate(Buffer.from(c.attributes.certificateContent,'base64')).fingerprint.replaceAll(':','').toUpperCase()===expected});
if(!cert)throw Error('No matching existing Apple distribution certificate');
const profiles=await request('/v1/profiles?filter[name]='+encodeURIComponent(profileName)+'&filter[profileType]=IOS_APP_STORE&limit=50');
let p=profiles.find(p=>p.attributes.profileState==='ACTIVE'&&new Date(p.attributes.expirationDate)>new Date());
if(p){
 const related=await request('/v1/profiles/'+p.id+'/bundleId');
 if(related.id!==b[0].id)throw Error('Existing profile name belongs to another app');
 const relatedCerts=await request('/v1/profiles/'+p.id+'/certificates');
 if(!relatedCerts.some(c=>c.id===cert.id))throw Error('Existing profile uses another certificate; stop');
}else{
 p=await request('/v1/profiles','POST',{data:{type:'profiles',attributes:{name:profileName,profileType:'IOS_APP_STORE'},relationships:{bundleId:{data:{type:'bundleIds',id:b[0].id}},certificates:{data:[{type:'certificates',id:cert.id}]}}}});
}
const out=path.resolve('store/release/BeastRoyale-AppStore.mobileprovision');
fs.writeFileSync(out,Buffer.from(p.attributes.profileContent,'base64'),{mode:0o600});
console.log('App-specific profile saved:',p.attributes.name,'expiration:',p.attributes.expirationDate);
