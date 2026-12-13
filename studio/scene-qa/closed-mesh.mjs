export function assertClosedMesh(id, faces) {
  const edges = new Map();
  for (const {points} of faces) {
    for (const [i, point] of points.entries()) {
      const a = JSON.stringify(point);
      const b = JSON.stringify(points[(i+1)%points.length]);
      if (a===b) throw new Error(id+': degenerate edge');
      const key = [a,b].sort().join('|');
      const edge = edges.get(key) ?? {uses:0, orientation:0};
      edge.uses++;
      edge.orientation += a<b ? 1 : -1;
      edges.set(key,edge);
    }
  }
  if (!edges.size || [...edges.values()].some(e=>e.uses!==2||e.orientation!==0)) {
    throw new Error(id+': incomplete or inconsistently wound shell');
  }
}
