// Balls of ice that grow side by side on one clock.

import { AIR, ICE, gray } from '../lab.js';

const X0 = 0.145, V_KIN = 208; // µm and µm/s, at -15 °C in ordinary air

/** The exact solution: how fast a ball of this radius grows. */
export const speedOf = (alpha, sigma, radius) => alpha * X0 / radius / (alpha + X0 / radius) * V_KIN * sigma;

export class Ball {
  constructor(model, alpha, sigma, { from = 1, to = 100, dr = 0.05 } = {}) {
    Object.assign(this, { model, alpha, dr, to, history: [] });
    this.at = model.create(alpha, sigma, dr, Math.round(from / dr), Math.round(to / dr) + 40);
  }

  /** Let it grow until the clock says `time`. */
  until(time) {
    const { model, at, dr } = this;
    while (model.time(at) + dr / model.speed(at) <= time && model.radius(at) < this.to) {
      model.step(at);
      this.history.push([model.time(at), model.radius(at)]);
    }
    this.time = time;
  }

  get speed() { return this.model.speed(this.at) }
  get radius() { return Math.min(this.to, this.model.radius(this.at) + ((this.time ?? 0) - this.model.time(this.at)) * this.speed) }

  /** Draw a slice through the ball and the vapor around it, with a ring for every `interval` seconds. */
  draw(pen, [x, y, width, height], scale, sigma, interval) {
    const [cx, cy, r] = [x + width / 2, y + height / 2, this.radius * scale];
    const surface = this.speed / this.alpha / V_KIN / sigma; // compared with the air far away
    pen.save();
    pen.beginPath();
    pen.rect(x, y, width, height);
    pen.clip();
    const far = Math.hypot(width, height) / 2 + r;
    const air = pen.createRadialGradient(cx, cy, r, cx, cy, far);
    for (let i = 0; i <= 24; i++) {
      const at = r + (far - r) * (i / 24) ** 2;
      air.addColorStop((at - r) / (far - r), gray(AIR * (1 - (1 - surface) * r / at)));
    }
    pen.fillStyle = air;
    pen.fillRect(x, y, width, height);
    const disc = radius => { pen.beginPath(); pen.arc(cx, cy, radius, 0, 7); pen.fill() };
    const rings = Math.floor(this.time / interval);
    pen.fillStyle = gray(ICE.new);
    disc(r);
    for (let i = rings, k = this.history.length - 1; i > 0; i--) {
      while (k > 0 && this.history[k][0] > i * interval) k -= 1;
      pen.fillStyle = gray(ICE.old + (ICE.new - ICE.old) * i / (rings + 1));
      disc(this.history[k]?.[1] * scale || 0);
    }
    pen.restore();
  }

  discard() { this.model.discard(this.at) }
}

/** Two balls on one clock, for a small plate. */
export function panel(model, { alphas, sigma, from = 0.5, to, ...rest }) {
  let balls = [], time;
  return {
    start() {
      for (const ball of balls) ball.discard();
      balls = alphas.map(alpha => new Ball(model, alpha, sigma, { from, to, dr: from / 20 }));
      time = 0;
    },
    grow() {
      time += 0.01 * to / balls[0].speed;
      for (const ball of balls) ball.until(time);
      return balls[0].radius < to;
    },
    progress: () => balls[0].radius / to,
    draw(plate) {
      const width = plate.width / 2;
      balls.forEach((ball, i) => ball.draw(plate.pen, [i * width, 0, width, plate.height], 0.45 * width / to, sigma, time / 9));
    },
    ...rest,
  };
}
