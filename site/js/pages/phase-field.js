import { load, Plate, Film, Panel, captions, connect, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Phase, restShape } from '../models/phase.js';

const model = await load('phase');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Time', 'Arm', 'Cells in the surface');

const SIZE = 200, LIMIT = 160;
let crystal;

const film = new Film(plate, {
  budget: 12,
  grow() {
    crystal.step();
    return crystal.arm < LIMIT && crystal.time < 1200;
  },
  draw() {
    plate.clean();
    crystal.draw(plate, { scale: plate.width / 2 / (LIMIT * 1.08), bare: bare.value });
    const phi = crystal.profile('phi'), u = crystal.profile('u');
    caption(number(crystal.time), `${crystal.arm} cells`, String(phi.filter(p => Math.abs(p) < 0.95).length));
    follow(phi, u);
  },
});

const start = () => {
  crystal?.discard();
  crystal = new Phase(model, { size: SIZE, epsilon: epsilon.value, facets: facets.value, moisture: moisture.value, density: density.value });
  film.restart();
  film.play();
};

panel.transport(film, start, { step: false }); // one step is too small to see
const bare = panel.toggle({ label: 'Show φ and nothing else', change: () => { film.changed = true } });
const epsilon = panel.slider({ label: 'Surface tension varies by', note: 'ε', min: 0, max: 0.3, step: 0.005, value: 0.2, show: x => `±${number(100 * x)}%`, change: () => { rest(); start() } });
const facets = panel.slider({ label: 'Speed of flat facets', min: 0.03, max: 1, log: true, value: 1, show: x => x > 0.99 ? 'normal' : `${number(1 / x, 2)}× slower`, change: start });
const moisture = panel.slider({ label: 'Vapor in the air', min: 0.35, max: 0.9, step: 0.01, value: 0.8, show: x => x.toFixed(2), change: start });
const density = panel.slider({ label: 'Ice is denser by', min: 1, max: 2, step: 0.05, value: 1.6, show: x => `${x.toFixed(2)}×`, change: start });

const chart = new Chart(document.querySelector('#profile'), {
  title: 'Across the surface at the tip of an arm. phi slides from 1 in the ice to -1 in the vapor over a few cells, along a tanh curve.',
  x: { label: 'Cells from the surface', min: -10, max: 10, ticks: [-10, -5, 0, 5, 10] },
  y: { label: 'φ', min: -1.1, max: 1.1, ticks: [-1, 0, 1] },
  show: x => number(x, 2),
  height: 230,
});

/** Show phi and the moisture on both sides of the surface. */
function follow(phi, u) {
  const i = phi.findIndex(p => p < 0);
  if (i < 1) return;
  const zero = i - 1 + phi[i - 1] / (phi[i - 1] - phi[i]);
  const line = values => values.map((v, k) => [k - zero, v]).filter(([x]) => Math.abs(x) <= 11);
  chart.lines = [
    { name: 'tanh', color: 0, at: x => Math.tanh(-x * 0.8 / Math.SQRT2), label: [0.6, 14, 0, 'start'] },
    { name: 'φ', color: 1, points: line(phi), label: [0.25, 0, -8] },
    { name: 'vapor', color: 2, points: line(u), label: [1, 0, -8, 'end'] },
  ];
  chart.draw();
}

// The shape a crystal would settle into if it neither grew nor shrank.
const stand = new Plate(document.querySelector('#rest'));
function rest() {
  const pen = stand.clean();
  const e = epsilon.value, points = restShape(e);
  const scale = stand.height * 0.42 / Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
  pen.beginPath();
  for (const [x, y] of points) pen.lineTo(stand.width / 2 + x * scale, stand.height / 2 - y * scale);
  pen.closePath();
  pen.fillStyle = '#5f9ae0';
  pen.fill();
  pen.fillStyle = '#9db2c6';
  pen.font = '13px system-ui, sans-serif';
  pen.textAlign = 'left';
  pen.fillText(`ε = ${number(e)}`, 14, 24);
  pen.fillText(e > 1 / 35 ? 'corners' : 'no corners', 14, 42);
}
new ResizeObserver(() => requestAnimationFrame(rest)).observe(stand.canvas);
start();

const show = settings => () => {
  const { e = 0.2, slow = 1, moist = 0.8, dense = 1.6 } = settings;
  [epsilon.value, facets.value, moisture.value, density.value, bare.value] = [e, slow, moist, dense, settings.bare ?? false];
  rest();
  start();
};
connect({
  fern: show({}),
  bare: () => { bare.value = true; film.changed = true },
  none: show({ e: 0 }),
  little: show({ e: 0.02 }),
  lots: show({ e: 0.2 }),
  moist: show({ moist: 0.8, dense: 1.6 }),
  star: show({ moist: 0.5, dense: 1 }),
  plate: show({ moist: 0.5, dense: 1.8 }),
  slow: show({ e: 0, slow: 0.05 }),
});
