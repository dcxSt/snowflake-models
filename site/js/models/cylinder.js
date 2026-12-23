// A slice through a round crystal: a handle on the Rust model, and how to draw it.

import { AIR, ICE } from '../lab.js';

export class Crystal {
  constructor(model, { cold, sigma, narrow = true, cells = 64, dx = 0.3 }) {
    Object.assign(this, { model, cells, dx, sigma });
    this.barriers = [model.side_barrier(cold, narrow), model.face_barrier(cold, narrow)];
    this.at = model.create(cells, dx, sigma, ...this.barriers);
  }

  change({ cold, sigma, narrow }) {
    this.sigma = sigma;
    this.barriers = [this.model.side_barrier(cold, narrow), this.model.face_barrier(cold, narrow)];
    this.model.change(this.at, sigma, ...this.barriers);
  }

  step() { this.model.step(this.at) }

  get time() { return this.model.time(this.at) }
  get radius() { return this.model.radius(this.at) }
  get height() { return this.model.height(this.at) }

  /** The chance of sticking in the middle of the rim, and in the middle of a face. */
  get sticking() {
    const sigma = this.model.f64(this.model.sigma(this.at), this.cells ** 2);
    const chance = (barrier, r, z) => Math.exp(-barrier / Math.max(sigma[r * this.cells + z], 1e-9));
    return [chance(this.barriers[0], this.radius, 0), chance(this.barriers[1], 0, this.height)];
  }

  /** Draw it with the axis upright. `reach` is how many cells fit from the middle to the edge. */
  draw(pen, [x, y, width, height], { reach = this.cells, air = true } = {}) {
    const n = this.cells, size = 2 * n;
    const froze = this.model.f32(this.model.froze(this.at), n * n);
    const sigma = this.model.f64(this.model.sigma(this.at), n * n);
    this.canvas ??= Object.assign(document.createElement('canvas'), { width: size, height: size });
    const small = this.canvas.getContext('2d');
    this.ice ??= small.createImageData(size, size);
    this.vapor ??= small.createImageData(size, size);
    const latest = Math.max(this.time, 1e-9);
    for (let r = 0; r < n; r++) {
      for (let z = 0; z < n; z++) {
        const i = r * n + z, t = froze[i];
        const age = t / latest, wet = t >= 0 ? 0 : Math.min(1, sigma[i] / this.sigma);
        for (const px of [n + r, n - 1 - r]) {
          for (const py of [n + z, n - 1 - z]) {
            const k = 4 * (py * size + px);
            this.ice.data.fill(ICE.old + (ICE.new - ICE.old) * age, k, k + 3);
            this.vapor.data.fill(AIR * wet, k, k + 3);
            this.ice.data[k + 3] = t >= 0 ? 255 : 0;
            this.vapor.data[k + 3] = 255;
          }
        }
      }
    }
    pen.save();
    pen.beginPath();
    pen.rect(x, y, width, height);
    pen.clip();
    const scale = Math.min(width, height) / (2 * reach);
    const box = [x + width / 2 - n * scale, y + height / 2 - n * scale, size * scale, size * scale];
    for (const [image, smooth] of [[this.vapor, true], [this.ice, false]]) {
      if (image === this.vapor && !air) continue;
      small.putImageData(image, 0, 0);
      pen.imageSmoothingEnabled = smooth;
      pen.drawImage(this.canvas, ...box);
    }
    pen.restore();
    return scale / this.dx; // pixels per µm
  }

  discard() { this.model.discard(this.at) }
}

export const shape = (radius, height) => {
  const ratio = height / radius;
  return ratio < 0.35 ? 'a thin plate' : ratio < 0.75 ? 'a thick plate' : ratio < 1.15 ? 'a block' : ratio < 2.5 ? 'a column' : 'a needle';
};

/** A cross section for a row of small plates. It stops when it is `size` cells from the middle. */
export function panel(model, { cold, sigma, narrow = true, size = 36, dx = 0.3, ...rest }) {
  let crystal;
  return {
    start() { crystal?.discard(); crystal = new Crystal(model, { cold, sigma, narrow, dx, cells: Math.round(1.5 * size) }) },
    grow() { crystal.step(); return Math.max(crystal.radius, crystal.height) < size },
    progress: () => Math.max(crystal.radius, crystal.height) / size,
    draw(plate) { crystal.draw(plate.pen, [0, 0, plate.width, plate.height], { reach: 1.2 * size }) },
    ...rest,
  };
}
