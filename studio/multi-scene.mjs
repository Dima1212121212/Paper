import {createRenderer} from './spruce.mjs?v=light1';
import {inspect,limits,manifest} from './sequence.mjs';
import {cameraDefaults,cameraFields,compileScene,createSceneModel,maxKeys,maxTracks,lightLimits,moveLight,sampleTrack,sceneLimits,validateScene} from './multi-scene-model.mjs?v=light1';

const $=id=>document.getElementById(id), stage=$('sceneStage');
const renderer=createRenderer(stage), headless=new URLSearchParams(location.search).has('render');
const storeKey='papercraft-studio-multi-scene-v2';
const clamp=(x,[l,u])=>Math.min(u,Math.max(l,x)), round=(x,n=3)=>+x.toFixed(n);
const themeKey='papercraft-scene-theme', themeSwitch=$('sceneTheme');
themeSwitch.checked=document.documentElement.dataset.sceneTheme!=='light';
themeSwitch.onchange=()=>{
  const next=themeSwitch.checked?'dark':'light';
  document.documentElement.dataset.sceneTheme=next;
  try{localStorage.setItem(themeKey,next);}catch{}
};
const assetPrefix='shared:folded_stock/';
const empty=()=>({version:2,duration:6,camera:structuredClone(cameraDefaults),objects:[]});
let scene=empty(), timeline=compileScene(scene), model, library=new Map(), t=0, playback=0, active=null, keyTime=0, busy=false, mode='objects', previousMode='objects', drag=null;
const selected=()=>scene.objects.find(o=>o.id===active);
const keyAt=(o,v)=>o.keys.find(k=>Math.abs(k.time-v)<.00045);

