import ezdxf, math
from ezdxf.enums import TextEntityAlignment as A
OUT="/home/user/ROBOT-TEST/nomenclature/"
KG={6:0.222,8:0.395,12:0.888}
HK=0.25  # crochets cadres (notes)
# (forme, params) ; longueur calculée
def L(f,p):
    if f=='D': return p[0]
    if f in('CG','CD'): return p[0]+p[1]
    if f=='U': return sum(p)
    if f=='C': return round(2*(p[0]+p[1])+HK,2)
    if f=='E': return round(p[0]+0.12,2)
# groupes: (label, [ (ø, forme, params, par_el, nb_el, esp, flag) ])
G=[
("SEMELLE S1  1.90x1.50x0.50",[
 (12,'C',(1.80,0.38),12,28,'0.13',''),(12,'C',(1.40,0.40),9,28,'0.23',''),
 (12,'U',(0.70,1.40,0.50),12,28,'-',''),(8,'C',(0.54,0.54),6,28,'-',''),
 (8,'E',(0.54,),24,28,'-','*')]),
("SEMELLE S2  1.70x1.40x0.50",[
 (12,'C',(1.60,0.38),10,12,'0.14',''),(12,'C',(1.30,0.40),9,12,'0.20',''),
 (12,'CG',(0.70,1.60),12,12,'-',''),(8,'C',(0.34,0.24),12,12,'-',''),
 (8,'E',(0.24,),12,12,'-',''),(8,'E',(0.34,),12,12,'-','')]),
("SEMELLE S3  2.00x?x0.50",[
 (12,'C',(1.90,0.38),12,1,'-','*'),(12,'C',(1.80,0.40),12,1,'-','*'),
 (12,'U',(0.70,1.40,0.50),12,1,'-',''),(8,'C',(0.54,0.54),6,1,'-',''),
 (8,'E',(0.54,),24,1,'-','*')]),
("HANGAR LOT A (1)(2)(3)",[
 (12,'CG',(0.30,11.70),3,4,'-','*'),(12,'CD',(11.70,0.30),3,4,'-','*'),
 (12,'D',(12.00,),6,4,'-','*'),(12,'D',(2.90,),3,4,'-','*'),
 (12,'D',(12.00,),8,2,'-',''),(6,'C',(0.44,0.19),320,2,'-','')]),
("HANGAR N1 + N2",[
 (12,'CG',(0.30,11.70),6,4,'-',''),(12,'CG',(0.30,8.80),6,4,'-','*'),
 (12,'D',(12.00,),2,4,'-',''),(12,'D',(8.80,),2,4,'-',''),
 (6,'C',(0.44,0.19),133,2,'-','*')]),
("HANGAR LOT C",[
 (12,'CG',(0.30,11.70),6,2,'-',''),(12,'CD',(11.70,0.30),6,2,'-',''),
 (12,'D',(7.70,),6,2,'-',''),(12,'D',(12.00,),4,2,'-',''),
 (12,'D',(7.70,),2,2,'-',''),(6,'C',(0.44,0.19),200,1,'-','')]),
]
rows=[];n=0
for lab,items in G:
    for d,f,p,pe,ne,esp,fl in items:
        n+=1;lu=L(f,p);tot=pe*ne;lt=round(tot*lu,2);kg=round(lt*KG[d],2)
        rows.append(dict(n=n,g=lab,d=d,f=f,p=p,pe=pe,ne=ne,tot=tot,esp=esp,lu=lu,lt=lt,kg=kg,fl=fl))

doc=ezdxf.new('R2000',setup=True);msp=doc.modelspace()
for nm,c in[('NOMENC-CADRE',7),('NOMENC-TEXTE',7),('NOMENC-SCHEMA',3),('NOMENC-GROUPE',1)]:
    doc.layers.add(nm,color=c)
