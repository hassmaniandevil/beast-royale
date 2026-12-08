// Xcode's official distribution path. Restricted to Beast Royale internal testing.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';
const cfgPath=process.env.BR_ASC_CONFIG_FILE;
if(!cfgPath)throw Error('BR_ASC_CONFIG_FILE is required');
const config=Object.fromEntries(fs.readFileSync(cfgPath,'utf8').split(/\r?\n/).filter(l=>/^(ASC_KEY_ID|ASC_ISSUER_ID|FASTLANE_TEAM_ID)=/.test(l)).map(l=>{let i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
if(config.FASTLANE_TEAM_ID!=='MASW2GZK55'||!config.ASC_KEY_ID||!config.ASC_ISSUER_ID)throw Error('Missing or unexpected team API configuration');
const key=path.join(os.homedir(),'.appstoreconnect/private_keys','AuthKey_'+config.ASC_KEY_ID+'.p8');
const archive=path.resolve(process.env.BR_IOS_ARCHIVE||'store/release/BeastRoyale-3.1.1-2-signed.xcarchive');
const options=path.resolve('store/ExportOptions-TestFlight-Upload.plist');
const command=['-exportArchive','-archivePath',archive,'-exportOptionsPlist',options,'-exportPath',path.resolve(process.env.BR_IOS_UPLOAD_DIR||'store/release/ios-testflight-upload-3.1.1-2'),'-allowProvisioningUpdates','-authenticationKeyPath',key,'-authenticationKeyID',config.ASC_KEY_ID,'-authenticationKeyIssuerID',config.ASC_ISSUER_ID];
const r=spawnSync('/usr/bin/xcodebuild',command,{stdio:'inherit',env:{...process.env,DEVELOPER_DIR:'/Applications/Xcode.app/Contents/Developer'}});
process.exit(r.status??1);
