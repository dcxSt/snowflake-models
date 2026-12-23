// Draws a crystal in three dimensions. The models grow one wedge of it, and the graphics card
// stamps out the copies. One WebGL canvas, off the page, serves every plate that needs it.

import { compile } from './hex.js';
import { ICE, number } from './lab.js';

const VERTEX = `#version 300 es
in vec4 place;  // the middle of a cell, and which of its faces this is: 0 to 5 are the sides, 6 is
                // the top and 7 the bottom
in vec4 lean;   // the way the surface leans around here, and how much ice is nearby
in float froze; // when the cell froze, from 0 to 1
uniform mat3 turn;
uniform vec2 scale;
uniform float middle, far, deep;
uniform int copy;
out vec3 spot, seen, normal;
flat out vec3 face;
out float age, crowd;

const float HALF = 0.5005; // a hair more than half a cell, so that no light gets in between

vec3 copied(vec3 p) {
  if (copy % 2 == 1) p.y = -p.y;
  if (copy >= 12) p.z = -p.z;
  float a = radians(60.0 * float(copy / 2 % 6));
  return vec3(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a), p.z);
}

void main() {
  int side = int(place.w), corner = gl_VertexID;
  vec3 p = place.xyz, up = vec3(0, 0, side == 6 ? 1 : -1);
  float angle;
  if (side < 6) {
    corner = min(corner, 3);
    angle = 60.0 * float(side) + (corner % 2 == 0 ? -30.0 : 30.0);
    p.z += corner < 2 ? -HALF : HALF;
    up = vec3(cos(radians(60.0 * float(side))), sin(radians(60.0 * float(side))), 0);
  } else {
    angle = 60.0 * float(int[](0, 1, 5, 2, 4, 3)[corner]) + 30.0; // a hexagon in four triangles
    p.z += HALF * up.z;
  }
  p.xy += HALF / cos(radians(30.0)) * vec2(cos(radians(angle)), sin(radians(angle)));
  spot = copied(p) - vec3(0, 0, middle);
  seen = turn * spot;
  face = turn * copied(up);
  normal = turn * copied(lean.xyz);
  crowd = lean.w;
  age = froze;
  float w = 1.0 - seen.z / far;
  gl_Position = vec4(seen.xy * scale, -seen.z / deep * w, w);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec3 spot, seen, normal;
flat in vec3 face;
in float age, crowd;
uniform mat3 turn;
uniform float middle, far;
uniform bool cut;
uniform float old, young; // the grays of ice
uniform sampler2D rings; // when the cells in the plane of the cut froze
out vec4 color;

void main() {
  vec3 eye = normalize(vec3(-seen.xy, far - seen.z));
  if (cut) {
    if (spot.y < 0.0) discard;
    vec3 back = eye * turn; // the way back to the eye
    if (back.y < 0.0) {
      // It leads through the cut. If there is ice at that spot, then that is what we see.
      vec3 on = spot - back * (spot.y / back.y);
      ivec2 size = textureSize(rings, 0);
      ivec2 cell = ivec2(round(on.xz + vec2(0, middle))) + size / 2;
      float t = cell == clamp(cell, ivec2(0), size - 1) ? texelFetch(rings, cell, 0).r : -1.0;
      if (t >= 0.0) { color = vec4(vec3(mix(old, young, t)), 1); return; }
    }
  }
  vec3 n = normalize(0.3 * face + normal), lamp = normalize(vec3(-0.62, 0.66, 0.3));
  float light = max(dot(n, lamp), 0.0);
  float sky = 0.5 + 0.5 * dot(n, normalize(vec3(0.5, -0.2, 0.8)));
  float edge = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
  float glint = pow(max(dot(n, normalize(lamp + eye)), 0.0), 40.0);
  float open = 1.0 - smoothstep(0.25, 0.85, crowd);
  float ice = mix(old, young, 0.25 + 0.75 * age);
  float lit = (1.05 * light + 0.4 * sky * sky) * (0.25 + 0.75 * open);
  lit /= pow(1.0 + lit * lit * lit, 1.0 / 3.0); // like film, it takes a lot of light to get to white
  color = vec4(vec3(mix(0.05, ice, lit) + 0.2 * edge * open + 0.2 * glint), 1);
}`;

const SIDES = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]; // at 0, 60, 120 ... degrees
const TALL = 3 ** 0.5 / 2; // from one row of cells to the next
const NUMBERS = 9; // for each face

