import { load, Plate, Film, Panel, captions, connect, number, percent, duration, scaleBar } from '../lab.js';
import { Chart } from '../chart.js';
import { Weather } from '../weather.js';
import { Crystal, shape } from '../models/cylinder.js';

const LIMIT = 42; // cells from the middle to the edge of a finished crystal
const model = await load('cylinder');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Time', 'Wide and tall', 'Shape', 'Sticks to rim', 'Sticks to face');

let crystal, wide = 12;

const film = new Film(plate, {
  pace: () => 90,
  grow() {
    crystal.step();
    return Math.max(crystal.radius, crystal.height) < LIMIT;
  },
  draw() {
    const pen = plate.clean();
    const { radius, height } = crystal;
    const goal = Math.min(crystal.cells - 1, Math.max(12, 1.3 * Math.max(radius, height)));
    wide += (goal - wide) * 0.08;
    if (Math.abs(goal - wide) > 0.05) film.changed = true;
    scaleBar(pen, plate, crystal.draw(pen, [0, 0, plate.width, plate.height], { reach: wide }));
    const [rim, face] = crystal.sticking.map(chance => chance < 0.0005 ? 'hardly any' : percent(chance));
    caption(duration(crystal.time), `${number(2 * radius * crystal.dx)} × ${number(2 * height * crystal.dx)} µm`, shape(radius, height), rim, face);
  },
});

function start({ cold = weather.cold, sigma = weather.sigma, narrow = rule.value === 'narrow' } = {}) {
  weather.set(cold, sigma);
  rule.value = narrow ? 'narrow' : 'wide';
  crystal?.discard();
  crystal = new Crystal(model, { cold, sigma, narrow, dx: 0.3, cells: 64 });
  wide = 12;
  explain();
  film.restart();
  film.play();
}

panel.transport(film, () => start());
const rule = panel.choice({ label: 'Barriers', options: { wide: 'Wide facets', narrow: 'Narrow facets' }, value: 'narrow', change: () => start() });
const weather = new Weather(panel, { cold: 15, sigma: 0.02, change: () => start() });

const chart = new Chart(document.querySelector('#barriers'), {
  title: 'The barrier to a new layer on the sides and on the faces, against temperature. On wide facets the two curves cross once. On narrow ones they cross three times.',
  x: { label: 'Degrees below zero', min: 1, max: 32, ticks: [5, 10, 15, 20, 25, 30] },
  y: { label: 'Barrier (%)', min: 0.02, max: 20, log: true, ticks: [0.1, 1, 10] },
  show: x => number(x, 2),
  height: 270,
});

function explain() {
  const narrow = rule.value === 'narrow';
  const side = cold => 100 * model.side_barrier(cold, narrow), face = cold => 100 * model.face_barrier(cold, narrow);
  chart.lines = [
    { name: 'on the sides', color: 1, at: side, label: [0.93, 0, -10, 'end'] },
    { name: 'on the faces', color: 2, at: face, label: [0.93, 0, 22, 'end'] },
  ];
  chart.dots = [{ x: weather.cold, y: side(weather.cold), color: 1 }, { x: weather.cold, y: face(weather.cold), color: 2 }];
  chart.draw();
}
start();

connect({
  coin: () => start({ cold: 15, sigma: 0.02, narrow: true }),
  pencil: () => start({ cold: 5, sigma: 0.01, narrow: true }),
  wide: () => start({ cold: 15, sigma: 0.02, narrow: false }),
  narrow: () => start({ cold: 15, sigma: 0.02, narrow: true }),
  hollow: () => start({ cold: 5, sigma: 0.04, narrow: true }),
  split: () => start({ cold: 15, sigma: 0.12, narrow: true }),
  solid: () => start({ cold: 8, sigma: 0.005, narrow: true }),
});
