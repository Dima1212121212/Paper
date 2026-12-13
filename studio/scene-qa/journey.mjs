// Time-domain adapter for the existing Studio SAT / support solver. No Three.js import.
import {validateSceneFrame} from './index.mjs';
import {solid} from './placement.mjs';
import {vector} from './vectors.mjs';

export function groundedBox(id,min,max,surfaceId,gap=.01,sink=.01){
  if(!vector(min)||!vector(max)||min.some((x,i)=>x>=max[i])) throw Error('Bad bounds: '+id);
  const mid=min.map((x,i)=>(x+max[i])/2);
  const contacts=[min[0],max[0]].flatMap((x,i)=>[min[2],max[2]].map((z,j)=>({
    id:'foot-'+i+'-'+j,point:[x,min[1],z],on:Array.isArray(surfaceId)?surfaceId:[surfaceId],gap,sink
  })));
  return {id,boxes:[solid(id,[mid[0],min[1],mid[2]],max.map((x,i)=>x-min[i]))],
    support:{contacts,minContacts:4}};
}

// Slice all 12 edges of a perspective/orthographic frustum by a horizontal plane.
// Checking every vertex of this convex section proves containment in one rectangle.
// depth is view-space forward distance, not ray length (cf. THREE.FogExp2).
export function groundCoverage(camera,bounds,depth=camera.far,y=0){
  if(bounds?.length!==4||!bounds.every(Number.isFinite)||bounds[2]<=bounds[0]||bounds[3]<=bounds[1]||
    !Number.isFinite(depth)||depth<=camera.near||!Number.isFinite(y))throw Error('Invalid terrain or depth');
  camera.updateMatrixWorld?.();
  const p=camera.projectionMatrix.elements,m=camera.matrixWorld.elements;
  if(!camera.isPerspectiveCamera&&!camera.isOrthographicCamera)throw Error('Unsupported camera');
  const corners=[];
  for(const d of [camera.near,Math.min(camera.far,depth)]) for(const v of [-1,1]) for(const u of [-1,1]){
    const w=camera.isPerspectiveCamera?d:1;
    const x=(u*w+p[8]*d-p[12])/p[0],b=(v*w+p[9]*d-p[13])/p[5];
    const q=[0,1,2].map(i=>m[i]*x+m[i+4]*b-m[i+8]*d+m[i+12]);
    if(!vector(q))throw Error('Invalid camera matrix');
    corners.push(q);
  }
  const section=[];
  for(const [i,a] of corners.entries()){
    if(Math.abs(a[1]-y)<1e-9)section.push([a[0],a[2]]);
    for(const mask of [1,2,4])if(!(i&mask)){
      const b=corners[i|mask];
      if((a[1]-y)*(b[1]-y)<0){
        const f=(y-a[1])/(b[1]-a[1]);
        section.push([0,2].map(k=>a[k]+(b[k]-a[k])*f));
      }
    }
  }
  const margin=section.length?Math.min(...section.map(([x,z])=>Math.min(x-bounds[0],z-bounds[1],bounds[2]-x,bounds[3]-z))):null;
  return {ok:margin===null||margin>=-1e-6,margin,section};
}

