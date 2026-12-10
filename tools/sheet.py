import sys
from PIL import Image, ImageDraw
out=sys.argv[1]; files=sys.argv[2:]
ims=[Image.open(f).convert('RGB') for f in files]
w=max(i.width for i in ims); h=max(i.height for i in ims); n=min(5,len(ims))
c=Image.new('RGB',(w*n+8*n,h*((len(ims)+n-1)//n)+8),'white')
for k,i in enumerate(ims): c.paste(i,((k%n)*(w+8),(k//n)*(h+8)))
c.save(out)
