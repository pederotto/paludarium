// Which skin each visible muscle holds, drawn (docs/MUSCLES.md): counts per belly and, per body, a flat picture from the side, below and above with the arms' and the
// trunk's bellies coloured. Reads the model and binds it afresh (tools/rig/muscles.mjs bindMuscles); writes nothing into it.
//   node tools/rig/muscle-map.mjs <id ...> [--out=test-output/muscles]
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { loadFrog, bindMuscles } from './muscles.mjs';
import { visibleSlots } from '../../src/content/anuranmuscles.js';

const OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? 'test-output/muscles';
fs.mkdirSync(OUT, { recursive: true });
// deltoid red, pectoralis blue, triceps yellow, forearm flexors violet, flank wall green, longissimus grey
const COL = { DEL: [255, 80, 60], PECT: [60, 140, 255], TRB: [255, 200, 40], FDC: [200, 80, 255], OBE: [40, 220, 120], LGD: [120, 120, 120] };
await MeshoptDecoder.ready; const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const man=JSON.parse(fs.readFileSync(new URL('../../public/assets/creatures/manifest.json', import.meta.url),'utf8')), slots=visibleSlots();
for(const id of process.argv.slice(2).filter((a) => !a.startsWith('--'))){ const F=await loadFrog(io,man,id), b=bindMuscles(F.P,F.idx,F.skinBones,F.bodies,slots), n=F.n;
 const cnt={}; const c=new Float32Array(n*3).fill(225);
 for(let i=0;i<n;i++) for(const k of [0,1]){ const w=b.musc[i*4+2+k]; if(w<.05) continue; const nm=slots[Math.round(b.musc[i*4+k]*32)]; cnt[nm]=(cnt[nm]??0)+1; const q=COL[nm.slice(0,-1)]; if(q) for(let j=0;j<3;j++) c[i*3+j]+= (q[j]-225)*Math.min(1,w*1.3); }
 console.log(id,Object.entries(cnt).filter(([k])=>COL[k.slice(0,-1)]).map(([k,v])=>k+' '+v).join(', '), '| R mm', F.bodies.filter(x=>x.mu.side==='L'&&COL[x.mu.id]).map(x=>x.mu.id+' '+(x.R*10).toFixed(2)).join(' '));
 const W=520,H=420,views=[['side',[2,1],0,1],['below',[0,2],1,-1],['above',[0,2],1,1]], imgs=[]; const P=F.P; let mn=[9,9,9],mx=[-9,-9,-9]; for(let i=0;i<n;i++)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P[i*3+k]);mx[k]=Math.max(mx[k],P[i*3+k]);}
 for(const [nm,[ax,ay],d,sg] of views){ const buf=Buffer.alloc(W*H*3,40), Z=new Float32Array(W*H).fill(-1e9), sc=Math.min((W-20)/(mx[ax]-mn[ax]),(H-20)/(mx[ay]-mn[ay]));
  for(let t=0;t<F.idx.length;t+=3){ const v=[0,1,2].map(q=>F.idx[t+q]), X=v.map(i=>10+(P[i*3+ax]-mn[ax])*sc), Y=v.map(i=>H-10-(P[i*3+ay]-mn[ay])*sc), D=v.map(i=>P[i*3+d]*sg);
   const e1=[0,1,2].map(k=>P[v[1]*3+k]-P[v[0]*3+k]), e2=[0,1,2].map(k=>P[v[2]*3+k]-P[v[0]*3+k]); const nn=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]]; const l=Math.hypot(...nn)||1, sh=.35+.65*Math.abs(nn[d]/l);
   const den=(Y[1]-Y[2])*(X[0]-X[2])+(X[2]-X[1])*(Y[0]-Y[2]); if(Math.abs(den)<1e-9) continue;
   for(let y=Math.max(0,Math.floor(Math.min(...Y)));y<=Math.min(H-1,Math.ceil(Math.max(...Y)));y++)for(let x=Math.max(0,Math.floor(Math.min(...X)));x<=Math.min(W-1,Math.ceil(Math.max(...X)));x++){ const a=((Y[1]-Y[2])*(x-X[2])+(X[2]-X[1])*(y-Y[2]))/den,b2=((Y[2]-Y[0])*(x-X[2])+(X[0]-X[2])*(y-Y[2]))/den,g=1-a-b2; if(a<-.01||b2<-.01||g<-.01) continue; const z=a*D[0]+b2*D[1]+g*D[2],o=y*W+x; if(z<=Z[o]) continue; Z[o]=z; for(let j=0;j<3;j++) buf[o*3+j]=Math.max(0,Math.min(255,sh*(a*c[v[0]*3+j]+b2*c[v[1]*3+j]+g*c[v[2]*3+j]))); } }
  imgs.push(await sharp(buf,{raw:{width:W,height:H,channels:3}}).png().toBuffer()); }
 await sharp({create:{width:W*3,height:H,channels:3,background:'#222'}}).composite(imgs.map((input,i)=>({input,left:i*W,top:0}))).png().toFile(OUT+'/map-'+id.replace(/[:.]/g,'_')+'.png'); }
