// A cluster grown by wandering molecules: a handle on the Rust model, and how to draw it.

import { HexGrid } from '../hex.js';

export class Cluster {
  constructor(model, limit, settings) {
    Object.assign(this, { model, limit, grid: new HexGrid() });
    this.start(settings);
  }

  start({ stickiness = 1, hits = 1, seed = Math.random() * 1e9 } = {}) {
    if (this.at) this.model.discard(this.at);
    this.at = this.model.create(this.limit, stickiness, hits, seed);
    this.width = 2 * this.model.size(this.at) + 1;
    this.walkers = 0;
  }

  change(stickiness, hits) { this.model.change(this.at, stickiness, hits) }

  /** Send in one more molecule. Returns false once the crystal is as big as it can get. */
  walk() {
    this.model.walk(this.at);
    this.walkers += 1;
    return this.radius < this.limit;
  }

  get cells() { return this.model.cells(this.at) }
  get radius() { return this.model.radius(this.at) }
  /** Where the last molecule went: x, y, and how far it jumped from there, over and over. */
  get path() { return this.model.f32(this.model.path(this.at), 3 * this.model.path_length(this.at)) }

  draw(plate, options = {}) {
    const scale = options.scale ?? Math.min(plate.width, plate.height) / 2 / (this.radius + 4);
    this.grid.send('froze', this.model.f32(this.model.froze(this.at), this.width ** 2), this.width);
    this.grid.draw(plate, { scale, latest: this.cells, ...options });
    return scale;
  }

  discard() { this.model.discard(this.at); this.grid.discard() }
}

/** A cluster for a row of small plates. */
export function panel(model, { limit, stickiness, hits, ...rest }) {
  const cluster = new Cluster(model, limit);
  return {
    start() { cluster.start({ stickiness, hits }) },
    grow: () => cluster.walk(),
    progress: () => cluster.radius / limit,
    draw(plate) { cluster.draw(plate, { scale: plate.side / 2 / (limit + 4) }) },
    ...rest,
  };
}
