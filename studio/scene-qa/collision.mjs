import { cross, distance, dot, sub, unit, vector } from './vectors.mjs';

const worldAxes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const radius = (box, axis) => box.axes.reduce((sum, direction, i) =>
  sum + box.half[i] * Math.abs(dot(direction, axis)), 0);
const inside = (box, point, epsilon) => box.axes.every((axis, i) =>
  Math.abs(dot(sub(point, box.center), axis)) <= box.half[i] + epsilon);

// A thin solid around a world-space rectangular paper face.
export function paperBox(id, points, thickness) {
  if (!Array.isArray(points) || points.length !== 4 || !points.every(vector) ||
      !distance(thickness) || thickness === 0) throw new Error(`Invalid paper box: ${id}`);
  const [a, b, c, d] = points;
  const edges = [sub(b, a), sub(d, a)];
  const lengths = edges.map(edge => Math.hypot(...edge));
  if (lengths.some(length => length === 0)) throw new Error(`Degenerate paper face: ${id}`);
  const axes = edges.map((edge, i) => edge.map(value => value / lengths[i]));
  const center = a.map((value, i) => (value + b[i] + c[i] + d[i]) / 4);
  if (Math.abs(dot(...axes)) > 1e-7 || c.some((value, i) =>
    Math.abs(value - (b[i] + d[i] - a[i])) > 1e-7 * Math.max(...lengths))) {
    throw new Error(`Expected a rectangular paper face for ${id}`);
  }
  return { id, center, axes: [...axes, cross(...axes)], half: [...lengths.map(value => value / 2), thickness / 2] };
}

function penetration(a, b, epsilon) {
  const delta = sub(b.center, a.center);
  const axes = [...a.axes, ...b.axes, ...a.axes.flatMap(axis => b.axes.map(other => cross(axis, other)))];
  let depth = Infinity;
  for (const axis of axes) {
    const length = Math.hypot(...axis);
    if (length < 1e-10) continue;
    const overlap = (radius(a, axis) + radius(b, axis) - Math.abs(dot(delta, axis))) / length;
    if (overlap <= epsilon) return overlap;
    depth = Math.min(depth, overlap);
  }
  return depth;
}

export function checkCollisions(objects, joints = [], epsilon = 1e-6) {
  const boxes = new Map();
  for (const object of objects) {
    for (const box of object.boxes) {
      if (typeof box.id !== 'string' || !box.id || boxes.has(box.id) || !vector(box.center) || !vector(box.half) ||
          box.half.some(value => value <= 0) || box.axes?.length !== 3 || !box.axes.every(unit) ||
          Math.abs(dot(box.axes[0], box.axes[1])) > 1e-7 ||
          Math.abs(dot(box.axes[0], box.axes[2])) > 1e-7 ||
          Math.abs(dot(box.axes[1], box.axes[2])) > 1e-7) {
        throw new Error(`Invalid or duplicate collider: ${box.id}`);
      }
      const extents = worldAxes.map(axis => radius(box, axis));
      const min = box.center.map((value, i) => value - extents[i]);
      const max = box.center.map((value, i) => value + extents[i]);
      boxes.set(box.id, { ...box, owner: object.id, min, max });
    }
  }
  const key = (a, b) => JSON.stringify([a, b].sort());
  const allowed = new Map();
  for (const joint of joints) {
    const { a, b, point, normal, maxDepth } = joint;
    const pair = key(a, b);
    if (!boxes.has(a) || !boxes.has(b) || a === b || allowed.has(pair) ||
        !vector(point) || !unit(normal) || !distance(maxDepth)) {
      throw new Error(`Invalid or duplicate intentional joint: ${a} / ${b}`);
    }
    allowed.set(pair, joint);
  }

  const issues = [];
  const ordered = [...boxes.values()].sort((a, b) => a.min[0] - b.min[0]);
  for (const [i, a] of ordered.entries()) {
    for (let j = i + 1; j < ordered.length; j += 1) {
      const b = ordered[j];
      if (b.min[0] >= a.max[0] - epsilon) break;
      if (a.owner === b.owner || [1, 2].some(k => b.min[k] >= a.max[k] - epsilon ||
          a.min[k] >= b.max[k] - epsilon)) continue;
      const joint = allowed.get(key(a.id, b.id));
      const depth = penetration(a, b, epsilon);
      if (depth <= epsilon) continue;
      const jointDepth = joint && radius(a, joint.normal) + radius(b, joint.normal) -
        Math.abs(dot(sub(b.center, a.center), joint.normal));
      if (joint && jointDepth <= joint.maxDepth + epsilon &&
          inside(a, joint.point, epsilon) && inside(b, joint.point, epsilon)) continue;
      issues.push({ code: 'collision', objects: [a.owner, b.owner], parts: [a.id, b.id], depth });
    }
  }
  return issues;
}
