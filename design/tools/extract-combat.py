#!/usr/bin/env python3
"""Extract the 5x3 authored combat atlas and normalize its foot anchor to idle art."""
import importlib.util
import sys
from pathlib import Path
from PIL import Image, ImageFilter

base=Path(__file__).parent
spec=importlib.util.spec_from_file_location('extract_art',base/'extract-art.py')
module=importlib.util.module_from_spec(spec)
sys.modules[spec.name]=module
spec.loader.exec_module(module)

def extract(source:Path,out:Path,poses=('windup','strike','guard')):
    layout=module.Layout(5,3,tuple(f'{v}-{pose}' for pose in poses for v in range(5)),shared_canvas=True)
    raw=Image.open(source).convert('RGBA')
    alpha=raw.getchannel('A')
    border=sorted(alpha.getpixel((x,0)) for x in range(0,alpha.width,12))
    floor=180 if border[len(border)//2]>80 else 15
    im=module.read_foreground(source,floor,250 if floor>15 else 255)
    sprites=module.extract_alpha(im,layout,70,30,2,False)
    # The height and bottom contact of the walking canvas determine world
    # scale. Use one scale across all action poses so a genuine crouch stays
    # short and extended limbs can occupy a wider silhouette.
    reference=Image.open(out/'0-idle.webp').convert('RGBA')
    width,height=reference.size
    bbox=reference.getchannel('A').point(lambda a:255 if a>70 else 0).getbbox()
    bottom_margin=max(8,height-bbox[3])
    max_height=max(s.height for s in sprites)
    scale=(height-bottom_margin-8)/max_height
    width=max(width,max(round(s.width*scale) for s in sprites)+16)
    frames=[]
    for name,sprite in zip(layout.names,sprites):
        size=(max(1,round(sprite.width*scale)),max(1,round(sprite.height*scale)))
        sprite=sprite.resize(size,Image.Resampling.LANCZOS)
        frame=Image.new('RGBA',(width,height))
        frame.alpha_composite(sprite,((width-size[0])//2,height-bottom_margin-size[1]))
        frame.save(out/(name+'.webp'),lossless=True,method=6)
        frames.append(frame)
    module.write_contact_sheet(Path('/private/tmp')/(out.name+'-'+poses[0]+'-review.png'),frames,layout)
    print(out.name,len(frames), 'canvas',width,height,'scale',round(scale,2))
if __name__=='__main__':
    extract(Path(sys.argv[1]),Path(sys.argv[2]),tuple(sys.argv[3:]) or ('windup','strike','guard'))
