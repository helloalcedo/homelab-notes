// Each vertex is an independent point. The mask never reaches the GPU.
export const vertex = `
precision highp float;
attribute vec4 position;
attribute vec4 material;
attribute vec4 target;
attribute vec2 displacement;
uniform vec2 viewport;
uniform vec4 bird;
uniform vec4 water;
uniform vec2 cursor;
uniform vec3 pulse;
uniform vec4 clock;
uniform vec4 ui;
varying mediump vec2 intensity;

mat2 turn(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, s, -s, c);
}
void main() {
  vec2 xy = position.xy;
  float kind = position.w;
  float radius = material.x, light = material.y, seed = material.z, reach = material.w;
  float time = clock.x, menu = clock.y, ratio = clock.z, portrait = clock.w;
  float phase = 6.2831853 * seed;
  float unit = min(bird.z, bird.w);
  float exposure = 1.0;
  if (kind < 4.5) {
    // Project a shallow 3D sculpture. The two shoulders have opposite depth,
    // and each wing rotates around its own axis with a lag at the wrist.
    vec3 p = vec3(xy - bird.xy, position.z);
    if (kind > .5 && kind < 2.5) {
      float nearWing = 1.0 - step(1.5, kind);
      vec3 anchor = mix(vec3(.417, .492, -.032), vec3(.455, .56, .038), nearWing) * bird.zwz;
      vec3 delta = p - anchor;
      vec2 lift = vec2(-.338, .941);
      float span = dot(delta.xy, lift);
      float beat = sin(time * 1.68 - reach * .82) + .32 * sin(time * 3.36 - reach * 1.1);
      float feather = sin(time * 2.74 + dot(p.xy / unit, vec2(19.,14.)));
      float angle = (beat * .088 + feather * .019 * reach + cursor.y * .05)
                  * smoothstep(.0,.65,reach) * (nearWing * 2.0 - 1.0);
      vec2 swung = turn(angle) * vec2(span, delta.z);
      p.xy += lift * (swung.x - span);
      p.z = anchor.z + swung.y;
    } else if (kind < 3.5 && kind > 2.5) {
      p.y += unit * .012 * sin(time * 1.68 - reach * .3) * reach;
    } else if (kind > 3.5) {
      p.xy += vec2(sin(phase + .72 * time), cos(phase + .53 * time)) * (.015 + reach * .02) * unit;
      light *= .72 + .27 * sin(phase * 3. + time * 1.5);
    }
    vec2 center = bird.zw * vec2(.42, .57);
    p.xy -= center;
    p.xz = turn(cursor.x * .103 + .014 * sin(time * .67)) * p.xz;
    p.yz = turn(-cursor.y * .08 + .008 * cos(time * 1.17)) * p.yz;
    p.xy = turn(.008 * sin(time * .85)) * p.xy;
    float perspective = 1.0 / (1.0 - .065 * p.z / unit);
    xy = bird.xy + center + p.xy * perspective;
    xy.y += unit * .009 * sin(time * 1.68 + .45);
    // Subpixel shimmer must not erase the small channels between feathers.
    float jitter = min(viewport.x, viewport.y) <= 540. ? .32 / ratio : .44;
    xy += vec2(sin(phase + time), cos(phase - time)) * jitter;
    // The outer barbs settle from a gentle current on entry and loosen
    // again as the navigation takes focus. The head stays in sharp focus.
    float settling = 1. - smoothstep(0., 1., ui.w);
    float scatter = max(menu, .52 * settling) * smoothstep(.4, 1.05, reach) * seed * seed * seed;
    float glint = 1. - smoothstep(0., .18, abs(1.32 * ui.w - reach - .12));
    light *= 1. + .4 * glint * reach * (1. - menu);
    xy += (vec2(.21, -.1) + .24 * vec2(cos(phase * 9.), sin(phase * 9.))) * scatter * unit;
    light *= 1.0 + .13 * sin(phase + time * 2.4);
    float foil = .23 + .19 * smoothstep(.28, .88, reach);
    if (kind > 3.5) foil = .79;
    light *= mix(1., mix(foil, .105, portrait), menu);
    exposure = mix(1., .12, menu);
  } else if (kind < 6.5) {
    vec2 v = xy - water.xy;
    float strike = max(0., 1. - abs(pulse.z - reach * 1.34) * 8.);
    if (kind < 5.5) {
      float wave = sin(time * 2.65 - reach * 21.);
      xy = water.xy + v * (1. + .032 * wave + .011 * sin(time * 1.2 + phase) + .028 * strike);
      xy.y += .9 * sin(time * 1.5 + v.x * .019) + 1.8 * strike * position.z;
      light *= (.82 + .18 * wave) * (.72 + .28 * sin(phase - time * 3.));
      light *= 1. + 1.3 * strike;
    } else {
      xy.x += sin(time * 1.7 + phase) * reach * unit * .028;
      xy.y += 1.3 * sin(phase + time);
      light *= .57 + .43 * sin(phase + time * 2.8);
    }
    light *= 1. - .43 * menu;
  } else if (kind < 8.5) {
    float label = step(7.5, kind);
    // Let each line arrive together. Reversing the disclosure retraces
    // exactly the same arc, including during a rapid second click.
    float delay = .11 * clamp((position.z - 1.) / 6., 0., 1.) + .045 * seed;
    float t = smoothstep(delay, .78 + delay, menu);
    if (label > .5) t = smoothstep(.04, .76, menu);
    float curve = sin(t * 3.14159265);
    vec2 dist = target.xy - xy;
    vec2 drift = vec2(sin(phase * 2.7 + xy.y * .04), cos(phase * 1.9 + xy.x * .02));
    xy = mix(xy, target.xy, t) + curve * (vec2(-dist.y, dist.x) * .076 + drift * mix(.016 * unit, 1.2, label));
    radius = mix(radius, target.z, t);
    light = mix(light, target.w, t) * (1. - .14 * curve);
    light *= 1. - .115 * smoothstep(1.2, 1.7, radius);
    exposure = (1. - label) * (1. - menu) * .65;
    float selected = (1.0 - step(.2, abs(ui.x - position.z))) * max(t, label);
    light *= 1. + selected * ui.y * .28;
  } else if (kind < 9.5) {
    float selected = 1.0 - step(.2, abs(ui.x - position.z));
    light *= selected * (1. - smoothstep(ui.y - .015, ui.y + .015, reach));
    light *= position.z > .5 ? menu : ui.z;
    exposure = 0.;
  } else {
    // The central drop leads. The outer points lag and settle into two
    // short strokes once, leaving the direction visible at rest.
    float t = smoothstep(.21 + .19 * reach, .77 + .23 * reach, ui.w);
    float sweep = 4. * t * (1. - t);
    xy = mix(target.xy, xy, t);
    xy.x += sweep * (seed - .5) * min(.04 * unit, 24.);
    xy.y += sweep * (1. - reach) * min(.021 * unit, 12.);
    float selected = 1. - step(.2, abs(ui.x - position.z));
    light *= (1. - smoothstep(.0, .35, menu)) * (.55 + .45 * t + selected * ui.y * .28);
    exposure = 0.;
  }

  // The spring offset follows the animated wing or current menu glyph.
  xy += displacement;
  if (exposure > 0. && pulse.z < 1.6) {
    float zone = clamp(unit * .21, 65., 168.);
    vec2 d = xy - pulse.xy;
    float f = length(d);
    float arrival = pulse.z - f / (unit * 1.45);
    float wave = smoothstep(-.14, .05, arrival) * (1. - smoothstep(.05, .55, arrival));
    float falloff = (1. - smoothstep(.0, .96, pulse.z)) * wave * exposure;
    xy += turn(seed - .5) * d / max(1., f) * cos((arrival - .04) * 10.) * falloff * zone * (.13 + seed * .29);
    light *= 1. + falloff * .8;
  }
  float size = radius * ratio;
  gl_Position = vec4(xy / viewport * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  float plumage = 1. - step(3.5, kind);
  gl_PointSize = max(1.5, size * mix(1.25, 2.9, plumage));
  intensity = vec2(light * min(1., size * .99), plumage);
}
`;

export const fragment = `
precision mediump float;
varying mediump vec2 intensity;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  float dotLight = 1.0 - smoothstep(.14, .98, r2);
  float featherLight = .77 * exp(-18. * r2) + .196 * exp(-3.6 * r2);
  float luma = intensity.x * mix(dotLight, featherLight, intensity.y);
  gl_FragColor = vec4(vec3(luma), luma);
}
`;