function status(message='',error=false){$('sceneStatus').textContent=message;$('sceneStatus').toggleAttribute('data-error',error);}
function persist(){
  if(headless)return;
  try {localStorage.setItem(storeKey,JSON.stringify(scene));}catch(e){status('Автосохранение недоступно. Сохрани копию через «Сохранить JSON».',true);}
}
function button(label,fn,title=label){const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;return b;}
function number(label,value,range,cb,step='any'){
  const row=document.createElement('label');row.textContent=label;
  const input=document.createElement('input');input.type='number';input.min=range[0];input.max=range[1];input.step=step;input.value=value;
  input.onchange=()=>cb(input.valueAsNumber);row.append(input);return row;
}
function line(label,value,cb){
  const row=document.createElement('label');row.textContent=label;
  const input=document.createElement('input');input.type='text';input.maxLength=110;input.value=value;
  input.onchange=()=>cb(input.value);row.append(input);return row;
}
async function json(url,options){
  const r=await fetch(url,options),result=await r.json();
  if(!r.ok)throw Error(result.error??('Ошибка '+r.status));return result;
}
async function refreshAssets(){
  const before=$('sceneAsset').value;
  library=new Map((await json('/api/assets')).map(asset=>[asset.id,asset]));
  const categories=new Map([
    ['folded','Складные модели'],['card','Бумажные силуэты'],['cross','Ель Studio'],['solid','Объёмные GLB']
  ]);
  $('sceneAsset').replaceChildren(...[...categories].map(([kind,label])=>{
    const g=document.createElement('optgroup');g.label=label;
    g.append(...[...library.values()].filter(a=>a.kind===kind).map(a=>new Option(a.name.replace(/^Folded paper \/ /,''),a.id)));return g;
  }));
  if(library.has(before))$('sceneAsset').value=before;
}
function draw(at=t,{overlay=true}={}){
  if(!model)return;
  t=clamp(at,[0,scene.duration]);model.pose(timeline.at(t));model.picked(overlay&&mode==='objects'?active:null);model.draw(!headless&&mode==='light');
  $('sceneTime').textContent=t.toFixed(2)+' / '+scene.duration.toFixed(2)+' с';
  $('sceneSeek').max=scene.duration;$('sceneSeek').value=t;
  $('overlay').textContent=overlay&&mode==='objects'?selected()?.label??'':'';
  for(const el of document.querySelectorAll('.track-playhead'))el.style.left=(t/scene.duration*100)+'%';
}
function stop(){
  if(playback)cancelAnimationFrame(playback);
  playback=0;$('scenePlay').textContent='▶ Воспроизвести';
}
function report(r){
  const names={collision:'пересечение объектов',unsupported:'нет опоры',panel_outside_terrain:'панель выходит за площадку или уходит под землю',hinge_off_terrain:'шарнир вне площадки',out_of_frame:'объект выходит за кадр',too_small:'объекты слишком малы в кадре'};
  const lines=[...r.geometry,...r.camera].slice(0,14).map(i=>i.time.toFixed(2)+' с · '+(names[i.code]??i.code)+(i.objects?' · '+i.objects.join(' ↔ '):''));
  if(r.geometry.length+r.camera.length>14) lines.push('… и другие замечания');
  if(r.temporal){
    const q=r.temporal;
    lines.push(q.unavailable ? 'Анализ кадров недоступен: '+q.unavailable :
      'Проверено кадров: '+q.frames+' · повторов подряд: '+q.repeats+' · резких перепадов яркости: '+q.flashes);
    if(q.flashes)lines.push('Проверьте движение и свет: '+q.flash_examples.slice(0,5).map(x=>(x.frame/manifest.fps).toFixed(2)+' с').join(', '));
  }
  return [r.geometry.length?'Геометрия не прошла проверку.':'Опоры и пересечения: без замечаний.',...lines].join('\n');
}
async function task(fn){
  if(busy)return;
  busy=true;stop();
  const controls=[...document.querySelectorAll('button,input,select')].filter(n=>!n.disabled);
  controls.forEach(n=>n.disabled=true);
  try{await fn();}catch(e){status(e.message,true);}
  finally{busy=false;controls.forEach(n=>n.disabled=false);rebuild();draw(t);}
}
async function apply(data){
  const next=validateScene(data), candidate=await createSceneModel(renderer,next,library);
  if(model)model.dispose();model=candidate;scene=next;timeline=compileScene(scene);
  if(!selected())active=scene.objects[0]?.id??null;
  if(selected()&&!keyAt(selected(),keyTime))keyTime=selected().keys[0].time;
}
function edit(patch,after){
  const copy=structuredClone(scene);
  try{
    patch(copy);const next=validateScene(copy);scene=next;timeline=compileScene(next);
    model.nameObjects(scene.objects);if(after)after();
    status('');persist();
  }catch(e){status(e.message,true);}
  rebuild();draw(t);
}
function sel(id,focused=null){
  stop();active=id;
  const o=selected();
  if(o){keyTime=focused===null?o.keys.reduce((a,b)=>Math.abs(b.time-t)<Math.abs(a.time-t)?b:a).time:focused;}
  if(focused!==null)draw(focused);else draw(t);
  rebuild();
}
function updateKey(name,value){
  const id=active,k0=keyTime;
  if(name==='open')value/=100;
  if(name==='time')value=round(value);
  edit(c=>{
    const o=c.objects.find(o=>o.id===id), k=keyAt(o,k0);
    if(!k) throw Error('Сначала выбери ключ.');k[name]=value;
  },()=>{if(name==='time'){keyTime=value;t=value;}});
}
function addKey(){
  const o=selected();if(!o)return;
  const now=round(t), p=sampleTrack(o.keys,now);
  if(keyAt(o,now)){sel(active,now);return;}
  edit(c=>c.objects.find(x=>x.id===active).keys.push({time:now,x:round(p.x),z:round(p.z),yaw:round(p.yaw),open:round(p.open,5)}),()=>{keyTime=now;t=now;});
}
function removeKey(){
  edit(c=>{
    const o=c.objects.find(x=>x.id===active);
    if(o.keys.length===1)throw Error('Оставь хотя бы один ключ.');
    o.keys=o.keys.filter(k=>k!==keyAt(o,keyTime));
  },()=>{keyTime=selected().keys.reduce((a,b)=>Math.abs(b.time-t)<Math.abs(a.time-t)?b:a).time;});
}
function rotate(amount){edit(c=>{
  const o=c.objects.find(x=>x.id===active);o.keys.forEach(k=>k.yaw+=amount);
});}
function animate(open){
  const o=selected();if(!o)return;
  const start=round(t), sec=$('quickSeconds').valueAsNumber;
  if(!Number.isFinite(sec)||sec<.05||sec>120||start+sec>120+1e-9){status('Проверь длительность: от 0,05 с, конец не позже 120 с.',true);return;}
  const end=round(start+sec), a=sampleTrack(o.keys,start), b=sampleTrack(o.keys,end);
  edit(c=>{
    const track=c.objects.find(x=>x.id===active);
    // Keep existing keyframes for motion while only replacing the open curve in this interval.
    track.keys.forEach(k=>{if(k.time>start&&k.time<end)k.open=(open?0:1)+(open?1:-1)*(k.time-start)/(end-start);});
    for(const [time,p,value] of [[start,a,open?0:1],[end,b,open]]){
      const k=keyAt(track,time);
      if(k)k.open=value;
      else track.keys.push({time,x:p.x,z:p.z,yaw:p.yaw,open:value});
    }
    c.duration=Math.max(c.duration,end);
  },()=>{keyTime=start;t=start;});
}
function rebuild(){
  const o=selected(), editor=$('objectEditor');
  $('count').textContent=scene.objects.length+' / '+maxTracks;
  $('sceneDuration').value=scene.duration;
  $('sceneHint').textContent=mode==='objects'
    ?'Перетащи объект на площадке, чтобы сдвинуть всю его траекторию. Для движения во времени добавь ключи.'
    :mode==='light'
    ?'Ты смотришь от источника света. Перетаскивание меняет направление, колёсико приближает или отдаляет свет. Нажми кнопку ещё раз, чтобы вернуться.'
    :'Перетаскивай кадр, чтобы вращать камеру. Колёсико меняет масштаб.';
  $('editObjects').setAttribute('aria-pressed',mode==='objects');
  $('editCamera').setAttribute('aria-pressed',mode==='camera');
  $('editLight').setAttribute('aria-pressed',mode==='light');$('lightViewNote').hidden=mode!=='light'||headless;
  stage.dataset.mode=mode;
  $('objectList').replaceChildren(...scene.objects.map(o=>{
    const b=button(o.label,()=>sel(o.id),'Выбрать '+o.label);b.className='object-button';b.toggleAttribute('data-active',o.id===active);b.dataset.objectId=o.id;return b;
  }));
  $('sceneTracks').replaceChildren(...scene.objects.map(o=>{
    const row=document.createElement('div');row.className='track-row';
    const name=button(o.label,()=>sel(o.id),'Дорожка '+o.label);name.className='track-name';name.setAttribute('aria-pressed',o.id===active);
    const lane=document.createElement('div');lane.className='track-lane';lane.toggleAttribute('data-active',o.id===active);
    lane.onclick=e=>{if(e.target!==lane)return;const r=lane.getBoundingClientRect();draw(scene.duration*clamp((e.clientX-r.left)/r.width,[0,1]));sel(o.id);};
    const playhead=document.createElement('span');playhead.className='track-playhead';playhead.style.left=(t/scene.duration*100)+'%';lane.append(playhead);
    for(const k of o.keys){
      const b=button('',()=>sel(o.id,k.time),o.label+' · ключ '+k.time+' с');b.className='track-key';b.style.left=(k.time/scene.duration*100)+'%';b.toggleAttribute('data-active',o.id===active&&keyTime===k.time);lane.append(b);
    }
    row.append(name,lane);return row;
  }));
  const display={azimuth:'Горизонт, °',elevation:'Наклон, °',zoom:'Масштаб',targetX:'Цель X',targetY:'Цель Y',targetZ:'Цель Z',brightness:'Яркость'};
  $('sceneCamera').replaceChildren(...cameraFields.map(k=>number(display[k],scene.camera[k],limits[k],v=>edit(c=>{c.camera[k]=v;}))),
    ...['X','Y','Z'].map((axis,i)=>number('Свет '+axis,scene.camera.light[i],lightLimits[i],v=>edit(c=>{c.camera.light[i]=v;}))));
  if(!o){editor.textContent='Добавь ассет из библиотеки.';return;}
  const k=keyAt(o,keyTime)??o.keys[0];keyTime=k.time;
  const heading=document.createElement('h2');heading.textContent=o.label;
  const fields=document.createElement('div');fields.className='fields';
  fields.append(line('Имя объекта',o.label,v=>edit(c=>{c.objects.find(a=>a.id===active).label=v;})));
  const keyHeading=document.createElement('p');keyHeading.className='hint key-ops';keyHeading.textContent='Ключ · '+k.time.toFixed(3)+' с';
  const keyFields=document.createElement('div');keyFields.className='fields';
  for(const [key,label,range,val] of [
    ['time','Время, с',[0,scene.duration],k.time],['x','Позиция X',sceneLimits.x,k.x],['z','Позиция Z',sceneLimits.z,k.z],
    ['yaw','Поворот, °',sceneLimits.yaw,k.yaw],['open','Сборка, %',[0,100],round(k.open*100,2)]
  ])keyFields.append(number(label,val,range,v=>updateKey(key,v),key==='time'?'.001':'any'));
  const ops=document.createElement('div');ops.className='toolbar object-ops';
  ops.append(button('↶ 15°',()=>rotate(-15),'Повернуть всю траекторию на минус 15 градусов'),
    button('↷ 15°',()=>rotate(15),'Повернуть всю траекторию на плюс 15 градусов'),
    button('Дублировать',()=>task(()=>addObject(o.asset,o))),
    button('Удалить объект',()=>task(async()=>{await apply({...scene,objects:scene.objects.filter(x=>x.id!==o.id)});persist();status('Удалено: '+o.label); }),'Удалить объект '+o.label));
  const keyOps=document.createElement('div');keyOps.className='toolbar key-ops';
  const add=button('+ Ключ в '+t.toFixed(2)+' с',addKey,'Добавить ключ в текущем времени');
  add.id='addKey';add.disabled=o.keys.length>=maxKeys;
  const del=button('Удалить ключ',removeKey);del.disabled=o.keys.length<=1;
  keyOps.append(add,del);
  const quick=document.createElement('details');quick.open=true;
  const summary=document.createElement('summary');summary.textContent='Свёртка с текущего времени';
  const seconds=number('Длительность, с',1.2,[.05,120],()=>{},'.05');seconds.querySelector('input').id='quickSeconds';
  const quickOps=document.createElement('div');quickOps.className='toolbar key-ops';
  quickOps.append(button('Собрать',()=>animate(1)),button('Разобрать',()=>animate(0)));
  quick.append(summary,seconds,quickOps);
  editor.replaceChildren(heading,fields,ops,keyHeading,keyFields,keyOps,quick);
}
async function addObject(asset,from=null){
  if(scene.objects.length>=maxTracks)throw Error('Достигнут предел объектов.');
  const entry=library.get(asset);if(!entry)throw Error('Выбери ассет.');
  const seeds=[[0,0],[-1.25,.65],[1.25,.65],[-1.3,-1.05],[1.25,-1.05],[0,-1.9],[0,1.65],[1.85,-.35],[-1.85,-.35]];
  const score=p=>Math.min(...scene.objects.map(o=>{const a=sampleTrack(o.keys,t);return Math.hypot(p[0]-a.x,p[1]-a.z);}));
  const xz=[...seeds].sort((a,b)=>score(b)-score(a))[0];
  const keys=from?from.keys.map(k=>({...k,x:round(clamp(k.x+.24,sceneLimits.x)),z:round(clamp(k.z+.22,sceneLimits.z))})):
    [{time:0,x:xz[0],z:xz[1],yaw:0,open:1}];
  const id='obj_'+crypto.randomUUID().replaceAll('-','').slice(0,16);
  const short=entry.name.replace(/^Folded paper \/ /,'').slice(0,95);
  const label=from?from.label.slice(0,99)+' (копия)':short;
  await apply({...scene,objects:[...scene.objects,{id,asset,label,keys,thickness:from?.thickness??(entry.kind==='solid'?.2:.020)}]});
  active=id;keyTime=keys[0].time;persist();status('Добавлено: '+label);
}
const modeTo=v=>{if(busy||drag)return;stop();mode=v;rebuild();draw(t);};
$('editObjects').onclick=()=>modeTo('objects');
$('editCamera').onclick=()=>modeTo('camera');
$('editLight').onclick=()=>{if(mode==='light')modeTo(previousMode);else{previousMode=mode;modeTo('light');}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode==='light'&&!e.defaultPrevented)modeTo(previousMode);});
$('addObject').onclick=()=>task(()=>addObject($('sceneAsset').value));
$('refreshSceneAssets').onclick=()=>task(async()=>{await refreshAssets();status('Библиотека обновлена.');});
$('newScene').onclick=()=>{if(scene.objects.length&&!confirm('Начать новую сцену? Сохрани текущую как JSON, если она ещё нужна.'))return;
  task(async()=>{await apply(empty());t=0;persist();status('');});};
