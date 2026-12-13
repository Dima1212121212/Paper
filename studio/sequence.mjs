import { validateSceneFrame } from './scene-qa/index.mjs';
import { cameraIssues } from './scene-qa/camera-qa.mjs';

export const manifest = {width:1600,height:900,fps:30,geometryQA:{samplesPerFrame:2}};
export const actions = {assemble:'Assemble',hold:'Hold',place:'Move on terrain',disassemble:'Disassemble'};
export const moves = {fixed:'Static',orbit:'Orbit (degrees)',crane:'Crane (degrees)',push:'Push / pull (zoom %)'};
export const defaults = {
  version:1, asset:'spruce-v6', thickness:.018, assembleSpeed:1, disassembleSpeed:1,
  swaySpeed:2.2, swayLength:.55, swayAmount:1.4,
  brightness:2.2, light:[-3,6,3],
  azimuth:33,elevation:28,zoom:.88,targetX:0,targetY:.65,targetZ:0,
  steps:[
    {action:'assemble',seconds:1.15,move:'orbit',amount:32,x:0,z:0},
    {action:'hold',seconds:1.4,move:'orbit',amount:62,x:0,z:0},
    {action:'place',seconds:1,move:'crane',amount:12,x:.34,z:-.22},
    {action:'disassemble',seconds:1,move:'push',amount:-10,x:0,z:0},
  ],
};

export const limits = {
  thickness:[.001,2],assembleSpeed:[.1,10],disassembleSpeed:[.1,10],swaySpeed:[.1,12],swayLength:[0,10],
  swayAmount:[0,8],brightness:[0,8],azimuth:[-3600,3600],elevation:[8,85],
  zoom:[.35,3],targetX:[-3,3],targetY:[-1,2],targetZ:[-3,3],
  seconds:[.1,30],amount:[-360,360],x:[-2,2],z:[-2,2],
};
const bound = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
function number(name,value,[lo,hi]) {
  if (!Number.isFinite(value) || value < lo || value > hi) throw Error(`Invalid ${name} (expected ${lo} to ${hi}).`);
  return value;
}

export function validate(data) {
  if (data?.version !== 1 || typeof data.asset !== 'string' || !data.asset || !Array.isArray(data.steps) ||
      !data.steps.length || data.steps.length > 100 || data.light?.length !== 3 || !Array.isArray(data.light)) {
    throw Error('Choose a Papercraft Studio v1 settings file with 1 to 100 steps.');
  }
  const clean = structuredClone(defaults);
  clean.asset = data.asset;
  if (clean.asset === defaults.asset && data.thickness === undefined) {
    data = {...data,thickness:defaults.thickness};
  }
  for (const name of Object.keys(defaults)) {
    if (limits[name]) clean[name] = number(name,data[name],limits[name]);
  }
  clean.light = data.light.map((value,i) => number('light position',value,i===1?[.5,10]:[-8,8]));
  clean.steps = data.steps.map((step,i) => {
    if (!Object.hasOwn(actions,step?.action) || !Object.hasOwn(moves,step?.move)) throw Error(`Invalid step ${i+1}.`);
    const result = {action:step.action,move:step.move};
    for (const name of ['seconds','amount','x','z']) result[name] = number(name,step[name],limits[name]);
    return result;
  });
  return clean;
}

const ease = p => p*p*(3-2*p);
const mix = (a,b,p) => a+(b-a)*p;

export function compile(project) {
  const segments = [];
  let previous = {open:0,x:0,z:0,azimuth:project.azimuth,elevation:project.elevation,zoom:project.zoom};
  let duration = 0;
  let lastHinge = -Infinity;
  for (const step of project.steps) {
    const next = {...previous};
    if (step.action === 'assemble') next.open = 1;
    if (step.action === 'disassemble') next.open = 0;
    if (step.action === 'place') Object.assign(next,{x:step.x,z:step.z});
    if (step.move === 'orbit') next.azimuth += step.amount;
    if (step.move === 'crane') next.elevation = bound(next.elevation+step.amount,...limits.elevation);
    if (step.move === 'push') next.zoom = bound(next.zoom*(1+step.amount/100),...limits.zoom);
    const speed = step.action === 'assemble' ? project.assembleSpeed :
      step.action === 'disassemble' ? project.disassembleSpeed : 1;
    const length = step.seconds/speed;
    segments.push({action:step.action,start:duration,end:duration+length,length,previous,next,lastHinge});
    duration += length;
    if (previous.open !== next.open) lastHinge = duration;
    previous = next;
  }
  if (duration > 120) throw Error('Keep the sequence within 120 seconds.');
  return {duration,segments,at(time) {
    const s = segments.find(segment => time < segment.end) ?? segments.at(-1);
    const p = bound((time-s.start)/s.length,0,1);
    const t = ease(p);
    const frame = {...project};
    for (const key of ['x','z','azimuth','elevation','zoom']) frame[key] = mix(s.previous[key],s.next[key],t);
    const open = mix(s.previous.open,s.next.open,p);
    const cross = project.asset === defaults.asset;
    frame.rise = ease(cross ? bound(open/.62,0,1) : open);
    frame.foldedCycle = s.action==='hold' && open===1 ? p : 0;
    frame.fold = cross ? ease(bound((open-.62)/.38,0,1)) : 0;
    const q = time-s.lastHinge;
    const tail = project.swayLength && q>=0 && q<project.swayLength ?
      Math.sin(2*Math.PI*project.swaySpeed*q)*(1-q/project.swayLength)**2 : 0;
    const active = s.previous.open !== s.next.open ?
      Math.sin(2*Math.PI*project.swaySpeed*(time-s.start))*Math.sin(Math.PI*p)**2 : 0;
    frame.sway = (tail+active)*project.swayAmount*Math.PI/180;
    return frame;
  }};
}

export async function inspect(model, timeline, progress = () => {}) {
  const {fps,width,height,geometryQA} = manifest;
  const dt = 1/(fps*geometryQA.samplesPerFrame);
  const count = Math.ceil(timeline.duration/dt);
  const geometry = new Map();
  const camera = [];
  for (let i=0;i<=count;i++) {
    model.pose(timeline.at(Math.min(timeline.duration,i*dt)));
    const frame = model.geometryFrame();
    for (const issue of [...validateSceneFrame(frame),...frame.issues]) {
      const key = [issue.code,...issue.objects].join('|');
      if (!geometry.has(key)) geometry.set(key,{...issue,time:i*dt});
    }
    camera.push(model.cameraSample(frame.objects));
    if (i%30===0) {
      progress(i/count);
      await new Promise(resolve => setTimeout(resolve,0));
    }
  }
  const warnings = new Map();
  for (const issue of cameraIssues(camera,{width,height,dt,maxSpeed:24,maxAcceleration:100,minOccupancy:.001})) {
    if (!warnings.has(issue.code)) warnings.set(issue.code,{...issue,time:issue.index*dt});
  }
  return {geometry:[...geometry.values()],camera:[...warnings.values()]};
}
