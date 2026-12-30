// Only this note loads the cover's density field. Use the landing sampler
// at a fixed viewport so two readers can repeat the same comparison.
import { densityMap, plumage, portraitBird, sampleCount } from './landing/cloud.js';
import { inkRenderer } from './landing/ink-renderer.js';
import { Scatter } from './landing/scatter.js';
import { randomGenerator } from './morph.js';

const side = 390;
const zoom = 4;
let instance = 0;

function samples(map, ratio) {
  const [,, w, h] = portraitBird(390, 844);
  const box = [(side - w) / 2, (side - h) / 2, w, h];
  const params = { bird: box, compact: true, ratio };
  const count = sampleCount(params);
  const eyeX = box[0] + w * 291 / 1209;
  const eyeY = box[1] + h * 785 / 1140;
  let points = new Float32Array(5 * Math.ceil(count * 1.32));
  let n = 0;
  function add(x, y, d, light) {
    if (n === points.length) {
      const more = new Float32Array(n * 2);
      more.set(points);
      points = more;
    }
    points[n++] = x;
    points[n++] = y;
    points[n++] = -d;
    points[n++] = light;
    points[n++] = .64;
  }
  plumage((x, y, _z, part, size, light) => {
    if (part === 4) return; // omit the loose flecks in both views
    add(x, y, size * .89, light);
    const u = (x - eyeX) * zoom, v = (y - eyeY) * zoom;
    if (Math.max(Math.abs(u), Math.abs(v)) < side / 2 - 3) {
      add(side * 1.5 + u, side / 2 + v, size * .89 * zoom, light);
    }
  }, params, map, randomGenerator(43017), count);
  return { count, points: points.subarray(0, n) };
}

class DensityStudy extends HTMLElement {
  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.mount(signal).catch(() => {
      if (!signal.aborted) this.showStill();
    });
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.showStill();
  }

  showStill() {
    this.removeAttribute('data-live');
    const output = this.querySelector('output');
    if (output) output.value = output.defaultValue;
  }

  async mount(signal) {
    // A standalone article may be transferred into the reader on startup.
    await Promise.resolve();
    if (signal.aborted) return;
    const canvas = this.querySelector('canvas');
    const ink = inkRenderer(canvas);
    if (!ink) return;
    const map = await densityMap(this.dataset.map);
    if (signal.aborted) return;
    const field = this.querySelector('fieldset');
    const group = 'density-' + (++instance);
    for (const input of field.querySelectorAll('input')) input.name = group;
    const output = this.querySelector('output');
    const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
    ink.set(2 * side, side);
    let scatter, raf = 0;
    function draw() {
      const { points, offsets } = scatter;
      ink.clear();
      for (let i = 0, q = 0; i < points.length; i += 5, q += 2) {
        ink.dot(points[i] + (offsets ? offsets[q] : 0), points[i + 1] + (offsets ? offsets[q + 1] : 0),
          points[i + 2], points[i + 3]);
      }
      ink.paint();
    }
    function frame(now) {
      raf = 0;
      if (!scatter.step(now)) return;
      draw();
      if (scatter.active.length) raf = requestAnimationFrame(frame);
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      scatter?.reset();
    }
    function select() {
      stop();
      const ratio = Number(field.querySelector(':checked').value);
      const { points, count } = samples(map, ratio);
      scatter = new Scatter(points, 5, 65);
      draw();
      output.value = '표본 ' + count.toLocaleString('ko-KR') + '개';
    }
    field.addEventListener('change', select, { signal });
    canvas.addEventListener('pointermove', event => {
      if (motion.matches || event.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      scatter.move((event.clientX - r.left) * 2 * side / r.width, (event.clientY - r.top) * side / r.height);
      if (!raf) raf = requestAnimationFrame(frame);
    }, { signal, passive: true });
    for (const event of ['pointerleave', 'pointercancel']) {
      canvas.addEventListener(event, () => scatter.leave(), { signal });
    }
    const reset = () => { stop(); draw(); };
    motion.addEventListener?.('change', reset, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, { signal });
    canvas.addEventListener('contextlost', () => { stop(); this.showStill(); }, { signal });
    canvas.addEventListener('contextrestored', () => {
      ink.set(2 * side, side);
      select();
      this.setAttribute('data-live', '');
    }, { signal });
    signal.addEventListener('abort', stop);
    select();
    this.setAttribute('data-live', '');
  }
}

if (window.customElements && !customElements.get('density-study')) {
  customElements.define('density-study', DensityStudy);
}
