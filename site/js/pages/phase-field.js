import { load, Plate, Film, Panel, Row, gray, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Phase, panel as small, restShape } from '../models/phase.js';

const model = await load('phase');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));

const SIZE = 200, LIMIT = 160;
let crystal;

const film = new Film(plate, {
  grow() {
    crystal.step();
    return crystal.arm < LIMIT && crystal.time < 1200;
  },
  draw() {
    plate.clean();
    crystal.draw(plate, { scale: plate.width / 2 / (LIMIT * 1.08), bare: bare.value });
    const phi = crystal.profile('phi');
    find('said').innerHTML = `<var>t</var> = ${number(crystal.time)}: the arms are ${crystal.arm} cells long and the surface is ${phi.filter(p => Math.abs(p) < 0.95).length} cells thick.`;
    follow(phi, crystal.profile('u'));
  },
});

function start() {
  crystal?.discard();
  crystal = new Phase(model, { size: SIZE, epsilon: epsilon.value, facets: facets.value, moisture: moisture.value, density: density.value });
  film.restart();
  film.play();
}

panel.transport(film, start, { step: false }); // one step is too small to see
const epsilon = panel.slider({ label: 'Anisotropy <var>ε</var> of the surface energy', min: 0, max: 0.3, step: 0.005, value: 0.2, show: x => x.toFixed(3), change: start });
const facets = panel.slider({ label: 'Response of facets', min: 0.03, max: 1, log: true, value: 1, show: x => x > 0.99 ? 'normal' : `${number(1 / x, 2)}× slower`, change: start });
const moisture = panel.slider({ label: 'Supersaturation <var>u</var><sub>∞</sub>', min: 0.35, max: 0.9, step: 0.01, value: 0.8, show: x => x.toFixed(2), change: start });
const density = panel.slider({ label: 'Density <var>L</var> of the ice', min: 1, max: 2, step: 0.05, value: 1.6, show: x => x.toFixed(2), change: start });
const bare = panel.toggle({ label: 'show only φ', change: () => { film.changed = true } });

// Figure 2
const chart = new Chart(find('profile'), {
  title: 'Across the surface at the tip of an arm. phi goes from 1 in the ice to -1 in the vapor over a few cells, close to a tanh curve.',
  x: { label: 'Cells from the surface', min: -10, max: 10, ticks: [-10, -5, 0, 5, 10] },
  y: { label: '*φ* and *u*', min: -1.15, max: 1.15, ticks: [-1, 0, 1] },
  show: x => number(x, 2),
  height: 250,
});
function follow(phi, u) {
  const i = phi.findIndex(p => p < 0);
  if (i < 1) return;
  const zero = i - 1 + phi[i - 1] / (phi[i - 1] - phi[i]);
  const line = values => values.map((v, k) => [k - zero, v]).filter(([x]) => Math.abs(x) <= 11);
  chart.lines = [
    { name: '*φ*', style: 1, at: x => Math.tanh(-x * 0.8 / Math.SQRT2), label: [0.42, 14, 0, 'start'] },
    { name: '*u*', style: 2, points: line(u), label: [0.92, 0, -9, 'middle'] },
  ];
  chart.dots = line(phi).map(([x, y]) => ({ x, y, style: 1, size: 3.2 }));
  chart.draw();
}
start();

/** A small crystal that loads its settings into Figure 1. */
const sample = (label, { e = 0.2, slow = 1, moist = 0.8, dense = 1.6 }, limit = 80) => small(model, {
  label, epsilon: e, facets: slow, moisture: moist, density: dense, limit,
  load() {
    [epsilon.value, facets.value, moisture.value, density.value, bare.value] = [e, slow, moist, dense, false];
    start();
    plate.canvas.scrollIntoView({ block: 'nearest' });
  },
});

/** The shape with the lowest energy, always with the same area. */
const settled = e => ({
  label: `<var>ε</var> = ${e}, lowest energy`,
  start() {}, grow: () => false, progress: () => 1,
  draw({ pen, width, height }) {
    const points = restShape(e);
    const area = points.reduce((sum, [x, y], i) => { const [a, b] = points[(i + 1) % points.length]; return sum + (x * b - a * y) / 2 }, 0);
    const scale = 0.36 * width / Math.sqrt(area / Math.PI);
    pen.fillStyle = gray(205);
    pen.beginPath();
    for (const [x, y] of points) pen.lineTo(width / 2 + x * scale, height / 2 - y * scale);
    pen.fill();
  },
});
const STRENGTHS = [0, 0.02, 0.05, 0.2];
new Row(find('corners'), [...STRENGTHS.map(settled), ...STRENGTHS.map(e => sample(`<var>ε</var> = ${e}, grown`, { e }))], { columns: 4 });

new Row(find('causes'), [['surface energy', { e: 0.2 }], ['slow attachment', { e: 0, slow: 0.05 }]].flatMap(([cause, settings]) =>
  [0.45, 0.8].map(moist => sample(`${cause}, <var>u</var><sub>∞</sub> = ${moist}`, { ...settings, moist }, moist > 0.5 ? 100 : 70))));
