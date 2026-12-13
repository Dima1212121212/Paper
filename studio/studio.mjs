import {createAsset,createRenderer} from './spruce.mjs';
import {actions,moves,defaults,limits,manifest,validate,compile,inspect} from './sequence.mjs';

const $ = id => document.getElementById(id);
let project = structuredClone(defaults);
let timeline = compile(project);
let model;
let renderer;
let loadedId;
let library = new Map();
let time = timeline.segments[0].end;
let playback = 0;
let pickStep = null;
let busy = false;

function status(message,error=false) {
  $('status').textContent = message;
  $('status').toggleAttribute('data-error',error);
}

function show(t) {
  time = Math.max(0,Math.min(t,timeline.duration));
  model.pose(timeline.at(time));
  model.draw();
  $('seek').max = timeline.duration;
  $('seek').value = time;
  $('time').textContent = `${time.toFixed(2)} / ${timeline.duration.toFixed(2)} s`;
}

function stop() {
  cancelAnimationFrame(playback);
  playback = 0;
  $('play').textContent = 'Play';
}

function selectPlacement(step) {
  pickStep = step;
  $('stage').toggleAttribute('data-pick',!!step);
  $('hint').textContent = step ? 'Click the terrain to set this step’s destination' :
    'Drag to orbit · Scroll to zoom';
}

function change(edit, refresh=false, atStep=null) {
  const snapshot = structuredClone(project);
  try {
    edit();
    timeline = compile(checkThickness(validate(project),model));
    if (refresh) rebuild();
    show(atStep === null ? time : timeline.segments[atStep].end);
    status('');
  } catch (error) {
    project = snapshot;
    selectPlacement(null);
    rebuild();
    status(error.message,true);
  }
}

function button(label,handler,title=label) {
  const item = document.createElement('button');
  item.textContent = label;
  item.title = title;
  item.setAttribute('aria-label',title);
  item.onclick = handler;
  return item;
}

function select(options,value,edit,aria) {
  const input = document.createElement('select');
  input.setAttribute('aria-label',aria);
  for (const [key,label] of Object.entries(options)) input.add(new Option(label,key,key===value,key===value));
  input.onchange = () => edit(input.value);
  return input;
}

function field(label,value,range,edit) {
  const wrapper = document.createElement('label');
  wrapper.textContent = label;
  const input = document.createElement('input');
  Object.assign(input,{type:'number',value,min:range[0],max:range[1],step:'any'});
  input.onchange = () => edit(input.valueAsNumber);
  wrapper.append(input);
  return wrapper;
}

