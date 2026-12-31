# Hands Harbour Street's buildings and ground shape from the game to Blender.
import base64,json,sys,numpy as np
from playwright.sync_api import sync_playwright
trk=int(sys.argv[1]) if len(sys.argv)>1 else 2
with sync_playwright() as p:
  b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page(viewport={'width':500,'height':300});g.on('pageerror',lambda x:print('ERR',x))
  g.goto('http://localhost:8123/backfire/index.html');g.wait_for_timeout(500);g.evaluate(f"()=>{{backfire.briefing(9,{trk},backfire.singleGrid(),()=>{{}})}}");g.wait_for_selector('#gobtn:not([disabled])',timeout=170000);g.click('#gobtn')
  r=g.evaluate("""()=>{const G=backfire.game;G.paused=true;const W=G.view.world,T=W.T,box=[-60,-60,1164,681],out=[],b64=a=>{const u=new Uint8Array(a.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
   const avg=t=>{if(!t||!t.image)return[1,1,1];const c=document.createElement('canvas');c.width=c.height=8;const q=c.getContext('2d');q.drawImage(t.image,0,0,8,8);const d=q.getImageData(0,0,8,8).data,a=[0,0,0];for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)a[k]+=d[i+k]/255/64;return a.map(v=>v**2.2)};
   for(const m of W.group.children){if(!m.isMesh||m.isInstancedMesh||m.material.transparent||!m.geometry.attributes.color||m.material===W.landMat||m.geometry.attributes.aLat||m.geometry.isInstancedBufferGeometry)continue;const P=m.geometry.attributes.position.array,C=m.geometry.attributes.color.array,I=new Uint32Array(m.geometry.index.array),t=avg(m.material.map),k=[m.material.color.r,m.material.color.g,m.material.color.b],Q=new Float32Array(C.length);for(let i=0;i<C.length;i++)Q[i]=C[i]*t[i%3]*k[i%3];m.updateMatrixWorld();if(m.position.length()>0)continue;out.push([b64(new Float32Array(P)),b64(Q),b64(I)])}
   for(const m of W.group.children){const a=m.isInstancedMesh&&m.geometry.attributes;if(!a?.color||a.aSkin||!m.geometry.index)continue;const n=a.position.count,N=m.count,P=new Float32Array(n*N*3),Q=new Float32Array(n*N*3),J=m.geometry.index.array,I=new Uint32Array(J.length*N),v=m.position.clone(),M=m.matrix.clone(),t=m.instanceColor?.array;for(let q=0;q<N;q++){m.getMatrixAt(q,M);for(let i=0;i<n;i++){v.fromBufferAttribute(a.position,i).applyMatrix4(M);P.set([v.x,v.y,v.z],(q*n+i)*3);for(let k=0;k<3;k++)Q[(q*n+i)*3+k]=a.color.getComponent(i,k)*(t?t[q*3+k]:1)}for(let i=0;i<J.length;i++)I[q*J.length+i]=J[i]+q*n}out.push([b64(P),b64(Q),b64(I)])}
   const nx=409,nz=248,H=new Float32Array(nx*nz);for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const x=box[0]+(box[2]-box[0])*i/(nx-1),z=box[1]+(box[3]-box[1])*j/(nz-1),p=W.probe(x,z);H[j*nx+i]=p.d<T.wall+6?T.y[p.i]:W.heightAt(x,z)}
   return{out,nx,nz,box,H:b64(H),sun:G.view.sunDir.toArray(),light:G.view.sky.light,haze:G.view.sky.haze}}""")
  P,C,I=[],[],[];n=0
  for a,c,i in r['out']:
    a=np.frombuffer(base64.b64decode(a),'f4').reshape(-1,3);P.append(a);C.append(np.frombuffer(base64.b64decode(c),'f4').reshape(-1,3));I.append(np.frombuffer(base64.b64decode(i),'u4').reshape(-1,3)+n);n+=len(a)
  np.savez('blend/scene.npz',P=np.concatenate(P),C=np.concatenate(C),I=np.concatenate(I),H=np.frombuffer(base64.b64decode(r['H']),'f4').reshape(r['nz'],r['nx']),box=r['box'],sun=r['sun'],light=r['light']);print(len(r['out']),'meshes',n,'points')
