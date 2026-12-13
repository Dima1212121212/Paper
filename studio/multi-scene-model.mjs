import {createAsset,createWorld,lightAimY} from './spruce.mjs?v=light1';
import {defaults, limits} from './sequence.mjs';

export const sceneLimits={duration:[.25,120], x:[-2.65,2.65], z:[-3.35,2.65], yaw:[-3600,3600], open:[0,1]};
export const maxTracks=20, maxKeys=48;
export const lightLimits=[[-8,8],[.5,10],[-8,8]];
export const cameraFields=['azimuth','elevation','zoom','targetX','targetY','targetZ','brightness'];
export const cameraDefaults={azimuth:33,elevation:44,zoom:.86,targetX:0,targetY:.36,targetZ:0,brightness:2.2,light:[-3,6,3]};
const bounded=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=p=>p*p*(3-2*p);
const finite=(n,v,[a,b])=>{
  if(!Number.isFinite(v)||v<a||v>b) throw Error(n+' вне диапазона '+a+'–'+b+'.');
  return v;
};

// Move along the light's orbital view, independently of the scene camera.
export function moveLight([x,y,z], yawDelta=0, pitchDelta=0, distanceScale=1) {
  const v=y-lightAimY, radius=Math.hypot(x,v,z);
  const yaw=Math.atan2(x,z)+yawDelta*Math.PI/180;
  const pitch=bounded(Math.atan2(v,Math.hypot(x,z))+pitchDelta*Math.PI/180,.055,Math.PI/2);
  const dx=Math.sin(yaw)*Math.cos(pitch),dy=Math.sin(pitch),dz=Math.cos(yaw)*Math.cos(pitch);
  const max=Math.min(8/Math.max(Math.abs(dx),1e-6),8/Math.max(Math.abs(dz),1e-6),(10-lightAimY)/dy);
  const min=Math.max(.6,(.5-lightAimY)/dy);
  const d=bounded(radius*distanceScale,min,max);
  return [dx*d,lightAimY+dy*d,dz*d].map((n,i)=>+bounded(n,...lightLimits[i]).toFixed(4));
}

export function validateScene(data) {
  if(data?.version!==2||!Array.isArray(data.objects)||data.objects.length>maxTracks) throw Error('Нужен JSON сцены Papercraft v2 (до '+maxTracks+' объектов).');
  const duration=finite('Длительность сцены',data.duration,sceneLimits.duration);
  const camera=Object.fromEntries(cameraFields.map(k=>[k,finite(k,data.camera?.[k],limits[k])]));
  if(!Array.isArray(data.camera?.light)||data.camera.light.length!==3) throw Error('Не задано освещение.');
  camera.light=data.camera.light.map((v,i)=>finite('Свет',v,lightLimits[i]));
  const ids=new Set();
  const objects=data.objects.map(o=>{
    if(!/^[a-z0-9_-]{1,48}$/i.test(o?.id??'')||ids.has(o.id)||typeof o.asset!=='string'||!o.asset||o.asset.length>512)
      throw Error('Некорректный или повторяющийся ID объекта.');
    ids.add(o.id);
    if(typeof o.label!=='string'||!o.label.trim()||o.label.length>110) throw Error('У объекта должно быть имя (до 110 символов).');
    if(!Array.isArray(o.keys)||!o.keys.length||o.keys.length>maxKeys) throw Error('У объекта должно быть от 1 до '+maxKeys+' ключей.');
    const keys=o.keys.map(k=>Object.fromEntries(Object.entries({time:[0,duration],x:sceneLimits.x,z:sceneLimits.z,yaw:sceneLimits.yaw,open:sceneLimits.open})
      .map(([name,range])=>[name,finite(name,k?.[name],range)]))).sort((a,b)=>a.time-b.time);
    if(keys.some((k,i)=>i&&k.time-keys[i-1].time<.001-1e-9)) throw Error('Ключи должны отстоять минимум на 0,001 с.');
    return {id:o.id,asset:o.asset,label:o.label.trim(),thickness:finite('Толщина',o.thickness,limits.thickness),keys};
  });
  return {version:2,duration,camera,objects};
}

