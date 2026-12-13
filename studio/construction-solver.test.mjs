import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {solveConstruction} from './construction-solver.mjs';

const root = new URL('../',import.meta.url);
const load = path => JSON.parse(readFileSync(new URL(path,root),'utf8'));
const handoff = load('studio/handoffs/CONSTRUCTION_SOLVER.json');
const fixture = id => handoff.cases.find(c => c.asset_id===id);
const runCase = id => {
  const {input,constraints} = fixture(id);
  return solveConstruction(load(input),constraints);
};

test('hayrick retains both terminal toe conflicts and all approved geometry', () => {
  const report = runCase('hayrick');
  assert.equal(report.status,fixture('hayrick').expected_status);
  assert.equal(report.selected,null);
  assert.equal(report.baseline.trajectory.samples,6302);
  const toes = report.baseline.issues.filter(i => i.code==='assembled_ground_penetration');
  assert.deepEqual(toes.map(i => i.objects[0]).sort(),['shade1','sun1']);
  const depth = Object.fromEntries(toes.map(i => [i.objects[0],i.required_vertical_relief]));
  assert.ok(Math.abs(depth.sun1-.003475706678) < 1e-10);
  assert.ok(Math.abs(depth.shade1-.005550793056) < 1e-10);
  assert.ok(report.attempts.every(a => a.status==='ruled_out'));
});

test('well reports the exact flat crossing, tests bounded repairs and remains blocked', () => {
  const report = runCase('covered_well');
  assert.equal(report.status,fixture('covered_well').expected_status);
  assert.equal(report.baseline.trajectory.samples,3602);
  const flat = report.baseline.flat_net.intersections;
  assert.deepEqual(flat.map(i => i.objects.join('/')).sort(),
    ['endR/post','ground/endL','ground/endR','ground/post']);
  const clash = flat.find(i => i.objects.join('/')==='endR/post');
  assert.deepEqual(clash.projected_overlap_bounds_xz[0],[.39,.52]);
  const overlapLength = .52-.39;
  const tipWidth = .20-(.20-.09)*overlapLength/.83;
  assert.ok(Math.abs(clash.projected_face_overlap_area-overlapLength*(.20+tipWidth)/2)<1e-10);
  assert.equal(report.search.evaluated,6);
  assert.ok(report.attempts.every(a => a.validation.status==='failed'));
  assert.ok(report.baseline.issues.some(i => i.code==='panel_collision' &&
    i.objects.at(-1)==='curbfront' && i.first>0 && i.directions.length===2));
  assert.deepEqual(runCase('covered_well'),report);
});

test('solver reproduces the oven crease and runs the full reversible sweep', () => {
  const report = runCase('bake_oven');
  const original = load(fixture('bake_oven').input);
  const known = load('studio/handoffs/medieval_settlement_v1_batch_03/bake_oven.inside-stock-crease.plain.json');
  assert.equal(report.status,'passed_sampled');
  assert.equal(report.selected.rule,'inside-stock-mating-planes');
  assert.equal(report.attempts[0].validation.trajectory.samples,7202);
  assert.equal(report.attempts[0].validation.trajectory.coverage,'both_directions');
  assert.equal(report.attempts[0].validation.issues.length,0);
  const solved = structuredClone(report.selected.descriptor);
  const edge = solved.panels.at(-1).edge;
  edge.forEach((p,i) => p.forEach((v,j) => assert.ok(Math.abs(v-known.panels.at(-1).edge[i][j])<1e-12)));
  solved.panels.at(-1).edge = original.panels.at(-1).edge;
  assert.deepEqual(solved,original);
});

const layout = {
  name:'Shared-edge test',
  open:true, fixed_stock:true, stock_thickness:.02, colors:['#ddd'],
  panels:[
    {id:'base',vertices:[[0,.02,1],[.8,.02,1],[.8,.02,2],[1,.02,2],[1,.02,1],[1,.02,0],[0,.02,0]]},
    {id:'wall',parent:'base',edge:[[0,.02,0],[0,.02,1]],beat:[0,.5],
      vertices:[[0,1.02,0],[0,1.02,1],[0,.02,1],[0,.02,0]]},
    {id:'leaf',parent:'base',edge:[[0,.02,1],[1,.02,1]],beat:[.5,1],
      vertices:[[0,.02,1],[0,1.02,1],[1,1.02,1],[1,.02,1]]},
  ],
};

test('an authorized shared edge yields an alternate packed layout with fixed panels and beats', () => {
  const report = solveConstruction(layout,{layout_parents:{leaf:['wall']}});
  assert.equal(report.status,'passed_sampled',JSON.stringify(report.attempts.map(a=>[a.changes,a.validation?.issues])));
  assert.equal(report.selected.rule,'shared-edge-planar-net');
  const selected = report.selected.descriptor;
  assert.equal(selected.panels.at(-1).parent,'wall');
  selected.panels.forEach((p,i) => {
    assert.deepEqual(p.vertices,layout.panels[i].vertices);
    assert.deepEqual(p.beat,layout.panels[i].beat);
  });
  assert.equal(solveConstruction(layout).status,'no_supported_solution');
});

test('the gate rejects floating stock, missing seats, and unsupported gauge', () => {
  const base = {name:'Ground test',fixed_stock:true, stock_thickness:.02,open:true,panels:[layout.panels[0]]};
  const floating = structuredClone(base);
  floating.panels[0].vertices.forEach(p => {p[1]=.1;});
  const blocked = solveConstruction(floating,{}, {repair:false});
  assert.ok(blocked.baseline.issues.some(i => i.code==='unsupported'));
  const outside = solveConstruction(base,{terrain_half_extents:[.5,.5]}, {repair:false});
  assert.ok(outside.baseline.issues.some(i => i.code==='outside_support_footprint'));
  const missing = solveConstruction(layout,{seats:[{
    panels:['wall','leaf'],edge:[[0,0,.5],[0,1,.5]],
  }]},{repair:false});
  assert.ok(missing.baseline.issues.some(i => i.code==='missing_assembled_seat'));
  const nonplanar = structuredClone(layout);
  nonplanar.panels[1].closedAngle = Math.PI/4;
  assert.ok(solveConstruction(nonplanar,{}, {repair:false}).baseline.issues
    .some(i => i.code==='nonplanar_packed_panel' && i.objects.includes('wall')));
  assert.throws(() => solveConstruction({...base,stock_thickness:.01}), /fixed-gauge/);
});

test('CLI gate exits 2 on invalid construction and succeeds on the completed oven', () => {
  const cwd = fileURLToPath(root);
  const args = ['studio/construction-solver.mjs','gate'];
  const blocked = spawnSync(process.execPath,[...args,fixture('covered_well').input],{cwd,encoding:'utf8'});
  assert.equal(blocked.status,2,blocked.stderr);
  assert.equal(JSON.parse(blocked.stdout).status,'blocked');
  const approved = execFileSync(process.execPath,[...args,'assets/folded_stock/bake_oven.fold.json'],{cwd,encoding:'utf8'});
  assert.equal(JSON.parse(approved).status,'passed_sampled');
});