/** The models compute only the cells with q >= r >= 0. This is where they keep the one like (q, r). */
const index = (q, r) => {
  const [a, b, c] = [Math.abs(q), Math.abs(r), Math.abs(q + r)];
  const ring = Math.max(a, b, c);
  return ring + (ring >> 1) * (ring - 1 >> 1) + Math.min(a, b, c);
};

let shared;

function start() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) throw new Error('This page needs WebGL 2, which this browser has turned off.');
  const program = compile(gl, VERTEX, FRAGMENT);
  const uniforms = new Proxy({}, { get: (known, name) => known[name] ??= gl.getUniformLocation(program, name) });
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  return { canvas, gl, program, uniforms };
}

class Solid {
  /** `columns` are the [q, r] of the wedge, one after another. With `mirror`, layer 0 is the middle. */
  constructor(columns, layers, mirror) {
    const { gl, program } = shared ??= start();
    Object.assign(this, { columns: columns.slice(), layers, mirror, faces: new Float32Array(NUMBERS * 4096), count: 0 });
    this.rings = columns.at(-2) + columns.at(-1);
    this.buffer = gl.createBuffer();
    this.array = gl.createVertexArray();
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    let offset = 0;
    for (const [name, size] of [['place', 4], ['lean', 4], ['froze', 1]]) {
      const where = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(where);
      gl.vertexAttribPointer(where, size, gl.FLOAT, false, 4 * NUMBERS, 4 * offset);
      gl.vertexAttribDivisor(where, 1);
      offset += size;
    }
    this.section = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.section);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Find every face that touches the air. `froze` is when each cell froze, or -1. */
  build(froze, latest, radius, height) {
    const { columns, layers, mirror } = this;
    latest = Math.max(latest, 1e-9);
    const count = index(Math.min(radius + 4, this.rings) + 1, 0), h = Math.min(height + 4, layers);
    const under = z => z || !mirror ? z - 1 : 1; // the layer below the middle one is like the one above it
    const isIce = (c, z) => z >= 0 && z < layers && froze[c * layers + z] >= 0;

    // How crowded with ice it is around each cell. The light follows this and not the cells
    // themselves, so that a slope looks like a slope instead of a staircase.
    let crowd = Float32Array.from({ length: count * h }, (_, i) => +isIce(Math.floor(i / h), i % h));
    const near = (c, z) => c < count && z >= 0 && z < h ? crowd[c * h + z] : 0;
    for (let pass = 0; pass < 2; pass++) {
      const next = new Float32Array(count * h);
      for (let c = 0; c < count; c++) {
        const beside = SIDES.map(([a, b]) => index(columns[2 * c] + a, columns[2 * c + 1] + b));
        for (let z = 0; z < h; z++) {
          let sum = 2 * near(c, z) + 1.5 * (near(c, z + 1) + near(c, under(z)));
          for (const n of beside) sum += near(n, z);
          next[c * h + z] = sum / 11;
        }
      }
      crowd = next;
    }

    let at = 0, lowest = height;
    const add = (q, r, z, side, [a, b, up], age) => {
      if (at + NUMBERS > this.faces.length) {
        const bigger = new Float32Array(2 * this.faces.length);
        bigger.set(this.faces);
        this.faces = bigger;
      }
      // From the air in front of the face, look which way leads out of the ice.
      const [aq, ar, az] = [q + a, r + b, z + up], here = index(aq, ar);
      let x = 0, y = 0;
      for (const [a, b] of SIDES) {
        const there = near(index(aq + a, ar + b), az);
        x -= there * (a + b / 2);
        y -= there * b * TALL;
      }
      const v = 1.5 * (near(here, under(az)) - near(here, az + 1));
      const length = Math.hypot(x, y, v) || 1;
      this.faces.set([q + r / 2, r * TALL, z, side, x / length, y / length, v / length, near(here, az), age], at);
      at += NUMBERS;
    };
    for (let c = 0; c < count; c++) {
      const [q, r] = [columns[2 * c], columns[2 * c + 1]];
      const beside = SIDES.map(([a, b]) => index(q + a, r + b));
      for (let z = 0; z <= height; z++) {
        if (!isIce(c, z)) continue;
        lowest = Math.min(lowest, z);
        const age = froze[c * layers + z] / latest;
        beside.forEach((n, k) => { if (!isIce(n, z)) add(q, r, z, k, [...SIDES[k], 0], age) });
        if (!isIce(c, z + 1)) add(q, r, z, 6, [0, 0, 1], age);
        // (in the middle layer, the bottom is a copy of the top)
        if ((z || !mirror) && !isIce(c, z - 1)) add(q, r, z, 7, [0, 0, -1], age);
      }
    }
    this.count = at / NUMBERS;
    this.radius = radius + 0.5;
    this.middle = mirror ? 0 : (height + lowest) / 2;
    this.tall = height - this.middle + 0.5;

    // when the cells in the plane of the cut froze
    const [width, rows] = [2 * radius + 3, 2 * height + 3];
    const rings = Float32Array.from({ length: width * rows }, (_, i) => {
      const [c, z] = [index(i % width - radius - 1, 0), Math.floor(i / width) - height - 1];
      return isIce(c, mirror ? Math.abs(z) : z) ? froze[c * layers + (mirror ? Math.abs(z) : z)] / latest : -1;
    });
    const { gl } = shared;
    gl.bindTexture(gl.TEXTURE_2D, this.section);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, width, rows, 0, gl.RED, gl.FLOAT, rings);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.faces.subarray(0, at), gl.DYNAMIC_DRAW);
  }

  /** How far it reaches from the middle of the plate, in cells, when it is turned like this. */
  reach(turn) {
    const across = a => this.radius * Math.sqrt(Math.max(0, 1 - a * a)) + this.tall * Math.abs(a);
    return Math.max(across(turn[6]), across(turn[7])); // the axis of the crystal ends up along turn[6..8]
  }

  /** `turn` is a rotation, column by column, and `scale` is in CSS pixels per cell. */
  draw(plate, { turn, scale, cut = false, box = [0, 0, plate.width, plate.height] }) {
    const { gl, canvas, program, uniforms } = shared;
    const [x, y, width, height] = box.map(n => Math.round(n * plate.sharpness));
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    const size = Math.hypot(this.radius, this.tall);
    gl.uniformMatrix3fv(uniforms.turn, false, turn);
    gl.uniform2f(uniforms.scale, 2 * scale / box[2], 2 * scale / box[3]);
    gl.uniform1f(uniforms.middle, this.middle);
    gl.uniform1f(uniforms.far, 7 * size);
    gl.uniform1f(uniforms.deep, 1.1 * size);
    gl.uniform1i(uniforms.cut, cut);
    gl.uniform1f(uniforms.old, ICE.old / 255);
    gl.uniform1f(uniforms.young, ICE.new / 255);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.section);
    gl.uniform1i(uniforms.rings, 0);
    gl.bindVertexArray(this.array);
    for (let copy = 0; copy < (this.mirror ? 24 : 12); copy++) {
      gl.uniform1i(uniforms.copy, copy);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 6, this.count);
    }
    plate.pen.save();
    plate.pen.setTransform(1, 0, 0, 1, 0, 0);
    plate.pen.drawImage(canvas, 0, canvas.height - height, width, height, x, y, width, height);
    plate.pen.restore();
  }

  discard() {
    const { gl } = shared;
    gl.deleteBuffer(this.buffer);
    gl.deleteVertexArray(this.array);
    gl.deleteTexture(this.section);
  }
}

