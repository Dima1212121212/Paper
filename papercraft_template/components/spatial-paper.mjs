import { g, ink, matte, polygon, shade } from './paper-stage.mjs';

export const add = (a,b) => a.map((x,i)=>x+b[i]);
export const sub = (a,b) => a.map((x,i)=>x-b[i]);
export const mul = (a,k) => a.map(x=>x*k);
export const mix3 = (a,b,k) => add(a,mul(sub(b,a),k));
const dot = (a,b) => a.reduce((n,x,i)=>n+x*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a => mul(a,1/Math.hypot(...a));
export const clamp = (x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const smooth = x => { const t=clamp(x); return t*t*(3-2*t); };

export function camera(eye,target,focal=1220,center=[800,450]) {
  const forward=unit(sub(target,eye));
  const right=unit(cross(forward,[0,1,0]));
  const up=cross(right,forward);
  return point => {
    const v=sub(point,eye);
    const depth=dot(v,forward);
    const k=focal/Math.max(depth,40);
    return [center[0]+dot(v,right)*k,center[1]-dot(v,up)*k,depth];
  };
}

export const quad = (o,u,v) => [o,add(o,u),add(add(o,u),v),add(o,v)];
const asPath = points => polygon(points.map(([x,y])=>[x,y]));
const faceDepth = (project,pts) => pts.reduce((s,p)=>s+project(p)[2],0)/pts.length;

export function plane(points,color,edge='#ddc79f',width=1.3) {
  const path=asPath(points);
  matte(path,color);
  if(edge) ink(path,edge,width,.75);
}

export function stroke3(project,points,color,width=2,alpha=1) {
  const path=new Path2D();
  points.forEach((p,i)=>{
    const [x,y]=project(p);
    if(i)path.lineTo(x,y);
    else path.moveTo(x,y);
  });
  ink(path,color,width,alpha);
}

function paintTriangle(image,src,dest) {
  const [p,q,r]=src;
  const [a,b,c]=dest;
  const [ux,uy]=[q[0]-p[0],q[1]-p[1]];
  const [vx,vy]=[r[0]-p[0],r[1]-p[1]];
  const d=ux*vy-uy*vx;
  const ma=((b[0]-a[0])*vy-(c[0]-a[0])*uy)/d;
  const mb=((b[1]-a[1])*vy-(c[1]-a[1])*uy)/d;
  const mc=((c[0]-a[0])*ux-(b[0]-a[0])*vx)/d;
  const md=((c[1]-a[1])*ux-(b[1]-a[1])*vx)/d;
  g.save();
  const shape=asPath(dest);
  g.clip(shape);
  g.transform(ma,mb,mc,md,a[0]-ma*p[0]-mc*p[1],a[1]-mb*p[0]-md*p[1]);
  g.drawImage(image,0,0);
  g.restore();
}

// Project each strip of the printed face. The hinge is a world-space axis.
export function printFace(project,points,texture,strips=5) {
  const [a,b,c,d]=points;
  for(let i=0;i<strips;i+=1) {
    const j=i/strips, k=(i+1)/strips;
    const leftTop=project(mix3(d,a,j)),rightTop=project(mix3(c,b,j));
    const leftBottom=project(mix3(d,a,k)),rightBottom=project(mix3(c,b,k));
    const y0=j*texture.height,y1=k*texture.height,w=texture.width;
    paintTriangle(texture,[[0,y0],[w,y0],[0,y1]],[leftTop,rightTop,leftBottom]);
    paintTriangle(texture,[[w,y0],[w,y1],[0,y1]],[rightTop,rightBottom,leftBottom]);
  }
}

export function hinged(origin,width,height,fold,{yaw=0,side=1}={}) {
  const across=[Math.cos(yaw),0,Math.sin(yaw)];
  const away=[-Math.sin(yaw),0,Math.cos(yaw)];
  const elevation=clamp(fold,0,1.07)*Math.PI/2;
  const up=add([0,Math.sin(elevation)*height,0],mul(away,side*Math.cos(elevation)*height));
  return quad(origin,mul(across,width),up);
}

export function castShadow(project,points,{ground=0,color='#4636254b',blur=6}={}) {
  const path=asPath(points.map(([x,y,z])=>project([x+.46*(y-ground),ground+.2,z-.25*(y-ground)])));
  g.save();
  g.filter=`blur(${blur}px)`;
  matte(path,color);
  g.restore();
}

const shadowPrints = new WeakMap();

export function castPrintShadow(project,points,texture,{ground=0,color='#46362572',blur=4}={}) {
  let tones=shadowPrints.get(texture);
  if(!tones) {
    tones=new Map();
    shadowPrints.set(texture,tones);
  }
  let silhouette=tones.get(color);
  if(!silhouette) {
    silhouette=new OffscreenCanvas(texture.width,texture.height);
    const ctx=silhouette.getContext('2d');
    ctx.drawImage(texture,0,0);
    ctx.globalCompositeOperation='source-in';
    ctx.fillStyle=color;
    ctx.fillRect(0,0,texture.width,texture.height);
    tones.set(color,silhouette);
  }
  const foot=points.map(([x,y,z])=>[x+.46*(y-ground),ground+.2,z-.25*(y-ground)]);
  g.save();
  g.filter=`blur(${blur}px)`;
  printFace(project,foot,silhouette,3);
  g.restore();
}

export function turnPrint(points,angle,{x=.5,y=.68}={}) {
  const across=unit(sub(points[1],points[0]));
  const up=unit(sub(points[3],points[0]));
  const pivot=add(mix3(points[0],points[1],x),mul(sub(points[3],points[0]),y));
  const sin=Math.sin(angle),cos=Math.cos(angle);
  return points.map(point=>{
    const delta=sub(point,pivot),u=dot(delta,across),v=dot(delta,up);
    return add(pivot,add(mul(across,u*cos-v*sin),mul(up,u*sin+v*cos)));
  });
}

export function drawFaces(project,faces) {
  const ordered=faces.map(face=>({...face,depth:faceDepth(project,face.points)}))
    .sort((a,b)=>b.depth-a.depth);
  for(const face of ordered) {
    const projected=face.points.map(project);
    if(face.texture) printFace(project,face.points,face.texture,face.strips);
    else plane(projected,face.color,face.edge,face.width);
    if(face.texEdge) ink(asPath(projected),face.texEdge,1.2,.8);
    face.detail?.(face.points,project);
  }
}

function slats(points,project,count,color) {
  const [a,b,c,d]=points;
  for(let i=1;i<count;i+=1) {
    stroke3(project,[mix3(a,d,i/count),mix3(b,c,i/count)],color,1.3,.53);
  }
}

// A box net rooted on the table. All walls fold about distinct fixed scores.
export function crateFaces(origin,w,d,h,open,wallFold=1) {
  const [x,y,z]=origin;
  const walls=[
    {points:hinged([x,y,z],w,h,wallFold,{side:-1}),color:'#ad895e'},
    {points:hinged([x+w,y,z+d],w,h,wallFold,{side:-1,yaw:Math.PI}),color:'#c8a678'},
    {points:hinged([x+w,y,z],d,h,wallFold,{side:-1,yaw:Math.PI/2}),color:'#9a7551'},
    {points:hinged([x,y,z+d],d,h,wallFold,{side:-1,yaw:-Math.PI/2}),color:'#bb996e'}
  ];
  const lidOrigin=walls[0].points[3];
  const angle=clamp(open)*Math.PI*.59;
  const lid=quad(lidOrigin,[w,0,0],[0,Math.sin(angle)*d,Math.cos(angle)*d]);
  return [
    {points:quad([x,y+.5,z],[w,0,0],[0,0,d]),color:'#74614c'},
    ...walls.map(face=>({...face,detail:(q,p)=>{
      slats(q,p,5,'#573e2d');
      stroke3(p,[q[0],q[2]],shade(face.color,-.29),5,.75);
    }})),
    {points:lid,color:'#c4a47a',detail:(q,p)=>slats(q,p,6,'#6f543e')}
  ];
}
