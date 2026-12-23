// Draws a hexagonal grid. One WebGL canvas, off the page, serves every plate that needs it.

import { ICE } from './lab.js';

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D froze, vapor;
uniform vec2 screen, center;  // in pixels, and the point in the middle, in cells
uniform float scale;          // pixels per cell
uniform float now, latest;    // ice that froze after \`now\` isn't drawn, and \`latest\` is the lightest
uniform float haze, relief, hot;
uniform vec3 old, young, air;
out vec4 color;

const vec2 NEAR[6] = vec2[](vec2(1, 0), vec2(0, 1), vec2(-1, 1), vec2(-1, 0), vec2(0, -1), vec2(1, -1));

// cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2
vec2 place(vec2 c) { return vec2(c.x + 0.5 * c.y, 0.8660254 * c.y); }

vec2 cell(vec2 p) {
  vec3 c = vec3(p.x - p.y * 0.57735027, p.y * 1.15470054, 0);
  c.z = -c.x - c.y;
  vec3 r = round(c), d = abs(r - c);
  if (d.x > d.y && d.x > d.z) r.x = -r.y - r.z; else if (d.y > d.z) r.y = -r.x - r.z;
  return r.xy;
}

float when(vec2 c) {
  ivec2 size = textureSize(froze, 0), i = ivec2(c) + size / 2;
  if (min(i.x, i.y) < 0 || i.x >= size.x || i.y >= size.y) return -1.0;
  float t = texelFetch(froze, i, 0).r;
  return t > now ? -1.0 : t;
}

vec3 look(vec2 c) {
  float t = when(c);
  if (t < 0.0) {
    if (haze <= 0.0) return vec3(0.027, 0.043, 0.067);
    ivec2 size = textureSize(vapor, 0);
    return air * clamp(texelFetch(vapor, clamp(ivec2(c) + size / 2, ivec2(0), size - 1), 0).r * haze, 0.0, 1.4);
  }
  if (hot > 0.0 && t > now - hot) return vec3(1.0, 0.62, 0.33);
  vec3 ice = mix(old, young, clamp(t / latest, 0.0, 1.0));
  if (relief <= 0.0) return ice;
  // light it from the upper left, as if every arm were a ridge that slopes toward newer ice
  vec2 slope = vec2(0);
  for (int k = 0; k < 6; k++) {
    float other = when(c + NEAR[k]);
    slope += place(NEAR[k]) * (other < 0.0 ? 1.0 : sign(other - t) * min(1.0, abs(other - t) / 12.0));
  }
  float light = 0.5 * tanh(2.0 * relief * dot(slope, vec2(-0.09, -0.16)));
  return light > 0.0 ? mix(ice, vec3(1), light) : mix(ice, 0.35 * old, -light);
}

vec3 at(vec2 p) {
  vec2 c = cell(p), v = p - place(c);
  // blend with the cell across the nearest edge, so that edges come out smooth
  float closest = -1.0;
  vec2 across;
  for (int k = 0; k < 6; k++) {
    float d = dot(v, place(NEAR[k]));
    if (d > closest) { closest = d; across = NEAR[k]; }
  }
  float gap = (0.5 - closest) * scale;
  vec3 seen = look(c);
  if (gap < 0.5) seen = mix(seen, look(c + across), 0.5 - gap);
  if (scale > 9.0) seen *= 1.0 - 0.35 * smoothstep(1.3, 0.3, gap) * smoothstep(9.0, 20.0, scale);
  return seen;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x - 0.5 * screen.x, 0.5 * screen.y - gl_FragCoord.y);
  // where cells are hardly bigger than a pixel, look in more than one spot
  float n = scale < 1.6 ? 3.0 : scale < 3.2 ? 2.0 : 1.0;
  vec3 total = vec3(0);
  for (float i = 0.0; i < n; i++) for (float j = 0.0; j < n; j++) {
    total += at((p + (vec2(i, j) + 0.5) / n - 0.5) / scale + center);
  }
  color = vec4(total / (n * n), 1);
}`;

let shared;

function start() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('This page needs WebGL 2, which this browser has turned off.');
  const program = compile(gl, VERTEX, FRAGMENT);
  const uniforms = new Proxy({}, { get: (known, name) => known[name] ??= gl.getUniformLocation(program, name) });
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  return { canvas, gl, program, uniforms };
}

export function compile(gl, ...sources) {
  const program = gl.createProgram();
  sources.forEach((source, i) => {
    const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  return program;
}

/** One grid of cells, kept on the graphics card. */
export class HexGrid {
  constructor() { this.textures = {} }

  /** Send a square array of numbers, `width` on a side. The middle one is cell (0, 0). */
  send(name, numbers, width) {
    const { gl } = shared ??= start();
    if (!(numbers instanceof Float32Array)) {
      if (this.buffer?.length !== numbers.length) this.buffer = new Float32Array(numbers.length);
      this.buffer.set(numbers);
      numbers = this.buffer;
    }
    let texture = this.textures[name];
    if (texture?.width !== width) {
      if (texture) gl.deleteTexture(texture.id);
      texture = this.textures[name] = { id: gl.createTexture(), width };
      gl.bindTexture(gl.TEXTURE_2D, texture.id);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, width, width);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture.id);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, width, gl.RED, gl.FLOAT, numbers);
  }

  /**
   * Draw it on a plate. `scale` is in CSS pixels per cell, `center` the point in the middle.
   * `box` limits it to a part of the plate.
   */
  draw(plate, { scale, center = [0, 0], now = 1e30, latest = 1, haze = 0, relief = 0, hot = 0,
                colors = ICE, air = [38, 52, 70], box = [0, 0, plate.width, plate.height] }) {
    const { gl, canvas, program, uniforms } = shared ??= start();
    const s = plate.sharpness;
    const [x, y, width, height] = box.map(n => Math.round(n * s));
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    ['froze', 'vapor'].forEach((name, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, (this.textures[name] ?? this.textures.froze).id);
      gl.uniform1i(uniforms[name], unit);
    });
    gl.uniform2f(uniforms.screen, width, height);
    gl.uniform2f(uniforms.center, ...center);
    for (const [name, value] of Object.entries({ scale: scale * s, now, latest: Math.max(latest, 1e-9), haze, relief, hot })) {
      gl.uniform1f(uniforms[name], value);
    }
    for (const [name, value] of Object.entries({ old: colors.old, young: colors.new, air })) {
      gl.uniform3f(uniforms[name], ...value.map(c => c / 255));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    plate.pen.save();
    plate.pen.setTransform(1, 0, 0, 1, 0, 0);
    plate.pen.drawImage(canvas, 0, canvas.height - height, width, height, x, y, width, height);
    plate.pen.restore();
  }

  discard() {
    for (const { id } of Object.values(this.textures)) shared.gl.deleteTexture(id);
    this.textures = {};
  }
}

/** The cell (q, r), and not rounded, at a point given in cells from the middle. */
export const cellAt = (x, y) => [x - y / 3 ** 0.5, y * 2 / 3 ** 0.5];
export const placeOf = (q, r) => [q + r / 2, r * 3 ** 0.5 / 2];
