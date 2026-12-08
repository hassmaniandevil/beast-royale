// Keep source maps out of store binaries. Runtime artwork and all audio remain bundled.
import { readdir,rm } from 'node:fs/promises';
import { join } from 'node:path';
async function strip(dir) {
  for(const item of await readdir(dir,{withFileTypes:true})){
    const p=join(dir,item.name);
    if(item.isDirectory())await strip(p);
    else if(item.name.endsWith('.js.map'))await rm(p);
  }
}
await strip('client/dist');
// The offline beta has no legacy online mode; don't package its HTML entry.
await rm('client/dist/online.html',{force:true});
