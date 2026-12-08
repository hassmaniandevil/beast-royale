"""Use the existing Ironback character art to create consistent native branding."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math
ROOT=Path(__file__).resolve().parents[2]
DARK="#131b2b"
def fit(img,size):
    img=img.copy(); img.thumbnail(size,Image.Resampling.LANCZOS); return img
def center(dest,im,x,y):
    dest.paste(im,(int(x-im.width/2),int(y-im.height/2)),im if im.mode=='RGBA' else None)
def icon():
    im=Image.new('RGB',(1024,1024),DARK); pix=im.load()
    for y in range(1024):
        for x in range(1024):
            a=max(0,1-math.hypot(x-512,(y-390)*.78)/780)
            pix[x,y]=(int(13+40*a),int(21+42*a),int(36+38*a))
    draw=ImageDraw.Draw(im)
    draw.ellipse((120,120,904,904),outline='#5b4836',width=10)
    draw.ellipse((139,139,885,885),outline='#c39a56',width=3)
    draw.polygon([(160,725),(198,483),(512,111),(826,483),(864,725),(512,920)],outline='#a78853',width=5)
    for ang in range(0,360,45):
        a=math.radians(ang); x=512+385*math.cos(a); y=512+385*math.sin(a)
        draw.polygon([(x,y-11),(x+11,y),(x,y+11),(x-11,y)],fill='#c99e58')
    art=Image.open(ROOT/'client/assets/menagerie/beasts/rock_tortoise/0-idle.webp').convert('RGBA')
    art=art.crop(art.getbbox()); art=fit(art,(775,775)) if art.width>=775 else art.resize((int(art.width*min(775/art.width,775/art.height)),int(art.height*min(775/art.width,775/art.height))),Image.Resampling.LANCZOS)
    shadow=Image.new('RGBA',im.size); mask=Image.new('L',im.size); mask.paste(art.getchannel('A'),((1024-art.width)//2,(1024-art.height)//2+24)); shadow.putalpha(mask.filter(ImageFilter.GaussianBlur(16))); im.paste(shadow,(0,0),shadow)
    center(im,art,512,505)
    return im
def splash(size,logo):
    im=Image.new('RGB',size,DARK); w,h=size; s=round(min(w,h)*.53); scaled=logo.resize((s,s),Image.Resampling.LANCZOS)
    center(im,scaled,w/2,h*.43)
    d=ImageDraw.Draw(im)
    fontpath='/System/Library/Fonts/Supplemental/Georgia Bold.ttf'
    f=ImageFont.truetype(fontpath,max(12,round(min(w,h)*.072)))
    d.text((w/2,h*.79),'BEAST ROYALE',font=f,anchor='mm',fill='#f3d49c')
    return im
logo=icon(); logo.save(ROOT/'resources/icon.png')
ios=ROOT/'ios/App/App/Assets.xcassets'
logo.save(ios/'AppIcon.appiconset/AppIcon-512@2x.png')
for p in (ios/'Splash.imageset').glob('*.png'):
    # Center artwork in the landscape-visible strip of the original square launch asset.
    im=Image.new('RGB',(2732,2732),DARK); panel=splash((2732,1400),logo); center(im,panel,1366,1366); im.save(p,optimize=True)
res=ROOT/'android/app/src/main/res'
for p in res.glob('mipmap-*/*.png'):
    size=Image.open(p).size
    if 'foreground' in p.name:
        out=Image.new('RGBA',size); scaled=logo.resize((int(size[0]*.68),int(size[1]*.68)),Image.Resampling.LANCZOS).convert('RGBA'); center(out,scaled,size[0]/2,size[1]/2)
    else: out=logo.resize(size,Image.Resampling.LANCZOS)
    out.save(p)
for p in res.glob('drawable*/splash.png'):
    size=Image.open(p).size; splash(size,logo).save(p,optimize=True)
p=res/'values/ic_launcher_background.xml';p.write_text(p.read_text().replace('#FFFFFF',DARK))
