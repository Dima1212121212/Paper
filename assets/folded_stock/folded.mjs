import * as T from '/assets/three.module.js';
import {paperBox} from '/scene-qa/index.mjs';

const vec = xyz => new T.Vector3(...xyz);
const smooth = x => { x = Math.max(0, Math.min(1,x)); return x*x*(3-2*x); };

function stock(color, motif, w, h, seed, artwork) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64,Math.ceil(w*420));
  canvas.height = Math.max(64,Math.ceil(h*420));
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  ctx.fillStyle = color;
  ctx.fillRect(0,0,W,H);
  ctx.save();
  ctx.scale(W/100,H/100);
  const rect = (c,x,y,w,h) => { ctx.fillStyle=c; ctx.fillRect(x,y,w,h); };
  const board = /wood|straw|pages/.test(motif);
  const bands = board ? (motif==='wood'?5:15) : 6;
  for(let i=0;i<bands;i++){
    const y=i*100/bands;
    rect(i%2?'#fff5ce20':'#45291b21',0,y,100,100/bands);
    if(board) rect('#472d2537',0,y,100,.9);
  }
  if(motif==='wood'){
    for(const x of [3,89]){
      rect('#48312156',x+2,0,9,100);
      rect('#f1d0a073',x,0,8,100);
      for(const y of [10,88]) rect('#393128aa',x+3,y,2,2);
    }
  }
  if(motif==='straw') for(const x of [24,71]) rect('#594638aa',x,0,4,100);
  if(motif==='masonry') for(let y=0;y<100;y+=20){
    rect('#5645307c',0,y,100,1);
    for(let x=(y%40?13:0);x<100;x+=26) rect('#5645307c',x,y,1,20);
  }
  if(motif==='clad' || motif==='market'){
    for(let x=0;x<100;x+=14) rect('#f8dfaf44',x,0,6,100);
    rect('#3d312c45',0,80,100,20);
  }
  if(motif==='tile'){
    for(let y=0;y<100;y+=13){
      rect('#4d33283f',0,y,100,1.3);
      rect('#f4ba8533',0,y+1.3,100,1);
      for(let x=(y%2?7:0);x<100;x+=14) rect('#4d332850',x,y,1,13);
    }
  }
  if(motif==='tent'){
    ctx.fillStyle='#695b48';ctx.beginPath();
    ctx.moveTo(24,92);ctx.lineTo(50,27);ctx.lineTo(76,92);ctx.fill();
    ctx.strokeStyle='#e2d6ae';ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(23,92);ctx.lineTo(50,26);ctx.lineTo(77,92);ctx.stroke();
  }
  if(motif==='window'){
    rect('#54403488',20,17,60,54);
    rect('#f0d7a1',17,13,60,54);
    rect('#466261',22,18,50,43);
    rect('#e8cc98',45,18,4,43);
    rect('#e8cc98',22,37,50,4);
  }
  if(motif==='post' || motif==='sign' || motif==='cover'){
    rect('#f4dfa694',8,9,84,82);
    rect('#352f2e99',13,14,74,72);
    rect(color,16,17,68,66);
    rect('#ead6ab',29,35,42,5);
    rect('#3a3028',25,54,50,5);
    if(motif==='sign'){
      ctx.fillStyle='#ead6ab';
      ctx.beginPath(); ctx.moveTo(70,49);ctx.lineTo(57,28);ctx.lineTo(57,70);ctx.fill();
    }
  }
  if(motif==='ice'){
    ctx.strokeStyle='#e2f6ec9e'; ctx.lineWidth=.85;
    for(let i=0;i<9;i++){
      const x=rand()*100,y=rand()*100;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+8,y+12);ctx.lineTo(x+6,y+23);ctx.stroke();
    }
  }
  if(motif==='leaf'){
    ctx.strokeStyle='#e4d7a173'; ctx.lineWidth=1;
    for(let y=18;y<100;y+=9){
      ctx.beginPath();ctx.moveTo(15,y+9);ctx.lineTo(49,y-3);ctx.lineTo(85,y+8);ctx.stroke();
    }
    rect('#544b345f',47,10,4,90);
  }
  for(const {color,points} of artwork??[]){
    ctx.fillStyle=color;
    ctx.beginPath();
    points.forEach(([u,v],i)=>ctx[i===0?'moveTo':'lineTo'](u*100,(1-v)*100));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  for(let i=0;i<W*H/5;i++){
    ctx.fillStyle=rand()<.52?'#fff3d223':'#35251c23';
    ctx.fillRect(rand()*W,rand()*H,1+rand()*3,.6);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return new T.MeshStandardMaterial({map:texture,roughness:.96});
}

export function pattern(spec) {
  const panels=[];
  function add(id,vertices,parent,edge,motif){
    panels.push({id,points:vertices.map(vec),parent,edge:edge?.map(vec),motif:motif??spec.print});
  }
  if(spec.panels){
    for(const panel of spec.panels){
      add(panel.id,panel.vertices,panel.parent,panel.edge,panel.motif);
      panels.at(-1).beat=panel.beat;
      Object.assign(panels.at(-1),{
        artwork:panel.artwork, closedAngle:panel.closedAngle, depth:panel.depth,
        laminate:panel.laminate,
      });
    }
  } else if(spec.cutouts){
    const w=spec.base[0]/2,d=spec.base[1]/2;
    add('base',[[-w,0,-d],[w,0,-d],[w,0,d],[-w,0,d]]);
    for(const [i,{z,outline}] of spec.cutouts.entries()){
      const edge=outline[0][1]===0 && outline[1][1]===0 ? outline.slice(0,2) : null;
      if(!edge) throw Error('A cutout must start at its mounting edge.');
      const points=outline.map(([x,y])=>[x,y,z]);
      add('cut-'+i,z>0?points:[...points].reverse(),'base',edge.map(([x,y])=>[x,y,z]));
    }
  } else {
    const {profile,length}=spec;
    const A=profile.map(([z,y])=>[-length/2,y,z]);
    const B=profile.map(([z,y])=>[length/2,y,z]);
    const n=A.length;
    const side=(i,parent,edge)=>{
      if(spec.omit?.includes(i)) return;
      const j=(i+1)%n;
      return add('side-'+i,[A[i],A[j],B[j],B[i]],parent,edge,spec.motifs?.[i]);
    };
    side(0);
    const split=spec.split??n-2;
    for(let i=1;i<=split;i++) side(i,'side-'+(i-1),[A[i],B[i]]);
    for(let i=n-1;i>split;i--){
      const next=(i+1)%n;
      side(i,'side-'+next,[A[next],B[next]]);
    }
    if(!spec.open){
      add('end-left',A,'side-0',[A[0],A[1]],spec.endPrint);
      add('end-right',[...B].reverse(),'side-0',[B[0],B[1]],spec.endPrint);
    }
    // Orient every exterior towards the outside of the convex profile.
    const center=vec([0,profile.reduce((a,p)=>a+p[1],0)/n,profile.reduce((a,p)=>a+p[0],0)/n]);
    for(const p of panels){
      if(normal(p.points).dot(center.clone().sub(p.points[0]))>0) p.points.reverse();
    }
  }
  return panels;
}

function normal(p){
  return p.reduce((n,q,i)=>n.add(q.clone().cross(p[(i+1)%p.length])),new T.Vector3()).normalize();
}

// An opt-in convex miter shell: the original exterior is untouched and all
// incident faces share one inset vertex. Rendering and SAT use the same solid.
function miterInnerLoops(panels,gauge){
  const incident=new Map(), key=p=>p.toArray().join(',');
  const planes=panels.map(panel=>({panel,n:normal(panel.points)}));
  for(const {panel,n} of planes){
    if(!n.lengthSq() || panel.points.some(p=>Math.abs(n.dot(p.clone().sub(panel.points[0])))>1e-8))
      throw Error('Miter shell requires planar faces: '+panel.id);
    for(const p of panel.points) {
      if(!incident.has(key(p))) incident.set(key(p),{p,normals:[]});
      incident.get(key(p)).normals.push(n);
    }
  }
  const inset=new Map();
  for(const [id,{p,normals}] of incident){
    let candidate=null, best=1e-8;
    for(let i=0;i<normals.length;i++) for(let j=i+1;j<normals.length;j++) for(let k=j+1;k<normals.length;k++){
      const [a,b,c]=[normals[i],normals[j],normals[k]];
      const bxc=b.clone().cross(c), d=a.dot(bxc);
      if(Math.abs(d)<=best) continue;
      best=Math.abs(d);
      candidate=bxc.add(c.clone().cross(a)).add(a.clone().cross(b)).multiplyScalar(-gauge/d);
    }
    if(!candidate || normals.some(n=>Math.abs(n.dot(candidate)+gauge)>1e-8))
      throw Error('Miter shell corner has no shared inset: '+id);
    const q=p.clone().add(candidate);
    if(planes.some(({panel,n})=>n.dot(q.clone().sub(panel.points[0]))>-gauge+1e-8))
      throw Error('Miter shell must enclose a convex inset at '+id);
    inset.set(id,q);
  }
  return panels.map(p=>p.points.map(v=>inset.get(key(v)).clone()));
}

function miterSolid(vertices,n,id){
  const center=vertices.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(vertices.length);
  const outer=Array.from({length:n},(_,i)=>i), inner=outer.map(i=>i+n).reverse();
  const sides=outer.map(i=>[i,(i+1)%n,(i+1)%n+n,i+n]);
  const faces=[outer,inner,...sides];
  const planes=faces.map(face=>{
    const [a,b,c]=face.map(i=>vertices[i]);
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if(!normal.lengthSq())throw Error('Degenerate miter face: '+id);
    if(normal.dot(center.clone().sub(a))>0) normal.negate();
    if(face.some(i=>Math.abs(normal.dot(vertices[i].clone().sub(a)))>1e-8) ||
      vertices.some(p=>normal.dot(p.clone().sub(a))>1e-8))
      throw Error('Miter panel must be a convex planar-faced solid: '+id);
    return {normal,offset:normal.dot(a)};
  });
  const edges=new Map();
  for(const face of faces)for(const [j,a] of face.entries()){
    const b=face[(j+1)%face.length];
    const id=Math.min(a,b)+':'+Math.max(a,b);
    if(!edges.has(id)) edges.set(id,vertices[b].clone().sub(vertices[a]).normalize());
  }
  return {planes,edges:[...edges.values()]};
}

export function createFolded(spec, parent){
  const panels=pattern(spec);
  const allMiter=spec.closed_shell_miter===true;
  const ids=spec.miter_panel_ids;
  if(ids!==undefined && (allMiter || !Array.isArray(ids) || ids.length<4 ||
      new Set(ids).size!==ids.length || ids.some(id=>typeof id!=='string'||!id) ||
      ids.some(id=>panels.filter(p=>p.id===id).length!==1)))
    throw Error('Miter subsystem requires a distinct set of existing panel ids');
  const subset=ids===undefined?[]:panels.filter(p=>ids.includes(p.id));
  const miterPanels=allMiter?panels:subset;
  if(miterPanels.length && (!spec.panels || (allMiter && spec.open!==false) || spec.cutouts ||
      !spec.fixed_stock || !Number.isFinite(spec.stock_thickness) || spec.stock_thickness<=0 ||
      miterPanels.some(p=>p.depth!=null || p.laminate!=null)))
    throw Error('Miter stock requires a closed fixed-gauge panel shell');
  function assertClosed(shell){
    const edges=new Map();
    const neighbors=new Map(shell.map(p=>[p.id,new Set()]));
    for(const {id,points} of shell){
      points.forEach((point,i)=>{
        const a=point.toArray().join(',');
        const b=points[(i+1)%points.length].toArray().join(',');
        const key=[a,b].sort().join('|');
        const signs=edges.get(key)??[];
        signs.push({direction:a<b?1:-1,id});
        if(signs.length===2){
          neighbors.get(id).add(signs[0].id);
          neighbors.get(signs[0].id).add(id);
        }
        edges.set(key,signs);
      });
    }
    if([...edges.values()].some(signs=>signs.length!==2 || signs[0].direction===signs[1].direction))
      throw Error('Open or reversed seam in '+spec.name);
    if(ids!==undefined && shell===subset){
      // A selection must be one complete connected shell, not disconnected solids.
      const seen=new Set(), todo=[shell[0].id];
      while(todo.length){
        const v=todo.pop();
        if(seen.has(v))continue;
        seen.add(v);
        for(const w of neighbors.get(v)) if(!seen.has(w))todo.push(w);
      }
      if(seen.size!==shell.length)throw Error('Miter subsystem must share one connected shell');
    }
  }
  if(!spec.open && !spec.cutouts)assertClosed(panels);
  if(subset.length)assertClosed(subset);
  if(miterPanels.length)for(const [i,inner] of miterInnerLoops(miterPanels,spec.stock_thickness).entries())
    miterPanels[i].miterBack=inner;
  const byId=new Map(panels.map(p=>[p.id,p]));
  const toll=spec.indexed_toll;
  const spin=spec.rotation??toll;
  const spinning=spin?spin.panels.map(id=>byId.get(id)):[];
  const rim=new T.MeshStandardMaterial({color:'#ab9067',roughness:1});
  for(const [i,p] of panels.entries()){
    p.normal=normal(p.points);
    const reference=p.edge??p.points.slice(0,2);
    p.u=reference[1].clone().sub(reference[0]).normalize();
    p.faceU=p.u.clone().addScaledVector(p.normal,-p.u.dot(p.normal));
    if(p.faceU.lengthSq()<1e-12) p.faceU.copy(p.points[1]).sub(p.points[0]);
    p.faceU.normalize();
    p.v=p.normal.clone().cross(p.faceU);
    const outline=p.points.map(point=>new T.Vector2(point.dot(p.faceU),point.dot(p.v)));
    p.triangles=T.ShapeUtils.triangulateShape([...outline],[]);
    const extents=axis=>[Math.min(...outline.map(q=>q[axis])),Math.max(...outline.map(q=>q[axis]))];
    const [x0,x1]=extents('x'),[y0,y1]=extents('y');
    const ink=stock(spec.colors[i%spec.colors.length],p.motif,x1-x0,y1-y0,739+i*71,p.artwork);
    const mesh=new T.Mesh(new T.BufferGeometry(),[ink,rim]);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.matrixAutoUpdate=false;
    parent.add(mesh);
    p.mesh=mesh;
    p.uv=outline.map(q=>[(q.x-x0)/(x1-x0),(q.y-y0)/(y1-y0)]);
    if(p.parent){
      const other=byId.get(p.parent);
      p.angle=p.closedAngle ?? Math.atan2(p.u.dot(p.normal.clone().cross(other.normal)),p.normal.dot(other.normal));
    }
  }

  let gauge;
  function setThickness(thickness){
    for(const p of panels){
      const n=p.points.length;
      const back=p.miterBack??p.points.map(q=>q.clone().addScaledVector(p.normal,-(p.depth??thickness)));
      p.vertices=[...p.points,...back];
      if(p.miterBack) p.miterSolid=miterSolid(p.vertices,n,p.id);
      const positions=[],uvs=[];
      const emit=(...indices)=>{
        for(const i of indices){ positions.push(...p.vertices[i]); uvs.push(...p.uv[i%n]); }
      };
      for(const [a,b,c] of p.triangles){emit(a,b,c);emit(n+c,n+b,n+a);}
      const paperCount=positions.length/3;
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        emit(j,i,i+n); emit(j,i+n,j+n);
      }
      p.mesh.geometry.dispose();
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      g.addGroup(0,paperCount,0);
      g.addGroup(paperCount,positions.length/3-paperCount,1);
      g.computeVertexNormals();
      p.mesh.geometry=g;
    }
    gauge=thickness;
  }
  function pose(progress, thickness, cycle=0){
    thickness=spec.fixed_stock?spec.stock_thickness:thickness;
    if(gauge!==thickness) setThickness(thickness);
    for(const [i,p] of panels.entries()){
      if(!p.parent) continue;
      const beat=p.beat;
      const hinge=1-smooth(beat ? (progress-beat[0])/(beat[1]-beat[0])
        : progress*(panels.length-1)-(i-1));
      const [x,y,z]=p.edge[0];
      p.mesh.matrix.copy(byId.get(p.parent).mesh.matrix)
        .multiply(new T.Matrix4().makeTranslation(x,y,z))
        .multiply(new T.Matrix4().makeRotationAxis(p.u,p.angle*hinge))
        .multiply(new T.Matrix4().makeTranslation(-x,-y,-z));
      p.mesh.matrixWorldNeedsUpdate=true;
    }
    if(spin && progress===1 && cycle>0 && cycle<1){
      const [x,y,z]=spin.pivot;
      const angle=toll && !spec.rotation
        ? toll.angle * smooth(1-Math.abs(2*cycle-1))
        : 2*Math.PI*smooth(cycle);
      const rotation=new T.Matrix4().makeTranslation(x,y,z)
        .multiply(new T.Matrix4().makeRotationAxis(vec(spin.axis),angle))
        .multiply(new T.Matrix4().makeTranslation(-x,-y,-z));
      for(const p of spinning) p.mesh.matrix.premultiply(rotation);
    }
  }

  function colliders(){
    return panels.map(p=>{
      const axes=[p.faceU,p.v,p.normal];
      const extent=axes.map(axis=>{
        const values=p.vertices.map(q=>q.dot(axis));
        return [Math.min(...values),Math.max(...values)];
      });
      const center=new T.Vector3();
      axes.forEach((axis,i)=>center.addScaledVector(axis,(extent[i][0]+extent[i][1])/2));
      const [u,v]=axes;
      const quad=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>center.clone()
        .addScaledVector(u,a*(extent[0][1]-extent[0][0])/2)
        .addScaledVector(v,b*(extent[1][1]-extent[1][0])/2)
        .applyMatrix4(p.mesh.matrixWorld).toArray());
      return paperBox(p.id,quad,p.depth??gauge);
    });
  }
  function check(){
    const issues=[];
    const report=(code,a,b)=>issues.push({code,objects:[spec.name,a.id,b.id]});
    const bounds=new Map(panels.map(p=>[p,new T.Box3().setFromPoints(
      p.vertices.map(v=>v.clone().applyMatrix4(p.mesh.matrixWorld)))]));
    const solids=new Map();
    const solid=p=>{
      if(!solids.has(p)){
        const m=p.mesh.matrixWorld;
        solids.set(p,p.miterSolid ? [{
          points:p.vertices.map(v=>v.clone().applyMatrix4(m)),
          edges:p.miterSolid.edges.map(u=>u.clone().transformDirection(m)),
          normals:p.miterSolid.planes.map(({normal})=>normal.clone().transformDirection(m)),
        }] : prisms(p));
      }
      return solids.get(p);
    };
    for(const [i,a] of panels.entries()){
      for(const b of panels.slice(i+1)){
        const shared=a.points.filter(p=>b.points.some(q=>p.distanceToSquared(q)<1e-14));
        const hinge=a.parent===b.id?a:b.parent===a.id?b:null;
        if(hinge && hinge.edge.some(p=>p.clone().applyMatrix4(a.mesh.matrixWorld)
          .distanceTo(p.clone().applyMatrix4(b.mesh.matrixWorld))>1e-7)) report('hinge_gap',a,b);
        // Coincident stock inside a bonded rigid laminate is intentional.
        if(a.laminate && a.laminate===b.laminate) continue;
        if(!bounds.get(a).intersectsBox(bounds.get(b))) continue;
        const seam=hinge?.edge ?? (shared.length===2?shared:null);
        const margin=gauge*2;
        const overlap=(x,y)=>x.some(a=>y.some(b=>intersects(a,b)));
        const A=solid(a), B=solid(b);
        if(seam && !a.miterSolid && !b.miterSolid ? (overlap(prisms(a,seam,margin),B) || overlap(A,prisms(b,seam,margin)))
          : overlap(A,B)) report('panel_collision',a,b);
      }
    }
    return issues;
  }
  return {panels,pose,colliders,check};
}

