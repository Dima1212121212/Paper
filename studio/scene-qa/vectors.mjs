export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => a.map((value, i) => value - b[i]);
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
export const unit = value => vector(value) && Math.abs(Math.hypot(...value) - 1) <= 1e-7;
export const distance = value => Number.isFinite(value) && value >= 0;
