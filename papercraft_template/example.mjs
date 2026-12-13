import { W,H,g,linear,rect,stock } from './components/paper-stage.mjs';
import { camera,castShadow,crateFaces,drawFaces,hinged,quad } from './components/spatial-paper.mjs';

const state={wall:0,lid:0,figure:0,travel:0};
const action=gsap.timeline({paused:true})
  .to(state,{wall:1,duration:1.06,ease:'back.out(1.08)'},.42)
  .to(state,{lid:1,duration:.84,ease:'sine.inOut'},1.24)
  .to(state,{figure:1,duration:.96,ease:'back.out(1.08)'},2.06)
  .to(state,{travel:1,duration:2.02,ease:'sine.inOut'},2.42);

function render(time) {
  action.time(Math.min(time,action.duration()),true);
  stock(rect(0,0,W,H),linear(0,0,W,H,[[0,'#ecd7ad'],[1,'#8e755c']]),.86);
  const p=camera([582-state.travel*196,794,1260],[0,70,0],1418,[800,465]);
  const base=quad([-580,0,-365],[1160,0,0],[0,0,730]);
  drawFaces(p,[{points:base,color:'#c6ad87'}]);
  const stand=hinged([163,0,91],210,227,state.figure,{yaw:-.27,side:1});
  const crates=crateFaces([-452,2,-167],391,299,191,state.lid,state.wall);
  for(const f of crates) castShadow(p,f.points,{blur:5});
  castShadow(p,stand,{blur:6});
  drawFaces(p,[...crates,{points:stand,color:'#578379',texEdge:'#e8c99d'}]);
}

const playhead={get time(){return this.value??0;},set time(time){this.value=time;render(time);}};
const master=gsap.timeline({paused:true}).to(playhead,{time:5,duration:5,ease:'none'});
window.__timelines ??= {};
window.__timelines['paper-demo']=master;
render(0);
const params=new URLSearchParams(location.search);
if(params.has('t')) master.seek(Number(params.get('t')),true);
else if(params.get('play')==='1') master.play();
