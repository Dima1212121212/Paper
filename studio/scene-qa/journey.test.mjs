import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGate,groundedBox,groundCoverage} from './journey.mjs';
import {platform} from './placement.mjs';
const surfaces=[platform('deck',[0,0,0],[6,4])];
const box=(id,x,y=0)=>groundedBox(id,[x,y,0],[x+.6,y+.8,.4],'deck');
test('real SAT checks simultaneous members including mid-motion; support and scale independent',()=>{
  const g=createJourneyGate({fps:24,frames:3});
  for(let i=0;i<3;i++)g.frame({index:i,surfaces,objects:[box('a',-.2),box('b',i-1),box('c',1.8,i===2?.05:0)],
    ratios:[{id:'seated height/hull length',value:i===1?.7:.22,min:.14,max:.35}]});
  const r=g.finish();
  assert.deepEqual(r.counts,{collision:1,scale:1,unsupported:1});
  assert.equal(r.examples.find(e=>e.code==='collision').index,1);
  assert.equal(r.stats.objectSamples,9);
});
test('all four feet, not only center, must reach a finite platform',()=>{
  const g=createJourneyGate({fps:24,frames:1});
  g.frame({index:0,surfaces,objects:[box('h',2.6)]});
  assert.equal(g.finish().counts.unsupported,1);
});
function track(samples,fn=()=>({}),options={}){
  const g=createJourneyGate({fps:24,frames:samples.length,...options});
  samples.forEach((value,i)=>g.frame({index:i,tracks:[{id:'shop',open:value,visible:value>0,edge:.8,...fn(i)}]}));
  return g.finish();
}
test('0.25 sec at 24fps in both directions, including visible periphery',()=>{
  const t=Array.from({length:13},(_,i)=>1-Math.abs(6-i)/6);
  const r=track(t,undefined,{requireBoth:true});
  assert.equal(r.ok,true);
  assert.equal(r.stats.visibleAssembly,1);
  assert.equal(r.stats.peripheralDisassembly,1);
});
test('cycles are not inferred from clocks; bad transitions rejected',()=>{
  assert.ok(track([0,1]).counts.fold_duration);
  assert.ok(track([0,.2,.1,0]).counts.fold_reversed);
  assert.ok(track([1,1],i=>({visible:!i})).counts.visibility_pop);
  assert.ok(track([1,1],i=>({edge:i+.2})).counts.exit_without_fold);
  assert.ok(track([1,.8]).counts.unfinished_fold);
  assert.ok(track([1,1],undefined,{requireBoth:true}).counts.missing_visible_cycle);
});
test('perspective width and far terrain plane tested; empty sky allowed',()=>{
  const camera={isPerspectiveCamera:true,near:.1,far:100,
    projectionMatrix:{elements:[1,0,0,0,0,1,0,0,0,0,-1,-1,0,0,-.2,0]},
    matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,1,0,1]}};
  assert.ok(groundCoverage(camera,[-10,-10,10,10],10).ok);
  const bad=groundCoverage(camera,[-10,-10,9,10],10);
  assert.equal(bad.margin,-1);
  const g=createJourneyGate({fps:24,frames:1});
  g.frame({index:0,coverage:bad});
  assert.equal(g.finish().counts.environment_edge,1);
});
test('fail closed on incomplete sequence or missing adapters',()=>{
  const g=createJourneyGate({fps:24,frames:3,required:['geometry','coverage','tracks','ratios']});
  assert.throws(()=>g.frame({index:1}));
  g.frame({index:0});
  assert.equal(g.finish().counts.incomplete_sequence,1);
  assert.equal(g.finish().counts.missing_domain,4);
  assert.throws(()=>g.frame({index:1}));
});

import {projectedExtent} from './journey.mjs';
test('edge follows actual projected envelope; reject behind-camera boxes, clip near plane',()=>{
  const camera={near:.1,far:100,
    projectionMatrix:{elements:[1,0,0,0,0,1,0,0,0,0,-1,-1,0,0,-.2,0]},
    matrixWorldInverse:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}};
  const rect=(x,z,z1)=>projectedExtent(camera,{min:{x,y:0,z},max:{x:x+2,y:1,z:z1}});
  assert.equal(rect(.8,-1,-.5).edge,.8);
  assert.equal(rect(1.1,-1,-.5).visible,false);
  assert.equal(rect(.5,1,2).visible,false);
  assert.ok(Math.abs(rect(.5,-1,1).rect[2]-25)<1e-7);
});

