#!/usr/bin/env python3
"""Extract and normalize an original 5×3 direction/pose sprite atlas."""
import sys, importlib.util, io
from pathlib import Path
from PIL import Image
base=Path(__file__).parent
spec=importlib.util.spec_from_file_location('extract_art',base/'extract-art.py')
module=importlib.util.module_from_spec(spec);sys.modules[spec.name]=module;spec.loader.exec_module(module)

def read(source):
    raw=Image.open(source).convert('RGBA')
    a=raw.getchannel('A')
    border=sorted(a.getpixel((x,0)) for x in range(0,a.width,12))
    median=border[len(border)//2]
    floor=205 if median>80 else 80 if median>12 else max(10,median+12)
    ceiling=248
    return module.read_foreground(source,floor,ceiling)

def extract(source,out,poses):
    out.mkdir(parents=True,exist_ok=True)
    layout=module.Layout(5,3,tuple(f'{v}-{pose}' for pose in poses for v in range(5)),shared_canvas=True)
    im=read(source)
    try:sprites=module.extract_alpha(im,layout,70,30,2,False)
    except ValueError as e:
        print('Island extraction needed fallback:',e)
        # Nominal cells are only used if isolated-alpha grouping cannot assign all cells.
        sprites=module.extract_alpha(im,layout,100,35,1,True)
    if poses[0]=='idle':
        height=260; margin=12
        scale=(height-margin-10)/max(s.height for s in sprites)
        width=max(round(s.width*scale) for s in sprites)+20
    else:
        reference=Image.open(out/'0-idle.webp').convert('RGBA')
        width,height=reference.size
        bbox=reference.getchannel('A').point(lambda a:255 if a>70 else 0).getbbox()
        margin=max(7,height-bbox[3])
        scale=(height-margin-10)/max(s.height for s in sprites)
        width=max(width,max(round(s.width*scale) for s in sprites)+14)
    frames=[]
    for name,sprite in zip(layout.names,sprites):
        size=(max(1,round(sprite.width*scale)),max(1,round(sprite.height*scale)))
        sprite=sprite.resize(size,Image.Resampling.LANCZOS)
        frame=Image.new('RGBA',(width,height))
        frame.alpha_composite(sprite,((width-size[0])//2,height-margin-size[1]))
        if frame.height>240 and poses[0]!='idle':
            frame=frame.resize((round(frame.width*240/frame.height),240),Image.Resampling.LANCZOS)
        frame.save(out/(name+'.webp'),format='WEBP',quality=93,method=3,alpha_quality=100,exact=True)
        frames.append(frame)
    module.write_contact_sheet(Path('/private/tmp')/(out.name+'-'+poses[0]+'-review.png'),frames,layout)
    print(out.name,poses[0],len(frames), width,height)
if __name__=='__main__':extract(Path(sys.argv[1]),Path(sys.argv[2]),tuple(sys.argv[3:]))
