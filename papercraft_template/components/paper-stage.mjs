import { mix, paperSheet, rng, shade } from '../vendor/paperkit-2d.js';

export { mix, rng, shade };
export const W = 1600;
export const H = 900;
export let g = document.querySelector('#stage').getContext('2d');

const tooth = paperSheet({
  size: 768, color: '#d3cabb', seed: 1886, fibres: 0.75,
  mottle: 0.10, grain: 0.076, tooth: 0.095, inclusions: 0.78
});
const fibre = g.createPattern(tooth, 'repeat');
const paths = new Map();
const focusLayers = [];
const lightEdge = '#fff0c7';

function shape(value) {
  if (value instanceof Path2D) return value;
  if (!paths.has(value)) paths.set(value, new Path2D(value));
  return paths.get(value);
}

export function polygon(points) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  path.closePath();
  return path;
}

export function oval(x, y, rx, ry, angle = 0) {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  return path;
}

export function rect(x, y, w, h, radius = 0) {
  const path = new Path2D();
  path.roundRect(x, y, w, h, radius);
  return path;
}

export function ink(outline, color, width = 1, alpha = 1) {
  g.save();
  g.globalAlpha *= alpha;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = width;
  g.stroke(shape(outline));
  g.restore();
}

export function matte(outline, color, alpha = 1) {
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.fill(shape(outline), 'evenodd');
  g.restore();
}

export function on(outline, draw) {
  g.save();
  g.clip(shape(outline), 'evenodd');
  draw();
  g.restore();
}

export function at(x, y, scale, draw, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(scale, scale);
  draw();
  g.restore();
}

export function linear(x, y, x2, y2, stops) {
  const ramp = g.createLinearGradient(x, y, x2, y2);
  for (const [offset, color] of stops) ramp.addColorStop(offset, color);
  return ramp;
}

export function glow(x, y, radius, color, alpha) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  matte(oval(x, y, radius, radius), gradient, alpha);
}

export function stock(outline, color, grain = 0.55) {
  matte(outline, color);
  on(outline, () => {
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha *= grain;
    g.fillStyle = fibre;
    g.fill(shape(outline), 'evenodd');
  });
}

// Flat cardstock with a physical side, an interior lit lip, and a separate cast shadow.
export function cut(outline, color, options = {}) {
  const { depth = 4, dx = depth * 0.58, dy = depth,
    blur = depth * 1.7, edge = 1, lip = 0.34, grain = 0.62,
    shadow = '#30292773', side = typeof color === 'string' ? shade(color, -0.39) : '#514a36' } = options;
  const path = shape(outline);
  if (depth) {
    g.save();
    g.translate(dx, dy);
    g.shadowColor = shadow;
    g.shadowBlur = blur;
    g.shadowOffsetX = dx;
    g.shadowOffsetY = dy;
    matte(path, side);
    g.shadowColor = 'transparent';
    const passes = Math.min(7, Math.ceil(depth));
    for (let pass = passes; pass > 0; pass -= 1) {
      g.save();
      g.translate(-dx * pass / (passes + 1), -dy * pass / (passes + 1));
      g.fillStyle = side;
      g.fill(path, 'evenodd');
      g.restore();
    }
    g.restore();
  }
  stock(path, color, grain);
  if (edge) {
    on(path, () => ink(path, side, edge * 2, 0.69));
    on(path, () => {
      g.translate(edge * 0.62, edge * 0.91);
      ink(path, lightEdge, edge * 1.85, lip);
    });
  }
}

export function contact(x, y, rx, ry, color = '#2b3330', alpha = 0.53, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(1, ry / rx);
  const fill = g.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
  fill.addColorStop(0, color);
  fill.addColorStop(1, color + '00');
  matte(oval(0, 0, rx, rx), fill, alpha);
  g.restore();
}

export function soft(px, draw) {
  if (px <= 0) {
    draw();
    return;
  }
  const parent = g;
  const layer = focusLayers.pop() ?? new OffscreenCanvas(W, H).getContext('2d');
  layer.reset();
  layer.setTransform(parent.getTransform());
  g = layer;
  try {
    draw();
  } finally {
    g = parent;
    focusLayers.push(layer);
  }
  parent.save();
  parent.setTransform(1, 0, 0, 1, 0, 0);
  parent.filter = `blur(${px}px)`;
  parent.drawImage(layer.canvas, 0, 0);
  parent.restore();
}

export function paperLayer(draw) {
  const canvas = new OffscreenCanvas(W, H);
  const parent = g;
  g = canvas.getContext('2d');
  try {
    draw();
  } finally {
    g = parent;
  }
  return canvas;
}

export function specks(outline, bounds, seed, count, colors, size = 1) {
  const random = rng(seed);
  const [left, top, width, height] = bounds;
  on(outline, () => {
    for (let i = 0; i < count; i += 1) {
      const x = left + random() * width;
      const y = top + random() * height;
      const r = (0.35 + random() * 1.3) * size;
      matte(oval(x, y, r * (1 + random() * 2), r * 0.49, (random() - 0.4) * 0.9),
        colors[i % colors.length], 0.10 + random() * 0.29);
    }
  });
}

export function vignette(color, alpha) {
  const ramp = g.createRadialGradient(785, 435, 290, 796, 440, 965);
  ramp.addColorStop(0, color + '00');
  ramp.addColorStop(1, color);
  matte(rect(0, 0, W, H), ramp, alpha);
}