def T(s,x,y,h=2.5,lay='NOMENC-TEXTE',rot=0,al=A.MIDDLE_CENTER,col=256):
    msp.add_text(s,height=h,rotation=rot,dxfattribs={'layer':lay,'color':col}).set_placement((x,y),align=al)
def ln(a,b,lay='NOMENC-CADRE',col=256): msp.add_line(a,b,dxfattribs={'layer':lay,'color':col})
def pl(pts,lay='NOMENC-SCHEMA',closed=False): msp.add_lwpolyline(pts,close=closed,dxfattribs={'layer':lay})
W=[('N°',10),('TYPE',11),('Ø',9),('Par\nElément',16),("d'éléments",16),('TOTAL',14),('Esp',12),('Long.\nUnitaire',17),('SCHEMA',62),('Long.\nTOTALE',20),('Poids\n(kg)',20)]
X=[0];[X.append(X[-1]+w) for _,w in W]
GX=-14; RH=10; HH=14
top=0
# en-tête
ln((X[0],top),(X[-1],top));ln((X[0],top-HH),(X[-1],top-HH))
ln((X[3],top-6),(X[6],top-6))
for i,(h,w) in enumerate(W):
    if i in(3,4,5):
        T(h.replace('\n',' '),(X[i]+X[i+1])/2,top-10,1.8)
    else:
        parts=h.split('\n')
        for k,s in enumerate(parts): T(s,(X[i]+X[i+1])/2,top-HH/2+(len(parts)-1)*1.6-k*3.2,2.4)
T('NOMBRE',(X[3]+X[6])/2,top-3,2.4)
def schema(r,x0,y0):
    f,p=r['f'],r['p'];cx=x0+31;cy=y0-RH/2;h=1.8
    if f=='D':
        pl([(cx-22,cy-1.5),(cx+22,cy-1.5)]);T(f"{p[0]:.2f}",cx,cy+0.3,h,al=A.BOTTOM_CENTER)
    elif f=='CG':
        pl([(cx-20,cy+2.5),(cx-20,cy-2.5),(cx+22,cy-2.5)]);T(f"{p[0]:.2f}",cx-21,cy,h,al=A.MIDDLE_RIGHT);T(f"{p[1]:.2f}",cx+1,cy-1.8,h,al=A.BOTTOM_CENTER)
    elif f=='CD':
        pl([(cx-22,cy-2.5),(cx+20,cy-2.5),(cx+20,cy+2.5)]);T(f"{p[1]:.2f}",cx+21,cy,h,al=A.MIDDLE_LEFT);T(f"{p[0]:.2f}",cx-1,cy-1.8,h,al=A.BOTTOM_CENTER)
    elif f=='U':
        pl([(cx-18,cy+3),(cx-18,cy-2.5),(cx+18,cy-2.5),(cx+18,cy+3)]);T(f"{p[0]:.2f}",cx-19,cy,h,al=A.MIDDLE_RIGHT);T(f"{p[2]:.2f}",cx+19,cy,h,al=A.MIDDLE_LEFT);T(f"{p[1]:.2f}",cx,cy-1.8,h,al=A.BOTTOM_CENTER)
    elif f=='C':
        w=16;hh=3.2;pl([(cx-w,cy-hh),(cx+w,cy-hh),(cx+w,cy+hh),(cx-w,cy+hh)],closed=True)
        pl([(cx+w-2.5,cy+hh),(cx+w-0.5,cy+hh-2)]);pl([(cx+w,cy+hh-2.5),(cx+w-2,cy+hh-0.5)])
        T(f"{p[0]:.2f}",cx,cy-hh+0.5,h,al=A.BOTTOM_CENTER);T(f"{p[1]:.2f}",cx+w+1,cy,h,al=A.MIDDLE_LEFT);T('cadre',cx-w-1,cy,1.5,al=A.MIDDLE_RIGHT)
    elif f=='E':
        pl([(cx-12,cy+0.5),(cx-14,cy-1.5),(cx-12,cy-2.5),(cx+12,cy-2.5),(cx+14,cy-1.5),(cx+12,cy+0.5)])
        T(f"{p[0]:.2f}",cx,cy-1.8,h,al=A.BOTTOM_CENTER);T('épingle',cx-15,cy-1,1.5,al=A.MIDDLE_RIGHT)
