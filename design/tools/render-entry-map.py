#!/usr/bin/env python3
"""Produce accurate illustrated arena entry maps from the real collision map
and the game's original environment materials; no invented paths or barriers."""
import json,sys,math,random
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter,ImageEnhance
ROOT=Path(__file__).resolve().parents[2]
ENV=ROOT/'client/assets/menagerie/environment'
maps=json.loads(Path(sys.argv[1]).read_text())
W,H=1280,920
art={}
def asset(name):
 if name not in art:art[name]=Image.open(ENV/(name+'.webp')).convert('RGBA')
 return art[name]
def tile(name,size):
 x,y,w,h=size;t=asset(name).resize((152,152),Image.Resampling.LANCZOS)
 layer=Image.new('RGBA',(w,h))
 for j in range(0,h,152):
  for i in range(0,w,152):layer.alpha_composite(t,(i,j))
 return layer
floors={
'zoo':{'glasshouse':'floor-grass','powder':'floor-powder','ticket':'floor-grass','boiler':'floor-yard','ring':'floor-gravel'},
'prison':{'glasshouse':'floor-ring','powder':'floor-powder','ticket':'floor-yard','boiler':'floor-gravel','ring':'floor-cobble'}}
def pointshadow(c,x,y,w,h,alpha=100):
 shadow=Image.new('RGBA',(max(4,w+32),max(4,h+32)));d=ImageDraw.Draw(shadow);d.ellipse((16,16,w+16,h+16),fill=(3,9,12,alpha));shadow=shadow.filter(ImageFilter.GaussianBlur(7))
 c.alpha_composite(shadow,(round(x-w/2)-12,round(y-h/2)-9))
def sprite(c,name,x,y,width,height,drop=1):
 im=asset(name)
 scale=min(width/im.width,height/im.height)
 if scale<=0:return
 im=im.resize((max(1,round(im.width*scale)),max(1,round(im.height*scale))),Image.Resampling.LANCZOS)
 if drop:pointshadow(c,x,y+5,round(im.width*.8),round(im.height*.48),110)
 c.alpha_composite(im,(round(x-im.width/2),round(y-im.height/2)))
def wall(c,o):
 x,y,w,h=map(round,(o['x'],o['y'],o['w'],o['h']));kind=o['kind'];d=ImageDraw.Draw(c)
 # Exact wall footprint, with material shading and raised post tops.
 d.rounded_rectangle((x+3,y+5,x+w+3,y+h+5),radius=3,fill=(11,17,20,155))
 if kind in ('bars','fence'):
  color='#514d42' if kind=='fence' else '#333947';highlight='#ad9266' if kind=='fence' else '#a6a8b1'
  if w>=h:
   d.rectangle((x,y+h*.25,x+w,y+h*.75),fill=color);d.line((x,y+h*.29,x+w,y+h*.29),fill=highlight,width=3)
   for j in range(x+6,x+w,23):d.rounded_rectangle((j-4,y+2,j+4,y+h-2),radius=2,fill=highlight,outline='#453c35',width=2)
  else:
   d.rectangle((x+w*.25,y,x+w*.75,y+h),fill=color);d.line((x+w*.29,y,x+w*.29,y+h),fill=highlight,width=3)
   for j in range(y+6,y+h,23):d.rounded_rectangle((x+2,j-4,x+w-2,j+4),radius=2,fill=highlight,outline='#453c35',width=2)
 else:
  d.rounded_rectangle((x,y,x+w,y+h),radius=3,fill='#777579',outline='#c4b6a0',width=2)
  if w>=h:
   for j in range(x+23,x+w,28):d.line((j,y+2,j,y+h-2),fill='#414754',width=2)
   d.line((x+2,y+4,x+w-2,y+4),fill='#b4a797',width=2)
  else:
   for j in range(y+23,y+h,28):d.line((x+2,j,x+w-2,j),fill='#414754',width=2)
   d.line((x+4,y+2,x+4,y+h-2),fill='#b4a797',width=2)
def render(arena):
 key=arena['id'];c=tile('floor-cobble',(0,0,W,H));d=ImageDraw.Draw(c)
 # Distinct room textures are clipped to their actual world-floor boundaries.
 for room in arena['rooms']:
  x,y,w,h=map(round,(room['x'],room['y'],room['w'],room['h']))
  lay=tile(floors[key][room['id']],(x,y,w,h))
  # Rich, subtle color grading creates legible POI regions.
  tint=Image.new('RGBA',lay.size,room['color']);tint.putalpha(46 if room['outdoor'] else 34)
  lay.alpha_composite(tint);c.alpha_composite(lay,(x,y))
  d=ImageDraw.Draw(c);d.rectangle((x+2,y+2,x+w-2,y+h-2),outline=(218,198,153,130),width=3)
  d.rectangle((x+7,y+7,x+w-7,y+h-7),outline=(30,37,34,90),width=2)
 # Gates and walls exactly match collision geometry.
 for o in arena['obstacles']:
  if o['kind'] in ('wall','fence','bars'):wall(c,o)
 # Fixtures and miniature props match real cover locations, with shadows.
 for o in arena['obstacles']:
  k=o['kind'];x=o['x']+o['w']/2;y=o['y']+o['h']/2
  if k in ('wall','fence','bars'):continue
  horizontal=o['w']>=o['h']
  name=o.get('skin') or {'rock':'cover-rock','planter':'cover-planter-h' if horizontal else 'cover-planter-v',
   'counter':'cover-counter-h' if horizontal else 'cover-counter-v','booth':'cover-booth-h' if horizontal else 'cover-booth-v',
   'boiler':'cover-boiler-h' if horizontal else 'cover-boiler-v','pillar':'cover-pillar','crate':'cover-crate'}.get(k,'cover-rock')
  if not (ENV/(name+'.webp')).exists():name='cover-rock'
  sprite(c,name,x,y,o['w']*1.45+8,o['h']*1.45+14)
 for p in arena['props']:
  name='prop-'+p['kind']
  if (ENV/(name+'.webp')).exists():sprite(c,name,p['x'],p['y'],31,32)
 # A little cinematic falloff along the edge, retaining the exact map extents.
 shade=Image.new('RGBA',(W,H));sd=ImageDraw.Draw(shade)
 for i in range(28):sd.rectangle((i,i,W-1-i,H-1-i),outline=(14,18,23,round(70*(1-i/28))),width=1)
 c.alpha_composite(shade);d=ImageDraw.Draw(c);d.rectangle((3,3,W-4,H-4),outline='#98764b',width=4)
 return c.convert('RGB')
for key,arena in maps.items():
 img=render(arena)
 img.save(ENV/('entry-'+key+'.webp'),format='WEBP',quality=91,method=4)
 print(key,img.size)
