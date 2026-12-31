import numpy as np
from scipy.ndimage import distance_transform_edt,gaussian_filter,binary_dilation
from PIL import Image
r=np.load('blend/raw.npz');v=r['sky']+4*r['sun'];inside=binary_dilation(r['sky'].max(-1)<.012,iterations=1)
i=distance_transform_edt(inside,return_distances=False,return_indices=True);v=v[i[0],i[1]]
v=np.stack([gaussian_filter(v[...,k],.7) for k in range(3)],-1);e=np.sqrt(np.clip(v/1.5,0,1))*255
Image.fromarray(e.astype('uint8')).save('/home/claude/backfire/tex/light_city.webp',quality=86,method=6);Image.fromarray(e.astype('uint8')).resize((1224,741)).save('blend/map.png');print(np.percentile(v,[1,10,50,90,99]))
