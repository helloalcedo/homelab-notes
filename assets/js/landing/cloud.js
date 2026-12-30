import { TAU, randomGenerator, clamp01 } from '../morph.js';
import { writeType } from './letters.js';

const design = 1254;
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));

// Read the monochrome study once, as a probability distribution. No image
// quad or sprite is drawn. Dark gaps in the feathers remain empty space.
export async function densityMap(src) {
  const image = new Image();
  if (image.decode) {
    image.src = src;
    await image.decode();
  } else {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = src;
    });
  }
  const canvas = document.createElement('canvas');
  const n = canvas.width = canvas.height = image.naturalWidth;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, n, n).data;
  const cdf = new Float32Array(n * n);
  let sum = 0;
  for (let i = 0; i < cdf.length; i++) {
    const luma = Math.max(0, data[i * 4] - 5) / 250;
    sum += .78 * luma + .22 * Math.sqrt(luma);
    cdf[i] = sum;
  }
  if (!(sum > 0)) throw new Error('Empty bird study');
  return { n, cdf, sum };
}

function ellipsoid(x, y, rx, ry, cos, sin) {
  const u = (x * cos + y * sin) / rx, v = (y * cos - x * sin) / ry;
  return Math.sqrt(Math.max(0, 1 - u * u - v * v));
}

export function plumage(emit, frame, map, random, count) {
  const { n, cdf, sum } = map;
  const [bx, by, w, h] = frame.bird;
  const scale = Math.sqrt(w * h / count) * .372;
  let index = 0;
  for (let i = 0; i < count; i++) {
    const target = (i + random()) * sum / count;
    while (index < cdf.length - 1 && cdf[index] < target) index++;
    const value = cdf[index] - (cdf[index - 1] || 0);
    const x = (index % n + random()) * design / n;
    const y = (Math.floor(index / n) + random()) * design / n;
    let part = 0, depth = 0, reach = 0;

    // Rig in the study's 1254-unit coordinate space. The near and far wings
    // extend in opposite Z directions. The feather tips lag at the wrist.
    if (y < Math.min(820, 680 + (x - 570) * .4) && x > 1102 - y * .73) {
      part = 1;
      reach = clamp01(Math.hypot(x - 575, y - 690) / 820);
      depth = 48 + 290 * reach - 44 * Math.sin(reach * Math.PI);
    } else if (y < 626 + (x - 455) * .25 && x > 410) {
      part = 2;
      reach = clamp01(Math.hypot(x - 530, y - 612) / 495);
      depth = -40 - reach * 305;
    } else if (x > 870 && y > 870) {
      part = 3;
      reach = clamp01((x - 870) / 235);
      depth = reach * 40;
    } else {
      const head = ellipsoid(x - 386, y - 791, 235, 124, .81, -.586);
      const breast = ellipsoid(x - 677, y - 810, 350, 156, .92, .392);
      depth = Math.max(head * 102, breast * 144);
    }
    depth += (random() - .5) * (part ? 24 : 35);
    const size = scale * (.97 + random() * .93);
    const energy = frame.compact ? .265 + value * .73 : .35 + value * .51;
    const light = energy * (.7 + .58 * random()) * (part === 2 ? .72 : 1);
    const px = bx + (x - 25) / 1209 * w;
    const py = by + (y - 52) / 1140 * h;
    const iris = Math.hypot(x - 316, y - 837);
    if (iris > 23) emit(px, py, depth / design * w, part, size, light, random(), reach);
    // Tiny secondary flecks leave the surface. Keep the eye and bill crisp.
    if (random() < .036 && (part !== 0 || y < 735)) {
      const trail = random() ** 2;
      emit(px + trail * w * (.3 * random() - .045), py - trail * h * (.33 * random() - .04),
        (random() - .5) * w * .6, 4, scale * (.93 + random() * 2.15), .19 + .74 * random(), random(), trail);
    }
  }
  // Keep two catchlights on the cornea, even with a small point budget.
  const eyeX = bx + 291 / 1209 * w, eyeY = by + 785 / 1140 * h;
  const eyeR = w * .019;
  const eyeZ = .078 * w;
  for (let i = 0; i < 86; i++) {
    const a = i / 86 * TAU;
    emit(eyeX + eyeR * Math.cos(a), eyeY + eyeR * Math.sin(a), eyeZ, 0,
      scale * 1.33, .07 + .19 * (.5 + .5 * Math.cos(a * 2 + 1)), random(), 0);
  }
  for (const [dx, dy, r] of [[-.05, -.43, .21], [-.44, -.26, .09]]) {
    const n = Math.ceil(eyeR * r * 5 * (frame.compact ? frame.ratio ** 2 : 1));
    for (let i = 0; i < n; i++) {
      const angle = random() * TAU, offset = Math.sqrt(random()) * r;
      emit(eyeX + (dx + offset * Math.cos(angle)) * eyeR, eyeY + (dy + offset * Math.sin(angle)) * eyeR,
        eyeZ + 1, 0, 1.57 * scale, .9, random(), 0);
    }
  }
  // A sparse slipstream flowing away from the trailing edge.
  for (let i = 0; i < count * .012; i++) {
    const t = random(), stream = i % 3;
    const spread = (random() + random() - 1) * (.02 + t * .07);
    const x = bx + w * (.65 + t * .58 + .05 * stream);
    const y = by + h * (.62 - .15 * t - t * t * .23 - .047 * stream + spread);
    emit(x, y, (random() - .5) * w * .15, 4, scale * (.85 + random() * .92), (.08 + .65 * random()) * (1 - t), random(), t);
  }
}

