#!/usr/bin/env python3
"""Stage the four owner-approved Kinehall images. Python standard library only."""
from pathlib import Path
import struct, zlib, re, math, sys

MASTERS = {
    "icon": "Faceted DK Cinema Icon.png",
    "blue": "Glossy Blue Glass Button-3.png",
    "red": "Glossy Red Pill Button-1.png",
    "white": "Glossy White Glass Button-2.png",
}
SIZES = (16, 24, 32, 48, 64, 72, 96, 128, 144, 152, 180, 192, 256, 384, 512, 1024)
SIG = b"\x89PNG\r\n\x1a\n"

def read_png(file):
    data = file.read_bytes()
    if not data.startswith(SIG):
        raise ValueError("Approved artwork is not a PNG: " + str(file))
    w,h,depth,kind,comp,filt,interlace = struct.unpack(">IIBBBBB",data[16:29])
    if not (0<w<=4096 and 0<h<=4096 and depth==8 and kind in (2,6) and comp==filt==interlace==0):
        raise ValueError("Unsupported approved PNG format: " + str(file))
    bpp=3 if kind==2 else 4
    chunks=[]; pos=8
    while pos+12<=len(data):
        n=struct.unpack_from(">I",data,pos)[0]
        tag=data[pos+4:pos+8]; body=data[pos+8:pos+8+n]
        if tag==b"IDAT": chunks.append(body)
        pos+=12+n
        if tag==b"IEND": break
    raw=zlib.decompress(b"".join(chunks)); stride=w*bpp
    if len(raw)!=(stride+1)*h: raise ValueError("Invalid PNG scanlines")
    rows=[]; prev=bytearray(stride)
    for y in range(h):
        offset=y*(stride+1); mode=raw[offset]; row=bytearray(raw[offset+1:offset+1+stride])
        if mode not in range(5): raise ValueError("Invalid PNG filter")
        if mode:
            for x in range(stride):
                a=row[x-bpp] if x>=bpp else 0; b=prev[x]
                if mode==1: p=a
                elif mode==2: p=b
                elif mode==3: p=(a+b)//2
                else:
                    c=prev[x-bpp] if x>=bpp else 0
                    da=abs(b-c); db=abs(a-c); dc=abs(a+b-2*c)
                    p=a if da<=db and da<=dc else b if db<=dc else c
                row[x]=(row[x]+p)&255
        rows.append(row); prev=row
    return w,h,bpp,rows

def chunk(tag,body):
    return struct.pack(">I",len(body))+tag+body+struct.pack(">I",zlib.crc32(tag+body)&0xffffffff)

def png(w,h,rows):
    return SIG+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(b"\0"+bytes(r) for r in rows),6))+chunk(b"IEND",b"")

