// Snowfakes: a handle on the Rust model, and settings from Gravner and Griffeath's paper.

import { Specimen, pose } from '../solid.js';

/**
 * Their tables are numbered by frozen neighbors in the layer, then above or below. Here they are in
 * this order: 01 (on a face), 10 and 20 (on a side), 30, 11, 21, 31.
 */
const table = numbers => {
  const [face, ...rest] = Array.isArray(numbers) ? numbers : Array(7).fill(numbers);
  return [0, ...rest.slice(0, 3), face, ...rest.slice(3)];
};

const plate = { beta: [2.5, 2, 2, 1, 2, 1, 1], kappa: 0.1, mu: 0.001, rho: 0.1 };
const star = { beta: [1.6, 1.5, 1.5, 1, 1.4, 1, 1], kappa: 0.1, mu: 0.008, rho: 0.1 };
const hollow = { beta: [1, 2, 2, 0.5, 0.5, 0.5, 1], kappa: 0.1, mu: 0.01, rho: 0.1 };

/** `rings` and `layers` are the size of the box, which has to hold all the vapor the crystal needs. */
export const FAKES = {
  plate: { ...plate, rings: 140, layers: 40, limit: 80 },
  thick: { ...plate, rings: 140, layers: 40, limit: 60, seed: [[2, 0], [2, 1]] },
  fern: { ...star, rho: 0.105, rings: 160, layers: 32, limit: 105 },
  star: { ...star, rings: 160, layers: 32, limit: 105 },
  bare: { ...star, rho: 0.09, rings: 160, layers: 32, limit: 105 },
  tips: { ...star, rho: 0.082, rings: 160, layers: 32, limit: 105 },
  hollow: { ...hollow, rings: 80, layers: 90, limit: 60 },
  needle: { beta: [2, 4, 4, 1, 4, 1, 1], kappa: 0.1, mu: 0.001, rho: 0.1, rings: 60, layers: 90, limit: 60 },
  drum: { ...hollow, rings: 100, layers: 72, limit: 50, then: { when: ({ height }) => height >= 30, rule: { beta: [5, 2.4, 2.4, 1, 2.4, 1, 1], kappa: 0.1, mu: 0.001 } } },
  butterfly: { beta: 1, kappa: [0.12, 0.1, 0.1, 0.05, 0.01, 0.01, 0.01], mu: 0.03, rho: 0.057, rings: 130, layers: 34, limit: 48 },
  falling: { beta: [3.1, 1.05, 1.03, 1.02, 1.04, 1.01, 1], kappa: 0.01, mu: [0.01, 0.03, 0.03, 0.01, 0.01, 0.01, 0.01], drift: 0.005, rho: 0.16, mirror: false, rings: 150, layers: 48, limit: 100, seed: [[1, 25], [1, 24], [2, 23]] },
  sprouts: { beta: [3.5, 2.25, 2.25, 1, 2.25, 1, 1], kappa: 0.005, mu: 0.001, drift: 0.01, rho: 0.12, mirror: false, rings: 160, layers: 48, limit: 105, seed: [[2, 25], [1, 24], [1, 23]],
    then: { when: ({ radius }) => radius >= 36, rule: { beta: [3.5, 1.15, 1.15, 1, 1.15, 1, 1], kappa: 0.005, mu: [0.001, 0.006, 0.006, 0.001, 0.001, 0.001, 0.001], drift: 0.01 } } },
};

export class Snowfake extends Specimen {
  constructor(model, { rings, layers, mirror = true, seed = [[2, 0]], ...rule }) {
    const at = model.create(rings, layers, mirror, rule.rho);
    super(model, at, layers, mirror);
    Object.assign(this, { rule, next: rule.then });
    this.change(rule);
    for (const [radius, layer] of seed) model.seed(at, radius, layer);
  }

  change({ beta, kappa, mu, drift = 0 }) {
    this.model.f32(this.model.rule(this.at), 25).set([...table(beta), ...table(kappa), ...table(mu), drift]);
  }

  /** Some recipes change the weather once, along the way. */
  step() {
    this.model.step(this.at);
    if (this.next?.when(this)) { this.change(this.next.rule); this.next = null }
  }
}

/** A snowfake for a row of small plates, seen from `lean` degrees off the top. */
export function panel(model, { recipe, limit = recipe.limit, lean = 0, spin = 0, cut = false, reach = 1.12 * limit, ...rest }) {
  let flake, done;
  return {
    start() { flake?.discard(); flake = new Snowfake(model, recipe); done = false },
    grow() { flake.step(); done = Math.max(flake.radius, flake.height) >= limit; return !done },
    progress: () => Math.max(flake.radius, flake.height) / limit,
    draw(plate, now, view = {}) {
      const seen = { lean, spin, cut, ...view };
      flake.draw(plate, pose(seen.lean, seen.spin), { reach, cut: seen.cut, last: done });
      return flake.restless;
    },
    ...rest,
  };
}
