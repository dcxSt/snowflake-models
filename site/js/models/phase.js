// A crystal with a smeared-out surface: a handle on the Rust model, and how to draw it.

import { compile } from '../hex.js';
import { AIR, ICE } from '../lab.js';

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D fields; // phi, moisture, and when it froze
uniform vec2 screen;
uniform float scale, latest, moist;
uniform bool bare; // show nothing but phi
uniform float old, young, vapor; // the grays of ice and vapor
out vec4 color;

vec3 cell(ivec2 i) { return texelFetch(fields, i, 0).rgb; }

vec3 at(vec2 p) {
  p = min(abs(p) + 0.5, vec2(textureSize(fields, 0).x - 2)); // the other quarters are mirror images
  ivec2 i = ivec2(p);
  vec2 t = fract(p);
  return mix(mix(cell(i), cell(i + ivec2(1, 0)), t.x), mix(cell(i + ivec2(0, 1)), cell(i + 1), t.x), t.y);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * screen) / scale;
  vec3 here = at(p);
  float phi = here.x, edge = 1.0 - phi * phi;
  if (bare) { color = vec4(vec3(0.5 + 0.48 * phi), 1); return; }
  // light it from the upper left, as if it sloped down toward newer ice
  vec2 slope = vec2(at(p + vec2(1.5, 0)).z - at(p - vec2(1.5, 0)).z, at(p + vec2(0, 1.5)).z - at(p - vec2(0, 1.5)).z);
  slope *= min(1.0, 40.0 * length(slope) / latest) / max(length(slope), 1e-6);
  float ice = mix(old, young, clamp(here.z / latest, 0.0, 1.0)) * (0.86 + 0.22 * dot(slope, vec2(-0.6, 0.8)));
  float air = vapor * clamp(here.y / moist, 0.0, 1.0);
  color = vec4(vec3(mix(air, ice, clamp(0.5 + 2.2 * phi, 0.0, 1.0)) + 0.3 * edge * edge), 1);
}`;

let shared;

function start() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('This page needs WebGL 2, which this browser has turned off.');
  const program = compile(gl, VERTEX, FRAGMENT);
  const uniforms = new Proxy({}, { get: (known, name) => known[name] ??= gl.getUniformLocation(program, name) });
  gl.bindVertexArray(gl.createVertexArray());
  return { canvas, gl, program, uniforms };
}

export class Phase {
  /** `epsilon` is how much surface tension varies, and `facets` how fast flat facets respond. */
  constructor(model, { size = 200, epsilon = 0.2, facets = 1, moisture = 0.8, density = 1.6 }) {
    Object.assign(this, { model, size, moisture });
    this.at = model.create(size, epsilon, facets, moisture, density);
  }

  step() { this.model.step(this.at) }
  get time() { return this.model.time(this.at) }
  get arm() { return this.model.reach(this.at) }
  field(name) { return this.model.f32(this.model[name](this.at), (this.size + 2) ** 2) }

  /** `scale` is in pixels per cell. With `bare`, show phi itself. */
  draw(plate, { box = [0, 0, plate.width, plate.height], scale, bare = false }) {
    const { gl, canvas, program, uniforms } = shared ??= start();
    const w = this.size + 2, [phi, u, froze] = ['phi', 'u', 'froze'].map(name => this.field(name));
    const latest = Math.max(this.time, 1e-6);
    this.fields ??= new Float32Array(4 * w * w);
    for (let x = 0; x < w; x++) for (let y = 0; y < w; y++) {
      const from = Math.max(x, 1) * w + Math.max(y, 1), to = 4 * (y * w + x); // (cells at 0 are mirror images)
      this.fields[to] = phi[from];
      this.fields[to + 1] = u[from];
      this.fields[to + 2] = froze[from] < 0 ? latest : froze[from];
    }
    if (!this.texture) {
      this.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, w);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, w, gl.RGBA, gl.FLOAT, this.fields);

    const [x, y, width, height] = box.map(n => Math.round(n * plate.sharpness));
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.uniform2f(uniforms.screen, width, height);
    gl.uniform1f(uniforms.scale, scale * plate.sharpness);
    gl.uniform1f(uniforms.latest, latest);
    gl.uniform1f(uniforms.moist, this.moisture);
    gl.uniform1i(uniforms.bare, bare);
    gl.uniform1f(uniforms.old, ICE.old / 255);
    gl.uniform1f(uniforms.young, ICE.new / 255);
    gl.uniform1f(uniforms.vapor, AIR / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    plate.pen.save();
    plate.pen.setTransform(1, 0, 0, 1, 0, 0);
    plate.pen.drawImage(canvas, 0, canvas.height - height, width, height, x, y, width, height);
    plate.pen.restore();
  }

  /** Read off phi and the moisture along the line from the middle to the tip of an arm. */
  profile(name) {
    const w = this.size + 2, field = this.field(name);
    return Array.from({ length: this.size }, (_, i) => field[(i + 1) * w + 1]);
  }

  discard() {
    this.model.discard(this.at);
    if (this.texture) shared.gl.deleteTexture(this.texture);
  }
}

/** The outline with the least surface energy when surface tension is 1 + epsilon * cos(6 * angle). */
export function restShape(epsilon) {
  const tension = a => 1 + epsilon * Math.cos(6 * a), slope = a => -6 * epsilon * Math.sin(6 * a);
  // Past 1/35 the directions close to a corner are skipped.
  let skipped = 0;
  if (epsilon > 1 / 35) {
    skipped = 0.001;
    while (-slope(skipped) / Math.tan(skipped) > tension(skipped)) skipped += 0.001;
  }
  const points = [];
  for (let k = 0; k < 6; k++) for (let i = 0; i <= 60; i++) {
    const a = k * Math.PI / 3 + skipped + (Math.PI / 3 - 2 * skipped) * i / 60;
    points.push([tension(a) * Math.cos(a) - slope(a) * Math.sin(a), tension(a) * Math.sin(a) + slope(a) * Math.cos(a)]);
  }
  return points;
}

/** A crystal for a row of small plates. It stops when its arms are `limit` cells long. */
export function panel(model, { limit, size = Math.round(1.25 * limit), epsilon, facets, moisture, density, longest = Infinity, ...rest }) {
  let crystal;
  return {
    start() { crystal?.discard(); crystal = new Phase(model, { size, epsilon, facets, moisture, density }) },
    grow() { crystal.step(); return crystal.arm < limit && crystal.time < longest },
    progress: () => crystal.arm / limit,
    draw(plate) { crystal.draw(plate, { scale: plate.side / 2 / (1.12 * limit) }) },
    ...rest,
  };
}
