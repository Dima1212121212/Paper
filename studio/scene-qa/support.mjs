import { cross, distance, dot, sub, unit, vector } from './vectors.mjs';

export function checkSupport(objects, surfaces, epsilon = 1e-6) {
  const patches = new Map();
  const owners = new Set(objects.map(object => object.id));
  for (const surface of surfaces) {
    const { id, owner, center, u, v, half } = surface;
    if (!id || patches.has(id) || (owner != null && !owners.has(owner)) ||
        !vector(center) || !unit(u) || !unit(v) || Math.abs(dot(u, v)) > 1e-7 ||
        half?.length !== 2 || !half.every(value => distance(value) && value > 0)) {
      throw new Error(`Invalid or duplicate support surface: ${id}`);
    }
    patches.set(id, { ...surface, normal: cross(u, v) });
  }

  const grounded = new Set();
  const pending = new Map();
  for (const { id, support } of objects) {
    if (typeof support?.freeReason === 'string' && support.freeReason.trim() &&
        support.contacts === undefined) {
      grounded.add(id);
      continue;
    }
    const { contacts, minContacts = 1 } = support ?? {};
    if (!Array.isArray(contacts) || !Number.isInteger(minContacts) || minContacts < 1 ||
        minContacts > contacts.length || support.freeReason !== undefined) {
      throw new Error(`Declare support contacts or intentional free motion for ${id}`);
    }
    const candidates = new Set();
    const matched = contacts.flatMap(({ id: anchor, point, on, gap = epsilon, sink = epsilon }) => {
      if (!anchor || candidates.has(anchor) || !vector(point) || !distance(gap) || !distance(sink) ||
          !Array.isArray(on) || !on.length || !on.every(name => patches.has(name))) {
        throw new Error(`Invalid support anchor ${anchor} on ${id}`);
      }
      candidates.add(anchor);
      const providers = on.map(name => patches.get(name)).filter(patch => {
        if (patch.owner === id) return false;
        const offset = sub(point, patch.center);
        const height = dot(offset, patch.normal);
        return height <= gap + epsilon && height >= -sink - epsilon &&
          Math.abs(dot(offset, patch.u)) <= patch.half[0] + epsilon &&
          Math.abs(dot(offset, patch.v)) <= patch.half[1] + epsilon;
      }).map(patch => patch.owner);
      return providers.length ? [providers] : [];
    });
    pending.set(id, { minContacts, matched });
  }

  // Every chain must end at a fixed surface or at intentional free motion.
  let changed;
  do {
    changed = false;
    for (const [id, { matched, minContacts }] of pending) {
      const count = matched.filter(providers => providers.some(owner => owner == null || grounded.has(owner))).length;
      if (count < minContacts) continue;
      grounded.add(id);
      pending.delete(id);
      changed = true;
    }
  } while (changed);
  return [...pending].map(([id, { matched, minContacts }]) => ({
    code: 'unsupported', objects: [id], requiredContacts: minContacts, geometricallyMatched: matched.length,
  }));
}
