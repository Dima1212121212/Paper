// Geometry, artwork and lighting from spruce_fold/film.three.mjs (V6).
import * as THREE from './assets/three.module.js';
import { GLTFLoader } from './assets/GLTFLoader.js';
import { createFolded } from '/folded.mjs';
import { platform } from './scene-qa/placement.mjs';

export function createRenderer(canvas) {
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1600,900,false);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
return renderer;
}

function geometry(data){const positions=[],normals=[],uvs=[];for(let i=0;i<data.length;i+=24){let vs=[data.slice(i,i+8),data.slice(i+8,i+16),data.slice(i+16,i+24)];const a=new THREE.Vector3(...vs[0].slice(0,3)),b=new THREE.Vector3(...vs[1].slice(0,3)),c=new THREE.Vector3(...vs[2].slice(0,3));if(b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3(...vs[0].slice(3,6)))<0)[vs[1],vs[2]]=[vs[2],vs[1]];for(const v of vs){positions.push(...v.slice(0,3));normals.push(...v.slice(3,6));uvs.push(...v.slice(6,8))}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));return g;}

export const lightAimY=.35;

export function createWorld(renderer,terrainScale=2.45,wide=false) {
const scene=new THREE.Scene();scene.background=new THREE.Color('#e8e5de');
const camera=new THREE.OrthographicCamera(-2.24,2.24,1.26,-1.26,.1,30);
const lightCamera=wide?new THREE.PerspectiveCamera(50,1600/900,.04,40):null;
const sky=new THREE.HemisphereLight(0xe5f0ff,0xa59b78,1.45);scene.add(sky);
const sun=new THREE.DirectionalLight(0xfff1d8,2.2);sun.position.set(-3,6,3);sun.target.position.set(0,lightAimY,0);scene.add(sun,sun.target);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-2.3,right:2.3,top:2.3,bottom:-2.3,near:.5,far:14});sun.shadow.bias=-.00015;sun.shadow.normalBias=.0015;sun.shadow.radius=3;
const top=[],wall=[];const N=96;function ground(x,y,z,n){return [x,y,z,...n,0,0]}for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;const A=[Math.cos(a)*1.17*terrainScale,Math.sin(a)*1.37*terrainScale-.32],B=[Math.cos(b)*1.17*terrainScale,Math.sin(b)*1.37*terrainScale-.32];top.push(...ground(0,0,-.32,[0,1,0]),...ground(A[0],0,A[1],[0,1,0]),...ground(B[0],0,B[1],[0,1,0]));const n=[Math.cos(a),0,Math.sin(a)];const v1=ground(A[0],0,A[1],n),v2=ground(B[0],0,B[1],n),v3=ground(A[0],-.065,A[1],n),v4=ground(B[0],-.065,B[1],n);wall.push(...v1,...v2,...v3,...v3,...v2,...v4)}const terrain=geometry(top),terrainWall=geometry(wall);
const soil=new THREE.MeshStandardMaterial({color:0xaaaF7b,roughness:1});
const earth=new THREE.MeshStandardMaterial({color:0x9a8057,roughness:1});
function object(g,m,parent=scene){const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
const terrainTop=object(terrain,soil);object(terrainWall,earth);
  if(wide) {
    Object.assign(sun.shadow.camera,{left:-3.7,right:3.7,top:3.7,bottom:-3.7});
    sun.shadow.camera.updateProjectionMatrix();
  }
  function poseCamera(frame) {
    const elevation = frame.elevation*Math.PI/180;
    const azimuth = frame.azimuth*Math.PI/180;
    camera.position.set(7*Math.sin(azimuth)*Math.cos(elevation),
      frame.targetY+7*Math.sin(elevation),7*Math.cos(azimuth)*Math.cos(elevation));
    camera.position.x += frame.targetX;
    camera.position.z += frame.targetZ;
    camera.lookAt(frame.targetX,frame.targetY,frame.targetZ);
    camera.zoom = frame.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sun.position.set(...frame.light);
    sun.intensity = frame.brightness;
    if(lightCamera){
      lightCamera.position.copy(sun.position);
      if(Math.hypot(sun.position.x,sun.position.z)<1e-5)lightCamera.up.set(0,0,-1);
      else lightCamera.up.set(0,1,0);
      lightCamera.lookAt(sun.target.position);
      lightCamera.updateMatrixWorld();
      const far=Math.max(14,Math.ceil(sun.position.distanceTo(sun.target.position)+5));
      if(sun.shadow.camera.far!==far){sun.shadow.camera.far=far;sun.shadow.camera.updateProjectionMatrix();}
    }
  }
  const ray = new THREE.Raycaster();
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  function groundPoint(x,y) {
    ray.setFromCamera({x,y},camera);
    const p=ray.ray.intersectPlane(plane,new THREE.Vector3());
    return p && [p.x,p.z];
  }
  let marker;
  function select(p,visible) {
    if(!visible){if(marker)marker.visible=false;return;}
    if(!marker){
      marker=new THREE.Mesh(new THREE.RingGeometry(.09,.107,32),new THREE.MeshBasicMaterial({color:'#f9f1ba',side:THREE.DoubleSide,depthTest:false}));
      marker.rotation.x=-Math.PI/2;
      marker.renderOrder=80;
      scene.add(marker);
    }
    marker.visible=true;
    marker.position.set(p[0],.001,p[1]);
  }
  function dispose(){
    for(const mesh of [terrainTop, ...scene.children.filter(n=>n.isMesh&&n!==terrainTop)]){
      mesh.geometry.dispose();mesh.material.dispose();scene.remove(mesh);
    }
    sun.shadow.dispose();
  }
  return {scene,camera,sun,terrainTop,poseCamera,groundPoint,select,dispose,draw:(observer=false)=>renderer.render(scene,observer===true&&lightCamera?lightCamera:camera)};
}

