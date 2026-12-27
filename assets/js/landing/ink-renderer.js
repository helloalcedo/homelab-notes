// A white particle layer for the journal and non-WebGL cover. Accumulate
// subpixel coverage directly instead of making a draw call per grain.
export function inkRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let image, pixels, width, height, sx, sy;
  let x0, y0, x1, y1, previous;

  function set(w, h) {
    width = canvas.width;
    height = canvas.height;
    sx = width / w;
    sy = height / h;
    image = ctx.createImageData(width, height);
    pixels = image.data;
  }

  // Redraw both the previous and current positions. Clip every dot to
  // the cleared pixels, or their stationary neighbours will brighten.
  function clear(bounds) {
    if (bounds) {
      const old = previous || bounds;
      // One device pixel covers canvas dimension rounding at fractional DPR.
      x0 = Math.max(0, Math.floor(Math.min(old.left, bounds.left) * sx) - 1);
      y0 = Math.max(0, Math.floor(Math.min(old.top, bounds.top) * sy) - 1);
      x1 = Math.min(width, Math.ceil(Math.max(old.right, bounds.right) * sx) + 1);
      y1 = Math.min(height, Math.ceil(Math.max(old.bottom, bounds.bottom) * sy) + 1);
      if (x1 > x0) {
        for (let y = y0; y < y1; y++) pixels.fill(0, (y * width + x0) * 4, (y * width + x1) * 4);
      }
    } else {
      x0 = y0 = 0;
      x1 = width;
      y1 = height;
      pixels.fill(0);
    }
    previous = bounds;
  }

  function dot(x, y, size, light) {
    x *= sx;
    y *= sy;
    // Negative diameters use square coverage for the strands of the feather.
    const d = Math.abs(size) * sx;
    const l = x - d / 2, t = y - d / 2;
    if (l >= x1 || t >= y1 || l + d <= x0 || t + d <= y0) return;
    const r = Math.min(x1, l + d), b = Math.min(y1, t + d);
    const start = Math.max(x0, Math.floor(l));
    for (let j = Math.max(y0, Math.floor(t)); j < b; ++j) {
      const dy = j + .5 - y;
      const strip = (Math.min(t + d, j + 1) - Math.max(t, j)) * light;
      for (let i = start; i < r; ++i) {
        const a = (j * width + i) * 4;
        let alpha;
        if (size < 0) {
          alpha = strip * (Math.min(l + d, i + 1) - Math.max(l, i));
        } else {
          const dx = i + .5 - x;
          const edge = .5 * (d + 1) - Math.sqrt(dx * dx + dy * dy);
          if (edge <= 0) continue;
          alpha = light * Math.min(1, edge) * Math.min(1, d);
        }
        pixels[a] = pixels[a + 1] = pixels[a + 2] = 255;
        pixels[a + 3] += (255 - pixels[a + 3]) * alpha;
      }
    }
  }
  return {
    set, clear, dot,
    paint() {
      if (x1 > x0 && y1 > y0) ctx.putImageData(image, 0, 0, x0, y0, x1 - x0, y1 - y0);
    },
  };
}
