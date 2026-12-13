import { checkCollisions } from './collision.mjs';
import { checkSupport } from './support.mjs';

export { paperBox } from './collision.mjs';
export { paintOccluded } from './occlusion.mjs';

export function validateSceneFrame({ objects, surfaces = [], joints = [], epsilon = 1e-6 }) {
  if (!Array.isArray(objects) || !Array.isArray(surfaces) || !Array.isArray(joints) ||
      !Number.isFinite(epsilon) || epsilon <= 0) throw new Error('Invalid Papercraft frame geometry');
  const ids = new Set();
  for (const object of objects) {
    if (typeof object.id !== 'string' || !object.id || ids.has(object.id) ||
        !Array.isArray(object.boxes) || !object.boxes.length) {
      throw new Error(`Invalid object or missing colliders: ${object.id}`);
    }
    ids.add(object.id);
  }
  return [...checkCollisions(objects, joints, epsilon), ...checkSupport(objects, surfaces, epsilon)];
}
