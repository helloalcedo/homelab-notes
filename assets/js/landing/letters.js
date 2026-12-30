import { rankMatch, randomGenerator } from '../morph.js';

// Use the actual link boxes for layout. An ink-weighted sample within each cell
// preserves very thin serifs and the small counter shapes in the navigation.
export function lettering(canvas, node, group, random) {
  const role = node.dataset.ink;
  const title = role === 'title';
  const menu = role === 'link';
  const script = role === 'script';
  const serif = title || menu || script;
  const box = node.getBoundingClientRect();
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const font = serif ? 'italic 128px Instrument, serif' : '500 96px Arial, sans-serif';
  const source = node.textContent.trim();
  ctx.font = font;
  ctx.letterSpacing = title ? '8px' : '0px';
  const metrics = ctx.measureText(source);
  const width = box.width;
  const height = menu ? box.height * (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) / 128 : box.height;
  const left = box.left;
  const top = menu ? box.top + box.height * .83 - height + box.height * metrics.actualBoundingBoxDescent / 128 : box.top;
  const pitch = script ? Math.max(1.25, Math.min(3.08, height / 27)) :
    title ? Math.max(1.32, width / 167) : menu ? Math.max(1.12, box.height / 36) : Math.min(1.6, Math.max(.7, height / 11));
  const nx = Math.ceil(width / pitch);
  const ny = Math.ceil(height / pitch);
  const sub = 5;
  canvas.width = nx * sub;
  canvas.height = ny * sub;
  ctx.font = font;
  ctx.letterSpacing = title ? '8px' : '0px';
  ctx.fillStyle = '#fff';
  const ascent = metrics.actualBoundingBoxAscent;
  const sy = canvas.height / (ascent + metrics.actualBoundingBoxDescent);
  if (serif) {
    const shear = title ? .18 : .105;
    const sx = canvas.width / (metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight + shear * ascent * .64);
    ctx.setTransform(sx, 0, -shear * sx, sy, metrics.actualBoundingBoxLeft * sx, ascent * sy);
    ctx.fillText(source, 0, 0);
  } else {
    // Tracking must also work on platforms without Canvas letterSpacing.
    const advance = Array.from(source, ch => ctx.measureText(ch).width);
    const sx = Math.min(sy * 1.08, canvas.width / metrics.width);
    const spacing = (canvas.width / sx - metrics.width) / Math.max(1, advance.length - 1);
    ctx.scale(sx, sy);
    let x = 0;
    for (let i = 0; i < source.length; i++) {
      ctx.fillText(source[i], x, ascent);
      x += advance[i] + spacing;
    }
  }

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const points = [];
  for (let row = 0; row < ny; row++) {
    for (let col = 0; col < nx; col++) {
      let weight = 0, cx = 0, cy = 0;
      for (let y = 0; y < sub; y++) {
        let pos = ((row * sub + y) * canvas.width + col * sub) * 4 + 3;
        for (let x = 0; x < sub; x++, pos += 4) {
          const value = pixels[pos];
          weight += value;
          cx += value * (x + .5);
          cy += value * (y + .5);
        }
      }
      const coverage = weight / (255 * sub * sub);
      if (coverage < .045) continue;
      const jitter = serif ? .46 : .05;
      const x = left + (col + cx / weight / sub + (random() - .5) * jitter) * width / nx;
      const v = (row + cy / weight / sub + (random() - .5) * jitter) / ny;
      // Give the wordmark long ascenders while keeping the baseline fixed.
      const y = top + height * (title ? v + .058 * Math.sin(Math.PI * v) : v);
      const size = pitch * (serif ? .69 + .27 * random() : 1.05);
      const ink = (serif ? .71 + random() * .41 : .93) * Math.pow(coverage, .62);
      points.push([x, y, size, ink, group]);
    }
  }
  return points;
}

function segment(list, x, y, endX, endY, pitch, group) {
  const steps = Math.max(1, Math.ceil(Math.hypot(endX - x, endY - y) / pitch));
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    list.push([x + (endX - x) * f, y + (endY - y) * f, pitch * 1.1, .85, group]);
  }
}

