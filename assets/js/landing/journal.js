import { lettering } from './letters.js';
import { featherPoints } from './feather.js';
import { randomGenerator } from '../morph.js';
import { Scatter } from './scatter.js';
import { inkRenderer } from './ink-renderer.js';

// Collect points in one common space, including the margins around each
// letter. A displaced grain can travel beyond its original glyph's box.
function collect(journal, origin) {
  const feather = journal.querySelector('.feather');
  let points = new Float32Array(5 * (feather ? 155000 : 12000));
  let n = 0;
  function emit(x, y, size, opacity, gain) {
    if (n === points.length) {
      const larger = new Float32Array(points.length * 2);
      larger.set(points);
      points = larger;
    }
    points[n++] = x - origin.left;
    points[n++] = y - origin.top;
    points[n++] = size;
    points[n++] = Math.min(1, opacity);
    points[n++] = gain;
  }
  if (feather) {
    const box = feather.getBoundingClientRect();
    const sx = box.width / 560, sy = box.height / 540;
    featherPoints((x, y, size, light) => emit(box.x + x*sx, box.y + y*sy, -size*sx, light, .94));
  }
  const sample = document.createElement('canvas');
  for (const word of journal.querySelectorAll('[data-ink]')) {
    const { height } = word.getBoundingClientRect();
    const diameter = height < 65 ? 1.02 : .896;
    const gain = Math.min(1.1, height / 121);
    for (const [x, y, size, light] of lettering(sample, word, 0, randomGenerator(6507))) {
      emit(x, y, size * diameter, light * 1.2, gain);
    }
  }
  // The SVG and dotted borders serve as the no-script fallback and the
  // physical templates for the arrowheads and individual separator grains.
  for (const path of journal.querySelectorAll('.dots path')) {
    const matrix = path.getScreenCTM();
    if (!matrix) continue;
    const diameter = Math.hypot(matrix.a, matrix.b) * parseFloat(getComputedStyle(path).strokeWidth);
    const length = path.getTotalLength();
    for (let i = 0; i <= length + .03; i += 3.8) {
      const p = path.getPointAtLength(i).matrixTransform(matrix);
      emit(p.x, p.y, diameter, .96, .135);
    }
  }
  for (const row of journal.querySelectorAll('.recent li, .recent ol')) {
    const box = row.getBoundingClientRect();
    const end = row.tagName === 'OL';
    const pitch = parseFloat(getComputedStyle(row, end ? '::after' : '::before').backgroundSize);
    if (!(pitch > 0)) continue;
    const y = end ? box.bottom - 1 : box.top + 1;
    for (let x = box.left + pitch / 2; x < box.right; x += pitch) emit(x, y, 1.54, .68, .27);
  }
  return points.subarray(0, n);
}

// Include both the resting and displaced ink so the entire trail clears.
function movingBounds({ active, points, offsets }) {
  if (!active.length) return;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const q of active) {
    const i = q / 2 * 5;
    const x = points[i], y = points[i + 1], r = Math.abs(points[i + 2]) / 2;
    left = Math.min(left, x + Math.min(0, offsets[q]) - r);
    top = Math.min(top, y + Math.min(0, offsets[q + 1]) - r);
    right = Math.max(right, x + Math.max(0, offsets[q]) + r);
    bottom = Math.max(bottom, y + Math.max(0, offsets[q + 1]) + r);
  }
  return { left, top, right, bottom };
}

export function drawJournal(motion, journal = document.querySelector('#reading')) {
  if (!journal) return;
  // A heading owns its padded surface. The home journal instead shares one
  // surface across every row so strokes can pass from one line to the next.
  const heading = journal.hasAttribute('data-mark');
  const stage = heading ? journal : journal.parentElement;
  const canvas = document.createElement('canvas');
  if (heading) canvas.className = 'mark-layer';
  else canvas.id = 'ink-layer';
  canvas.setAttribute('aria-hidden', 'true');
  let ink;
  try { ink = inkRenderer(canvas); } catch { return; }
  if (!ink) return;
  stage.append(canvas);
  let scatter, raf = 0, timer;

  function draw() {
    const { points, offsets } = scatter;
    ink.clear(movingBounds(scatter));
    for (let i = 0, q = 0; i < points.length; i += 5, q += 2) {
      const x = points[i] + (offsets ? offsets[q] : 0);
      const y = points[i + 1] + (offsets ? offsets[q + 1] : 0);
      ink.dot(x, y, points[i + 2], points[i + 3]);
    }
    ink.paint();
  }

  function showText() {
    cancelAnimationFrame(raf);
    raf = 0;
    scatter = null;
    canvas.style.visibility = 'hidden';
    journal.classList.remove('drawn');
    journal.querySelectorAll('.inked').forEach(e => e.classList.remove('inked'));
  }

  let lost = false;
  function layout() {
    if (lost) return;
    try { paintLayout(); } catch { showText(); }
  }

  function paintLayout() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    // Bound both total pixels and the longest dimension for large text zoom.
    const ratio = Math.min(devicePixelRatio || 1, 3, Math.sqrt(8000000 / (box.width * box.height)), 8000 / box.height);
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    const points = collect(journal, box);
    scatter = new Scatter(points, 5, Math.min(104, Math.max(62, box.width * .081)));
    ink.set(box.width, box.height);
    draw();
    canvas.style.visibility = '';
    journal.classList.add('drawn');
    journal.querySelectorAll('[data-ink]').forEach(e => e.classList.add('inked'));
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!scatter) return;
    const changed = scatter.active.length;
    scatter.reset();
    if (changed) draw();
  }
  function tick(now) {
    raf = 0;
    if (!scatter.step(now)) return;
    const moving = scatter.active.length;
    draw();
    if (moving) raf = requestAnimationFrame(tick);
  }
  stage.addEventListener('pointermove', event => {
    if (!scatter || motion.matches || event.pointerType === 'touch') return;
    const box = canvas.getBoundingClientRect();
    scatter.move(event.clientX - box.left, event.clientY - box.top);
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  const leave = () => scatter?.leave();
  stage.addEventListener('pointerleave', leave);
  stage.addEventListener('pointercancel', leave);
  stage.addEventListener('lostpointercapture', leave);
  addEventListener('scroll', leave, { passive: true });
  addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  if (typeof IntersectionObserver === 'function') new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .001) stop();
  }, { threshold: .001 }).observe(stage);
  motion.addEventListener?.('change', stop);
  addEventListener('blur', stop);
  canvas.addEventListener('contextlost', () => { lost = true; showText(); });
  canvas.addEventListener('contextrestored', () => { lost = false; layout(); });
  const resize = () => {
    clearTimeout(timer);
    if (!scatter) layout();
    else timer = setTimeout(layout, 90);
  };
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(resize);
    observer.observe(journal);
    observer.observe(canvas);
  } else {
    layout();
    addEventListener('resize', resize);
  }
  document.fonts?.addEventListener?.('loadingdone', layout);
}
