from PIL import Image, ImageDraw
import sys
src,out,x0,y0,x1,y1,s=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:8])
im=Image.open(src).convert('RGBA'); bg=Image.new('RGBA',im.size,(150,230,170,255)); bg.alpha_composite(im)
c=bg.crop((x0,y0,x1,y1)).resize(((x1-x0)*s,(y1-y0)*s),Image.LANCZOS); d=ImageDraw.Draw(c)
for x in range((x0//25+1)*25,x1,25):
    d.line([((x-x0)*s,0),((x-x0)*s,c.height)],fill=(0,0,255,70) if x%100 else (255,0,0,150)); 
    if x%50==0: d.text(((x-x0)*s+2,2),str(x),fill=(0,0,0))
for y in range((y0//25+1)*25,y1,25):
    d.line([(0,(y-y0)*s),(c.width,(y-y0)*s)],fill=(0,0,255,70) if y%100 else (255,0,0,150))
    if y%50==0: d.text((2,(y-y0)*s+2),str(y),fill=(0,0,0))
c.save(out)
