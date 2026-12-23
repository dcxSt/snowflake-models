// Reiter's flake: a handle on the Rust model, and how to draw it.

import { HexGrid, placeOf } from '../hex.js';
import { font, gray } from '../lab.js';

export class Flake {
  constructor(model, size, beta) {
    Object.assign(this, { model, size, width: 2 * size + 3, grid: new HexGrid() });
    this.start(beta);
  }

  start(beta) {
    if (this.at) this.model.discard(this.at);
    this.at = this.model.create(this.size, beta);
    this.beta = beta;
    this.steps = 0;
    this.arm = 0;
    this.froze = [0]; // when each cell along one arm froze
  }

  /** Returns false once there is ice near the edge of the world. */
  step(alpha, gamma) {
    this.model.step(this.at, alpha, gamma);
    this.steps += 1;
    const froze = this.numbers('froze'), next = froze[this.index(this.arm + 1, 0)];
    if (next >= 0) this.froze[++this.arm] = next;
    // walk around the hexagon that is `far` cells from the middle
    const far = Math.floor(this.size * 0.93), ice = (q, r) => froze[this.index(q, r)] >= 0 || froze[this.index(-q, -r)] >= 0;
    for (let i = 0; i < far; i++) if (ice(far, -i) || ice(far - i, i) || ice(-i, far)) return false;
    return true;
  }

  /** The share of the hexagon around its arms that is ice. */
  get fills() {
    const { arm } = this, froze = this.numbers('froze');
    let ice = 0;
    for (let r = -arm; r <= arm; r++) {
      for (let q = Math.max(-arm, -arm - r); q <= Math.min(arm, arm - r); q++) ice += froze[this.index(q, r)] >= 0;
    }
    return ice / (3 * arm * (arm + 1) + 1);
  }

  /** Make all the air moister or drier. */
  moisten(beta) {
    if (this.beta > 0) this.model.moisten(this.at, beta / this.beta);
    this.beta = beta;
  }

  breathe([x, y], reach, amount) {
    this.model.breathe(this.at, x - y / 3 ** 0.5, y * 2 / 3 ** 0.5, reach, amount);
  }

  numbers(name) {
    return this.model[name === 'water' ? 'f64' : 'f32'](this.model[name](this.at), this.width ** 2);
  }

  index(q, r) { return (r + this.size + 1) * this.width + q + this.size + 1 }

  draw(plate, { haze = 1.6, relief = 1, ...options } = {}) {
    const [, , width, height] = options.box ?? [0, 0, plate.width, plate.height];
    const scale = options.scale ?? Math.min(width, height) / (2 * this.size + 1);
    this.grid.send('froze', this.numbers('froze'), this.width);
    this.grid.send('vapor', this.numbers('water'), this.width);
    this.grid.draw(plate, { haze, relief, latest: this.steps, ...options, scale });
    return scale;
  }

  /** Write the amount of water in each cell. For when the cells are big. */
  label(plate, scale) {
    const { pen } = plate;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = font(scale * 0.34);
    const reach = Math.ceil(Math.hypot(plate.width, plate.height) / scale / 2) + 1, numbers = this.numbers('water');
    for (let r = -reach; r <= reach; r++) {
      for (let q = -reach; q <= reach; q++) {
        const [x, y] = placeOf(q, r);
        const water = numbers[this.index(q, r)];
        pen.fillStyle = gray(water >= 1 ? 0 : 220);
        pen.fillText(water.toFixed(2), plate.width / 2 + x * scale, plate.height / 2 + y * scale);
      }
    }
    pen.textBaseline = 'alphabetic';
  }

  discard() { this.model.discard(this.at); this.grid.discard() }
}

/** Random weather. Call it once per step. */
class Weather {
  constructor() { Object.assign(this, { beta: 0.3 + 0.3 * Math.random(), gamma: 0.001, wait: 60 }) }

  blow(flake) {
    if (--this.wait > 0) return;
    this.wait = 30 + 110 * Math.random();
    this.beta = 0.28 + 0.34 * Math.random();
    this.gamma = 10 ** (-3.7 + 1.5 * Math.random());
    flake.moisten(this.beta);
  }
}

/** A flake for a row of small plates. With `random` it grows in random weather. */
export function panel(model, { size = 60, alpha = 2.44, beta = 0.35, gamma = 0.001, random = false, ...rest }) {
  let flake, weather;
  return {
    start() {
      weather = random ? new Weather() : { beta, gamma, blow() {} };
      if (flake) flake.start(weather.beta); else flake = new Flake(model, size, weather.beta);
    },
    grow() { weather.blow(flake); return flake.step(alpha, weather.gamma) },
    progress: () => flake.arm / (0.93 * size),
    draw(plate) { flake.draw(plate) },
    ...rest,
  };
}
