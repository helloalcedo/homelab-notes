import { buildCloud, densityMap } from './cloud.js';
import { drawJournal } from './journal.js';
import { createRenderer, canvasRenderer } from './renderer.js';
import { Scatter } from './scatter.js';

const root = document.documentElement;
const cover = document.querySelector('.cover');
let canvas = document.querySelector('#flight');
const menu = document.querySelector('.switch');
const controls = [...document.querySelectorAll('.switch summary, #destinations a')];
const actions = [...controls, ...document.querySelectorAll('.dive')];
const links = controls.slice(1);
const search = document.querySelector('[data-route="search"]');
const tour = document.querySelector('[data-route="tour"]');
const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const tilt = [0, 0];
const state = {
  time: 0, menu: Number(menu.open), cursor: [...tilt], pulse: [0, 0, 4],
  hover: -1, amount: 0, focus: false, arrival: motion.matches ? 1 : 0,
};
let visible = true, scrollTimer;
let mask, renderer, scatter, pending = 0, last = 0, awakeUntil = 0, sizeTimer, idleTimer;
const animated = () => renderer?.mode === 'webgl' && !motion.matches;
const settle = (value, target, speed) => Math.abs(value - target) < .0005 ? target : value + (target - value) * speed;

function tick(now) {
  pending = 0;
  if (!renderer || document.hidden || !visible) return;
  const elapsed = Math.max(0, now - last);
  const dt = Math.min(.085, elapsed / 1000);
  last = now;
  if (animated()) {
    state.time += dt;
    state.pulse[2] += dt;
    // The bird has a bounded physics step. Controls use elapsed milliseconds
    // so a late frame never makes the visitor wait through extra frames.
    state.menu = menu.open ? Math.min(1, state.menu + elapsed / 420) : Math.max(0, state.menu - elapsed / 280);
    state.amount = Math.min(1, state.amount + elapsed / 125);
    state.arrival = Math.min(1, state.arrival + dt / .78);
    const blend = 1 - Math.exp(-dt * 5);
    for (let i = 0; i < 2; i++) state.cursor[i] = settle(state.cursor[i], tilt[i], blend);
  } else {
    state.menu = Number(menu.open);
    state.amount = 1;
    state.pulse[2] = 4;
    state.arrival = 1;
    state.cursor.fill(0);
  }
  if (!motion.matches) scatter.step(now, state.menu > .5);
  const moving = scatter.active.length > 0;
  renderer.draw(state, moving ? scatter.offsets : null);
  const changing = state.menu !== Number(menu.open) || state.amount < 1;
  const flying = !menu.open && (state.arrival < 1 || now < awakeUntil);
  if (moving || (animated() && (changing || flying))) {
    pending = requestAnimationFrame(tick);
  }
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
  scatter?.leave();
  clearTimeout(idleTimer);
  tilt.fill(0);
  wake();
}

function highlight(element, focus = false) {
  const id = actions.indexOf(element);
  if (state.hover !== id) state.amount = 0;
  // Fast Tab/arrow navigation can beat the last line of the menu.
  if (focus && id > 0) {
    state.menu = Number(menu.open);
    state.arrival = 1;
    state.amount = 1;
  }
  state.hover = id;
  state.focus = focus;
  wake();
}

function closeMenu() {
  menu.open = false;
  controls[0].focus({ preventScroll: true });
}

