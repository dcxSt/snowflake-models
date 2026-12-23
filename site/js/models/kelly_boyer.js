// Kelly and Boyer's crystals: a handle on the Rust model. The barriers come from the cylinder's.

import { Specimen, pose } from '../solid.js';

export class Crystal extends Specimen {
  /** Either give the weather, or the chances of sticking to a side and to a face. */
  constructor(model, measured, { cold, sigma, fixed, rings = 60, layers = 40, dx = 1 }) {
    const [side, face] = fixed ?? [measured.side_barrier(cold, true), measured.face_barrier(cold, true)];
    super(model, model.create(rings, layers, dx, sigma, !!fixed, face, side), layers);
    Object.assign(this, { measured, dx });
  }

  change({ cold, sigma, fixed }) {
    const [side, face] = fixed ?? [this.measured.side_barrier(cold, true), this.measured.face_barrier(cold, true)];
    this.model.change(this.at, sigma, !!fixed, face, side);
  }

  step() { this.model.step(this.at) }
  get cells() { return this.model.cells(this.at) }
}

/**
 * A crystal for a row of small plates, seen from `lean` degrees off the top. The first weather
 * lasts until the crystal has the radius or height in `until`, and then it changes to `later`.
 */
export function panel(model, measured, { weather, later, until, limit, rings = Math.round(1.6 * limit), layers = 40, lean = 56, spin = 14, cut = false, reach = 1.12 * limit, ...rest }) {
  let crystal, moved, done;
  const size = () => Math.max(crystal.radius, crystal.height);
  return {
    start() { crystal?.discard(); crystal = new Crystal(model, measured, { ...weather, rings, layers }); moved = done = false },
    grow() {
      if (later && !moved && size() >= until) { crystal.change(later); moved = true }
      crystal.step();
      done = size() >= limit;
      return !done;
    },
    progress: () => size() / limit,
    draw(plate) { crystal.draw(plate, pose(lean, spin), { reach, cut, last: done }); return crystal.restless },
    get crystal() { return crystal },
    ...rest,
  };
}
