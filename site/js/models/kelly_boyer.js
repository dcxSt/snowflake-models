// Kelly and Boyer's crystals: a handle on the Rust model. The barriers come from the cylinder's.

import { Specimen } from '../solid.js';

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