class Art:
    def __init__(self,filename,button=False):
        self.w,self.h,self.bpp,self.rows=read_png(filename)
        # Remove only the black exterior of the convex rounded artwork.
        # Keep the dark internal letterforms, filmstrip and bezel intact.
        self.edges=[]
        for row in self.rows:
            step=self.bpp
            def visible(x):
                i=x*step
                return max(row[i],row[i+1],row[i+2])>24 and (step==3 or row[i+3]>0)
            left=next((x for x in range(self.w) if visible(x)),self.w)
            right=next((x for x in range(self.w-1,left-1,-1) if visible(x)),-1)
            self.edges.append((left,right))
        if button:
            # Use the connected opaque body, not stray semitransparent specks
            # around the generated pill. Preserve alpha within its silhouette.
            cx=self.w//2
            for y,row in enumerate(self.rows):
                def opaque(x):
                    i=x*self.bpp
                    return row[i+3]>=128 if self.bpp==4 else max(row[i:i+3])>24
                if not opaque(cx):
                    self.edges[y]=(self.w,-1)
                    continue
                l=r=cx
                while l>0 and opaque(l-1): l-=1
                while r+1<self.w and opaque(r+1): r+=1
                self.edges[y]=(l,r)
        valid=[(y,l,r) for y,(l,r) in enumerate(self.edges) if l<=r]
        if not valid: raise ValueError("Empty artwork")
        self.bounds=(min(l for _,l,_ in valid),valid[0][0],max(r for _,_,r in valid)+1,valid[-1][0]+1)
    def pixel(self,x,y):
        if not (0<=x<self.w and 0<=y<self.h): return (0,0,0,0)
        l,r=self.edges[y]
        if not l<=x<=r: return (0,0,0,0)
        row=self.rows[y]; i=x*self.bpp
        return row[i],row[i+1],row[i+2],row[i+3] if self.bpp==4 else 255
    def render(self,w,h,button=False,square=False):
        x0,y0,x1,y1=self.bounds if button else (0,0,self.w,self.h)
        sw,sh=x1-x0,y1-y0
        # Resample end caps separately when fitting square transport controls.
        cap=min(sh*.47,sw*.23)
        def sx(t):
            if not square: return x0+t*sw-.5
            out=.47
            if t<out: return x0+t/out*cap-.5
            if t>1-out: return x1-cap+(t-1+out)/out*cap-.5
            return x0+cap+(t-out)/(1-2*out)*(sw-2*cap)-.5
        xs=[sx((x+.5)/w) for x in range(w)]
        output=[]
        for y in range(h):
            sy=y0+(y+.5)*sh/h-.5; iy=math.floor(sy); fy=sy-iy
            row=bytearray()
            for x in xs:
                ix=math.floor(x); fx=x-ix
                samples=(self.pixel(ix,iy),self.pixel(ix+1,iy),self.pixel(ix,iy+1),self.pixel(ix+1,iy+1))
                weights=((1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy)
                alpha=sum(p[3]*k for p,k in zip(samples,weights))
                if alpha:
                    row.extend(round(sum(p[c]*p[3]*k for p,k in zip(samples,weights))/alpha) for c in range(3))
                    row.append(round(alpha))
                else: row.extend((0,0,0,0))
            output.append(row)
        return png(w,h,output)


# Owner-approved flat gold Metro tile, vector reconstruction of the selected
# four-pane/play artwork (reference canvas 1248 x 1248). No external assets.
GOLD=(255,196,0,255)
WHITE=(255,255,255,255)
PANES=(
 ((177,387),(563,313),(563,606),(177,606)),
 ((606,306),(1073,213),(1073,606),(606,606)),
 ((177,643),(563,643),(563,973),(177,903)),
 ((606,643),(1073,643),(1073,1058),(606,980)),
)
PLAY=((738,695),(962,819),(738,940))
def metro_icon(n):
    # Scanline supersampling gives clean edges at small launcher sizes.
    k=4; scale=n*k/1248
    def spans(poly,y):
        cross=[]
        for (x0,y0),(x1,y1) in zip(poly,poly[1:]+poly[:1]):
            if min(y0,y1)<=y<max(y0,y1):
                cross.append((x0+(y-y0)*(x1-x0)/(y1-y0))*scale)
        cross.sort()
        return [(max(0,math.ceil(a-.5)),min(n*k,math.ceil(b-.5))) for a,b in zip(cross[::2],cross[1::2])]
    rows=[]
    for y in range(n):
        coverage=[0]*n
        for sub in range(k):
            sy=(y*k+sub+.5)/scale
            for poly,sign in [(p,1) for p in PANES]+[(PLAY,-1)]:
                for left,right in spans(poly,sy):
                    for x in range(left//k,(right+k-1)//k):
                        if 0<=x<n: coverage[x]+=sign*max(0,min(right,(x+1)*k)-max(left,x*k))
        row=bytearray()
        for c in coverage:
            c=max(0,min(k*k,c));row.extend(round(a+(b-a)*c/(k*k)) for a,b in zip(GOLD,WHITE))
        rows.append(row)
    return png(n,n,rows)

def stage(source,docs):
    source=Path(source)/"assets/images"; docs=Path(docs)
    icons=docs/"icons"; buttons=docs/"images"/"faceted-buttons"
    icons.mkdir(parents=True,exist_ok=True); buttons.mkdir(parents=True,exist_ok=True)
    sizes=set(SIZES)
    for file in icons.glob("*.png"):
        m=re.fullmatch(r"(?:dk-media-player|favicon|apple-touch-icon|icon)[-_](\d+)\.png",file.name)
        if m and 8<=int(m[1])<=1024: sizes.add(int(m[1]))
    variants={n:metro_icon(n) for n in sorted(sizes)}
    for n,data in variants.items():
        (icons/f"dk-media-player-{n}.png").write_bytes(data)
        for prefix in ("favicon","apple-touch-icon","icon"):
            file=icons/f"{prefix}-{n}.png"
            if file.exists() or prefix=="favicon" and n in (16,32,48): file.write_bytes(data)
    for name,n in (("apple-touch-icon.png",180),("icon.png",512),("favicon.png",32)):
        (icons/name).write_bytes(variants[n])
    # ICO uses PNG frames, supported by desktop and Chromium favicon readers.
    frames=[(n,variants[n]) for n in (16,24,32,48,64,128,256)]
    header=struct.pack("<HHH",0,1,len(frames)); offset=6+16*len(frames); entries=[]
    for n,data in frames:
        entries.append(struct.pack("<BBBBHHII",n%256,n%256,0,0,1,32,len(data),offset)); offset+=len(data)
    ico=header+b"".join(entries)+b"".join(data for _,data in frames)
    (icons/"favicon.ico").write_bytes(ico)
    for file in icons.glob("*.ico"): file.write_bytes(ico)
    for color in ("white","blue","red"):
        art=Art(source/MASTERS[color],button=True)
        (buttons/f"{color}.png").write_bytes(art.render(480,144,button=True))
        (buttons/f"{color}-square.png").write_bytes(art.render(144,144,button=True,square=True))
    print("Approved gold Metro icon, ICO and six existing button textures staged.")

if __name__=="__main__":
    if len(sys.argv)!=3: raise SystemExit("Usage: stage_faceted_art.py SOURCE_ROOT DOCS")
    stage(sys.argv[1],sys.argv[2])
