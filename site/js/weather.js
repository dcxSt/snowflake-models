// A square of weather to pick from: colder to the right, moister upward. It shows what grows in the
// real sky, so that you can compare.

import { Plate, percent } from './lab.js';

export const COLDEST = 32, DRIEST = 0.005, MOISTEST = 0.32;

// What Nakaya and those after him found, by temperature.
const SKY = [[0, 3.5, 'plates'], [3.5, 9.5, 'columns'], [9.5, 22, 'plates and stars'], [22, COLDEST, 'columns']];

/** The supersaturation inside a cloud, where droplets of water keep the air as moist as they can. */
export const cloud = cold => {
  const pressure = (a, b) => Math.exp(-a * cold / (b - cold));
  return pressure(17.62, 243.12) / pressure(22.46, 272.62) - 1;
};

export class Weather {
  constructor(panel, { cold, sigma, change }) {
    Object.assign(this, { cold, sigma, path: [] });
    const canvas = document.createElement('canvas');
    canvas.className = 'weather';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'A chart of temperature and moisture. The sliders below set the same two numbers.');
    panel.element.append(canvas);
    const settle = () => { this.draw(); change?.(this.cold, this.sigma) };
    this.sliders = [
      panel.slider({ label: 'Temperature', min: 1, max: COLDEST, step: 0.5, value: cold, show: c => `−${c} °C`, change: c => { this.cold = c; settle() } }),
      panel.slider({ label: 'Supersaturation', note: 'σ', min: DRIEST, max: MOISTEST, log: true, value: sigma, show: s => percent(s), change: s => { this.sigma = s; settle() } }),
    ];
    this.plate = new Plate(canvas);
    new ResizeObserver(() => requestAnimationFrame(() => this.draw())).observe(canvas);
    let held = false;
    const pick = event => {
      const [x, y] = this.plate.point(event);
      const part = v => Math.min(1, Math.max(0, v));
      this.set(Math.max(1, part(x / this.plate.width) * COLDEST), DRIEST * (MOISTEST / DRIEST) ** (1 - part(y / this.plate.height)));
      settle();
    };
    canvas.addEventListener('pointerdown', event => { held = true; canvas.setPointerCapture(event.pointerId); pick(event) });
    canvas.addEventListener('pointermove', event => held && pick(event));
    for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => held = false);
  }

  set(cold, sigma) {
    [this.cold, this.sigma] = [Math.round(cold * 2) / 2, sigma];
    [this.sliders[0].value, this.sliders[1].value] = [this.cold, sigma];
    this.draw();
  }

  /** Remember the weather so far, to draw it as a path. */
  mark() { this.path.push([this.cold, this.sigma]) }
  forget() { this.path = [] }

  draw() {
    const { plate } = this;
    const pen = plate.clean('#0b121b');
    const x = cold => cold / COLDEST * plate.width;
    const y = sigma => (1 - Math.log(sigma / DRIEST) / Math.log(MOISTEST / DRIEST)) * plate.height;
    pen.font = '12px system-ui, sans-serif';
    pen.textAlign = 'center';
    SKY.forEach(([from, to, name], i) => {
      pen.fillStyle = i % 2 ? '#101a26' : '#18273a';
      pen.fillRect(x(from), 0, x(to) - x(from), plate.height);
      pen.fillStyle = '#86a0b8';
      pen.fillText(name, x((from + to) / 2), plate.height - 8);
    });
    pen.strokeStyle = '#5d7993';
    pen.setLineDash([4, 4]);
    pen.beginPath();
    for (let c = 1.5; c <= COLDEST; c += 0.5) pen.lineTo(x(c), y(cloud(c)));
    pen.stroke();
    pen.setLineDash([]);
    pen.textAlign = 'right';
    pen.fillText('inside a cloud', x(8.5), y(cloud(8.5)) - 6);
    pen.strokeStyle = 'rgb(255 160 92 / .7)';
    pen.lineWidth = 1.5;
    pen.beginPath();
    for (const [cold, sigma] of this.path) pen.lineTo(x(cold), y(sigma));
    pen.stroke();
    pen.fillStyle = '#ffa05c';
    pen.beginPath();
    pen.arc(x(this.cold), y(this.sigma), 6, 0, 7);
    pen.fill();
  }
}
