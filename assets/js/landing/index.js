import { buildCloud, densityMap } from './cloud.js';
import { drawJournal } from './journal.js';
import { createRenderer, stillRenderer } from './renderer.js';

const root = document.documentElement;
const cover = document.querySelector('.cover');
let canvas = document.querySelector('#flight');
const menu = document.querySelector('.switch');
const controls = [...document.querySelectorAll('summary, #destinations a')];
const links = controls.slice(1);
const search = document.querySelector('[data-route="search"]');
const tour = document.querySelector('[data-route="tour"]');
const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const pointer = [-1000, -1000, 0, 0];
const state = {
  time: 0, menu: Number(menu.open), cursor: [...pointer], pulse: [0, 0, 4],
  hover: -1, amount: 0, focus: false, arrival: motion.matches ? 1 : 0, strength: 0,
};
let visible = true;
let mask, renderer, pending = 0, last = 0, awakeUntil = 0, sizeTimer, idleTimer;
const animated = () => renderer?.mode === 'webgl' && !motion.matches;
const settle = (value, target, speed) => Math.abs(value - target) < .0005 ? target : value + (target - value) * speed;

function tick(now) {
  pending = 0;
  if (!renderer || document.hidden || !visible) return;
  const dt = Math.max(0, Math.min(.085, (now - last) / 1000));
  last = now;
  if (animated()) {
    state.time += dt;
    state.pulse[2] += dt;
    const step = dt / .73;
    state.menu = menu.open ? Math.min(1, state.menu + step) : Math.max(0, state.menu - step);
    state.amount = Math.min(1, state.amount + dt * 6);
    state.arrival = Math.min(1, state.arrival + dt / 1.25);
    const tracking = pointer[0] !== -1000;
    state.strength = settle(state.strength, Number(tracking), 1 - Math.exp(-dt * (tracking ? 16 : 7)));
    if (tracking || !state.strength) {
      state.cursor[0] = pointer[0];
      state.cursor[1] = pointer[1];
    }
    for (let i = 2; i < 4; i++) state.cursor[i] = settle(state.cursor[i], pointer[i], 1 - Math.exp(-dt * 5));
  } else {
    state.menu = Number(menu.open);
    state.amount = 1;
    state.pulse[2] = 4;
    state.strength = 0;
    state.arrival = 1;
    state.cursor = [-1000, -1000, 0, 0];
  }
  renderer.draw(state);
  if (animated() && (now < awakeUntil || state.menu !== Number(menu.open))) pending = requestAnimationFrame(tick);
}

function wake(duration = 4800) {
  if (document.hidden || !visible || !renderer) return;
  const now = performance.now();
  awakeUntil = Math.max(awakeUntil, now + duration);
  if (!pending) {
    last = now;
    pending = requestAnimationFrame(tick);
  }
}

function resetPointer() {
  clearTimeout(idleTimer);
  pointer[0] = pointer[1] = -1000;
  pointer[2] = pointer[3] = 0;
  wake();
}

function highlight(element, focus = false) {
  const id = controls.indexOf(element);
  if (state.hover !== id) state.amount = 0;
  state.hover = id;
  state.focus = focus;
  wake();
}

function closeMenu() {
  menu.open = false;
  controls[0].focus({ preventScroll: true });
}

menu.addEventListener('toggle', () => {
  resetPointer();
  highlight(controls[0], controls[0].matches(':focus-visible'));
});
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.key === 'Escape' && menu.open) closeMenu();
  if ((event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) ||
      ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) {
    event.preventDefault();
    location.assign(search.href);
    return;
  }
  if (!menu.open || !cover.contains(document.activeElement) || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const i = links.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? links.length - 1 :
    event.key === 'ArrowDown' ? (i + 1) % links.length : (i <= 0 ? links.length : i) - 1;
  links[next].focus({ preventScroll: true });
});
controls.forEach(control => {
  control.addEventListener('focus', () => highlight(control, control.matches(':focus-visible')));
  control.addEventListener('blur', () => highlight(null));
  control.addEventListener('pointerenter', () => { if (!state.focus) highlight(control); });
  control.addEventListener('pointerleave', () => { if (!state.focus) highlight(null); });
});
document.addEventListener('focusin', event => {
  if (!cover.contains(event.target)) menu.open = false;
});

function track(event) {
  const rect = cover.getBoundingClientRect();
  pointer[0] = event.clientX - rect.left;
  pointer[1] = event.clientY - rect.top;
  pointer[2] = 2 * pointer[0] / rect.width - 1;
  pointer[3] = 2 * pointer[1] / rect.height - 1;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(resetPointer, 1200);
  wake();
}
cover.addEventListener('pointermove', event => {
  if (!animated() || menu.open || event.pointerType === 'touch' || event.target.closest('summary, nav')) return;
  track(event);
}, { passive: true });
// Only taps and clicks launch a wave. A swipe belongs to native scrolling.
cover.addEventListener('click', event => {
  if (event.target.closest('summary, nav')) return;
  if (menu.open) return closeMenu();
  if (!animated()) return;
  track(event);
  state.pulse = [pointer[0], pointer[1], 0];
  if (event.pointerType === 'touch') resetPointer();
});
cover.addEventListener('pointerleave', resetPointer);
addEventListener('blur', resetPointer);

function suspend() {
  cancelAnimationFrame(pending);
  pending = 0;
}
function layout() {
  if (!renderer) return;
  suspend();
  const frame = buildCloud(canvas, mask, controls);
  canvas.width = Math.round(frame.width * frame.ratio);
  canvas.height = Math.round(frame.height * frame.ratio);
  renderer.set(frame);
  state.menu = Number(menu.open);
  state.amount = 1;
  renderer.draw(state);
  root.dataset.flight = renderer.mode;
  wake();
}

function fallback() {
  suspend();
  delete root.dataset.flight;
  renderer = null;
  // A canvas already bound to WebGL cannot be rebound to a 2D context.
  const replacement = canvas.cloneNode(false);
  canvas.replaceWith(replacement);
  canvas = replacement;
  try {
    renderer = stillRenderer(canvas);
    layout();
  } catch {
    renderer = null; // Native disclosure and text remain available with no canvas.
  }
}

async function start() {
  const src = document.querySelector('#bird-density').href;
  [mask] = await Promise.all([
    densityMap(src).catch(() => null),
    document.fonts.load('italic 128px Instrument').catch(() => null),
  ]);
  renderer = createRenderer(canvas);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    fallback();
  }, { once: true });
  layout();
}

new ResizeObserver(() => {
  if (!renderer) return;
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(layout, 90);
}).observe(cover);
new IntersectionObserver(([entry]) => {
  // Shared edges count as intersecting even when the whole cover is above
  // the viewport, including direct visits to #reading.
  visible = entry.intersectionRatio >= .001;
  if (visible) return wake();
  suspend();
  menu.open = false;
  state.menu = 0;
  state.pulse[2] = 4;
  resetPointer();
}, { threshold: .001 }).observe(cover);
document.addEventListener('visibilitychange', () => document.hidden ? suspend() : wake());
addEventListener('pageshow', () => wake());
addEventListener('pagehide', suspend);
motion.addEventListener('change', resetPointer);

// Bookmarks shared by the previous six-scene entry still land on their scene.
if (['#lab', '#work', '#notes', '#stories', '#explore', '#intro'].includes(location.hash)) {
  location.replace(new URL(location.hash, tour.href));
} else {
  start().catch(error => {
    console.warn('Particle rendering fallback', error);
    fallback();
  }).finally(() => requestAnimationFrame(drawJournal));
}