export async function createAsset(renderer,asset,sharedWorld=null) {
  const url = '/api/asset?id='+encodeURIComponent(asset.id);
  const cross = asset.kind === 'cross';
  let solidModel, card, foldedSpec;
  if (asset.kind === 'folded') {
    const response = await fetch(url);
    if (!response.ok) throw Error('Could not load fold pattern.');
    foldedSpec = await response.json();
  } else if (asset.kind === 'solid') {
    solidModel = await loadSolid(url);
  } else {
    card = await loadCard(renderer,url,cross);
  }
  const stationary = new THREE.Group(), moving = new THREE.Group();
  const rows = card?.rows;
  const full = card ? [[-card.width/2,card.width/2]] : [];
  const world=sharedWorld ?? createWorld(renderer,foldedSpec?2.45:1);
  const {scene,camera,terrainTop,sun}=world;
const root=new THREE.Group();root.rotation.order='ZYX';scene.add(root);
  root.add(stationary,moving);
  if (solidModel) stationary.add(solidModel.group);
  else if (card) card.mount(stationary,moving);
  const folded = foldedSpec && createFolded(foldedSpec,stationary);

  const ray = new THREE.Raycaster();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const width = 1600, height = 900;

  function onTerrain(x,z) {
    ray.set(point.set(x,2,z), normal.set(0,-1,0));
    return ray.intersectObject(terrainTop).length > 0;
  }

  function lowest(group, ranges) {
    const low = new THREE.Vector3(0,Infinity,0);
    for (const [left,right,top,bottom] of rows) {
      for (const [from,to] of ranges) {
        const a = Math.max(left,from), b = Math.min(right,to);
        if (a > b) continue;
        for (const x of [a,b]) for (const y of [top,bottom]) for (const z of [-.009,.009]) {
          point.set(x,y,z).applyMatrix4(group.matrixWorld);
          if (point.y < low.y) low.copy(point);
        }
      }
    }
    return low;
  }


  let movingRanges = [];
  let halfThickness;
  let foot;

  function pose(frame) {
    root.position.set(frame.x,0,frame.z);
    root.rotation.x = folded ? 0 : -(1-frame.rise)*Math.PI/2;
    root.rotation.y = (frame.yaw ?? 0)*Math.PI/180;
    root.rotation.z = folded ? 0 : frame.sway;
    halfThickness = frame.thickness/2;
    if (folded) folded.pose(frame.rise, frame.thickness, frame.foldedCycle);
    else if (solidModel) solidModel.group.scale.z = frame.thickness/solidModel.depth;
    else {
      stationary.scale.z = frame.thickness/.018;
      moving.scale.z = stationary.scale.z;
    }

    const angle = frame.fold*Math.PI/2;
    moving.rotation.y = angle;
    const clearance = (frame.thickness+.002) / Math.max(.001,Math.sin(angle));
    moving.visible = cross && clearance < card.width*.30;
    movingRanges = moving.visible ? [[full[0][0],-clearance],[clearance,full[0][1]]] : [];
    if (moving.visible) card.cutSlot(clearance);
    root.updateMatrixWorld(true);
    foot = folded ? root.position.clone() : solidModel ? solidModel.lowest() : lowest(stationary,full);
    root.position.y = -foot.y;
    foot.y = 0;
    root.updateMatrixWorld(true);

    if (!sharedWorld) world.poseCamera(frame);
  }

  function boxes(group, ranges, id) {
    const axes = [[1,0,0],[0,1,0],[0,0,1]].map(axis =>
      new THREE.Vector3(...axis).transformDirection(group.matrixWorld).toArray());
    const top = rows[0][2];
    return ranges.map(([a,b],i) => ({
      id: id+'-'+i, axes,
      center: new THREE.Vector3((a+b)/2,top/2,0).applyMatrix4(group.matrixWorld).toArray(),
      half: [(b-a)/2,top/2,halfThickness],
    }));
  }

  function geometryFrame() {
    // The local support patch exists only where a ray hits the actual terrain mesh.
    const surfaces = [onTerrain(foot.x,foot.z)
      ? platform('terrain',[foot.x,0,foot.z],[.002,.002])
      : platform('terrain',[0,0,-.32],[.002,.002])];
    if (folded) {
      const boxes = folded.colliders();
      const issues = folded.check();
      for (const p of folded.panels) {
        if (p.vertices.some(v => {
          const q = v.clone().applyMatrix4(p.mesh.matrixWorld);
          return q.y < -.00001 || !onTerrain(q.x,q.z);
        })) issues.push({code:'panel_outside_terrain',objects:[asset.name,p.id]});
      }
      return {objects:[{id:asset.name,boxes,support:{contacts:[
        {id:'base',point:foot.toArray(),on:['terrain']}
      ]}}],surfaces,issues};
    }
    const stationaryId = solidModel ? 'solid asset' : 'stationary card';
    const objects = [{
      id:stationaryId, boxes:solidModel ? [solidModel.box(halfThickness)] : boxes(stationary,full,'stationary'),
      support:{contacts:[{id:'lower edge',point:foot.toArray(),on:['terrain']}]},
    }];
    const issues = [];
    if (moving.visible) {
      const probe = lowest(moving,movingRanges);
      if (probe.y < -.002) issues.push({code:'terrain_penetration',objects:['moving card','terrain']});
      const pivot = root.position.toArray();
      surfaces.push(platform('cross hinge',pivot,[.04,.04],'stationary card'));
      objects.push({
        id:'moving card', boxes:boxes(moving,movingRanges,'moving'),
        support:{contacts:[{id:'pivot',point:pivot,on:['cross hinge']}]},
      });
    }
    if (!onTerrain(root.position.x,root.position.z)) {
      issues.push({code:'hinge_off_terrain',objects:[asset.name,'terrain']});
    }
    return {objects,surfaces,issues};
  }

  function cameraSample(objects) {
    const vertices = objects.flatMap(({boxes}) => boxes.flatMap(({axes,half,center}) =>
      [-1,1].flatMap(a => [-1,1].flatMap(b => [-1,1].map(c => {
        point.fromArray(center);
        [a,b,c].forEach((sign,i) => point.addScaledVector(normal.fromArray(axes[i]), sign*half[i]));
        const depth = -normal.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
        point.project(camera);
        return [(point.x+1)*width/2,(1-point.y)*height/2,depth];
      })))));
    return {eye:camera.position.toArray(),subjects:{[asset.id]:vertices}};
  }

  function pick(x,y) {
    ray.setFromCamera({x,y},camera);
    const hit = ray.intersectObject(terrainTop)[0];
    return hit && [hit.point.x,hit.point.z];
  }

  function dispose() {
    const resources = new Set();
    (sharedWorld ? root : scene).traverse(node => {
      if (!node.isMesh) return;
      resources.add(node.geometry);
      for (const material of [...[node.material].flat(),node.customDepthMaterial].filter(Boolean)) {
        resources.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      }
    });
    resources.forEach(resource => resource.dispose());
    if (sharedWorld) scene.remove(root);
    else sun.shadow.dispose();
  }

  function hit(x,y) {
    ray.setFromCamera({x,y},camera);
    const hit=ray.intersectObject(root,true).find(v=>v.object.visible && v.object.parent?.visible);
    return hit?.distance ?? Infinity;
  }

  return {pose, geometryFrame, cameraSample, pick, hit, dispose,
    defaultThickness:solidModel ? Math.max(.001,solidModel.depth) : foldedSpec?.stock_thickness ?? .018,
    maxThickness:folded ? .025 : cross ? .12 : solidModel ? 2 : .3,
    draw: () => renderer.render(scene,camera)};
}