// Rotations are kept as quaternions, [cos(a/2), axis * sin(a/2)].
const about = (axis, degrees) => {
  const half = degrees * Math.PI / 360, q = [Math.cos(half), 0, 0, 0];
  q['xyz'.indexOf(axis) + 1] = Math.sin(half);
  return q;
};
const then = ([a, b, c, d], [e, f, g, h]) => [ // first the one on the right, then the one on the left
  a * e - b * f - c * g - d * h, a * f + b * e + c * h - d * g,
  a * g - b * h + c * e + d * f, a * h + b * g - c * f + d * e];
/** The rotation as a matrix, column by column. */
const matrix = ([w, x, y, z]) => [
  1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y),
  2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x),
  2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
/** Leaning away from us by so many degrees, and turned around its own axis. */
export const pose = (lean, spin) => matrix(then(about('x', -lean), about('z', spin)));
const VIEWS = { top: about('x', 0), tilt: then(about('x', -56), about('z', 14)), side: about('x', -82) };

/** Which way a crystal is turned. Drag the plate to turn it by hand. */
class View {
  constructor(film, name = 'top') {
    Object.assign(this, { film, now: VIEWS[name], goal: null });
    const [plate] = film.plates, { canvas } = plate;
    let last = null;
    canvas.classList.add('turns');
    canvas.addEventListener('pointerdown', event => { last = plate.point(event); canvas.setPointerCapture(event.pointerId) });
    canvas.addEventListener('pointermove', event => {
      if (!last) return;
      const next = plate.point(event);
      const [right, down] = [0, 1].map(i => (next[i] - last[i]) / plate.width * 200);
      this.now = then(about('x', down), then(about('y', right), this.now));
      last = next;
      this.goal = null;
      this.onturn?.();
      film.changed = true;
    });
    for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { last = null });
  }

  to(name) { this.goal = VIEWS[name]; this.film.changed = true }

  /** Ease toward the view that was asked for. Returns the rotation, column by column. */
  turn() {
    if (this.goal) {
      const same = this.now.reduce((sum, a, i) => sum + a * this.goal[i], 0); // q and -q are the same rotation
      this.now = this.now.map((a, i) => a + 0.14 * ((same < 0 ? -1 : 1) * this.goal[i] - a));
      if (Math.abs(same) > 0.99999) { this.now = this.goal; this.goal = null } else this.film.changed = true;
    }
    const length = Math.hypot(...this.now);
    return matrix(this.now = this.now.map(a => a / length));
  }
}

