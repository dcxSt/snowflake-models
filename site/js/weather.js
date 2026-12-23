// Two sliders for temperature and supersaturation, and a small Nakaya diagram that sets both.

import { make, percent } from './lab.js';
import { Chart } from './chart.js';

const COLDEST = 32, DRIEST = 0.005, MOISTEST = 0.32;
const HABITS = [
  { x: 1.75, y: 0.17, text: 'plates', upright: true }, { x: 6.5, y: 0.0077, text: 'columns' },
  { x: 15.75, y: 0.0077, text: 'plates' }, { x: 27, y: 0.0077, text: 'columns' },
];
const BORDERS = [3.5, 9.5, 22];

/** The supersaturation inside a cloud, where droplets of water keep the air as moist as they can. */
export const cloud = cold => {
  const pressure = (a, b) => Math.exp(-a * cold / (b - cold));
  return pressure(17.62, 243.12) / pressure(22.46, 272.62) - 1;
};

export class Weather {
  constructor(panel, { cold, sigma, change }) {
    Object.assign(this, { cold, sigma, path: [] });
    const settle = () => { this.draw(); change(this.cold, this.sigma) };
    this.sliders = [
      panel.slider({ label: 'Temperature', min: 1, max: COLDEST, step: 0.5, value: cold, show: c => `−${c} °C`, change: c => { this.cold = c; settle() } }),
      panel.slider({ label: 'Supersaturation <var>σ</var><sub>∞</sub>', min: DRIEST, max: MOISTEST, log: true, value: sigma, show: s => percent(s), change: s => { this.sigma = s; settle() } }),
    ];
    const element = make('div');
    panel.element.append(element);
    this.chart = new Chart(element, {
      title: 'The Nakaya diagram, with a dot for the current temperature and supersaturation. The two sliders set the same numbers.',
      x: { label: 'Temperature (°C)', min: 0, max: COLDEST, ticks: [0, 10, 20, 30], show: c => c ? `−${c}` : '0' },
      y: { label: 'Supersaturation', min: DRIEST, max: MOISTEST, log: true, ticks: [0.01, 0.1], show: s => percent(s) },
      height: 200,
      notes: HABITS,
      pick: (cold, sigma) => { this.set(Math.max(1, cold), sigma); settle() },
    });
    this.draw();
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
    const { chart, path } = this;
    chart.lines = [
      ...BORDERS.map(x => ({ style: 0, points: [[x, DRIEST], [x, MOISTEST]] })),
      { style: 2, at: cloud },
      { style: 1, points: [...path, [this.cold, this.sigma]] },
    ];
    chart.dots = [{ x: this.cold, y: this.sigma, style: 1 }];
    chart.draw();
  }
}