function arrow(points, svg, group) {
  const { x, y, width } = svg.getBoundingClientRect();
  const a = width * .19, b = width * .81;
  segment(points, x + a, y + b, x + b, y + a, 1.18, group);
  segment(points, x + a, y + a, x + b, y + a, 1.18, group);
  segment(points, x + b, y + a, x + b, y + b, 1.18, group);
}

function menuMark(points, svg, open) {
  const { x, y, width, height } = svg.getBoundingClientRect();
  const l = x + (open ? .2 * width : 0), r = x + width - (open ? .2 * width : 0);
  const t = y + height * (open ? .08 : .29), b = y + height - (t - y);
  segment(points, l, t, r, open ? b : t, 1.55, 0);
  segment(points, l, b, r, open ? t : b, 1.55, 0);
}

// Pair spatially close samples rather than cross-fading two text layers.
// Extra samples travel with a neighbour and gain or lose brightness on arrival.
function connect(a, b, kind, emit, random) {
  const count = Math.max(a.length, b.length);
  const expand = list => {
    const n = list.length;
    if (!n) throw new Error('Missing lettering');
    for (let i = n; i < count; i++) {
      const [x, y, size, , id] = list[Math.floor(random() * n)];
      list.push([x, y, size, 0, id]);
    }
    const positions = new Float32Array(2 * count);
    for (let i = 0; i < count; i++) {
      positions[i * 2] = list[i][0];
      positions[i * 2 + 1] = list[i][1];
    }
    return positions;
  };
  const paired = rankMatch(expand(a), expand(b), count);
  for (let i = 0; i < count; i++) {
    // The closed wordmark needs no link ID. Its fifth field stores how
    // strongly to scatter this part of the title (especially the caption).
    const [x, y, size, light, response] = a[i];
    const [u, v, d, power, group] = b[paired[i]];
    emit(x, y, group, kind, size, light, random(), response, u, v, d, power);
  }
}

export function writeType(emit, controls) {
  const label = document.createElement('canvas');
  const random = randomGenerator(4816);
  const type = (key, response = 0) => lettering(label, document.querySelector('[data-ink="' + key + '"]'), response, random);
  const name = type('title', 1).concat(type('caption', .18));
  // Follow each native link, even if a late font changes its width. These
  // grains join the wordmark on its way to the open navigation.
  for (const path of document.querySelectorAll('.cover-links .dots path')) {
    const matrix = path.getScreenCTM();
    if (!matrix || !path.getBoundingClientRect().width) continue;
    const diameter = Math.hypot(matrix.a, matrix.b) * 2.35;
    for (let d = 0, end = path.getTotalLength(); d <= end + .03; d += 3.8) {
      const point = path.getPointAtLength(d).matrixTransform(matrix);
      name.push([point.x, point.y, diameter, .96, .14]);
    }
  }
  const links = [];
  for (let i = 1; i < controls.length; i++) {
    const link = controls[i];
    links.push(...lettering(label, link.querySelector('[data-ink]'), i, random));
    const icon = link.querySelector('svg');
    if (icon) arrow(links, icon, i);
  }
  connect(name, links, 7, emit, random);
  const menu = type('open'), close = type('close');
  const icon = controls[0].querySelector('svg');
  menuMark(menu, icon, false);
  menuMark(close, icon, true);
  connect(menu, close, 8, emit, random);

  controls.forEach((el, group) => {
    const box = el.getBoundingClientRect();
    const y = box.bottom - Math.min(5, box.height * .09);
    const x1 = group === 0 ? box.left : el.querySelector('span').getBoundingClientRect().left;
    const x2 = group === 0 ? box.right : Math.max(...Array.from(el.children, item => item.getBoundingClientRect().right));
    for (let x = x1; x < x2; x += 2) emit(x, y, group, 9, 1.8, .96, random(), (x - x1) / (x2 - x1));
  });
}