/** The controls for looking at a crystal from all sides. */
export function turntable(panel, film, name = 'top') {
  const view = new View(film, name);
  const change = () => { film.changed = true };
  const choice = panel.choice({ label: 'View', options: { top: 'top', tilt: 'tilted', side: 'side' }, value: name, change: name => view.to(name) });
  const cut = panel.toggle({ label: 'cut in half', change: on => { if (on) { choice.value = 'side'; view.to('side') } change() } });
  const zoom = panel.slider({ label: 'Zoom', min: 1, max: 10, log: true, value: 1, show: x => `${number(x, 2)}×`, change });
  view.onturn = () => { choice.value = null };
  const look = (name, open = false, close = 1) => {
    [choice.value, cut.value, zoom.value] = [name, open, close];
    view.to(name);
  };
  return { look, turn: () => view.turn(), get cut() { return cut.value }, get zoom() { return zoom.value } };
}

/** A growing crystal, from either of the two models that work this way. */
export class Specimen {
  constructor(model, at, layers, mirror = true) {
    Object.assign(this, { model, at, layers, wide: 0, built: -1, due: 0 });
    this.solid = new Solid(model.u32(model.columns(at), 2 * model.column_count(at)), layers, mirror);
  }

  get time() { return this.model.time(this.at) }
  get radius() { return this.model.radius(this.at) }
  get height() { return this.model.height(this.at) }
  /** How many layers thick it is in all. */
  get thickness() { return Math.round(2 * (this.solid.tall ?? 0.5)) }
  get froze() { return this.model.f32(this.model.froze(this.at), this.solid.columns.length / 2 * this.layers) }

  /**
   * Draw it, with `reach` cells between the middle of the plate and its edge, or so that it fills
   * the plate. Returns the scale in pixels per cell. `restless` is true afterwards if there is more
   * to come, even if the crystal is done growing.
   */
  draw(plate, turn, { zoom = 1, cut = false, box, reach, least = 8, last = false } = {}) {
    this.restless = false;
    if (this.built !== this.time) {
      const now = performance.now();
      if (last || now > this.due) { // finding the faces takes a few milliseconds
        this.solid.build(this.froze, this.time, this.radius, this.height);
        this.built = this.time;
        this.due = now + Math.max(60, 15 * (performance.now() - now));
      } else this.restless = true;
    }
    const [, , width, height] = box ?? [0, 0, plate.width, plate.height];
    if (!reach) {
      const goal = Math.max(least, 1.14 * this.solid.reach(turn));
      this.wide = this.wide ? this.wide + (goal - this.wide) * 0.12 : goal;
      if (Math.abs(this.wide / goal - 1) > 0.004) this.restless = true;
    }
    const scale = zoom * Math.min(width, height) / 2 / (reach ?? this.wide);
    this.solid.draw(plate, { turn, scale, cut, box });
    return scale;
  }

  discard() { this.model.discard(this.at); this.solid.discard() }
}
