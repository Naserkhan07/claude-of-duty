# Reads a GLB and returns its parts already posed, straight from the file's own numbers.
import json, struct, numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(path):
    d=open(path,'rb').read(); L=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+L]); B=d[28+L:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; n=NC[a['type']]; t=np.dtype(CT[a['componentType']]); o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0) or n*t.itemsize
        r=np.ndarray((a['count'],n),t,B,o,(st,t.itemsize)).copy()
        return r.astype(np.float64)/np.iinfo(t).max if a.get('normalized') else r
    N=j['nodes']; W={}
    for an in j.get('animations',[])[:1]:  # the pose lives in the first keyframe
        for c in an['channels']:
            t=c['target']; s0=an['samplers'][c['sampler']]
            if t['path']!='weights' and 'node' in t:
                n=N[t['node']]; n.pop('matrix',None); v=acc(s0['output']); n[t['path']]=v[1 if s0.get('interpolation')=='CUBICSPLINE' else 0].tolist()
    def mat(n):
        if 'matrix' in n: return np.array(n['matrix'],float).reshape(4,4).T
        T=np.eye(4);T[:3,3]=n.get('translation',[0,0,0]);x,y,z,w=n.get('rotation',[0,0,0,1]);R=np.eye(4)
        R[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
        return T@R@np.diag([*n.get('scale',[1,1,1]),1])
    def walk(i,P):
        W[i]=P@mat(N[i])
        for c in N[i].get('children',[]): walk(c,W[i])
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r,np.eye(4))
    parts=[]; joints={}
    for i,n in enumerate(N):
        if 'mesh' not in n: continue
        for p in j['meshes'][n['mesh']]['primitives']:
            A=p['attributes']; P=acc(A['POSITION']).astype(float); H=np.c_[P,np.ones(len(P))]; w=None; Q=acc(A['NORMAL']).astype(float)
            if 'skin' in n:
                s=j['skins'][n['skin']]; IB=acc(s['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float); M=np.stack([W[q]@IB[k] for k,q in enumerate(s['joints'])])
                J=acc(A['JOINTS_0']).astype(int); ww=acc(A['WEIGHTS_0']).astype(float)
                ok=np.array([np.isfinite(m).all() and abs(np.linalg.det(IB[k][:3,:3]))>1e-12 for k,m in enumerate(M)])
                ww=ww*ok[J]; ww/=np.maximum(ww.sum(1,keepdims=True),1e-9)
                X=np.einsum('vk,vkab,vb->va',ww,M[J],H)[:,:3]; Q=np.einsum('vk,vkab,vb->va',ww,M[J][...,:3,:3],Q); names=[N[q]['name'] for q in s['joints']]
                w=np.zeros((len(P),len(names))); np.add.at(w,(np.arange(len(P))[:,None],J),ww)
                for q in s['joints']: joints[N[q]['name']]=W[q][:3,3].copy()
            else: X=(H@W[i].T)[:,:3]; Q=Q@W[i][:3,:3].T; names=None
            parts.append(dict(name=n.get('name'),mat=p.get('material'),pos=X,nrm=Q/np.maximum(np.linalg.norm(Q,axis=1,keepdims=True),1e-12),uv=acc(A['TEXCOORD_0']).astype(float),idx=acc(p['indices']).reshape(-1,3).astype(int),w=w,names=names))
    def image(k):
        im=j['images'][k]; v=j['bufferViews'][im['bufferView']]; return B[v.get('byteOffset',0):][:v['byteLength']],im['mimeType']
    return dict(j=j,parts=parts,joints=joints,image=image)
