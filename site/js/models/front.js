// The outline of a flat crystal: a handle on the Rust model, and how to draw it.

import { AIR, ICE, gray } from '../lab.js';

const SIXTH = Math.PI / 3, [COS, SIN] = [Math.cos(SIXTH / 2), Math.sin(SIXTH / 2)]; // a side faces 30°
const FINEST = 0.3; // µm between points. Any finer takes much longer and looks the same
const GRID = 18; // where to look up the vapor, in one quarter of the plate

export class Front {
  /** `fine` is how many points fit between the middle and a tip, once it is big enough. */
  constructor(model, { slow, fast = 1, sigma = 0.05, radius = 5, fine = 45 }) {
    Object.assign(this, { model, slow, fast, sigma, fine, bands: [] });
    this.at = model.create(radius, Math.max(FINEST, radius / fine), sigma, slow, fast);
    this.keep();
  }

  change({ slow = this.slow, fast = this.fast, sigma = this.sigma }) {
    Object.assign(this, { slow, fast, sigma });
    this.model.change(this.at, sigma, slow, fast);
  }

  step() {
    this.model.space(this.at, Math.max(FINEST, this.tip / this.fine));
    this.model.step(this.at);
  }

  get time() { return this.model.time(this.at) }
  /** How far the furthest point is from the middle, in µm. */
  get tip() {
    const [x, y] = this.outline;
    return x.reduce((most, _, i) => Math.max(most, Math.hypot(x[i], y[i])), 0);
  }
  /** The outline from a tip to the middle of a side. The rest is copies. */
  get outline() {
    const [n, x, y] = ['points', 'x', 'y'].map(name => this.model[name](this.at));
    return [this.model.f64(x, n), this.model.f64(y, n)];
  }

  /** Remember the outline, to draw it as a growth line. */
  keep() {
    const outline = this.outline.map(a => a.slice());
    this.bands.push({ outline, path: this.path(outline) });
  }

  /** What it is like along a side, from just past the corner to the middle. */
  get side() {
    const [x, y] = this.outline, links = x.length - 1;
    const sigma = this.model.f64(this.model.sigma(this.at), links);
    const all = Array.from({ length: links }, (_, i) => {
      const facing = Math.atan2(x[i] - x[i + 1], y[i + 1] - y[i]);
      return {
        along: Math.hypot((x[i] + x[i + 1]) / 2 - x[links], (y[i] + y[i + 1]) / 2 - y[links]),
        tilt: facing - SIXTH / 2, alpha: this.model.alpha(this.at, facing), sigma: sigma[i],
      };
    });
    const first = all.findIndex(({ tilt }) => tilt > 0 && tilt < 0.12);
    return first < 0 ? [] : all.slice(first);
  }

  /** How far the middle of a side hangs back, in µm. */
  get sag() {
    const [x, y] = this.outline, last = x.length - 1;
    const height = i => x[i] * COS + y[i] * SIN;
    let highest = 0;
    for (let i = 0; i <= last; i++) highest = Math.max(highest, height(i));
    return highest - height(last);
  }

  /** The whole outline as a path, in µm. With `magnify`, dents in the sides look deeper than they are. */
  path([x, y], magnify = 1) {
    const points = [];
    let highest = 0;
    for (let i = 0; i < x.length; i++) {
      const height = x[i] * COS + y[i] * SIN;
      highest = Math.max(highest, height);
      const deeper = (magnify - 1) * Math.max(0, highest - height);
      points.push([x[i] - deeper * COS, y[i] - deeper * SIN]);
    }
    const path = new Path2D();
    for (let k = 0; k < 6; k++) {
      const [c, s] = [Math.cos(k * SIXTH), Math.sin(k * SIXTH)];
      const [c2, s2] = [Math.cos((k + 1) * SIXTH), Math.sin((k + 1) * SIXTH)];
      for (const [px, py] of points) path.lineTo(px * c - py * s, px * s + py * c);
      for (let i = points.length - 2; i > 0; i--) {
        const [px, py] = [points[i][0], -points[i][1]];
        path.lineTo(px * c2 - py * s2, px * s2 + py * c2);
      }
    }
    path.closePath();
    return path;
  }

  /** The vapor in the air around it, as a small blurry picture. `reach` is in µm. */
  haze(reach) {
    this.picture ??= Object.assign(document.createElement('canvas'), { width: 2 * GRID, height: 2 * GRID });
    const pen = this.picture.getContext('2d'), image = pen.createImageData(2 * GRID, 2 * GRID);
    const air = [];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      air.push(Math.max(0, this.model.air(this.at, (i + 0.5) / GRID * reach, (j + 0.5) / GRID * reach)));
    }
    const most = Math.max(air.at(-1), 1e-9);
    air.forEach((sigma, k) => {
      const [i, j] = [k % GRID, Math.floor(k / GRID)];
      const level = AIR * Math.min(1, sigma / most);
      for (const px of [GRID + i, GRID - 1 - i]) for (const py of [GRID + j, GRID - 1 - j]) {
        image.data.set([level, level, level, 255], 4 * (py * 2 * GRID + px));
      }
    });
    pen.putImageData(image, 0, 0);
    this.hazy = reach;
  }

  /** `scale` is in pixels per µm. */
  draw(pen, [left, top, width, height], { scale, magnify = 1, air = true }) {
    const middle = [left + width / 2, top + height / 2];
    if (air) {
      const reach = Math.max(width, height) / 2 / scale;
      // look up a bit more than the plate shows, because it keeps zooming out until the next time
      const now = performance.now();
      if (!(now < this.due) || !(reach < this.hazy)) {
        this.haze(1.12 * reach);
        this.due = performance.now() + Math.max(90, 15 * (performance.now() - now)); // it takes a while
      }
      const size = 2 * this.hazy * scale;
      pen.save();
      pen.beginPath();
      pen.rect(left, top, width, height);
      pen.clip();
      pen.imageSmoothingEnabled = true;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(this.picture, middle[0] - size / 2, middle[1] - size / 2, size, size);
      pen.restore();
    }
    const bands = [...this.bands, { outline: this.outline }];
    pen.save();
    pen.translate(...middle);
    pen.scale(scale, -scale);
    for (let i = bands.length - 1; i >= 0; i--) {
      const { outline, path } = bands[i];
      pen.fillStyle = gray(ICE.old + (ICE.new - ICE.old) * (bands.length > 1 ? i / (bands.length - 1) : 1));
      pen.fill(magnify === 1 && path ? path : this.path(outline, magnify));
    }
    pen.restore();
  }

  discard() { this.model.discard(this.at) }
}

/** An outline for a row of small plates, with a growth line every `every` µm. */
export function panel(model, { limit, every = limit / 16, radius = 4, fine = 20, reach = 1.12 * limit, mark, ...settings }) {
  const { slow, fast, sigma, ...rest } = settings;
  let crystal, kept, tip;
  return {
    start() { crystal?.discard(); crystal = new Front(model, { slow, fast, sigma, radius, fine }); kept = tip = radius },
    grow() {
      const goal = tip * 1.004, end = performance.now() + 5;
      while ((tip = crystal.tip) < goal && performance.now() < end) crystal.step();
      if (tip >= kept + every) { crystal.keep(); kept += every }
      return tip < limit;
    },
    progress: () => tip / limit,
    draw(plate) {
      const scale = plate.side / 2 / reach;
      crystal.draw(plate.pen, [0, 0, plate.width, plate.height], { scale });
      mark?.(plate, scale);
    },
    ...rest,
  };
}