export function sampleTrack(keys,time){
  let i=keys.findIndex(k=>k.time>time);
  if(i<0) return {...keys.at(-1),cycle:0};
  if(i===0) return {...keys[0],cycle:0};
  const a=keys[i-1],b=keys[i];
  const f=bounded((time-a.time)/(b.time-a.time),0,1), p=ease(f);
  const out=Object.fromEntries(['x','z','yaw'].map(k=>[k,a[k]+(b[k]-a[k])*p]));
  out.open=a.open+(b.open-a.open)*f;
  out.cycle=a.open===1&&b.open===1?f:0;
  return out;
}

export function compileScene(project) {
  return {duration:project.duration,at(t){
    return {camera:project.camera,objects:project.objects.map(o=>{
      const p=sampleTrack(o.keys,t),cross=o.asset===defaults.asset;
      return {id:o.id,x:p.x,z:p.z,yaw:p.yaw,thickness:o.thickness,rise:ease(cross?bounded(p.open/.62,0,1):p.open),
        fold:cross?ease(bounded((p.open-.62)/.38,0,1)):0,foldedCycle:p.cycle,sway:0};
    })};
  }};
}

export async function createSceneModel(renderer,scene,library){
  const world=createWorld(renderer,2.45,true), members=new Map();
  try{
    for(const o of scene.objects){
      const asset=library.get(o.asset);
      if(!asset) throw Error('Ассет отсутствует в библиотеке: '+o.asset);
      const model=await createAsset(renderer,asset,world);
      members.set(o.id,model);
      if(o.thickness>model.maxThickness) throw Error('Толщина «'+o.label+'» выше максимума '+model.maxThickness+'.');
    }
  }catch(e){members.forEach(m=>m.dispose());world.dispose();throw e;}
  let positions=new Map(), labels=new Map();
  function pose(frame){
    world.poseCamera(frame.camera);positions=new Map();
    for(const o of frame.objects){
      const model=members.get(o.id);
      if(!model) throw Error('Ассет '+o.id+' не загружен.');
      model.pose(o);
      positions.set(o.id,[o.x,o.z]);
    }
  }
  function nameObjects(objects){labels=new Map(objects.map((o,i)=>[o.id,o.label+' #'+(i+1)]));}
  nameObjects(scene.objects);
  function geometryFrame(){
    const objects=[],surfaces=[],issues=[];
    for(const [id,m] of members){
      const label=labels.get(id);
      const f=m.geometryFrame(), scoped=x=>label+' / '+x;
      objects.push(...f.objects.map((o,i)=>({...o,
        id:f.objects.length===1?label:scoped(o.id),boxes:o.boxes.map(b=>({...b,id:scoped(b.id)})),
        support:{...o.support,contacts:o.support.contacts?.map(c=>({...c,on:c.on.map(scoped)}))}})));
      surfaces.push(...f.surfaces.map(s=>({...s,id:scoped(s.id),owner:s.owner==null?undefined:scoped(s.owner)})));
      issues.push(...f.issues.map(j=>({...j,objects:[label,...(j.objects??[]).slice(1)]})));
    }
    return {objects,surfaces,issues};
  }
  function cameraSample(objects){
    const first=members.values().next().value;
    return first?first.cameraSample(objects):{eye:world.camera.position.toArray(),subjects:{}};
  }
  function pickObject(x,y){
    let answer=null,best=Infinity;
    for(const [id,m] of members){const distance=m.hit(x,y);if(distance<best){answer=id;best=distance;}}
    return answer;
  }
  return {pose,geometryFrame,cameraSample,groundPoint:world.groundPoint,pickObject,nameObjects,
    picked(id){const p=positions.get(id);world.select(p,!!p);},
    draw:world.draw,dispose(){members.forEach(m=>m.dispose());world.dispose();}};
}
