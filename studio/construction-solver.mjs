import {readFileSync, writeFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {epsilon, groundContact, insideStockEdge, projectedOverlap, sharedEdge,
  stockSegmentCoverage, worldStock} from './construction-geometry.mjs';
import {checkSupport} from './scene-qa/support.mjs';

// Resolve the same browser routes as the existing engineering probes.
registerHooks({resolve(id, context, next) {
  if (id.startsWith('/assets/') || id.startsWith('/scene-qa/')) {
    return next(new URL('.'+id, import.meta.url).href, context);
  }
  return next(id, context);
}});
const T = await import('./assets/three.module.js');
const {createFolded} = await import('../assets/folded_stock/folded.mjs');
const load = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const catalog = load(new URL('./handoffs/MECHANISMS.json', import.meta.url));
const mechanism = catalog.mechanisms.find(m => m.id === 'folded-panel-tree-v1');
const policy = mechanism.construction_solver;
const point = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const pair = p => Array.isArray(p) && p.length === 2;
const edge = e => pair(e) && e.every(point) && new T.Vector3(...e[0]).distanceTo(new T.Vector3(...e[1])) > epsilon;

function assertInput(spec, constraints) {
  if (spec.fixed_stock !== true || spec.stock_thickness !== policy.stock_thickness || spec.rotation ||
      typeof spec.open !== 'boolean' || !Array.isArray(spec.panels) || !spec.panels.length || spec.panels.length > 32) {
    throw Error('V1 requires 1–32 explicit fixed-gauge panels, boolean open, and no indexed rotation');
  }
  const parents = new Set();
  for (const [i,p] of spec.panels.entries()) {
    if (!p.id || typeof p.id !== 'string' || parents.has(p.id) || !Array.isArray(p.vertices) ||
        p.vertices.length < 3 || p.vertices.length > 64 || !p.vertices.every(point) ||
        p.laminate != null || (p.depth != null && p.depth !== spec.stock_thickness)) {
      throw Error('Invalid panel or unsupported variable-depth/laminate stock: '+p.id);
    }
    if (i ? !parents.has(p.parent) || !edge(p.edge) || !pair(p.beat) ||
        !p.beat.every(Number.isFinite) || !(0 <= p.beat[0] && p.beat[0] < p.beat[1] && p.beat[1] <= 1) ||
        (p.closedAngle != null && (!Number.isFinite(p.closedAngle) || Math.abs(p.closedAngle) > 2*Math.PI))
      : p.parent != null || p.edge != null) {
      throw Error('Expected one fixed root followed by a parent-first tree with explicit edges and beats: '+p.id);
    }
    parents.add(p.id);
  }
  const {terrain_half_extents, seats = [], layout_parents = {}, locked_joints = []} = constraints;
  if (Object.keys(constraints).some(key => !['terrain_half_extents','seats','layout_parents','locked_joints'].includes(key)) ||
      (terrain_half_extents != null && (!pair(terrain_half_extents) ||
        !terrain_half_extents.every(x => Number.isFinite(x) && x > 0))) ||
      !Array.isArray(seats) || seats.some(seat => !pair(seat.panels) || seat.panels[0] === seat.panels[1] ||
        !seat.panels.every(id => parents.has(id)) || !edge(seat.edge)) ||
      !Array.isArray(locked_joints) || !locked_joints.every(id => parents.has(id)) ||
      !layout_parents || Array.isArray(layout_parents) || typeof layout_parents !== 'object' ||
      Object.entries(layout_parents).some(([id, ids]) => !parents.has(id) || !Array.isArray(ids) ||
        !ids.every(parent => parent !== id && parents.has(parent)))) {
    throw Error('Invalid construction constraints');
  }
}

function assertOutline(panel) {
  const {points, normal, faceU, v, triangles, id} = panel;
  if (!normal.lengthSq() || !triangles.length ||
      points.some(p => Math.abs(p.clone().sub(points[0]).dot(normal)) > epsilon)) {
    throw Error('Expected a non-degenerate planar outline: '+id);
  }
  const uv = points.map(p => new T.Vector2(p.dot(faceU),p.dot(v)));
  const side = (a,b,c) => b.clone().sub(a).cross(c.clone().sub(a)) / a.distanceTo(b);
  const between = (a,b,c) => ['x','y'].every(k =>
    c[k] >= Math.min(a[k],b[k])-epsilon && c[k] <= Math.max(a[k],b[k])+epsilon);
  for (const [i,a] of uv.entries()) {
    const b = uv[(i+1)%uv.length];
    if (a.distanceTo(b) <= epsilon) throw Error('Zero-length panel edge: '+id);
    for (let j=i+2; j<uv.length; j++) {
      if (i===0 && j===uv.length-1) continue;
      const c = uv[j], d = uv[(j+1)%uv.length];
      const [s,t,u,w] = [side(a,b,c),side(a,b,d),side(c,d,a),side(c,d,b)];
      const crosses = (s>epsilon && t<-epsilon || t>epsilon && s<-epsilon) &&
        (u>epsilon && w<-epsilon || w>epsilon && u<-epsilon);
      if (crosses || Math.abs(s)<=epsilon && between(a,b,c) || Math.abs(t)<=epsilon && between(a,b,d) ||
          Math.abs(u)<=epsilon && between(c,d,a) || Math.abs(w)<=epsilon && between(c,d,b)) {
        throw Error('Self-intersecting panel outline: '+id);
      }
    }
  }
}

function buildModel(spec) {
  const scene = new T.Group();
  // The canvas route matches the historical Node probes. The solver supplies plain color only.
  const previous = globalThis.document;
  const brush = new Proxy({}, {get: () => () => {}});
  globalThis.document = {createElement: () => ({getContext: () => brush})};
  let model;
  try {
    const panels = spec.panels.map(({artwork, motif, ...panel}) => panel);
    model = createFolded({...spec, print: undefined, colors: ['#d9d0be'], panels}, scene);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  model.panels.forEach(assertOutline);
  return {model, scene, byId: new Map(model.panels.map(p => [p.id,p]))};
}

function measureJoint(panels, edge) {
  const length = edge[0].distanceTo(edge[1]);
  return {axis: edge.map(p => p.toArray()), length, stock_coverage: panels.map(p => ({
    panel: p.id, length: stockSegmentCoverage(p, edge),
  }))};
}

function validate(spec, constraints, endpointReject = false) {
  const {model, scene, byId} = buildModel(spec);
  const root = model.panels[0];
  model.pose(1, spec.stock_thickness);
  const joints = model.panels.filter(p => p.parent).map(p => ({
    panels:[p.parent,p.id], ...measureJoint([byId.get(p.parent),p],p.edge),
  }));
  const seats = (constraints.seats ?? []).map(({panels, edge}) => ({
    panels, ...measureJoint(panels.map(id => byId.get(id)),edge.map(p => new T.Vector3(...p))),
  }));
  const lacksCoverage = joint => joint.stock_coverage.some(p => joint.length-p.length > epsilon);
  const issues = new Map();
  function record(issue,p,direction) {
    const key = JSON.stringify([issue.code, issue.objects]);
    const entry = issues.get(key) ?? {...issue, first:p, last:p, observations:0, directions:[]};
    entry.first = Math.min(entry.first,p);
    entry.last = Math.max(entry.last,p);
    if (issue.minimum_y < entry.minimum_y) {
      entry.minimum_y = issue.minimum_y;
      entry.lowest_point = issue.lowest_point;
      entry.minimum_at = p;
    }
    if (!entry.directions.includes(direction)) entry.directions.push(direction);
    entry.observations++;
    issues.set(key,entry);
  }
  const breaks = [...new Set([0,1,...spec.panels.flatMap(p => p.beat ?? [])])].sort((a,b) => a-b);
  const N = policy.intervals_per_phase;
  const grid = breaks.slice(1).flatMap((b,i) => Array.from({length:N},(_,j) =>
    breaks[i]+(b-breaks[i])*j/N)).concat(1);
  const half = constraints.terrain_half_extents;
  const sweptBounds = new T.Box3();
  let samples = 0;
  function inspect(p,direction) {
    samples++;
    model.pose(p,spec.stock_thickness);
    scene.updateMatrixWorld(true);
    for (const issue of model.check()) record(issue,p,direction);
    const contact = {};
    for (const panel of model.panels) {
      const vertices = worldStock(panel);
      const {minimum_y, lowest_point, contact_vertices} = groundContact(vertices);
      contact[panel.id] = {minimum_y, lowest_point, contact_vertices};
      vertices.forEach(q => sweptBounds.expandByPoint(q));
      if (minimum_y < -epsilon) record({
        code:'ground_penetration',objects:[panel.id],minimum_y,lowest_point,minimum_at:p,
      },p,direction);
      if (half) {
        const out = vertices.find(q => Math.abs(q.x)>half[0]+epsilon || Math.abs(q.z)>half[1]+epsilon);
        if (out) record({code:'outside_support_footprint',objects:[panel.id], point:out.toArray()},p,direction);
      }
    }
    return contact;
  }
  const packed = inspect(0,'assembly');
  const planarIssues = [];
  const packedPanels = model.panels.map(panel => {
    const normal = panel.normal.clone().transformDirection(panel.mesh.matrixWorld);
    if (Math.hypot(normal.x,normal.z)>epsilon) planarIssues.push({
      code:'nonplanar_packed_panel',objects:[panel.id],progress:0,normal:normal.toArray(),
    });
    const bounds = new T.Box3().setFromPoints(worldStock(panel));
    return {panel:panel.id,bounds:[bounds.min.toArray(),bounds.max.toArray()]};
  });
  const projected = [];
  for (const [i,a] of model.panels.entries()) for (const b of model.panels.slice(i+1)) {
    const measurement = projectedOverlap(a,b);
    if (measurement.projected_face_overlap_area>epsilon*epsilon) {
      projected.push({objects:[a.id,b.id],...measurement});
    }
  }
  // Use the stock collision validator's existing seam policy at the packed endpoint.
  const intersections = [...issues.values()].filter(i => i.code==='panel_collision').map(i => {
    const panels = i.objects.slice(1);
    return {code:'flat_net_intersection', objects:panels, progress:0,
      ...projectedOverlap(...panels.map(id => byId.get(id)))};
  });
  const assembled = inspect(1,'assembly');
  const terminal = Object.entries(assembled).filter(([,info]) => info.minimum_y < -epsilon)
    .map(([id,info]) => ({code:'assembled_ground_penetration', objects:[id], progress:1,
      minimum_y:info.minimum_y, lowest_point:info.lowest_point, required_vertical_relief:-info.minimum_y}));
  const contacts = assembled[root.id].contact_vertices.map((p,i) => ({id:String(i),point:p,on:['terrain'],gap:0,sink:0}));
  const support = contacts.length ? checkSupport([{id:root.id,support:{contacts}}], [{
    id:'terrain', center:[0,0,0], u:[1,0,0], v:[0,0,-1],
    half:half ?? [Number.MAX_VALUE,Number.MAX_VALUE],
  }], epsilon) : [{code:'unsupported',objects:[root.id], requiredContacts:1, geometricallyMatched:0}];
  const staticIssues = [
    ...joints.filter(lacksCoverage).map(j => ({code:'joint_outside_stock',objects:j.panels,...j})),
    ...seats.filter(lacksCoverage).map(j => ({code:'missing_assembled_seat',objects:j.panels,...j})),
    ...support,
    ...terminal,
    ...planarIssues,
    ...intersections,
  ];
  const fullSweep = !endpointReject || !(issues.size || staticIssues.length);
  if (fullSweep) {
    issues.clear();
    samples = 0;
    for (const p of grid) inspect(p,'assembly');
    for (const p of grid.slice().reverse()) inspect(p,'disassembly');
  }
  return {
    status: issues.size || staticIssues.length ? 'failed' : 'passed_sampled',
    trajectory: {coverage:fullSweep ? 'both_directions' : 'endpoints_only', samples, breaks,
      intervals_per_phase:N, swept_bounds:[sweptBounds.min.toArray(),sweptBounds.max.toArray()]},
    joints, seats, support:{root:root.id, terrain_half_extents:half ?? null, packed, assembled},
    flat_net:{panels:packedPanels,intersections,projected_overlaps:projected},
    issues:[...staticIssues,...issues.values()],
  };
}

function alternatives(report) {
  const ideas = [];
  if (report.issues.some(i => i.code==='assembled_ground_penetration')) ideas.push({
    id:'revise_assembled_toe_and_base', status:'requires_design_approval',
    description:'Prototype shaped toe relief or a receiving base with a revised seated toe profile. Retain the flared faces, full nominal gauge, roof and end seams, and contact at ground. Verify both toe solids against the actual support surface.',
  });
  if (report.flat_net.intersections.length) ideas.push({
    id:'revise_base_cut_and_packing', status:'requires_design_approval',
    description:'Design a connected relieved base and non-overlapping curb/post packing together. Retain assembled corners, sweep bearing, rigid panel shapes and dip behavior. Validate the entire rise and strike.',
  });
  if (report.issues.length && !ideas.length) ideas.push({
    id:'review_conflicting_joints_or_support',status:'requires_engineering_review',
    description:'Review the reported contact and sweep with the mechanism catalog. Author any new support or connected joint explicitly, then revalidate at full gauge.',
  });
  return ideas;
}

function generate(spec, constraints, report) {
  const attempts = [];
  const candidates = [];
  const {model, scene, byId} = buildModel(spec);
  model.pose(1,spec.stock_thickness);
  scene.updateMatrixWorld(true);
  const locked = new Set(constraints.locked_joints);
  const affected = new Set();
  for (const issue of report.issues) {
    if (!policy.rules.some(rule => rule.triggers.includes(issue.code))) continue;
    const ids = issue.code==='panel_collision' ? issue.objects.slice(1) : issue.objects;
    for (const id of ids) {
      for (let p = byId.get(id); p?.parent; p = byId.get(p.parent)) affected.add(p.id);
    }
  }
  const flat = new Set(report.flat_net.intersections.flatMap(i => i.objects));
  const insetEdits = [];
  const offer = (rule, changes) => candidates.push({rule, changes});
  for (const rule of policy.rules) {
    if (!report.issues.some(i => rule.triggers.includes(i.code))) continue;
    for (const [index,panel] of model.panels.entries()) {
      if (!panel.parent || !affected.has(panel.id) || locked.has(panel.id)) continue;
      if (rule.id==='inside-stock-mating-planes') {
        const edge = insideStockEdge(byId.get(panel.parent),panel);
        if (edge) {
          const change = {panel:panel.id, edge};
          offer(rule.id,[change]);
          insetEdits.push(change);
        } else {
          attempts.push({rule:rule.id, panel:panel.id, status:'inapplicable',
            reason:'Crease is not on two nonparallel exterior mating planes'});
        }
      }
      if (rule.id==='shared-edge-planar-net' && flat.has(panel.id)) {
        for (const id of new Set(constraints.layout_parents?.[panel.id] ?? [])) {
          const parentIndex = spec.panels.findIndex(p => p.id===id);
          const parent = byId.get(id);
          const ancestors = [];
          for (let p = parent; p?.parent; p = byId.get(p.parent)) ancestors.push(p);
          const edge = sharedEdge(parent,panel);
          if (id===panel.parent || parentIndex>=index || !edge || spec.panels[index].closedAngle != null ||
              model.panels.some(p => p.parent===panel.id) ||
              ancestors.some(p => p.beat[1]>panel.beat[0])) {
            attempts.push({rule:rule.id,panel:panel.id,parent:id,status:'inapplicable',
              reason:'Requires a new earlier shared-edge parent, a moving leaf with derived angle, and completed ancestor beats'});
            continue;
          }
          offer(rule.id,[{panel:panel.id,parent:id,edge}]);
        }
      }
    }
  }
  if (insetEdits.length>1) offer('inside-stock-mating-planes',insetEdits);
  // Prefer one changed joint, then preserve the authored tree, then use catalog/panel order.
  candidates.sort((a,b) => a.changes.length-b.changes.length ||
    Number(a.changes.some(c => c.parent))-Number(b.changes.some(c => c.parent)));
  return {attempts, candidates};
}

export function solveConstruction(spec, constraints = {}, {repair = true} = {}) {
  assertInput(spec,constraints);
  const baseline = validate(spec,constraints);
  const report = {schema_version:'1.0', asset_id:spec.asset_id ?? spec.name, mechanism:mechanism.id,
    status:baseline.status, baseline, selected:null, attempts:[], alternatives:[]};
  if (baseline.status==='passed_sampled') {
    report.selected = {rule:'as_authored', descriptor:spec};
    return report;
  }
  report.status = repair ? 'no_supported_solution' : 'blocked';
  report.alternatives = alternatives(baseline);
  if (!repair) return report;
  if (baseline.issues.some(i => i.code==='assembled_ground_penetration')) {
    report.attempts = policy.rules.map(({id}) => ({
      rule:id,status:'ruled_out',reason:'At p=1 every allowed repair leaves assembled solids unchanged',
    }));
    return report;
  }
  const {attempts,candidates} = generate(spec,constraints,baseline);
  report.attempts = attempts;
  report.search = {generated:candidates.length, limit:policy.max_candidates, evaluated:0};
  for (const {rule,changes} of candidates.slice(0,policy.max_candidates)) {
    const descriptor = structuredClone(spec);
    for (const {panel,...edit} of changes) Object.assign(descriptor.panels.find(p => p.id===panel),edit);
    const validation = validate(descriptor,constraints,true);
    report.search.evaluated++;
    report.attempts.push({rule,changes,validation});
    if (validation.status==='passed_sampled') {
      report.status = 'passed_sampled';
      report.selected = {rule,changes,descriptor};
      report.alternatives = [];
      break;
    }
  }
  return report;
}

function main() {
  const [command,input,...flags] = process.argv.slice(2);
  if (!['case','solve','gate'].includes(command) || !input || flags.length%2) {
    throw Error('Usage: node studio/construction-solver.mjs case <id> | solve <descriptor> | gate <descriptor> [--constraints file] [--report new-file]');
  }
  const options = {};
  for (let i=0; i<flags.length; i+=2) {
    if (!['--constraints','--report'].includes(flags[i]) || Object.hasOwn(options,flags[i])) {
      throw Error('Unknown or repeated argument: '+flags[i]);
    }
    options[flags[i]] = flags[i+1];
  }
  const handoff = load(new URL('./handoffs/CONSTRUCTION_SOLVER.json',import.meta.url));
  const fixture = command==='case' ? handoff.cases.find(c => c.asset_id===input) : null;
  if (command==='case' && !fixture) throw Error('Unknown engineering case: '+input);
  if (fixture && options['--constraints']) throw Error('Use solve with an explicit input to change case constraints');
  const spec = load(fixture ? new URL('../'+fixture.input,import.meta.url) : input);
  const constraints = options['--constraints'] ? load(options['--constraints']) : fixture?.constraints;
  const report = solveConstruction(spec,constraints,{repair:command!=='gate'});
  const json = JSON.stringify(report,null,2)+'\n';
  if (options['--report']) writeFileSync(options['--report'],json,{flag:'wx'});
  else process.stdout.write(json);
  if (report.status!=='passed_sampled') process.exitCode = 2;
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); }
  catch (error) {
    process.stderr.write(JSON.stringify({status:'input_error',message:error.message})+'\n');
    process.exitCode = 1;
  }
}
