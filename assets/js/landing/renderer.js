import { vertex, fragment } from './shaders.js';
import { inkRenderer } from './ink-renderer.js';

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

// Keep the geometry on the GPU. Only the spring offsets change with a stroke.
function displacementBuffer(gl, program) {
  const attribute = gl.getAttribLocation(program, 'displacement');
  const buffer = gl.createBuffer();
  return offsets => {
    if (!offsets) {
      gl.disableVertexAttribArray(attribute);
      gl.vertexAttrib2f(attribute, 0, 0);
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
  };
}

function pointRenderer(gl) {
  const program = createProgram(gl);
  const displace = displacementBuffer(gl, program);
  gl.useProgram(program);
  const locations = {};
  for (const name of ['viewport', 'bird', 'water', 'cursor', 'pulse', 'clock', 'ui']) {
    locations[name] = gl.getUniformLocation(program, name);
  }
  const geometry = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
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
      gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
      gl.bufferData(gl.ARRAY_BUFFER, frame.data, gl.STATIC_DRAW);
    },
    draw(state, offsets) {
      displace(offsets);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(locations.clock, state.time, state.menu, ratio, portrait);
      gl.uniform2fv(locations.cursor, state.cursor);
      gl.uniform3fv(locations.pulse, state.pulse);
      gl.uniform4f(locations.ui, state.hover, state.amount, state.focus ? 1 : 0, state.arrival);
      gl.drawArrays(gl.POINTS, 0, count);
    },
  };
}

// With WebGL unavailable, draw the same points and spring offsets in 2D.
export function canvasRenderer(canvas) {
  const ink = inkRenderer(canvas);
  if (!ink) throw Error('No canvas renderer');
  let frame;
  return {
    mode: 'canvas',
    set(value) {
      frame = value;
      ink.set(frame.width, frame.height);
    },
    draw({ menu, hover, focus }, offsets) {
      const { data, portrait } = frame;
      ink.clear();
      for (let i = 0, q = 0; i < data.length; i += 12, q += 2) {
        const kind = data[i + 3], group = data[i + 2];
        if (kind === 9 && (hover !== group || !(group ? menu : focus))) continue;
        if (kind === 10 && menu) continue;
        const alt = (kind === 7 || kind === 8) && menu;
        const x = data[i + (alt ? 8 : 0)] + (offsets ? offsets[q] : 0);
        const y = data[i + (alt ? 9 : 1)] + (offsets ? offsets[q + 1] : 0);
        const d = data[i + (alt ? 10 : 4)] * .89;
        let light = data[i + (alt ? 11 : 5)];
        if (menu && kind < 5) light *= portrait ? .105 : .34;
        if ((alt || kind === 8 || kind === 10) && hover === group) light *= 1.28;
        ink.dot(x, y, -d, Math.min(1, light));
      }
      ink.paint();
    },
  };
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
  return gl ? pointRenderer(gl) : canvasRenderer(canvas);
}
