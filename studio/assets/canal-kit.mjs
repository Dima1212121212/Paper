// Quais de Minuit. Scene-kit, not a released V1 descriptor. +Z = quay.
// Angles and hinges, not a Y-scale: each wall strip preserves its own length.
import * as T from './three.module.js';
const PI=Math.PI, clamp=x=>Math.min(1,Math.max(0,x)), ss=x=>clamp(x)**2*(3-2*clamp(x));
const styles={
 steps:['#b66a52','#74414b','#f4c985','#ded2b6','GRAAN'],
 clock:['#d3ae7d','#38616b','#f2d594','#78554c','PORT'],
 arcade:['#cca47c','#854454','#e5c595','#41656a','OPÉRA'],
 glass:['#739893','#46676a','#e5c286','#354f57','FLORA'],
 loft:['#bc896d','#47526b','#edc58b','#654956','ATELIER'],
 inn:['#e2bf93','#995951','#f0c77e','#486665','LUNE'],
 quay:['#7b9896','#514958','#f8c677','#efd2a7','MOULIN']
};
export const canalTypes=Object.freeze(Object.keys(styles));
const atlasCache=new Map();
function material(kind,tag,seed){
 const key=kind+'#'+tag+'#'+(seed%2); if(atlasCache.has(key))return atlasCache.get(key);
 const [ink,roof,gold,trim,title]=styles[kind], N=1024, ca=document.createElement('canvas');
 ca.width=ca.height=N;const c=ca.getContext('2d',{alpha:false});
 let r=1089+seed%2;const rand=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296);
 function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 function poly(pts,col){c.beginPath();for(let [x,y] of pts)c.lineTo(x,y);c.closePath();c.fillStyle=col;c.fill()}
 function disc(x,y,r,col){c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill()}
 function arch(x,y,w,h,col){c.fillStyle=col;c.beginPath();c.moveTo(x-w/2,y);c.lineTo(x-w/2,y-h+w/2);c.arc(x,y-h+w/2,w/2,PI,2*PI);c.lineTo(x+w/2,y);c.closePath();c.fill()}
 const tar='#39313e', shade='#523f49',light='#ffd079',flame='#ffae52',cool='#425566';
 rect(0,0,N,N,ink);
 function glass(x,y,w,h,lit,ornate){
   arch(x,y+5,w+20,h+19,'#26283860');arch(x,y,w+14,h+14,trim);arch(x,y,w+5,h+6,tar);arch(x,y-2,w,h-4,lit?light:cool);
   c.save();c.clip();const grad=c.createLinearGradient(x,y,x,y-h);
   grad.addColorStop(0,lit?'#ff8b38':'#29394c');grad.addColorStop(.57,lit?'#ffd282':'#506475');grad.addColorStop(1,lit?'#ffebae':'#869190');
   rect(x-w,y-h,w*2,h,grad);
   if(ornate){poly([[x-w/2,y-h],[x-w*.1,y-h],[x-w*.34,y-h*.42],[x-w*.31,y],[x-w*.5,y]],'#9f51366b');
   poly([[x+w/2,y-h],[x+w*.1,y-h],[x+w*.34,y-h*.42],[x+w*.31,y],[x+w*.5,y]],'#9f51366b')}
   rect(x-2.8,y-h,5.6,h,shade);rect(x-w*.5,y-h+w*.55,w,5,shade);
   if(h>w*1.6)rect(x-w*.5,y-h*.36,w,4,shade);
   c.restore();rect(x-w/2-13,y,w+26,7,gold);rect(x-w/2-10,y+7,w+20,5,shade);
 }
 function face(side){
  c.save();c.translate(side?512:0,0);c.beginPath();c.rect(0,0,512,672);c.clip();rect(0,0,512,672,ink);
  for(let j=0;j<35;j++)for(let i=-1;i<11;i++){let x=i*58+(j%2)*29,y=j*21;rect(x,y,55,18,rand()>.46?'#ffd57519':'#53233115')}
  rect(0,597,512,75,shade);rect(0,600,512,9,trim);
  for(let a of [15,468])for(let y=15;y<597;y+=32)rect(a,y,24+(y%3)*5,29,'#ffe0ab79');
  rect(0,0,512,23,shade);rect(0,22,512,11,gold);
  if(kind==='glass'){
    rect(28,38,456,540,'#354954');
    for(let i=0;i<5;i++){let x=74+i*91;glass(x,555,66,472,i%3!==0,false);
    for(let s=0;s<7;s++){let h=rand()*160+55;poly([[x-25,555],[x+rand()*74-37,555-h],[x+26,555]],s%2?'#344d47':'#557463')}}
    for(let y of [239,366,530])rect(20,y,473,10,trim)
  }else if(kind==='clock'&&!side){
   let x=256,y=236;for(let [rad,col]of [[186,shade],[176,gold],[163,tar],[151,'#ffdb8d']])disc(x,y,rad,col);
   for(let j=0;j<12;j++){c.save();c.translate(x,y);c.rotate(j*PI/6);rect(-6,-144,12,30,tar);c.restore()}
   for(let [a,l]of [[-.76,98],[1.16,128]]){c.save();c.translate(x,y);c.rotate(a);poly([[-10,9],[-6,-l+14],[0,-l],[7,-l+14],[10,9]],tar);c.restore()}
   disc(x,y,17,tar);disc(x,y,8,gold);for(let i=0;i<3;i++)glass(129+i*127,562,68,106,false,false);
  }else{
   const count=side?2:kind==='quay'?4:3;
   for(let j=0;j<count;j++){
    const x=44+(j+.5)*424/count,w=kind==='arcade'?84:count===4?54:69;
    if(kind==='loft'||kind==='inn')for(let s of [-1,1]){let u=x+s*(w/2+21);rect(u-10,120,21,133,trim);for(let i=0;i<7;i++)rect(u-9,127+i*18,18,4,shade)}
    glass(x,262,w,158,(j+seed+(side?1:0))%3!==0,true);
   }
   if(kind==='loft'||kind==='quay'||kind==='arcade'){
    for(let j=50;j<469;j+=21)rect(j,222,6,56,tar);rect(39,218,438,9,shade);rect(33,276,446,12,shade);rect(32,276,448,4,gold);
   }
   let sign=tag||title;
   rect(24,299,464,84,shade);rect(35,304,442,69,gold);rect(40,310,432,57,'#25424c');
   c.font='bold 43px Georgia';c.fillStyle='#ffda91';c.textAlign='center';c.textBaseline='middle';c.fillText(side?'✦   ✦   ✦':tag?sign:seed%2?'✦   ✦   ✦':title,256,340,355);
   for(let x of [65,448])disc(x,338,6,gold);
   for(let j=0;j<3;j++){
    let x=116+j*140;
    if(j===1&&(!side||kind==='clock')){
     arch(x,651,111,250,trim);arch(x,651,96,238,tar);arch(x,643,82,218,light);rect(x-43,486,86,158,trim);rect(x-35,499,70,139,shade);
     for(let i of [-1,1])rect(x+i*15-11,510,22,103,trim);disc(x+27,564,6,gold);
    }else glass(x,573,98,159,side?j%2===0:true,true)
   }
  }
  c.restore();
 }
 face(false);face(true);
 rect(0,680,1024,344,roof);
 for(let j=0;j<13;j++)for(let i=-1;i<15;i++){
  const x=i*50+(j%2)*25,y=j*26+680;
  rect(x,y,48,24,rand()<.48?'#ffcca616':'#2f183321');rect(x,y+22,50,4,'#291d3455');
  if(kind==='glass'){rect(x,y,45,21,rand()>.5?'#9cc9bb':'#6aa09c');rect(x,y,44,4,'#bdd6a4')}
 }
 for(let i=0;i<12;i++){rect(694+i*28,680,28,150,i%2?trim:'#f4d296');rect(694+i*28,807,28,10,shade)}
 rect(690,835,334,189,ink);for(let i=0;i<9;i++)rect(690,835+i*21,334,5,'#40253827');
 for(let i=0;i<9000;i++)rect(rand()*N,rand()*N,1+rand()*4,1+rand()*1.5,i%2?'#ffe9cf1d':'#12091f18');
 for(const [i,col] of [gold,trim,shade,roof,tar,'#ffd07a','#6f835f','#c66752'].entries())rect(706+i*39,976,37,44,col);
 const t=new T.CanvasTexture(ca);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.minFilter=T.LinearMipmapLinearFilter;
 const mat=new T.MeshStandardMaterial({map:t,side:T.DoubleSide,roughness:1,metalness:0});
 mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
 float indoor=smoothstep(.87,.98,diffuseColor.r)*smoothstep(.085,.29,diffuseColor.g)*(1.-smoothstep(.34,.52,diffuseColor.b));
 totalEmissiveRadiance+=indoor*vec3(1.,.39,.075)*.84;`);};
 atlasCache.set(key,mat);return mat;
}

// Every section stores an unscaled stock edge and axis. Wall pleats are
// outward on the long faces and inward on returns (separate swept sectors).
export function buildCanal(kind,{seed=0,label=''}={}){
 if(!Object.hasOwn(styles,kind))throw Error('Unknown canal asset '+kind);
 const mat=material(kind,label,seed),root=new T.Group(); root.name='canal-'+kind;
 const refs=[],uv=[],ix=[];
 const solid=n=>[724+39*n,992,724+39*n,992],tile=[9,691,671,1006],fabric=[696,687,1018,820],brick=[702,843,1012,968];
 const face=[10,10,502,665],side=[523,10,1014,665],attic=[523,38,1014,295];
 function q(a,b,c,d,tex=solid(0),ya=0,yb=1){
  const k=refs.length,[l,t,r,h]=tex,B=h-(h-t)*ya,A=h-(h-t)*yb;
  refs.push(a,b,c,d);ix.push(k,k+1,k+2,k,k+2,k+3);
  for(const [x,y] of [[l,B],[r,B],[r,A],[l,A]])uv.push(x/1024,1-y/1024);
 }
 const P=(x,y,z,dx=0,dz=0)=>(s,c)=>[x+c*dx,y*s,z+c*dz];
 function front(x,y,z,w,h,sign,tex,endWidth=w){
  const n=2*Math.ceil(h/.184);
  function point(i,j){const f=i/n;return P(x+(w+(endWidth-w)*f)*.5*sign*j,y+h*f,z,0,sign*(i%2)*h/n)}
  for(let i=0;i<n;i++)q(point(i,-1),point(i,1),point(i+1,1),point(i+1,-1),tex,i/n,(i+1)/n);
 }
 function shell(x,y,z,w,h,d,tex=face,ret=side){
  for(const i of [-1,1]){
   front(x,y,z+i*d/2,w,h,i,tex);
   const n=2*Math.ceil(h/.184);
   const p=(j,k)=>P(x+i*w/2,y+h*j/n,z-i*k*d/2,-i*(j%2)*Math.min(h/n,w*.38));
   for(let j=0;j<n;j++)q(p(j,-1),p(j,1),p(j+1,1),p(j+1,-1),ret,j/n,(j+1)/n);
  }
 }
 function deck(x,y,z,w,d,tex=tile){
  q(P(x-w/2,y,z+d/2),P(x+w/2,y,z+d/2),P(x+w/2,y,z-d/2),P(x-w/2,y,z-d/2),tex)
 }
 function gable(x,y,z,w,h,d,tex=tile,base=.022){
  for(const i of [-1,1]){
   front(x,y,z+i*d/2,w,h,i,brick,0);
   // Both leaves are hinged along the shared ridge. Their projected
   // width changes as they descend, while the slope length is fixed.
   const slide=c=>kind==="glass"?Math.sign(x)*(Math.hypot(w*.5+base,h*c)-w*.5-base):0;
   const e=(k,b=0)=>(s,c)=>[x+slide(c)+i*Math.sqrt((w*.5+base)**2+(h*c)**2),(y-b*.013)*s,z+k*(d/2+base)];
   const r=(k,b=0)=>(s,c)=>[x+slide(c),(y+h-b*.013)*s,z+k*(d/2+base)];
   q(e(-i),e(i),r(i),r(-i),tex);
   q(e(-i,1),e(i,1),e(i),e(-i),solid(0));
   for(const k of [-1,1])q(e(k,1),r(k,1),r(k),e(k),solid(1));
  }
 }
 function ledge(x,y,z,w,d,col=0){
  deck(x,y+.018,z,w,d,solid(col));for(const i of [-1,1]){
   q(P(x-i*w/2,y,z+i*d/2),P(x+i*w/2,y,z+i*d/2),P(x+i*w/2,y+.018,z+i*d/2),P(x-i*w/2,y+.018,z+i*d/2),solid(col));
   q(P(x+i*w/2,y,z-i*d/2),P(x+i*w/2,y,z+i*d/2),P(x+i*w/2,y+.018,z+i*d/2),P(x+i*w/2,y+.018,z-i*d/2),solid(col));
  }
 }
 function awning(x,y,z,w,depth=.19){
  const edge=(u,v)=>(s,c)=>[x+u*w,y*s-v*.079*s,z+Math.sqrt(depth**2+(.079*c)**2)*v];
  q(edge(-.5,1),edge(.5,1),edge(.5,0),edge(-.5,0),fabric);
  for(let j=0;j<12;j++){
    const a=j/12-.5,b=a+1/12;
    const tail=u=>(s,c)=>{const [X,Y,Z]=edge(u,1)(s,c);return [X,Y-.059*s,Z+.059*c]};
    q(tail(a+.009),tail(b-.009),edge(b,1),edge(a,1),solid(j%2?1:0));
  }
 }
 function rooflet(x,y,z,w,h,d){
   shell(x,y,z,w,h,d,brick,brick);ledge(x,y+h,z,w+.036,d+.036,2);
 }
 function built(x,z,w,h,d,rise,tex=face){
   shell(x,0,z,w,h,d,tex);gable(x,h,z,w,rise,d,tile,kind==='glass'?.005:.022)
 }
 switch(kind){
 case 'steps':
   built(0,-.045,1.08,1.07,.75,.39);
   for(const i of [-1,1])for(let j=0;j<5;j++){
     const w=1.16-j*.215,y=1.048+j*.107,z=-.045+i*.404;
     front(0,y,z,w,.107,i,brick);q(P(-w/2,y+.089,z+i*.003),P(w/2,y+.089,z+i*.003),P(w/2,y+.107,z+i*.003),P(-w/2,y+.107,z+i*.003),solid(0));
   }
   for(let j of [-1,1])front(j*.39,1.075,.361,.056,.084,1,solid(3));
   break;
 case 'clock':
   shell(0,0,0,.81,.82,.78,side,side);ledge(0,.82,0,.91,.86);
   shell(0,.838,0,.635,.675,.64,face,face);ledge(0,1.513,0,.76,.76);
   shell(0,1.531,0,.455,.208,.43,attic,attic);gable(0,1.739,0,.455,.316,.43,tile,.068);
   front(0,2.055,0,.035,.109,1,solid(0));front(.062,2.100,.003,.11,.057,1,solid(7),.093);
   break;
 case 'arcade':
   built(0,-.192,1.202,.932,.508,.228);
   for(let j=0;j<4;j++){let x=-.564+j*.376;
    shell(x,0,.352,.071,.547,.084,brick,brick);
    ledge(x,.547,.352,.11,.119);
    ledge(x,0,.352,.116,.13,2);
   }
   // Cut scallops under a projecting roof, negative space under each arch.
   for(let i=0;i<3;i++)for(let j=0;j<8;j++){
    const p=(k,t)=>{const x=-.564+(i+k/8)*.376;return P(x,t?.717:.565+.099*Math.sin(k*PI/8),.401)};
    q(p(j,0),p(j+1,0),p(j+1,1),p(j,1),brick)
   }
   ledge(0,.717,.242,1.256,.367);gable(0,.735,.242,1.24,.148,.367,tile,.002);
   break;
 case 'glass':
   for(const i of [-1,1]){built(.299*i,-.064,.584,.79,.799,.178)}
   awning(0,.396,.336,.53,.155);
   break;
 case 'loft':
   built(-.21,-.055,.664,1.181,.733,.285);
   built(.407,.042,.318,.684,.717,.172,side);
   awning(-.20,.492,.312,.591,.16);
   rooflet(.407,.856,-.17,.102,.259,.109);
   break;
 case 'inn':
   shell(0,0,-.08,1.072,.757,.711);ledge(0,.757,-.08,1.17,.794);
   shell(0,.775,-.08,.937,.311,.681,attic,attic);gable(0,1.086,-.08,.937,.251,.681,tile,.066);
   awning(0,.332,.276,1.018,.205);
   break;
 case 'quay':
   shell(0,0,-.028,1.218,.773,.84);ledge(0,.773,-.028,1.258,.87);
   shell(0,.791,-.151,.622,.294,.512,attic,attic);gable(0,1.085,-.151,.622,.274,.512,tile,.041);
   for(let i of [-1,1])rooflet(.47*i,.791,-.21,.145,.32,.151);
   break;
 }
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(refs.length*3),3);
 geo.setIndex(ix);geo.setAttribute('position',pos);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const mesh=new T.Mesh(geo,mat);mesh.name=kind+'-concertina';root.add(mesh);
 let last=-1;
 function pose(u=1){
   u=clamp(u);if(last===u)return;last=u;
   const theta=(.031+(.5*PI-.031)*ss(u)), s=Math.sin(theta),c=Math.cos(theta);
   for(let j=0;j<refs.length;j++)pos.setXYZ(j,...refs[j](s,c));pos.needsUpdate=true;
   geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
 }
 pose(1);return {root,pose,kind,mesh};
}
