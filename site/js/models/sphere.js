// Balls of ice that grow side by side on one clock.

import { css, mix, ICE } from '../lab.js';

export const X0 = 0.145, V_KIN = 208; // µm and µm/s, at -15 °C in ordinary air
const DRY = [7, 11, 17], MOIST = [58, 82, 110];

/** The exact solution: how fast a ball of this radius grows. */
export const speedOf = (alpha, sigma, radius) => alpha * X0 / radius / (alpha + X0 / radius) * V_KIN * sigma;

export class Ball {
  constructor(model, alpha, sigma, { from = 1, to = 100, dr = 0.05 } = {}) {
    Object.assign(this, { model, alpha, dr, to });
    this.at = model.create(alpha, sigma, dr, Math.round(from / dr), Math.round(to / dr) + 40);
  }

  /** Let it grow until the clock says `time`. */
  until(time) {
    const { model, at, dr } = this;
    while (model.time(at) + dr / model.speed(at) <= time && model.radius(at) < this.to) model.step(at);
    this.time = time;
  }

  get speed() { return this.model.speed(this.at) }
  get radius() { return Math.min(this.to, this.model.radius(this.at) + ((this.time ?? 0) - this.model.time(this.at)) * this.speed) }

  /** Draw the ball and the vapor around it, in one part of the plate. */
  draw(pen, [x, y, width, height], scale, sigma) {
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
      air.addColorStop((at - r) / (far - r), css(mix(DRY, MOIST, 1 - (1 - surface) * r / at)));
    }
    pen.fillStyle = air;
    pen.fillRect(x, y, width, height);
    const ice = pen.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r);
    ice.addColorStop(0, '#f4f9ff');
    ice.addColorStop(0.35, css(ICE.new));
    ice.addColorStop(1, css(ICE.old));
    pen.fillStyle = ice;
    pen.beginPath();
    pen.arc(cx, cy, r, 0, 7);
    pen.fill();
    pen.restore();
  }

  discard() { this.model.discard(this.at) }
}
