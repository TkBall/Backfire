import pickle,json,numpy as np
R=pickle.load(open('solid.pkl','rb'));J={}
rng=np.random.default_rng(4)
for n,ms in R.items():
  for k,m in enumerate(ms):
    P,N,U,C,I=m['P'].copy(),m['N'].copy(),m['U'],m['C'],m['I'];leaf=k==1
    if leaf and n<8:
      L=len(P)//8;want=min(L,1250);pick=rng.permutation(L)[:want];q=P.reshape(L,2,4,3)[pick,rng.integers(0,2,want)];u=U.reshape(L,2,4,2)[pick,0];c=q.mean(1,keepdims=True);q=c+(q-c)*(L/want)**.5*1.12
      f=I.reshape(L,-1,3)[0]%8;f=np.array([t for t in f if t.max()<4]);I=(np.arange(want)[:,None,None]*4+f).reshape(-1);P=q.reshape(-1,3);U=u.reshape(-1,2)
      ctr=np.array([0,np.average(P[:,1]),0]);R0=np.abs(P-ctr).max(0);v=(P-ctr)/R0;d=np.linalg.norm(v,axis=1)
      if n in(4,5): # conifers: depth measured from the trunk at each height
        r=np.hypot(P[:,0],P[:,2]);w=np.maximum(.03,(1-P[:,1])*.36);d=np.minimum(1,r/w);v=np.stack([P[:,0]/w,np.full(len(P),.5),P[:,2]/w],1)
      N=v+np.array([0,.35,0]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-6;ao=.3+.7*np.clip(d,0,1)**1.3;ao*=.8+.2*(P[:,1]-P[:,1].min())/np.ptp(P[:,1]);C=np.repeat(ao[:,None],3,1)
    elif not leaf and n<8:
      y=P[:,1];a=np.where(y<P[:,1].max()*.3,.95,.6);C=np.repeat(a[:,None],3,1);U=U*np.array(m['rep'] or [1,1])
    if C is None:C=np.ones_like(P)
    if U is None:U=np.zeros((len(P),2))
    J[f"{n}_{'leaf' if leaf else 'wood'}"]=dict(P=P.ravel().round(5).tolist(),N=N.ravel().round(3).tolist(),U=U.ravel().round(4).tolist(),C=C.ravel().round(3).tolist(),I=I.astype(int).ravel().tolist())
json.dump(J,open('slim.json','w'))
