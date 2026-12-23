// Packard's crystal: a handle on the Rust model, and how to draw it.

import { HexGrid } from '../hex.js';

export class Crystal {
  /** `rule` is a set of numbers: a cell freezes when it has that many frozen neighbors. */
  constructor(model, size) { Object.assign(this, { model, size, width: 2 * size + 3, grid: new HexGrid() }) }

  /** Every step is worked out in advance. Drawing one is then only a matter of hiding later ice. */
  grow(rule) {
    const { model, size, width } = this;
    const at = model.create(size, [...rule].reduce((bits, n) => bits | 1 << n, 0));
    for (let i = 0; i < size; i++) model.step(at);
    this.count = [...model.u32(model.count(at), size + 1)];
    this.grid.send('froze', model.f32(model.froze(at), width ** 2), width);
    model.discard(at);
  }

  /** The share of the hexagon this many steps wide that is ice. */
  density(step) { return this.count[step] / (3 * step * (step + 1) + 1) }

  draw(plate, step, options = {}) {
    const [, , width, height] = options.box ?? [0, 0, plate.width, plate.height];
    const scale = Math.min(width, height) / (2 * step + 3.2);
    this.grid.draw(plate, { scale: Math.min(scale, width / 9), now: Math.floor(step), latest: step, ...options });
  }
}

/** A crystal for a row of small plates. */
export function panel(model, { rule, steps, ...rest }) {
  const crystal = new Crystal(model, steps);
  crystal.grow(rule);
  let step;
  return {
    start() { step = 0 },
    grow: () => ++step < steps,
    progress: () => step / steps,
    draw(plate) { crystal.draw(plate, step, { scale: plate.side / (2 * steps + 3) }) },
    ...rest,
  };
}
