#!/usr/bin/env python3
"""Pack all directional frames into one GPU-friendly WebP sheet per creature."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
import json,sys,hashlib
base=Path(sys.argv[1]) if len(sys.argv)>1 else Path('client/assets/menagerie/beasts')
poses=('idle','walk-a','walk-b','windup','strike','signature','guard','hit','ko','walk-c','walk-d','recover')
HEIGHT=192
def pack(folder):
    frames=[]
    for pose in poses:
        for view in range(5):
            f=folder/f'{view}-{pose}.webp'
            with Image.open(f) as im:
                im=im.convert('RGBA')
                assert im.getchannel('A').getextrema()==(0,255),f
                w=round(im.width*HEIGHT/im.height)
                frames.append(im.resize((w,HEIGHT),Image.Resampling.LANCZOS))
    width=max(im.width for im in frames)
    sheet=Image.new('RGBA',(width*5,HEIGHT*len(poses)))
    for i,im in enumerate(frames):
        row,col=divmod(i,5);sheet.alpha_composite(im,(col*width+(width-im.width)//2,row*HEIGHT))
    sheet.save(folder/'atlas.webp',format='WEBP',quality=90,method=3,alpha_quality=100,exact=True)
    return folder.name,{'w':width,'h':HEIGHT,'version':hashlib.sha256((folder/'atlas.webp').read_bytes()).hexdigest()[:12]}
dirs=sorted(x for x in base.iterdir() if x.is_dir())
with ThreadPoolExecutor(max_workers=6) as pool:manifest=dict(pool.map(pack,dirs))
(base/'atlas.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
print('Packed',len(manifest),'beasts into',round(sum((base/k/'atlas.webp').stat().st_size for k in manifest)/1024/1024,2),'MB')