$('sceneDuration').onchange=()=>edit(c=>{c.duration=$('sceneDuration').valueAsNumber;});
$('sceneSeek').oninput=()=>{stop();draw($('sceneSeek').valueAsNumber);$('addKey')&&($('addKey').textContent='+ Ключ в '+t.toFixed(2)+' с');};
$('scenePlay').onclick=()=>{
  if(playback){stop();rebuild();return;}
  const start=t>=scene.duration-.001?0:t;const base=performance.now();$('scenePlay').textContent='❚❚ Пауза';
  const tick=now=>{draw(start+(now-base)/1000);if(t<scene.duration)playback=requestAnimationFrame(tick);else{stop();rebuild();}};
  playback=requestAnimationFrame(tick);
};
function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
$('saveScene').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(scene,null,2)],{type:'application/json'}));
  download(url,'papercraft-scene.json');setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('openScene').onclick=()=>$('sceneFile').click();
$('sceneFile').onchange=e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  task(async()=>{await apply(JSON.parse(await f.text()));t=0;persist();status('Сцена открыта.');});
};
$('sceneQA').onclick=()=>task(async()=>{
  if(!scene.objects.length)throw Error('Добавь хотя бы один объект.');
  const result=await inspect(model,timeline,p=>status('Проверка сцены · '+Math.round(p*100)+'%'));
  status(report(result),!!result.geometry.length);
});
$('exportScene').onclick=()=>task(async()=>{
  if(!scene.objects.length)throw Error('Добавь хотя бы один объект.');
  status('Подготовка экспорта…');
  const job=await json('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(scene)});
  while(true){
    const state=await json('/api/export/'+job.id);
    if(state.state==='ready'){download('/api/video/'+job.id,'papercraft-scene.mp4');status('MP4 готов · 1600 × 900 · 30 кадров/с\n'+report(state.result));return;}
    if(state.state==='error')throw Error(state.result?report(state.result):state.message);
    status(state.message);await new Promise(r=>setTimeout(r,750));
  }
});
const normalized=e=>{const r=stage.getBoundingClientRect();return [2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height];};
stage.onpointerdown=e=>{
  if(!model||busy||e.button!==0)return;stop();
  if(mode==='objects'){
    const mouse=normalized(e),hit=model.pickObject(...mouse),p=model.groundPoint(...mouse);
    if(!hit||!p)return;sel(hit);drag={x:p[0],z:p[1],pointer:e.pointerId,keys:structuredClone(selected().keys),changed:false};
  }else drag={x:e.clientX,y:e.clientY,pointer:e.pointerId,changed:false};
  stage.setPointerCapture(e.pointerId);stage.toggleAttribute('data-drag',true);
};
stage.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.pointer||busy)return;
  if(mode==='objects'){
    const p=model.groundPoint(...normalized(e));if(!p)return;
    const o=selected();if(!o)return;
    const loX=Math.min(...drag.keys.map(k=>k.x)),hiX=Math.max(...drag.keys.map(k=>k.x));
    const loZ=Math.min(...drag.keys.map(k=>k.z)),hiZ=Math.max(...drag.keys.map(k=>k.z));
    const dx=clamp(p[0]-drag.x,[sceneLimits.x[0]-loX,sceneLimits.x[1]-hiX]);
    const dz=clamp(p[1]-drag.z,[sceneLimits.z[0]-loZ,sceneLimits.z[1]-hiZ]);
    o.keys=o.keys.map((k,i)=>({...k,x:round(drag.keys[i].x+dx),z:round(drag.keys[i].z+dz)}));
  }else if(mode==='light'){
    scene.camera.light=moveLight(scene.camera.light,(drag.x-e.clientX)*.35,(e.clientY-drag.y)*.25);
    drag.x=e.clientX;drag.y=e.clientY;
  }else{
    scene.camera.azimuth=(scene.camera.azimuth+(drag.x-e.clientX)*.35)%360;
    scene.camera.elevation=clamp(scene.camera.elevation+(e.clientY-drag.y)*.25,limits.elevation);
    drag.x=e.clientX;drag.y=e.clientY;
  }
  drag.changed=true;timeline=compileScene(scene);draw(t);
};
stage.onlostpointercapture=()=>{if(drag?.changed){persist();status('');}drag=null;stage.toggleAttribute('data-drag',false);rebuild();draw(t);};
stage.onpointercancel=()=>{if(drag&&stage.hasPointerCapture(drag.pointer))stage.releasePointerCapture(drag.pointer);};
stage.addEventListener('wheel',e=>{if(busy||!model)return;e.preventDefault();stop();
  edit(c=>{if(mode==='light')c.camera.light=moveLight(c.camera.light,0,0,Math.exp(clamp(e.deltaY,[-500,500])*.0015));
    else c.camera.zoom=clamp(c.camera.zoom*Math.exp(-e.deltaY*.001),limits.zoom);});
},{passive:false});

