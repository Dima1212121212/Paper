// Geometry uses the same triangulation, gauge and rigid transforms as Studio.
export const epsilon = 1e-8;

const depth = panel => panel.miterSolid
  ? panel.points[0].clone().sub(panel.vertices[panel.points.length]).dot(panel.normal)
  : panel.points[0].distanceTo(panel.vertices[panel.points.length]);
const interval = (value, delta, range, tolerance = epsilon) => {
  if (Math.abs(delta) < 1e-14) return value >= -tolerance;
  const crossing = (-tolerance - value) / delta;
  if (delta > 0) range[0] = Math.max(range[0], crossing);
  else range[1] = Math.min(range[1], crossing);
  return range[0] <= range[1];
};

// Clip against each extruded triangle, then measure the union on the hinge line.
export function stockSegmentCoverage(panel, [a, b]) {
  const d = b.clone().sub(a);
  if (panel.miterSolid) {
    const range=[0,1];
    for(const {normal,offset} of panel.miterSolid.planes)
      if(!interval(offset-normal.dot(a),-normal.dot(d),range)) return 0;
    return Math.max(0,range[1]-range[0])*d.length();
  }
  const thickness = depth(panel);
  const h = a.clone().sub(panel.points[0]).dot(panel.normal);
  const dh = d.dot(panel.normal);
  const ranges = panel.triangles.flatMap(triangle => {
    const points = triangle.map(i => panel.points[i]);
    const range = [0, 1];
    if (!interval(-h, -dh, range) || !interval(h + thickness, dh, range)) return [];
    for (const [i, p] of points.entries()) {
      const side = points[(i+1)%3].clone().sub(p).normalize().cross(panel.normal);
      if (side.dot(points[(i+2)%3].clone().sub(p)) < 0) side.negate();
      if (!interval(side.dot(a.clone().sub(p)), side.dot(d), range)) return [];
    }
    return [range];
  }).sort((a, b) => a[0] - b[0]);
  let end = 0;
  let covered = 0;
  for (const [lo, hi] of ranges) {
    covered += Math.max(0, hi - Math.max(lo, end));
    end = Math.max(hi, end);
  }
  return covered * d.length();
}

// Offset both mating planes by their actual inward extrusion depths.
// The closest parallel line to the authored exterior crease preserves the span.
export function insideStockEdge(parent, child) {
  const [a, b] = child.edge;
  const n = parent.normal;
  const m = child.normal;
  const cosine = n.dot(m);
  const determinant = 1 - cosine*cosine;
  if (determinant < epsilon ||
      [parent, child].some(p => [a,b].some(q =>
        Math.abs(q.clone().sub(p.points[0]).dot(p.normal)) > epsilon))) return null;
  const parentDepth = depth(parent);
  const childDepth = depth(child);
  const shift = n.clone().multiplyScalar((cosine*childDepth-parentDepth)/determinant)
    .addScaledVector(m, (cosine*parentDepth-childDepth)/determinant);
  return [a,b].map(p => p.clone().add(shift).toArray());
}

export function worldStock(panel) {
  return panel.vertices.map(p => p.clone().applyMatrix4(panel.mesh.matrixWorld));
}

export function groundContact(vertices) {
  let lowest = vertices[0];
  for (const p of vertices) if (p.y < lowest.y) lowest = p;
  return {
    minimum_y: lowest.y,
    lowest_point: lowest.toArray(),
    contact_vertices: vertices.filter(p => Math.abs(p.y) <= epsilon).map(p => p.toArray()),
  };
}

const cross = (a,b,p) => (b.x-a.x)*(p.z-a.z) - (b.z-a.z)*(p.x-a.x);
const signedArea = polygon => polygon.reduce((sum,p,i) => {
  const q = polygon[(i+1)%polygon.length];
  return sum + p.x*q.z - p.z*q.x;
}, 0) / 2;

function clipTriangle(subject, triangle) {
  const sign = Math.sign(signedArea(triangle));
  if (!sign) return [];
  for (const [i,a] of triangle.entries()) {
    const b = triangle[(i+1)%3];
    subject = subject.flatMap((p,j) => {
      const q = subject[(j+1)%subject.length];
      const dp = sign*cross(a,b,p), dq = sign*cross(a,b,q);
      return [...(dp>=0 ? [p] : []), ...(dp*dq<0 ? [p.clone().lerp(q, dp/(dp-dq))] : [])];
    });
  }
  return subject;
}

export function projectedOverlap(a, b) {
  const A = worldStock(a), B = worldStock(b);
  const bounds = [[Infinity,-Infinity],[Infinity,-Infinity]];
  let area = 0;
  for (const t of a.triangles) for (const u of b.triangles) {
    const intersection = clipTriangle(t.map(i => A[i]), u.map(i => B[i]));
    const patchArea = Math.abs(signedArea(intersection));
    if (patchArea <= epsilon*epsilon) continue;
    area += patchArea;
    for (const {x,z} of intersection) {
      bounds[0][0] = Math.min(bounds[0][0], x);
      bounds[0][1] = Math.max(bounds[0][1], x);
      bounds[1][0] = Math.min(bounds[1][0], z);
      bounds[1][1] = Math.max(bounds[1][1], z);
    }
  }
  return {projected_face_overlap_area: area, projected_overlap_bounds_xz: area ? bounds : null};
}

export function sharedEdge(parent, child) {
  const [a, b] = child.points
    .map((p,i) => [p,child.points[(i+1)%child.points.length]])
    .find(([p,q]) => parent.points.some((r,i) =>
      q.distanceTo(r) <= epsilon && p.distanceTo(parent.points[(i+1)%parent.points.length]) <= epsilon)) ?? [];
  return a ? [a.toArray(), b.toArray()] : null;
}