export function createJourneyGate({fps,frames,foldSeconds=.25,required=[],maxExamples=80,
  edgeLimit=1,requireBoth=false}={}){
  if(!Number.isFinite(fps)||fps<=0||!Number.isInteger(frames)||frames<=0||!Number.isFinite(foldSeconds)||
    foldSeconds*fps<2||!Number.isFinite(edgeLimit)||edgeLimit<=0)throw Error('Invalid sampling contract');
  const counts={},examples=[],seen=new Set(),domains={geometry:0,tracks:0,ratios:0,coverage:0},
    stats={objectSamples:0,boxSamples:0,trackSamples:0,ratioSamples:0,assembled:0,disassembled:0,
      visibleAssembly:0,visibleDisassembly:0,peripheralDisassembly:0,edgeCrossings:0,minTerrainMargin:null};
  let index=0,prev=new Map(),done=false,lastResult;
  function issue(code,detail={}){
    counts[code]=(counts[code]||0)+1;
    const key=JSON.stringify([code,detail.id,detail.objects]);
    if(examples.length<maxExamples&&!seen.has(key)){
      seen.add(key);examples.push({index,time:index/fps,...detail,code});
    }
  }
  function frame(f){
    if(done||f.index!==index||index>=frames)throw Error('Expected sequential sample '+index);
    if(f.objects!==undefined){
      domains.geometry++;stats.objectSamples+=f.objects.length;
      for(const o of f.objects)stats.boxSamples+=o.boxes.length;
      for(const problem of [...validateSceneFrame(f),...(f.issues??[])])issue(problem.code,problem);
    }
    if(f.ratios!==undefined){
      domains.ratios++;
      for(const {id,value,min,max} of f.ratios){
        if(!id||![value,min,max].every(Number.isFinite)||min>max)throw Error('Invalid scale test: '+id);
        stats.ratioSamples++;
        if(value<min||value>max)issue('scale',{id,value,min,max});
      }
    }
    if(f.coverage!==undefined){
      domains.coverage++;
      for(const c of Array.isArray(f.coverage)?f.coverage:[f.coverage]){
        if(typeof c?.ok!=='boolean')throw Error('Invalid terrain coverage');
        if(!c.ok)issue('environment_edge',c);
        if(Number.isFinite(c.margin))stats.minTerrainMargin=Math.min(stats.minTerrainMargin??Infinity,c.margin);
      }
    }
    if(f.tracks!==undefined){
      domains.tracks++;
      const next=new Map();
      for(const tr of f.tracks){
        const {id,open,visible,edge}=tr;
        if(!id||next.has(id)||!Number.isFinite(open)||open<0||open>1||typeof visible!=='boolean'||
          (edge!=null&&(!Number.isFinite(edge)||edge<0)))throw Error('Invalid motion track: '+id);
        stats.trackSamples++;
        const p=f.cut?null:prev.get(id);
        const value=open<1e-7?0:open>1-1e-7?1:open;
        const s={value,visible,edge,move:p?.move,entered:p?.entered||false};
        if(!p){
          if(index&&!f.cut&&visible&&value>0)issue('untracked_appearance',{id});
          if(value>0&&value<1)issue('partial_start',{id});
        }else{
          if(p.visible!==visible&&Math.min(p.value,value)>0)issue('visibility_pop',{id,from:p.value,to:value});
          if(!tr.persistent&&p.edge!=null&&edge!=null&&p.edge<edgeLimit&&edge>=edgeLimit&&p.entered){
            stats.edgeCrossings++;s.entered=false;
            if(value===1&&p.visible)issue('exit_without_fold',{id,edge});
          }
          if(value!==p.value){
            const dir=Math.sign(value-p.value);
            if(!s.move)s.move={dir,start:index-1,visibleSteps:0,edgeSteps:0};
            const a=s.move;
            if(a.dir!==dir){issue('fold_reversed',{id});a.dir=dir;}
            if(value>0&&value<1&&visible&&(edge==null||edge<=edgeLimit)){
              a.visibleSteps++;
              if(edge!=null&&edge>=.65*edgeLimit)a.edgeSteps++;
            }
            if(value===0||value===1){
              const samples=index-a.start;
              // Non-grid-aligned events straddle an extra sample.
              if(samples<Math.floor(fps*foldSeconds+1e-7)||samples>Math.ceil(fps*foldSeconds-1e-7)+1)
                issue('fold_duration',{id,samples,expected:fps*foldSeconds});
              stats[dir>0?'assembled':'disassembled']++;
              if(a.visibleSteps)stats[dir>0?'visibleAssembly':'visibleDisassembly']++;
              if(dir<0&&a.edgeSteps)stats.peripheralDisassembly++;
              if(!a.visibleSteps&&edge!=null&&edge<=.95*edgeLimit)issue('fold_not_seen',{id});
              s.move=null;
            }
          }
        }
        if(visible&&value===1&&edge!=null&&edge<.85*edgeLimit)s.entered=true;
        next.set(id,s);
      }
      if(!f.cut)for(const [id,p] of prev)if(!next.has(id)&&p.visible&&p.value>0)issue('untracked_disappearance',{id});
      prev=next;
    }
    index++;
  }
  function finish(){
    if(done)return lastResult;
    if(index!==frames)issue('incomplete_sequence',{expected:frames,actual:index});
    for(const [id,s] of prev)if(s.move)issue('unfinished_fold',{id});
    for(const id of required)if(domains[id]!==frames||({geometry:stats.objectSamples,ratios:stats.ratioSamples,
      tracks:stats.trackSamples,coverage:domains.coverage})[id]===0)issue('missing_domain',{id});
    if(requireBoth&&(!stats.visibleAssembly||!stats.peripheralDisassembly))issue('missing_visible_cycle');
    done=true;
    return lastResult={ok:Object.keys(counts).length===0,frames:index,fps,domains,stats,counts,examples,
      unchecked:Object.keys(domains).filter(d=>domains[d]!==frames)};
  }
  return {frame,finish};
}

// Project a Three.js Box3's corners AND 12 near-plane intersections, so that
// large assets may be visible even when their origin is already off screen.
// Uses only matrix data. Update camera world matrix once before iterating boxes.
export function projectedExtent(camera,box){
  const m=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements;
  const near=camera.near;
  if(!Number.isFinite(near)||near<=0)throw Error('Invalid near plane');
  const corners=[];
  for(const z of [box.min.z,box.max.z])for(const y of [box.min.y,box.max.y])for(const x of [box.min.x,box.max.x]){
    const c=[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]);
    if(!vector(c))throw Error('Non-finite bounds or camera');
    corners.push(c);
  }
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  function project([x,y,z]){
    const w=p[3]*x+p[7]*y+p[11]*z+p[15];
    const u=(p[0]*x+p[4]*y+p[8]*z+p[12])/w;
    const v=(p[1]*x+p[5]*y+p[9]*z+p[13])/w;
    if(!Number.isFinite(u+v))throw Error('Invalid projection');
    x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v);
  }
  for(const [i,a] of corners.entries()){
    if(a[2]<=-near&&a[2]>=-camera.far)project(a);
    for(const mask of [1,2,4])if(!(i&mask)){
      const b=corners[i|mask];
      for(const depth of [near,camera.far])if((a[2]+depth)*(b[2]+depth)<0){
        const f=(-depth-a[2])/(b[2]-a[2]);
        project(a.map((x,j)=>x+(b[j]-x)*f));
      }
    }
  }
  if(x0>x1)return {visible:false,edge:2,rect:null};
  const edge=Math.max(0,x0,-x1,y0,-y1);
  return {visible:edge<=1,edge,rect:[x0,y0,x1,y1]};
}