function pond(emit, frame, random) {
  const [cx, cy, radius, flatten] = frame.water;
  const scale = clamp(radius / 525, .72, 1.27);
  const bands = [.058, .14, .213, .343, .40, .604, .82, 1];
  for (const r of bands) {
    const total = Math.max(100, Math.round(radius * (r + .4) * 1.85));
    for (let i = 0; i < total; i++) {
      const phase = (i + .74 * random()) * TAU / total;
      const ring = r + (random() + random() - 1) * (.008 + .024 * random());
      const light = (.38 + random() * .9) * (1 - r * .76);
      emit(cx + Math.cos(phase) * ring * radius, cy + Math.sin(phase) * ring * flatten * radius,
        Math.sin(phase), 5, (.72 + random() * 1.25) * scale, light, random(), ring);
    }
  }
  // Broken glints reflected towards the viewer between crests.
  for (let i = 0; i < radius * 4.4; i++) {
    const distance = random() ** 1.6;
    const x = (random() + random() - 1) * radius * (.025 + distance * .125);
    const y = (distance - .08 + .023 * Math.sin(distance * TAU * 5)) * radius * flatten * 1.98;
    emit(cx + x, cy + y, 0, 6, (.65 + 1.5 * random()) * scale, (.26 + random()) * (1 - distance * .72), random(), distance);
  }
}

// Shared by the landing and the magnified sampling study in the notes.
export function portraitBird(w, h) {
  const width = Math.min(w * .865, h * .465);
  const height = Math.min(h * .438, width * 1.06);
  return [(w - width) * .56, h * .825 - height, width, height];
}

export function sampleCount({ bird, compact, ratio }) {
  const density = compact ? .16 * ratio ** 2 : .151 * Math.sqrt(ratio);
  return Math.round(clamp(bird[2] * bird[3] * density, 9800, compact ? 128000 : 116000));
}

export function buildCloud(canvas, map, controls) {
  const { width, height, left, top } = canvas.getBoundingClientRect();
  const stage = document.querySelector('.composition');
  const portrait = getComputedStyle(stage).getPropertyValue('--portrait').trim() === '1';
  const box = stage.getBoundingClientRect();
  const x = box.left - left, y = box.top - top, w = box.width, h = box.height;
  const bird = portrait ? portraitBird(w, h) : [w * .423, h * .113, w * .455, h * .693];
  bird[0] += x;
  bird[1] += y;
  const water = portrait ? [x + w * .456, y + h * .851, Math.min(.61 * w, .36 * h), .152]
                         : [bird[0], y + h * .855, w * .396, .073];
  const compact = Math.min(width, height) <= 540;
  const ratio = Math.min(devicePixelRatio || 1, compact ? 3 : 2,
    Math.sqrt(12000000 / (width * height)), 8192 / Math.max(width, height));
  const frame = { width, height, bird, water, portrait, compact, ratio };
  // Keep each point small in physical pixels, even on a high-density phone.
  const count = sampleCount(frame);
  // Reserve room for the loose flecks, water and lettering alongside the bird.
  let buffer = new Float32Array(12 * (Math.ceil(count * 1.05) + 21000));
  let offset = 0;
  // One interleaved vertex stream: position + kind, material + phase,
  // and for lettering, a second position and material for the open menu.
  function emit(px, py, z, kind, size, light, seed, bend, tx = 0, ty = 0, ts = 0, tl = 0) {
    if (offset === buffer.length) {
      const grown = new Float32Array(buffer.length * 2);
      grown.set(buffer);
      buffer = grown;
    }
    buffer[offset++] = px; buffer[offset++] = py; buffer[offset++] = z; buffer[offset++] = kind;
    buffer[offset++] = size; buffer[offset++] = light; buffer[offset++] = seed; buffer[offset++] = bend;
    buffer[offset++] = tx; buffer[offset++] = ty; buffer[offset++] = ts; buffer[offset++] = tl;
  }
  const random = randomGenerator(43017);
  if (map) plumage(emit, frame, map, random, count);
  pond(emit, frame, random);
  // DOM ink samples are viewport-relative, even when the page is restored
  // mid-scroll or rotated while the reader is below the cover.
  writeType((px, py, group, kind, size, light, seed, bend, tx = 0, ty = 0, ts, tl) => {
    emit(px - left, py - top, group, kind, size, light, seed, bend, tx - left, ty - top, ts, tl);
  }, controls);
  // A strand of the reflection folds into the downward mark. Keep the
  // resting coordinates first so the 2D renderer and springs share them.
  const guide = document.querySelector('.dive svg')?.getBoundingClientRect();
  if (guide) {
    const scale = guide.width / 28;
    for (let i = -6; i <= 6; i++) {
      const side = i / 6, reach = Math.abs(side);
      const px = guide.left - left + (14 + 12 * side) * scale;
      const py = guide.top - top + (12 - 10 * reach) * scale;
      emit(px, py, controls.length, 10, 2.12 * scale, .98 - .22 * reach, random(), reach,
        water[0] + water[2] * .066 * side, water[1] + water[2] * water[3] * .3 * (1 - reach));
    }
  }
  frame.data = buffer.subarray(0, offset);
  return frame;
}
