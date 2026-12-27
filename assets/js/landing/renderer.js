import { vertex, fragment } from './shaders.js';

const background = 3 / 255;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  return program;
}

function pointRenderer(gl) {
  const program = createProgram(gl);
  gl.useProgram(program);
  const locations = {};
  for (const name of ['viewport', 'bird', 'water', 'cursor', 'pulse', 'clock', 'ui']) {
    locations[name] = gl.getUniformLocation(program, name);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (const [i, name] of ['position', 'material', 'target'].entries()) {
    const slot = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 48, i * 16);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(background, background, background, 1);
  let count, ratio, portrait;
  return {
    mode: 'webgl',
    set(frame) {
      count = frame.data.length / 12;
      ratio = frame.ratio;
      portrait = Number(frame.portrait);
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.uniform2f(locations.viewport, frame.width, frame.height);
      gl.uniform4fv(locations.bird, frame.bird);
      gl.uniform4fv(locations.water, frame.water);
      gl.bufferData(gl.ARRAY_BUFFER, frame.data, gl.STATIC_DRAW);
    },
    draw(state) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(locations.clock, state.time, state.menu, ratio, portrait);
      gl.uniform4fv(locations.cursor, state.cursor);
      gl.uniform4f(locations.pulse, state.pulse[0], state.pulse[1], state.pulse[2], state.strength);
      gl.uniform4f(locations.ui, state.hover, state.amount, state.focus ? 1 : 0, state.arrival);
      gl.drawArrays(gl.POINTS, 0, count);
    },
  };
}

// Static point plotting for browsers with no WebGL. Use the same measured
// positions and brightness, and only repaint on navigation, focus or resize.
export function stillRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw Error('No canvas renderer');
  let frame;
  return {
    mode: 'canvas',
    set(value) { frame = value; },
    draw({ menu, hover, focus }) {
      const { width, height, data, ratio, portrait } = frame;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#030303';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < data.length; i += 12) {
        const kind = data[i + 3], group = data[i + 2];
        if (kind === 9 && (!focus || hover !== group)) continue;
        const alt = (kind === 7 || kind === 8) && menu;
        const x = data[i + (alt ? 8 : 0)], y = data[i + (alt ? 9 : 1)];
        const d = data[i + (alt ? 10 : 4)] * .89;
        let light = data[i + (alt ? 11 : 5)];
        if (menu && kind < 5) light *= portrait ? .105 : .34;
        if (alt && hover === group) light *= 1.28;
        ctx.globalAlpha = Math.min(1, light);
        ctx.fillRect(x - d / 2, y - d / 2, d, d);
      }
    },
  };
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
  return gl ? pointRenderer(gl) : stillRenderer(canvas);
}