async function loadCard(renderer,url,cross) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const mask = document.createElement('canvas');
  const scale = 256/Math.max(img.width,img.height);
  mask.width = Math.max(1,Math.round(img.width*scale));
  mask.height = Math.max(1,Math.round(img.height*scale));
  if (cross) {
    mask.width = 256;
    mask.height = Math.round(256*img.height/img.width);
  }
  const {width:W,height:H} = mask;
  const ctx = mask.getContext('2d');
  ctx.drawImage(img,0,0,W,H);
  const pixels = ctx.getImageData(0,0,W,H).data;
  const solid = (x,y) => x>=0 && x<W && y>=0 && y<H && pixels[(y*W+x)*4+3]>=115;
  const spans = [];
  let left = W, right = 0, bottom = 0;
  for (let y=0;y<H;y++) {
    let a = W, b = 0;
    for (let x=0;x<W;x++) if (solid(x,y)) {
      a = Math.min(a,x);
      b = x+1;
    }
    if (a>=b) continue;
    spans.push([a,b,y]);
    left = Math.min(left,a);
    right = Math.max(right,b);
    bottom = y+1;
  }
  if (!spans.length) throw Error('This PNG has no visible artwork.');

  const unit = Math.min(1.7/(right-left),1.4/(bottom-spans[0][2]));
  const origin = cross ? W/2 : (left+right)/2;
  const scaleX = cross ? .96/W : unit;
  const scaleY = cross ? 1.4/H : unit;
  const xAt = x => (x-origin)*scaleX;
  const yAt = y => (bottom-y)*scaleY;
  const width = cross ? .96 : (right-left)*unit;
  const vertex = (x,y,z,normal) => [xAt(x),yAt(y),z,...normal,x/W,y/H];
  const rows = spans.map(([a,b,y]) => [xAt(a),xAt(b),yAt(y),yAt(y+1)]);

  const face = [], edges = [];
  for (const z of [-.009,.009]) {
    for (const [x,y] of [[0,0],[W,0],[0,H],[0,H],[W,0],[W,H]]) {
      face.push(...vertex(x,y,z,[0,0,Math.sign(z)]));
    }
  }
  function edge(x1,y1,x2,y2,normal) {
    const a=vertex(x1,y1,-.009,normal), b=vertex(x2,y2,-.009,normal);
    const c=vertex(x1,y1,.009,normal), d=vertex(x2,y2,.009,normal);
    edges.push(...a,...b,...c,...c,...b,...d);
  }
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) if (solid(x,y)) {
    if (!solid(x-1,y)) edge(x,y,x,y+1,[-1,0,0]);
    if (!solid(x+1,y)) edge(x+1,y+1,x+1,y,[1,0,0]);
    if (!solid(x,y-1)) edge(x+1,y,x,y,[0,1,0]);
    if (!solid(x,y+1)) edge(x,y+1,x+1,y+1,[0,-1,0]);
  }

  const faces = geometry(face), rim = geometry(edges);
  const texture = new THREE.Texture(img);
  texture.needsUpdate = true;
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const paper = new THREE.MeshStandardMaterial({map:texture,alphaTest:.45,roughness:1});
  paper.shadowSide = THREE.FrontSide;
  const edgeMaterial = new THREE.MeshStandardMaterial({
    color:cross ? 0x9a9b60 : 0xb9a382,roughness:1,side:THREE.DoubleSide,
  });
  const slot = cross ? document.createElement('canvas') : null;
  let alphaMap;

  function mesh(parent,g,m) {
    const node = new THREE.Mesh(g,m);
    node.castShadow = node.receiveShadow = true;
    parent.add(node);
    return node;
  }

  function mount(stationary,moving) {
    mesh(stationary,faces,paper);
    mesh(stationary,rim,edgeMaterial);
    if (!cross) return;
    slot.width = 1024;
    slot.height = 1;
    alphaMap = new THREE.CanvasTexture(slot);
    alphaMap.generateMipmaps = false;
    alphaMap.minFilter = THREE.LinearFilter;
    for (const [g,source] of [[faces,paper],[rim,edgeMaterial]]) {
      const material = source.clone();
      Object.assign(material,{alphaMap,alphaTest:.45});
      mesh(moving,g,material).customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking:THREE.RGBADepthPacking,map:material.map,alphaMap,alphaTest:.45,
      });
    }
  }

  function cutSlot(clearance) {
    const sc = slot.getContext('2d');
    sc.fillStyle = 'white';
    sc.fillRect(0,0,1024,1);
    sc.fillStyle = 'black';
    const edgeU = clearance/width;
    sc.fillRect(Math.floor((.5-edgeU)*1024),0,Math.ceil(edgeU*2048)+2,1);
    alphaMap.needsUpdate = true;
  }

  return {width,rows,mount,cutSlot};
}

