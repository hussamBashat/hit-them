# يقطّع كل شخصية إلى رأس وجسم بدون رقبة (الرقبة تُرسم برمجياً داخل اللعبة)
from PIL import Image, ImageDraw, ImageChops, ImageFilter
import numpy as np, os
os.chdir(os.path.dirname(os.path.abspath(__file__))+'/../assets/img')
def mask(size, poly):
    m=Image.new('L',(size[0]*4,size[1]*4),0)
    ImageDraw.Draw(m).polygon([(x*4,y*4) for x,y in poly],fill=255)
    return m.resize(size,Image.LANCZOS)
CH={
 'abu':{'head':[(55,80),(95,40),(150,12),(200,0),(300,0),(380,12),(400,60),(417,130),(422,185),(448,150),(478,145),(496,165),(497,195),(486,235),(460,270),(437,292),(424,294),(425,330),(416,372),(400,388),(381,382),
                (376,381),(352,396),(327,406),(311,421),(302,434),(289,443),(272,448),(257,445),(243,434),(233,422),(205,422),(172,410),(148,395),(122,357),(102,320),(86,316),(64,298),(40,265),(34,238),(46,224),(68,228),(74,232),(66,150),(58,90)],
        'top':505,'neck':[(262,370),(388,360),(388,508),(374,514),(272,514),(262,508)]},
 'maq':{'head':[(66,115),(95,60),(140,22),(200,3),(270,0),(340,10),(400,40),(436,90),(446,140),(440,190),(446,190),(456,205),(453,250),(436,296),(412,336),(398,346),(391,346),(385,365),(381,383),(373,398),(353,418),(325,434),(311,446),(296,456),(276,462),(248,461),(222,455),(197,441),(172,402),(150,368),(143,350),(128,346),(118,300),(100,262),(90,226),(104,222),(92,190),(70,130)],
        'top':472,'neck':[(264,380),(392,370),(390,474),(374,480),(276,480),(264,474)]},
}
for n,c in CH.items():
    src=Image.open(n+'_src.png').convert('RGBA')
    # تقليص بكسل واحد لإزالة الهالة البيضاء حول الخطوط
    a=src.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    src.putalpha(a)
    hm=mask(src.size,c['head'])
    head=src.copy(); head.putalpha(ImageChops.multiply(src.getchannel('A'),hm))
    rm=ImageChops.lighter(hm,mask(src.size,c['neck']))
    ImageDraw.Draw(rm).rectangle([0,0,src.width,c['top']],fill=255)
    body=src.copy(); body.putalpha(ImageChops.multiply(src.getchannel('A'),ImageChops.invert(rm)))
    hb=head.getbbox(); hb=(max(0,hb[0]-6),max(0,hb[1]-6),hb[2]+6,hb[3]+6)
    bb=body.getbbox()
    head.crop(hb).save(n+'_head.webp',lossless=False,quality=93,method=6)
    body.crop(bb).save(n+'_body.webp',lossless=False,quality=90,method=6)
    print(n,'size',src.size,'head',hb,'body',bb)
    g=Image.new('RGBA',(src.width*2+20,src.height),(110,220,140,255))
    g.alpha_composite(body,(0,0)); g.alpha_composite(head,(src.width+20,0)); g.save('/tmp/cut_%s.png'%n)