y=top-HH;gstart={}
for r in rows:
    y2=y-RH;ln((X[0],y2),(X[-1],y2))
    gstart.setdefault(r['g'],[y,y2]);gstart[r['g']][1]=y2
    vals=[str(r['n'])+(r['fl'] and '*'),'HA',str(r['d']),str(r['pe']),str(r['ne']),str(r['tot']),r['esp'],f"{r['lu']:.2f}",None,f"{r['lt']:.2f}",f"{r['kg']:.2f}"]
    for i,v in enumerate(vals):
        if v is None: schema(r,X[i],y)
        else: T(v,(X[i]+X[i+1])/2,y-RH/2,2.6)
    y=y2
for x in X: ln((x,top),(x,y))
# libellés de groupe (rouges, verticaux)
for g,(a,b) in gstart.items():
    ln((GX+8,a-0.5),(GX+8,b+0.5),'NOMENC-GROUPE');ln((GX+8,a-0.5),(0,a-0.5),'NOMENC-GROUPE');ln((GX+8,b+0.5),(0,b+0.5),'NOMENC-GROUPE')
    T(g,GX+5,(a+b)/2,2.2 if (a-b)>45 else 1.7,'NOMENC-GROUPE',rot=90)
# récap par diamètre
y-=12;T('RECAPITULATIF PAR DIAMETRE',X[0],y,3.5,al=A.BOTTOM_LEFT);y-=3
cols=[('Ø',20),('Long. totale (m)',40),('kg/ml',25),('Semelles (kg)',35),('Hangar (kg)',35),('Poids total (kg)',40)]
cx=[0];[cx.append(cx[-1]+w) for _,w in cols]
def rowline(vals,yy,h=2.6):
    for i,v in enumerate(vals): T(v,(cx[i]+cx[i+1])/2,yy-RH/2,h)
ln((0,y),(cx[-1],y));rowline([c for c,_ in cols],y,2.3);y-=RH;ln((0,y),(cx[-1],y))
y0r=y+RH;GT=0;rec={}
for d in(12,8,6):
    lt=sum(r['lt'] for r in rows if r['d']==d)
    s=sum(r['kg'] for r in rows if r['d']==d and r['g'].startswith('SEM'));h=sum(r['kg'] for r in rows if r['d']==d and r['g'].startswith('HAN'))
    rec[d]=(lt,s,h);GT+=s+h
    rowline([f'HA{d}',f'{lt:.2f}',f'{KG[d]:.3f}',f'{s:.2f}',f'{h:.2f}',f'{s+h:.2f}'],y);y-=RH;ln((0,y),(cx[-1],y))
S=sum(v[1] for v in rec.values());H=sum(v[2] for v in rec.values())
rowline(['TOTAL','','',f'{S:.2f}',f'{H:.2f}',f'{GT:.2f}'],y,2.8);y-=RH;ln((0,y),(cx[-1],y))
for x in cx: ln((x,y0r+RH),(x,y))
T("* Ligne à confirmer (voir note d'anomalies). Pertes/chutes non incluses. Esp. semelles déduites (enrobage 5 cm).",0,y-6,2,al=A.BOTTOM_LEFT)
T('NOMENCLATURE DES ACIERS - SEMELLES S1/S2/S3 & HANGAR',X[0],top+6,4.5,al=A.BOTTOM_LEFT)
doc.saveas(OUT+'nomenclature_aciers.dxf')
import json;json.dump(dict(rows=rows,rec={str(k):v for k,v in rec.items()},S=S,H=H,GT=GT),open('/tmp/claude-0/s/494466709025/scratchpad/res.json','w'),indent=0)
print(S,H,GT,rec)
