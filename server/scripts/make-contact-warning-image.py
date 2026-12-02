# Builds public/media/email/keep-it-on-pairmundo.jpg, the picture in the contact-details warning email (no words, so it works in every language).
# Usage: python3 scripts/make-contact-warning-image.py public/media/email/icon.png public/media/email/keep-it-on-pairmundo.jpg
import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
W,H=1200,760
MID,BLUE2=(69,99,227),(92,124,250)
INK=(28,29,36); RED=(240,62,62); GREEN=(47,180,110); GREY=(222,226,238); BLUE=(59,91,219)
c=Image.new('RGBA',(W,H))
px=c.load()
for y in range(H):
    t=y/H
    col=tuple(round(MID[i]+(BLUE2[i]-MID[i])*t) for i in range(3))+(255,)
    for x in range(W): px[x,y]=col
def blob(box,fill):
    l=Image.new('RGBA',c.size,(0,0,0,0)); ImageDraw.Draw(l).ellipse(box,fill=fill); c.alpha_composite(l)
blob((-160,-200,420,330),(255,255,255,22)); blob((850,430,1400,980),(255,255,255,20))
def shadow_rr(box,r,alpha=70,blur=24,off=(8,22)):
    l=Image.new('RGBA',c.size,(0,0,0,0)); d=ImageDraw.Draw(l)
    x0,y0,x1,y1=box; d.rounded_rectangle((x0+off[0],y0+off[1],x1+off[0],y1+off[1]),r,fill=(20,30,90,alpha))
    c.alpha_composite(l.filter(ImageFilter.GaussianBlur(blur)))
def font(sz,bold=True):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try: return ImageFont.truetype(f,sz)
        except: pass
    return ImageFont.load_default()
# Profile card
box=(110,110,560,660); shadow_rr(box,36)
d=ImageDraw.Draw(c); d.rounded_rectangle(box,36,fill=(255,255,255,255))
# photo area
d.rounded_rectangle((140,140,530,380),24,fill=(214,222,250))
d.ellipse((285,175,385,275),fill=(160,176,236)); d.pieslice((245,265,425,445),180,360,fill=(160,176,236))
# name and lines
d.rounded_rectangle((140,410,360,436),13,fill=INK)
d.rounded_rectangle((140,456,500,472),8,fill=GREY); d.rounded_rectangle((140,486,460,502),8,fill=GREY)
# redacted contact line: phone icon + @ crossed out
d.rounded_rectangle((140,526,530,630),22,fill=(255,239,239))
parts=[("☎",font(44,False)),("@",font(44)),("www",font(40))]
widths=[d.textbbox((0,0),t,font=fo)[2] for t,fo in parts]
gap=34; total=sum(widths)+gap*(len(parts)-1); x=335-total//2
for (t,fo),w in zip(parts,widths):
    bb=d.textbbox((0,0),t,font=fo); d.text((x,578-(bb[1]+bb[3])//2),t,font=fo,fill=RED); x+=w+gap
d.line((175,606,495,550),fill=RED,width=8)
# Red no-badge on the card corner
cx,cy,r=530,540,0
# Chat side: two bubbles with check
shadow_rr((640,170,1090,280),40,60,20)
d=ImageDraw.Draw(c)
d.rounded_rectangle((640,170,1090,280),40,fill=(255,255,255,255))
d.rounded_rectangle((680,205,980,225),10,fill=GREY); d.rounded_rectangle((680,238,900,254),8,fill=GREY)
shadow_rr((720,310,1120,420),40,60,20)
d=ImageDraw.Draw(c)
d.rounded_rectangle((720,310,1120,420),40,fill=(255,255,255,255))
d.rounded_rectangle((760,345,1060,365),10,fill=(196,208,250)); d.rounded_rectangle((760,378,980,394),8,fill=(196,208,250))
# Shield with check
sx,sy=880,470
l=Image.new('RGBA',c.size,(0,0,0,0)); ld=ImageDraw.Draw(l)
shield=[(sx,sy),(sx+120,sy+40),(sx+110,sy+150),(sx,sy+230),(sx-110,sy+150),(sx-120,sy+40)]
ld.polygon([(x+8,y+18) for x,y in shield],fill=(20,30,90,80)); c.alpha_composite(l.filter(ImageFilter.GaussianBlur(14)))
d=ImageDraw.Draw(c)
d.polygon(shield,fill=(255,255,255,255))
inner=[(sx,sy+22),(sx+98,sy+54),(sx+90,sy+140),(sx,sy+206),(sx-90,sy+140),(sx-98,sy+54)]
d.polygon(inner,fill=GREEN)
d.line([(sx-48,sy+112),(sx-12,sy+148),(sx+52,sy+78)],fill=(255,255,255),width=20,joint='curve')
# App icon
try:
    ic=Image.open(sys.argv[1]).convert('RGBA').resize((84,84))
    m=Image.new('L',(84,84),0); ImageDraw.Draw(m).rounded_rectangle((0,0,83,83),20,fill=255)
    c.paste(ic,(1060,60),m)
except Exception as e: print(e)
c.convert('RGB').save(sys.argv[2],quality=88)