async function loadSolid(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Could not read the GLB asset.');
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(resource => {
    if (/^(blob:|data:)/.test(resource)) return resource;
    throw Error('Use a self-contained GLB with embedded textures.');
  });
  const {scene} = await new GLTFLoader(manager).parseAsync(await response.arrayBuffer(),'');
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  const vertices = [];
  const point = new THREE.Vector3();
  scene.traverse(node => {
    if (!node.isMesh) return;
    if (node.isSkinnedMesh || node.isInstancedMesh || node.geometry.morphAttributes.position?.length) {
      throw Error('Use a static GLB mesh for the paper hinge.');
    }
    node.castShadow = node.receiveShadow = true;
    const positions = node.geometry.getAttribute('position');
    for (let i=0;i<positions.count;i++) {
      point.fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld);
      bounds.expandByPoint(point);
      vertices.push(...point.toArray());
    }
  });
  const size = bounds.getSize(new THREE.Vector3());
  if (!vertices.length || size.z<1e-6 || size.y<1e-6) {
    throw Error('This GLB needs visible height and depth. For a flat cutout, use PNG.');
  }
  const fit = Math.min(1.4/size.y,1.7/Math.max(size.x,size.z));
  const center = bounds.getCenter(new THREE.Vector3());
  const group = new THREE.Group(), normalized = new THREE.Group();
  normalized.scale.setScalar(fit);
  normalized.position.set(-center.x*fit,-bounds.min.y*fit,-center.z*fit);
  normalized.add(scene);
  group.add(normalized);
  const probes = new Float32Array(vertices);
  const low = new THREE.Vector3();
  return {
    group, depth:size.z*fit,
    lowest() {
      low.set(0,Infinity,0);
      for (let i=0;i<probes.length;i+=3) {
        point.fromArray(probes,i).applyMatrix4(normalized.matrixWorld);
        if (point.y<low.y) low.copy(point);
      }
      return low;
    },
    box(halfThickness) {
      const matrix = group.matrixWorld;
      return {
        id:'asset volume',
        center:new THREE.Vector3(0,size.y*fit/2,0).applyMatrix4(matrix).toArray(),
        axes:[[1,0,0],[0,1,0],[0,0,1]].map(axis =>
          new THREE.Vector3(...axis).transformDirection(matrix).toArray()),
        half:[Math.max(1e-6,size.x*fit/2),size.y*fit/2,halfThickness],
      };
    },
  };
}