function demo(){
  const project=empty();project.camera.zoom=.66;
  const assetIds=['alms_bench','coopers_barrel'];
  if(assetIds.some(x=>!library.has(assetPrefix+x+'.fold.json')))return project;
  project.objects=assetIds.map((x,i)=>({id:'demo_'+i,asset:assetPrefix+x+'.fold.json',label:i?'Бочка':'Скамья',thickness:.020,
    keys:[{time:i?1:0,x:i?1.31:-.65,z:i?-.36:.32,yaw:0,open:0},
          {time:i?3.6:2.1,x:i?1.31:-.65,z:i?-.36:.32,yaw:0,open:1}]}));
  return project;
}
try{
  await refreshAssets();
  let initial=headless?empty():demo();
  if(!headless){try{const saved=localStorage.getItem(storeKey);if(saved)initial=JSON.parse(saved);}catch(e){status('Последний черновик не удалось прочитать.',true);}}
  try{await apply(initial);}catch(e){await apply(empty());status('Черновик не открыт: '+e.message,true);}
  if(!headless)t=scene.objects.length?Math.min(scene.duration,3.9):0;
  window.studioRender={
    init:async data=>{
      await apply(data);if(!scene.objects.length)throw Error('Пустую сцену нельзя экспортировать.');
      return {duration:timeline.duration,result:await inspect(model,timeline)};
    },
    frame:index=>{model.pose(timeline.at(index/manifest.fps));model.picked(null);model.draw();return stage.toDataURL('image/jpeg',.97).split(',')[1];}
  };
  rebuild();draw(t);if($('sceneStatus').textContent==='Загрузка библиотеки…')status('');
}catch(e){status('Студия не запустилась: '+e.message,true);throw e;}
