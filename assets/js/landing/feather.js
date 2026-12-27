import { randomGenerator, smooth, TAU } from '../morph.js';

// The shaft is a pair of connected cubic curves. A cross-section
// turns with the shaft so the vanes can taper and curl around its tip.
function shaft(t) {
  const root = t < .55;
  const u = root ? t / .55 : (t - .55) / .45;
  const v = 1 - u;
  const curve = (a, b, c, d) => a * v**3 + 3 * b * v*v * u + 3 * c * v * u*u + d * u**3;
  return root ? [curve(18, 96, 208, 316), curve(523, 432, 397, 308)] :
    [curve(316, 417, 540, 483), curve(308, 216, 51, 16)];
}

export function paintFeather(ctx) {
  const random = randomGenerator(3245);
  const noise = () => random() + random() - 1;
  // Deposit each point's coverage in a single white alpha layer. This also
  // keeps subpixel strands visible when the feather is only 110px wide.
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
  function dot(x, y, z, size, power) {
    const scale = 1 / (1 - z / 1450);
    const d = size * scale * width / 560;
    const left = (286 + (x - 286) * scale) * width / 560 - d / 2;
    const top = (270 + (y - 270) * scale) * height / 540 - d / 2;
    for (let j = Math.max(0, Math.floor(top)); j < top + d && j < height; j++) {
      const weight = power * (Math.min(top + d, j + 1) - Math.max(top, j));
      for (let i = Math.max(0, Math.floor(left)); i < left + d && i < width; i++) {
        const a = 4 * (j * width + i) + 3;
        pixels[a] += (255 - pixels[a]) * weight * (Math.min(left + d, i + 1) - Math.max(left, i));
      }
    }
  }
  // Neighbouring barbs fan out together. At the hollow base their ends
  // separate into down, while the outer vanes form longer, tighter strands.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 460; i++) {
      const t = .095 + (i + random()) * .9 / 460;
      const down = 1 - smooth(.18, .47, t);
      const band = t * 6.15 + side * .21 + .118 * Math.sin(24 * t + side);
      const split = band % 1 - .5;
      const lobe = Math.cos(TAU * split);
      const light = (.11 + random() ** 2 * .44) * (1 - smooth(.90, 1, t));
      const spread = Math.sin((t - .06) / .94 * Math.PI) ** .89
        * (1 - .20 * smooth(.54, .86, t)) * (1 - .53 * smooth(.81, .982, t));
      const fringe = down * (23 + noise() * 97);
      const length = spread * (108 + (8 * lobe + 4 * noise()) * (1 - smooth(.65, .97, t)) + fringe);
      const taper = 1 - smooth(.67, 1, t);
      const sweep = (.137 + .008 * noise() + down * (.008 + .136 * noise())) * Math.sin(Math.PI * t) ** .95;
      const curl = .018 * Math.sin(29 * t + side) + down * .078 * noise();
      const [x0, y0] = shaft(t), [x1, y1] = shaft(t + .001);
      const angle = Math.atan2(y1 - y0, x1 - x0);
      const nx = Math.sin(angle) * side, ny = -Math.cos(angle) * side;
      const count = Math.max(14, Math.round(1.08 * Math.hypot(680 * sweep, length)));
      for (let j = 0; j < count; j++) {
        const u = (j + random()) / count;
        const bend = Math.sin(u * Math.PI);
        const v = t + sweep * u * (.46 + .54 * u**2) * (.53 + .47 * taper)
          + taper * (curl * bend - split * .035 * u**3);
        const [ax, ay] = shaft(Math.min(v, 1));
        const offset = length * (u + (1.05 + .27 * lobe) * u*u * (1 - u)
          + (.021 + .066 * down) * Math.sin(TAU * u));
        const z = (side * 13 + 12 * lobe) * bend * spread + .17 * offset;
        const x = ax + nx * offset + .69 * noise(), y = ay + ny * offset + .69 * noise();
        const rim = u ** 10 + (1 - u) ** 6;
        dot(x, y, z, .55 + random() * .95, light * (.45 + rim * 1.02) * (.5 + random()));
        if (random() < .044) {
          const drift = random() ** 2 * 116;
          dot(x + noise() * drift, y + noise() * drift, z, .76 + random() * 1.32, .13 + .69 * random());
        }
      }
    }
  }
  // A fine bright ridge and a soft halo, thinning to a single point.
  for (let i = 0; i < 10500; i++) {
    const t = random();
    const [x, y] = shaft(t);
    const radius = (1 - t) * smooth(0, .064, t) * (random() < .34 ? 10 : 3.6);
    dot(x + noise() * radius, y + noise() * radius, 0, .61 + .92 * random(), (.17 + .57 * random()) * (1 - smooth(.73, 1, t)));
  }
  ctx.putImageData(image, 0, 0);
}
