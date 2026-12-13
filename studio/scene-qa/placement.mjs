import { validateSceneFrame } from './index.mjs';

export const axes = [[1,0,0],[0,1,0],[0,0,1]];

export function solid(id, [x,y,z], [width,height,depth]) {
  const half = [width/2,height/2,depth/2];
  return { id, axes, half, center: [x,y+half[1],z] };
}

export function platform(id, [x,y,z], [width,depth], owner) {
  return {id,owner,center:[x,y,z],u:[1,0,0],v:[0,0,-1],half:[width/2,depth/2]};
}

// A finite ordered set of positions bounds how far the solver may move an object.
export function assembleOnPlatforms({requests, surfaces, joints = [], fixed = []}) {
  const objects = [...fixed];
  const omitted = [];
  for (const request of [...requests].sort((a,b) => b.priority-a.priority)) {
    const patch = surfaces.find(surface => surface.id === request.on);
    if (!patch) throw new Error('Unknown support for '+request.id);
    const object = request.positions.map(([x,z]) => {
      const [width,height,depth] = request.size;
      const origin = [x,patch.center[1],z];
      const contacts = [-1,1].flatMap(a => [-1,1].map(b => ({
        id: a+':'+b, point: [x+a*width/2,origin[1],z+b*depth/2], on:[patch.id]
      })));
      return {id:request.id, origin, boxes:[solid(request.id,origin,[width,height,depth])],
        support:{contacts,minContacts:4}};
    }).find(candidate => !validateSceneFrame({objects:[...objects,candidate],surfaces,joints}).some(issue => issue.objects.includes(candidate.id)));
    if (object) objects.push(object);
    else if (request.essential) throw new Error('Composition revision needed for '+request.id);
    else omitted.push(request.id);
  }
  return {objects,surfaces,joints,omitted};
}

