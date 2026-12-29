// The cover uses 12 floats per point (see cloud.js). Journal points
// use five: x, y, signed diameter, opacity and response.
function response(points, i, kind, menu) {
  if (kind < 0) return points[i + 4];
  if (kind === 8 || kind === 10) return .105; // MENU, CLOSE and the reading link
  if (kind !== 7) return 1;
  if (!menu) return points[i + 7];
  return points[i + 2] > 5 ? .12 : .34; // two compact social links
}

// Each point has an independent distance from its anchor and a velocity.
// Allocate the simulation only on pointer input. Only disturbed points need
// integration after a stroke, even when the rest of the flock is very dense.
export class Scatter {
  constructor(points, stride, radius) {
    this.points = points;
    this.stride = stride;
    this.radius = radius;
    this.active = [];
    this.last = null;
  }

  move(x, y, time = performance.now()) {
    const next = { x, y, time };
    // Keep the start of a stroke even if several events arrive before a frame.
    if (!this.previous || time - this.previous.time > 160) this.previous = next;
    this.pending = next;
  }

  leave() {
    this.pending = this.previous = null;
  }

  reset() {
    this.leave();
    this.active.length = 0;
    this.offsets = this.velocity = this.awake = null;
    this.last = null;
  }

  // Sweep a capsule between input samples. A fast pass through a thin serif
  // must still hit its points when neither end of the stroke touches the ink.
  push(next, menu) {
    const { points, stride, radius, previous: from } = this;
    const sx = next.x - from.x, sy = next.y - from.y;
    const length2 = sx * sx + sy * sy;
    const left = Math.min(from.x, next.x) - radius, right = Math.max(from.x, next.x) + radius;
    const top = Math.min(from.y, next.y) - radius, bottom = Math.max(from.y, next.y) + radius;
    this.previous = next;
    this.pending = null;
    if (!this.offsets) {
      const count = points.length / stride;
      this.offsets = new Float32Array(count * 2);
      this.velocity = new Float32Array(count * 2);
      this.awake = new Uint8Array(count);
    }
    const { offsets, velocity, awake, active } = this;
    for (let i = 0, q = 0; i < points.length; i += stride, q += 2) {
      const kind = stride === 12 ? points[i + 3] : -1;
      if (kind === 9 || (kind === 10 && menu)) continue; // Focus lines and hidden controls.
      const pos = menu && kind >= 7 ? i + 8 : i;
      const x = points[pos] + offsets[q], y = points[pos + 1] + offsets[q + 1];
      if (x < left || x > right || y < top || y > bottom) continue;
      const t = length2 ? Math.max(0, Math.min(1, ((x - from.x)*sx + (y - from.y)*sy) / length2)) : 0;
      const dx = x - from.x - sx*t, dy = y - from.y - sy*t;
      // Fine controls have a smaller contact patch and remain legible.
      const gain = response(points, i, kind, menu);
      const range = radius * Math.min(1, .065 + gain);
      const d2 = dx*dx + dy*dy;
      if (d2 >= range*range) continue;
      const distance = Math.sqrt(d2);
      const id = q >> 1;
      // Stable per-particle spin and mass break up an otherwise solid ring.
      const seed = Math.imul(id + 1, 0x9e3779b1) >>> 0;
      const spread = (seed & 65535) / 65535 - .5;
      const angle = distance < .01 ? spread * 2 * Math.PI : Math.atan2(dy, dx) + spread * 2.55;
      const ux = Math.cos(angle), uy = Math.sin(angle);
      const mass = (seed >>> 16) / 65535;
      const speed = (1 - distance / range) ** 1.65 * gain * radius *
        (gain < .5 ? 1 + 21 * mass ** 2 : 5 + 22 * mass);
      // Top up the outward component only. Successive events neither brake
      // an escaping point nor accelerate it without limit on fast displays.
      const kick = Math.max(0, speed - ux * velocity[q] - uy * velocity[q + 1]);
      velocity[q] += ux * kick;
      velocity[q + 1] += uy * kick;
      if (!awake[id]) {
        active.push(q);
        awake[id] = 1;
      }
    }
  }

  step(now, menu = false) {
    if (this.pending) this.push(this.pending, menu);
    const { offsets, velocity, awake, active } = this;
    if (!active.length) return false;
    // Exact damped spring step. The first recoil is small and the settling
    // time is independent of the display refresh rate.
    const dt = this.last === null ? 1 / 60 : Math.min(.1, Math.max(0, (now - this.last) / 1000));
    const drag = 7.4, frequency = 6.8;
    const fall = Math.exp(-drag * dt);
    const c = fall * Math.cos(frequency * dt);
    const s = fall * Math.sin(frequency * dt) / frequency;
    const stiffness = drag*drag + frequency*frequency;
    let size = 0;
    for (const q of active) {
      const x = offsets[q], y = offsets[q + 1], vx = velocity[q], vy = velocity[q + 1];
      offsets[q] = (c + drag*s)*x + s*vx;
      offsets[q + 1] = (c + drag*s)*y + s*vy;
      velocity[q] = (c - drag*s)*vx - stiffness*s*x;
      velocity[q + 1] = (c - drag*s)*vy - stiffness*s*y;
      if (Math.abs(x) + Math.abs(y) < .035 && Math.abs(vx) + Math.abs(vy) < .35) {
        offsets[q] = offsets[q + 1] = velocity[q] = velocity[q + 1] = 0;
        awake[q >> 1] = 0;
      } else {
        active[size++] = q;
      }
    }
    active.length = size;
    this.last = size ? now : null;
    return true;
  }
}