menu.addEventListener('toggle', () => {
  // A long frame before the click is not part of the transition.
  if (state.menu === 0 || state.menu === 1) last = performance.now();
  scatter?.reset();
  resetPointer();
  const current = links.includes(document.activeElement) ? document.activeElement : controls[0];
  highlight(current, current.matches(':focus-visible'));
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
actions.forEach(control => {
  control.addEventListener('focus', () => highlight(control, control.matches(':focus-visible')));
  control.addEventListener('blur', () => highlight(null));
  control.addEventListener('pointerenter', () => { if (!state.focus) highlight(control); });
  control.addEventListener('pointerleave', () => { if (!state.focus) highlight(null); });
});
document.addEventListener('focusin', event => {
  if (!cover.contains(event.target)) menu.open = false;
});

function track(event, ripple = false) {
  const rect = cover.getBoundingClientRect();
  const x = event.clientX - rect.left, y = event.clientY - rect.top;
  if (ripple) state.pulse = [x, y, 0];
  else scatter?.move(x, y);
  tilt[0] = menu.open ? 0 : 2 * x / rect.width - 1;
  tilt[1] = menu.open ? 0 : 2 * y / rect.height - 1;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(resetPointer, 1200);
  wake();
}
cover.addEventListener('pointermove', event => {
  if (motion.matches || event.pointerType === 'touch') return;
  track(event);
}, { passive: true });
// Only taps and clicks launch a wave. A swipe belongs to native scrolling.
cover.addEventListener('click', event => {
  if (event.target.closest('a[href="#reading"]')) return pauseForScroll();
  if (event.target.closest('summary, nav, a')) return;
  if (menu.open) return closeMenu();
  if (!animated()) return;
  track(event, true);
  if (event.pointerType === 'touch') resetPointer();
});
cover.addEventListener('pointerleave', resetPointer);
cover.addEventListener('pointercancel', resetPointer);
cover.addEventListener('lostpointercapture', resetPointer);
addEventListener('blur', resetPointer);
// Leave native scrolling to the compositor. Keep the last full-resolution
// frame, then resume only if the cover is still on screen.
function pauseForScroll() {
  scatter?.leave();
  if (!visible || !animated() || menu.open || state.menu) return;
  cancelAnimationFrame(pending);
  pending = 0;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(wake, 150);
}
addEventListener('scroll', pauseForScroll, { passive: true });

function suspend() {
  clearTimeout(scrollTimer);
  cancelAnimationFrame(pending);
  pending = 0;
  scatter?.reset();
}
function layout() {
  if (!renderer || !canvas.clientWidth || !canvas.clientHeight) return;
  suspend();
  const frame = buildCloud(canvas, mask, controls);
  canvas.width = Math.round(frame.width * frame.ratio);
  canvas.height = Math.round(frame.height * frame.ratio);
  renderer.set(frame);
  const radius = Math.min(110, Math.max(62, frame.bird[2] * .16));
  scatter = new Scatter(frame.data, 12, radius);
  state.menu = Number(menu.open);
  state.amount = 1;
  renderer.draw(state);
  root.dataset.flight = renderer.mode;
  wake();
}

function watchCanvas() {
  if (renderer.mode === 'webgl') {
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      fallback();
    }, { once: true });
    return;
  }
  // Canvas 2D can lose its backing store under memory pressure, too. The
  // HTML controls must stay visible until we have painted a complete frame.
  canvas.addEventListener('contextlost', () => {
    suspend();
    renderer = null;
    delete root.dataset.flight;
  });
  canvas.addEventListener('contextrestored', () => {
    try {
      renderer = canvasRenderer(canvas);
      layout();
    } catch { renderer = null; }
  });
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
    renderer = canvasRenderer(canvas);
    watchCanvas();
    layout();
  } catch {
    renderer = null; // Native disclosure and text remain available with no canvas.
  }
}

function relayout() {
  if (!renderer) return;
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(() => {
    try { layout(); } catch { fallback(); }
  }, 90);
}

async function start() {
  const study = document.querySelector('#bird-density');
  // The page carries a small copy of the same study. Even when the external
  // image stalls, it can seed the full set of individual, interactive points.
  const image = densityMap(study.href).then(data => { mask = data; relayout(); }).catch(() => {});
  const font = document.fonts?.load('italic 128px Instrument').then(relayout).catch(() => {});
  let timer;
  await Promise.race([
    Promise.all([image, font]),
    new Promise(resolve => { timer = setTimeout(resolve, 1400); }),
  ]);
  clearTimeout(timer);
  if (!mask) {
    const preview = await densityMap('data:image/jpeg;base64,' + study.dataset.preview);
    if (!mask) mask = preview;
  }
  renderer = createRenderer(canvas);
  watchCanvas();
  layout();
}

if (typeof ResizeObserver === 'function') {
  const observer = new ResizeObserver(relayout);
  observer.observe(cover);
  cover.querySelectorAll('.cover-links a').forEach(a => observer.observe(a));
} else addEventListener('resize', relayout);
if (typeof IntersectionObserver === 'function') new IntersectionObserver(([entry]) => {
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
motion.addEventListener?.('change', () => {
  scatter?.reset();
  resetPointer();
});

// Bookmarks shared by the previous six-scene entry still land on their scene.
if (['#lab', '#work', '#notes', '#stories', '#explore', '#intro'].includes(location.hash)) {
  location.replace(new URL(location.hash, tour.href));
} else if (getComputedStyle(cover).position === 'relative') {
  start().catch(() => {
    if (mask) fallback();
  }).finally(() => requestAnimationFrame(() => drawJournal(motion)));
}
