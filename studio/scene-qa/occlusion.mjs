const area = ([ax, ay], [bx, by], [cx, cy]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const screenEpsilon = 1e-7;

function projectFace(face, project, depthValue) {
  const points = face.points.map(project);
  if (points.length < 3 || points.some(point => point.length !== 3 ||
      !point.every(Number.isFinite) || point[2] <= 0)) {
    throw new Error(`Face ${face.id} requires finite projected vertices in front of the camera`);
  }
  const [a, b] = points;
  const c = points.slice(2).find(point => Math.abs(area(a, b, point)) > screenEpsilon);
  if (!c) return null; // Edge-on paper.
  const winding = Math.sign(area(a, b, c));
  if (points.some((point, i) => winding * area(point, points[(i + 1) % points.length],
      points[(i + 2) % points.length]) < -screenEpsilon)) {
    throw new Error(`Face ${face.id} must have a convex outline. Split concave faces into convex pieces`);
  }
  // Reciprocal camera depth is affine on a planar face in perspective screen space.
  const score = (x, y) => {
    const p = [x, y];
    return (area(p, b, c) * depthValue(a[2]) + area(a, p, c) * depthValue(b[2]) +
      area(a, b, p) * depthValue(c[2])) / area(a, b, c);
  };
  if (points.some(([x, y, z]) => Math.abs(score(x, y) - depthValue(z)) > Math.abs(depthValue(z)) * 1e-6)) {
    throw new Error(`Face ${face.id} must be planar and use the selected camera projection`);
  }
  const bounds = [0, 1].map(axis => {
    const values = points.map(point => point[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
  return { ...face, points, bounds, score };
}

function clip(polygon, score) {
  const result = [];
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    const first = score(a), second = score(b);
    if (first > 0) result.push(a);
    if ((first > 0) !== (second > 0)) {
      const t = first / (first - second);
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return result;
}

function outline(ctx, points) {
  ctx.moveTo(...points[0].slice(0, 2));
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
}

// All mutually occluding faces must be submitted together, in canvas coordinates.
export function paintOccluded(ctx, project, faces, { projection = 'perspective' } = {}) {
  if (!['perspective', 'orthographic'].includes(projection)) throw new Error('Unknown camera projection');
  const ids = new Set();
  const depthValue = projection === 'perspective' ? z => 1 / z : z => -z;
  const prepared = faces.map(face => {
    if (typeof face.id !== 'string' || !face.id || ids.has(face.id) || typeof face.paint !== 'function' ||
        !Number.isFinite(face.priority ?? 0)) throw new Error(`Invalid or duplicate face: ${face.id}`);
    ids.add(face.id);
    return projectFace(face, project, depthValue);
  }).filter(Boolean);
  for (const face of prepared) {
    ctx.save();
    try {
      ctx.beginPath();
      outline(ctx, face.points);
      ctx.clip();
      for (const other of prepared) {
        if (other === face || other.occludes === false || other.bounds.some(([low, high], i) =>
          low >= face.bounds[i][1] || high <= face.bounds[i][0])) continue;
        const winsTie = (other.priority ?? 0) > (face.priority ?? 0) ||
          ((other.priority ?? 0) === (face.priority ?? 0) && other.id > face.id);
        const nearer = clip(other.points, ([x, y]) => {
          const a = other.score(x, y), b = face.score(x, y);
          const tolerance = Math.max(Math.abs(a), Math.abs(b)) * 1e-9;
          return a - b + (winsTie ? tolerance : -tolerance);
        });
        if (nearer.length < 3) continue;
        ctx.beginPath();
        ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
        outline(ctx, nearer);
        ctx.clip('evenodd');
      }
      face.paint(face.points);
    } finally {
      ctx.restore();
    }
  }
}