function rebuild() {
  $('asset').value = project.asset;
  $('thickness').replaceChildren(field('Thickness (scene units)',project.thickness,
    [limits.thickness[0],model.maxThickness],value => change(() => { project.thickness=value; })));
  $('steps').replaceChildren(...project.steps.map((step,i) => {
    const row = document.createElement('div');
    row.className = 'step';
    const head = document.createElement('div');
    head.className = 'step-head';
    function shift(offset) {
      change(() => {
        selectPlacement(null);
        project.steps.splice(i,1);
        project.steps.splice(i+offset,0,step);
      },true,i+offset);
    }
    const up = button('↑',() => shift(-1),`Move step ${i+1} up`);
    const down = button('↓',() => shift(1),`Move step ${i+1} down`);
    const remove = button('×',() => change(() => {
      selectPlacement(null);
      project.steps.splice(i,1);
    },true),`Remove step ${i+1}`);
    up.disabled = i===0;
    down.disabled = i===project.steps.length-1;
    remove.disabled = project.steps.length===1;
    head.append(select(actions,step.action,value => change(() => {
      step.action=value;
      selectPlacement(null);
    },true,i),`Step ${i+1} action`),up,down,remove);
    const fields = document.createElement('div');
    fields.className = 'fields';
    const cameraLabel = document.createElement('label');
    cameraLabel.textContent = 'Camera motion';
    cameraLabel.append(select(moves,step.move,value => change(() => {
      step.move=value;
      step.amount={orbit:45,crane:15,push:20,fixed:0}[value];
    },true,i),`Step ${i+1} camera motion`));
    const durationLabel = ['assemble','disassemble'].includes(step.action) ? 'Seconds at 1×' : 'Seconds';
    const stepField = (label,key) => field(label,step[key],limits[key],value => change(() => { step[key]=value; },false,i));
    fields.append(stepField(durationLabel,'seconds'),cameraLabel);
    if (step.move !== 'fixed') fields.append(stepField(moves[step.move],'amount'));
    if (step.action === 'place') fields.append(stepField('Terrain X','x'),stepField('Terrain Z','z'),
      button('Pick on terrain',() => { stop(); show(timeline.segments[i].end); selectPlacement(step); }));
    row.append(head,fields);
    return row;
  }));

  for (const [id,entries] of Object.entries({
    motion:{assembleSpeed:'Assembly speed (×)',disassembleSpeed:'Disassembly speed (×)',
      swaySpeed:'Sway speed (Hz)',swayLength:'Sway tail (s)',swayAmount:'Sway amplitude (°)'},
    camera:{azimuth:'Azimuth (°)',elevation:'Elevation (°)',zoom:'Zoom (×)',
      targetX:'Aim X',targetY:'Aim Y',targetZ:'Aim Z'},
    lighting:{brightness:'Sun brightness'},
  })) {
    $(id).replaceChildren(...Object.entries(entries).map(([key,label]) =>
      field(label,project[key],limits[key],value => change(() => { project[key]=value; }))));
  }
  $('lighting').append(...['X','Y','Z'].map((axis,i) => field('Sun '+axis,project.light[i],
    i===1?[.5,10]:[-8,8],value => change(() => { project.light[i]=value; }))));
}

function download(url,name) {
  const link = document.createElement('a');
  Object.assign(link,{href:url,download:name});
  link.click();
}

function report(result) {
  const lines = [...result.geometry,...result.camera].map(issue =>
    `${issue.time.toFixed(2)} s · ${issue.code.replaceAll('_',' ')}${issue.objects ? ' · '+issue.objects.join(' / ') : ''}`);
  return [result.geometry.length ? 'Geometry check failed.' : 'Intersections and support passed.', ...lines].join('\n');
}

async function task(work) {
  if (busy) return;
  busy = true;
  stop();
  selectPlacement(null);
  const elements = [...document.querySelectorAll('button, input, select')].filter(element => !element.disabled);
  for (const element of elements) element.disabled = true;
  try { await work(); }
  catch (error) { status(error.message,true); }
  finally {
    busy = false;
    for (const element of elements) element.disabled = false;
    show(time);
  }
}

