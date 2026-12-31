# Blender: bakes how much sky, and how much sunlight bounced off buildings, reaches each half metre of ground.
import bpy,numpy as np,time,sys
from mathutils import Vector
from scipy.ndimage import distance_transform_edt,gaussian_filter
from PIL import Image
D=np.load('blend/scene.npz');SPP=int(sys.argv[1]) if len(sys.argv)>1 else 48
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=SPP;S.cycles.max_bounces=4;S.cycles.diffuse_bounces=3;S.cycles.use_denoising=False
yup=lambda a:np.stack([a[:,0],-a[:,2],a[:,1]],1)
def mesh(name,v,f):
  m=bpy.data.meshes.new(name);m.from_pydata(v.tolist(),[],f.tolist());o=bpy.data.objects.new(name,m);S.collection.objects.link(o);return o,m
def mat(name,attr=None,col=(.2,.2,.2,1)):
  m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;n.clear();d=n.new('ShaderNodeBsdfDiffuse');o=n.new('ShaderNodeOutputMaterial');m.node_tree.links.new(d.outputs[0],o.inputs[0]);d.inputs[0].default_value=col
  if attr:a=n.new('ShaderNodeVertexColor');a.layer_name=attr;m.node_tree.links.new(a.outputs[0],d.inputs[0])
  return m
b,bm=mesh('buildings',yup(D['P']),D['I']);ca=bm.color_attributes.new('Col','FLOAT_COLOR','POINT');ca.data.foreach_set('color',np.concatenate([np.clip(D['C'],0,.85),np.ones((len(D['C']),1),'f4')],1).ravel());bm.materials.append(mat('walls','Col'))
H=D['H'];nz,nx=H.shape;x0,z0,x1,z1=D['box'];X,Z=np.meshgrid(np.linspace(x0,x1,nx),np.linspace(z0,z1,nz));V=np.stack([X.ravel(),-Z.ravel(),H.ravel()+.25],1);q=np.arange(nx*nz).reshape(nz,nx);F=np.stack([q[1:,:-1],q[1:,1:],q[:-1,1:],q[:-1,:-1]],-1).reshape(-1,4)
g,gm=mesh('ground',V,F);uv=gm.uv_layers.new(name='UV');li=np.empty(len(gm.loops),'i4');gm.loops.foreach_get('vertex_index',li);U=np.stack([(V[:,0]-x0)/(x1-x0),1-(-V[:,1]-z0)/(z1-z0)],1);uv.data.foreach_set('uv',U[li].ravel().astype('f4'))
M=mat('ground');gm.materials.append(M);W_,H_=int((x1-x0)*2),int((z1-z0)*2);im=bpy.data.images.new('bake',W_,H_,float_buffer=True);im.colorspace_settings.name='Non-Color';t=M.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;M.node_tree.nodes.active=t
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;bg=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground');out=next((n for n in w.node_tree.nodes if n.type=='OUTPUT_WORLD'),None) or w.node_tree.nodes.new('ShaderNodeOutputWorld');w.node_tree.links.new(bg.outputs[0],out.inputs[0])
sd=Vector((float(D['sun'][0]),-float(D['sun'][2]),float(D['sun'][1])));L=bpy.data.lights.new('sun','SUN');L.angle=.01;L.color=[float(v) for v in D['light']];so=bpy.data.objects.new('sun',L);so.rotation_euler=sd.to_track_quat('Z','Y').to_euler();S.collection.objects.link(so)
bpy.context.view_layer.objects.active=g;g.select_set(True);S.render.bake.margin=0;S.render.bake.use_pass_color=False
def bake(direct):
  s=time.time();S.render.bake.use_pass_direct=direct;S.render.bake.use_pass_indirect=True;bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'} if direct else {'INDIRECT'});a=np.empty(W_*H_*4,'f4');im.pixels.foreach_get(a);print('baked',round(time.time()-s),'s',flush=True);return a.reshape(H_,W_,4)[::-1,:,:3].copy()
bg.inputs[0].default_value=(1,1,1,1);bg.inputs[1].default_value=1;L.energy=0;sky=bake(True)
bg.inputs[1].default_value=0;L.energy=1*np.pi;sun=bake(False)
print('sky',np.percentile(sky,[1,50,99]),'sun',np.percentile(sun,[1,50,99]));np.savez('blend/raw.npz',sky=sky,sun=sun)
