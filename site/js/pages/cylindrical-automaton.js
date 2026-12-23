import { load, Plate, Film, Row, Panel, number, percent, duration, scaleBar } from '../lab.js';
import { Chart } from '../chart.js';
import { Weather } from '../weather.js';
import { Crystal, panel as small, shape } from '../models/cylinder.js';

const LIMIT = 42; // cells from the middle to the edge of a finished crystal
const model = await load('cylinder');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));

let crystal;

const film = new Film(plate, {
  pace: () => 90,
  grow() {
    crystal.step();
    return Math.max(crystal.radius, crystal.height) < LIMIT;
  },
  draw() {
    const pen = plate.clean(), { radius, height, dx } = crystal;
    scaleBar(pen, plate, crystal.draw(pen, [0, 0, plate.width, plate.height], { reach: 1.25 * LIMIT }));
    const [rim, face] = crystal.sticking.map(alpha => alpha < 1e-4 ? '< 10<sup>−4</sup>' : number(alpha, 2));
    find('said').innerHTML = `<var>t</var> = ${duration(crystal.time)} · ${shape(radius, height)} (${number(2 * radius * dx)} × ${number(2 * height * dx)} µm) · <var>α</var><sub>prism</sub> = ${rim}, <var>α</var><sub>basal</sub> = ${face}`;
  },
});

function start() {
  crystal?.discard();
  crystal = new Crystal(model, { cold: weather.cold, sigma: weather.sigma, narrow: rule.value === 'narrow', cells: 64 });
  for (const chart of charts) {
    chart.dots = chart.lines.map((line, i) => ({ x: weather.cold, y: line.at(weather.cold), style: i + 1 }));
    chart.draw();
  }
  film.restart();
  film.play();
}

// Figure 2
const labels = { wide: [[0.1, 8, 14, 'start'], [0.1, -4, -10, 'middle']], narrow: [[0.42, 0, 21, 'middle'], [0.115, 0, 21, 'middle']] };
const charts = ['wide', 'narrow'].map(kind => new Chart(find(kind), {
  title: `The nucleation barriers on ${kind} facets against temperature.`,
  x: { label: 'Temperature (°C)', min: 1, max: 32, ticks: [5, 10, 15, 20, 25, 30], show: c => `−${number(c, 2)}` },
  y: { label: 'Barrier *σ*₀ (%)', min: 0.02, max: 20, log: true, ticks: [0.1, 1, 10] },
  lines: [
    { name: 'prism', style: 1, at: cold => 100 * model.side_barrier(cold, kind === 'narrow'), label: labels[kind][0] },
    { name: 'basal', style: 2, at: cold => 100 * model.face_barrier(cold, kind === 'narrow'), label: labels[kind][1] },
  ],
  notes: [{ x: 26.5, y: 0.043, text: `${kind} facets` }],
  show: x => number(x, 2),
  height: 270,
}));

panel.transport(film, start);
const rule = panel.choice({ label: 'Barriers measured on', options: { narrow: 'narrow facets', wide: 'wide facets' }, value: 'narrow', change: start });
const weather = new Weather(panel, { cold: 15, sigma: 0.02, change: start });
start();

new Row(find('shapes'), [5, 15].flatMap(cold => [0.005, 0.01, 0.02, 0.04, 0.08].map(sigma => small(model, {
  label: `−${cold} °C, ${percent(sigma)}`, cold, sigma,
  load() { rule.value = 'narrow'; weather.set(cold, sigma); start(); plate.canvas.scrollIntoView({ block: 'nearest' }) },
}))), { columns: 5 });