async function json(url,options) {
  const response = await fetch(url,options);
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

async function refreshAssets() {
  library = new Map((await json('/api/assets')).map(asset => [asset.id,asset]));
  $('asset').replaceChildren(...Array.from(library.values(),asset => new Option(asset.name,asset.id)));
  $('asset').value = project.asset;
}

function checkThickness(data,current) {
  if (data.thickness > current.maxThickness) {
    throw Error(`Thickness for this asset must be at most ${current.maxThickness} scene units.`);
  }
  return data;
}

async function applyProject(data,useDefaultThickness=false) {
  const clean = validate(data);
  const asset = library.get(clean.asset);
  if (!asset) throw Error('Asset is missing. Return the file to its library folder and refresh assets.');
  const nextModel = loadedId === asset.id ? model : await createAsset(renderer,asset);
  try {
    if (useDefaultThickness) clean.thickness = nextModel.defaultThickness;
    const next = compile(checkThickness(clean,nextModel));
    if (model && model !== nextModel) model.dispose();
    model = nextModel;
    loadedId = asset.id;
    project = clean;
    timeline = next;
  } catch (error) {
    if (model !== nextModel) nextModel.dispose();
    throw error;
  }
}

try {
  renderer = createRenderer($('stage'));
  await refreshAssets();
  await applyProject(project);
  // Preview and headless export share the model, timeline and geometry checks.
  window.studioRender = {
    init: async data => {
      await applyProject(data);
      const result = await inspect(model,timeline);
      return {duration:timeline.duration,result};
    },
    frame: index => {
      model.pose(timeline.at(index/manifest.fps));
      model.draw();
      return $('stage').toDataURL('image/jpeg',.97).split(',')[1];
    },
  };
  rebuild();
  show(time);
  status('');
} catch (error) {
  status('Could not start the studio. '+error.message,true);
  throw error;
}

$('asset').onchange = event => {
  const id = event.target.value;
  task(async () => {
    try {
      await applyProject({...project,asset:id},true);
      rebuild();
      show(timeline.segments[0].end);
      status(library.get(id).name+' loaded.');
    } finally { $('asset').value = project.asset; }
  });
};
$('refreshAssets').onclick = () => task(async () => {
  await refreshAssets();
  status(library.size+' assets available.');
});
$('seek').oninput = event => { stop(); show(event.target.valueAsNumber); };
$('play').onclick = () => {
  if (playback) { stop(); return; }
  selectPlacement(null);
  const start = time >= timeline.duration-.001 ? 0 : time;
  const clock = performance.now();
  $('play').textContent = 'Pause';
  function tick(now) {
    show(start+(now-clock)/1000);
    if (time >= timeline.duration) stop();
    else playback = requestAnimationFrame(tick);
  }
  playback = requestAnimationFrame(tick);
};
$('add').onclick = () => change(() => project.steps.push({
  action:'hold',seconds:1,move:'fixed',amount:0,x:0,z:0,
}),true);
$('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));
  download(url,'papercraft-sequence.json');
  setTimeout(() => URL.revokeObjectURL(url),1000);
};
$('open').onclick = () => $('file').click();
$('file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  await task(async () => {
    await refreshAssets();
    await applyProject(JSON.parse(await file.text()));
    rebuild();
    show(timeline.segments[0].end);
    status('Settings loaded.');
  });
};
$('qa').onclick = () => task(async () => {
  const result = await inspect(model,timeline,fraction => status(`Checking scene · ${Math.round(fraction*100)}%`));
  status(report(result),!!result.geometry.length);
});
$('export').onclick = () => task(async () => {
  status('Starting export…');
  const job = await json('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(project)});
  while (true) {
    const state = await json('/api/export/'+job.id);
    if (state.state === 'ready') {
      download('/api/video/'+job.id,'papercraft-sequence.mp4');
      status(`MP4 exported · 1600 × 900 · 30 fps\n${report(state.result)}`);
      return;
    }
    if (state.state === 'error') throw Error(state.result ? report(state.result) : state.message);
    status(state.message);
    await new Promise(resolve => setTimeout(resolve,750));
  }
});

const stage = $('stage');
let drag;
stage.onpointerdown = event => {
  if (busy || event.button!==0) return;
  stop();
  if (pickStep) {
    const rect = stage.getBoundingClientRect();
    const point = model.pick(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
    if (!point) { status('Click inside the terrain.',true); return; }
    const step = pickStep;
    const index = project.steps.indexOf(step);
    selectPlacement(null);
    change(() => { [step.x,step.z] = point.map(value => +value.toFixed(3)); },true,index);
    return;
  }
  stage.setPointerCapture(event.pointerId);
  drag = [event.clientX,event.clientY];
};
stage.onpointermove = event => {
  if (!drag || busy) return;
  const [x,y] = drag;
  drag = [event.clientX,event.clientY];
  project.azimuth = (project.azimuth+(x-event.clientX)*.35)%360;
  project.elevation = Math.max(8,Math.min(85,project.elevation+(event.clientY-y)*.25));
  timeline = compile(project);
  show(time);
};
stage.onlostpointercapture = () => { drag=undefined; rebuild(); };
stage.addEventListener('wheel',event => {
  if (busy || pickStep) return;
  event.preventDefault();
  stop();
  change(() => { project.zoom = Math.max(.35,Math.min(3,project.zoom*Math.exp(-event.deltaY*.001))); },true);
},{passive:false});
