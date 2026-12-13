import {createAsset,createRenderer} from '/spruce.mjs';
import {compile,inspect,manifest as studioManifest} from '/sequence.mjs';

const $ = id => document.getElementById(id);
const read = async url => {
  const response = await fetch(url);
  if (!response.ok) throw Error('Could not load '+url);
  return response.json();
};
const manifest=await read('/folded-project.json');
if (manifest.geometryQA.samplesPerFrame!==studioManifest.geometryQA.samplesPerFrame)
  throw Error('Preview and studio geometry sampling must match.');
const library=await read('/api/assets');
const assets=manifest.assets.map(id=>library.find(a=>a.id==='shared:folded_stock/'+id+'.fold.json'));
const renderer=createRenderer($('view'));
let model, timeline, current, time, raf, selection=0;

function show(t){
  time=t;
  model.pose(timeline.at(t));
  model.draw();
  $('seek').value=t;
  $('time').textContent=t.toFixed(2)+' s';
}

async function select(index){
  const token=++selection;
  const asset=assets[index];
  const next=await createAsset(renderer,asset);
  if(token!==selection){ next.dispose(); return false; }
  model?.dispose();
  model=next;
  current=index;
  timeline=compile({...manifest.settings,asset:asset.id});
  $('seek').max=timeline.duration;
  [...$('list').children].forEach((button,j)=>button.setAttribute('aria-current',j===index));
  $('status').textContent=asset.name.replace('Folded paper / ','');
  show(0);
  return true;
}

function stop(){
  cancelAnimationFrame(raf);
  $('play').textContent='Play all';
}

function animate(from,to,onEnd){
  let start;
  function tick(now){
    start??=now;
    const t=Math.min(to,from+(now-start)/1000);
    show(t);
    if(t<to) raf=requestAnimationFrame(tick);
    else onEnd();
  }
  raf=requestAnimationFrame(tick);
}

async function playAll(index){
  const generation=selection+1;
  $('play').textContent='Pause';
  if(!await select(index) || $('play').textContent!=='Pause') return;
  animate(0,timeline.duration,()=>{
    if(selection!==generation) return;
    if(index+1<assets.length) playAll(index+1).catch(fail);
    else stop();
  });
}

function fail(error){stop();$('status').textContent=error.message;}
for(const [i,a] of assets.entries()){
  const button=document.createElement('button');
  button.textContent=a.name.replace('Folded paper / ','');
  button.onclick=()=>{stop();select(i).catch(fail);};
  $('list').append(button);
}
await select(0);
$('play').onclick=()=>$('play').textContent==='Pause'?stop():playAll(0).catch(fail);
$('assemble').onclick=()=>{stop();animate(0,timeline.segments[0].end,stop);};
$('disassemble').onclick=()=>{stop();animate(timeline.segments[2].start,timeline.duration,stop);};
$('seek').oninput=()=>{stop();show(+$('seek').value);};

// Deterministic capture and the same scene inspector used by the Studio.
window.foldedPreview={
  async seek(index,phase){
    stop();
    if(index!==current) await select(index);
    const times={net:0,fold:timeline.segments[0].end*.55,assembled:timeline.segments[1].end,
      reversed:timeline.duration};
    show(times[phase]);
  },
  inspect:()=>inspect(model,timeline)
};
