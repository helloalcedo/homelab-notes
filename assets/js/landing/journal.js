import { lettering } from './letters.js';
import { paintFeather } from './feather.js';
import { randomGenerator, TAU } from '../morph.js';

// Use the same ink sampler as the cover. The ornaments are still during
// reading, so they need no secondary animation loop or WebGL context.
export function drawJournal() {
  const journal = document.querySelector('#reading');
  if (!journal) return;
  const sample = document.createElement('canvas');
  const words = journal.querySelectorAll('[data-ink="script"]');
  const feather = journal.querySelector('.feather');
  function draw(node) {
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const canvas = node === feather ? node : node.querySelector('canvas') || document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    if (node === feather) return paintFeather(ctx);
    const points = lettering(sample, node, 0, randomGenerator(6507));
    if (!points.length) return;
    ctx.scale(canvas.width / box.width, canvas.height / box.height);
    ctx.fillStyle = '#fff';
    const radius = box.height < 65 ? .51 : .448;
    for (const [x, y, size, light] of points) {
      ctx.globalAlpha = Math.min(1, light * 1.2);
      ctx.beginPath();
      ctx.arc(x - box.left, y - box.top, size * radius, 0, TAU);
      ctx.fill();
    }
    canvas.setAttribute('aria-hidden', 'true');
    if (!canvas.isConnected) node.append(canvas);
    node.classList.add('inked');
  }
  const observer = new ResizeObserver(entries => {
    for (const entry of entries) draw(entry.target);
  });
  words.forEach(word => observer.observe(word));
  if (feather) observer.observe(feather);
}