function prisms(panel, seam=null, margin=0){
  const matrix=panel.mesh.matrixWorld;
  const depth=panel.vertices[panel.points.length].clone().sub(panel.points[0]);
  let inward;
  if(seam){
    const along=seam[1].clone().sub(seam[0]).normalize();
    inward=panel.normal.clone().cross(along);
    if(panel.points.reduce((sum,p)=>sum+inward.dot(p.clone().sub(seam[0])),0)<0) inward.negate();
  }
  return panel.triangles.flatMap(indices=>{
    let face=indices.map(i=>panel.points[i]);
    if(seam){
      const distance=p=>inward.dot(p.clone().sub(seam[0]))-margin;
      face=face.flatMap((p,i)=>{
        const q=face[(i+1)%face.length], a=distance(p), b=distance(q);
        return [...(a>=0?[p]:[]),...(a*b<0?[p.clone().lerp(q,a/(a-b))]:[])];
      });
    }
    if(face.length<3) return [];
    const points=face.map(p=>p.clone().applyMatrix4(matrix));
    const back=face.map(p=>p.clone().add(depth).applyMatrix4(matrix));
    const normal=depth.clone().transformDirection(matrix);
    const sides=points.map((p,i)=>points[(i+1)%points.length].clone().sub(p).normalize());
    return [{points:[...points,...back],edges:[normal,...sides],
      normals:[normal,...sides.map(side=>side.clone().cross(normal))]}];
  });
}

function intersects(a,b){
  const axes=[...a.normals,...b.normals,...a.edges.flatMap(u=>b.edges.map(v=>u.clone().cross(v)))];
  return axes.every(axis=>{
    if(axis.lengthSq()<1e-14) return true;
    axis.normalize();
    const A=a.points.map(p=>p.dot(axis)), B=b.points.map(p=>p.dot(axis));
    return Math.min(Math.max(...A),Math.max(...B))-Math.max(Math.min(...A),Math.min(...B))>1e-7;
  });
}
