# Grows the same trees as tex/trees.webp and saves slim 3D versions, two per kind.
import base64,json,io,re,numpy as np
from playwright.sync_api import sync_playwright
from PIL import Image
src=open('trees.py').read();print([l for l in src.split('\n') if 'palm' in l][:2])
import ast
m=re.search(r"=\s*(\[\(.*?\)\])",src,re.S);L=ast.literal_eval(m[1]);print(L)
F=lambda s,t:np.frombuffer(base64.b64decode(s),t)
with sync_playwright() as p:
  b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('pageerror',lambda x:print('ERR',x));g.goto('http://localhost:8123/tools/solid.html');g.wait_for_function('window.ready');R={}
  for n,q in enumerate(L):
    r=g.evaluate('([k,s])=>solid(k,s)',list(q[:2]));o=[]
    for m in r['out']:o.append(dict(P=F(m['P'],'f4').reshape(-1,3),N=F(m['N'],'f4').reshape(-1,3),U=F(m['U'],'f4').reshape(-1,2) if m['U'] else None,C=F(m['C'],'f4').reshape(-1,3) if m['C'] else None,I=F(m['I'],'u4'),tint=m['tint'],rep=m['rep']))
    R[n]=o;print(n,q,round(r['S'],1),[(len(x['P']),len(x['I'])//3,x['tint'],x['rep']) for x in o])
  import pickle;pickle.dump(R,open('solid.pkl','wb'))
  for n in(0,2,4,6):
    a=g.evaluate('k=>pic(k)',L[n][0]);k=L[n][0].split()[0].lower();B=Image.open(io.BytesIO(base64.b64decode(a[0]))).convert('RGB').resize((256,256),Image.LANCZOS);B.save(f'../backfire/tex/bark_{k}.jpg',quality=80);Q=Image.open(io.BytesIO(base64.b64decode(a[1]))).convert('RGBA').resize((256,256),Image.LANCZOS);Q.save(f'../backfire/tex/leaf_{k}.webp',quality=85,exact=True);print(k,Q.getextrema())
