import { load, Plate, Film, Panel, captions, connect, number, percent, duration, scaleBar } from '../lab.js';
import { Chart } from '../chart.js';
import { Front } from '../models/front.js';

const model = await load('front');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Time', 'Across', 'Vapor at a corner', 'Vapor mid-side', 'The middle hangs back');

let crystal, limit = 45, wide, kept;

const film = new Film(plate, {
  pace: () => 100,
  grow() {
    // Get a little bigger, however many steps that takes.
    const goal = crystal.tip * 1.004, end = performance.now() + 12;
    while (crystal.tip < goal && performance.now() < end) crystal.step();
    if (crystal.tip > kept + limit / 18) { crystal.keep(); kept = crystal.tip }
    return crystal.tip < limit;
  },
  draw() {
    const pen = plate.clean();
    const goal = Math.max(8, 1.16 * crystal.tip);
    wide += (goal - wide) * 0.1;
    if (Math.abs(wide / goal - 1) > 0.003) film.changed = true;
    const scale = Math.min(plate.width, plate.height) / 2 / wide;
    const { sag, side } = crystal;
    // round numbers only
    const wish = 0.1 * crystal.tip / Math.max(sag, 1e-9), power = 10 ** Math.floor(Math.log10(wish));
    const magnify = glass.value ? Math.max(1, [5, 2, 1].map(n => n * power).find(n => n <= wish)) : 1;
    crystal.draw(pen, [0, 0, plate.width, plate.height], { scale, magnify, air: magnify === 1 });
    scaleBar(pen, plate, scale);
    if (magnify > 1) {
      pen.fillStyle = '#e6eff7';
      pen.font = '600 15px system-ui, sans-serif';
      pen.textAlign = 'right';
      pen.fillText(`dents drawn ${number(magnify)}× deeper`, plate.width - 16, plate.height - 16);
    }
    caption(duration(crystal.time), `${number(2 * crystal.tip)} µm`,
      side.length ? percent(side[0].sigma, 3) : '–', side.length ? percent(side.at(-1).sigma, 3) : '–',
      sag < 1e-6 ? '–' : sag < 1 ? `${number(1000 * sag, 2)} nm` : `${number(sag, 2)} µm`);
    follow(side);
  },
});

function start(settings = {}) {
  const { a = slow.value, b = fast.value, sigma = far.value, end = Math.min(300, Math.max(20, 4.5 / a)), fine } = settings;
  [slow.value, fast.value, far.value, limit] = [a, b, sigma, end];
  crystal?.discard();
  crystal = new Front(model, { slow: a, fast: b, sigma, fine });
  [wide, kept] = [8, crystal.tip];
  film.restart();
  film.play();
}

panel.transport(film, () => start());
const glass = panel.toggle({ label: 'Magnify the dents in the sides', change: () => { film.changed = true } });
const change = () => crystal.change({ slow: slow.value, fast: fast.value, sigma: far.value });
const slow = panel.slider({ label: 'Sticking on a facet', note: 'α', min: 0.005, max: 1, log: true, value: 0.1, show: x => number(x, 2), change });
const fast = panel.slider({ label: 'Sticking in between', note: 'α', min: 0.1, max: 100, log: true, value: 1, show: x => number(x, 2), change });
const far = panel.slider({ label: 'Supersaturation', note: 'σ', min: 0.005, max: 0.3, log: true, value: 0.05, show: x => percent(x), change });

const chart = new Chart(document.querySelector('#side'), {
  title: 'Along one side of the crystal, from a corner to the middle: the vapor falls, the sticking rises, and the two multiplied stay the same.',
  x: { label: 'From a corner to the middle of the side', min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], show: x => `${Math.round(100 * x)}%` },
  y: { label: 'Compared with the corner', min: 0.8, max: 1.2 },
  show: x => `${number(100 * x)}%`,
  height: 260,
});

/** Show what happens along a side. */
function follow(side) {
  if (side.length < 3) { chart.lines = []; chart.draw(); return }
  const [corner] = side;
  const line = value => side.map(s => [1 - s.along / corner.along, value(s) / value(corner)]);
  const [vapor, sticking, growth] = [s => s.sigma, s => s.alpha, s => s.sigma * s.alpha].map(line);
  const most = Math.max(...[...vapor, ...sticking, ...growth].map(([, v]) => Math.max(v, 1 / v)));
  const top = [1.02, 1.05, 1.1, 1.2, 1.5, 2, 3, 5, 10, 20, 50].find(n => n >= most) ?? 100;
  Object.assign(chart.y, { min: 1 / top, max: top, log: top > 1.5, ticks: top > 1.5 ? [1 / top, 1, top] : [2 - top, 1, top].filter(t => t >= 1 / top) });
  chart.lines = [
    { name: 'growth', color: 0, points: growth, label: [0.5, 0, 16] },
    { name: 'sticking', color: 1, points: sticking, label: [1, 0, -8, 'end'] },
    { name: 'vapor', color: 2, points: vapor, label: [1, 0, 18, 'end'] },
  ];
  chart.draw();
}
start({ end: 45 });

const show = (settings, magnify = false) => () => {
  glass.value = magnify;
  start({ b: 1, sigma: 0.05, ...settings });
};
connect({
  grow: show({ a: 0.1, end: 45 }),
  round: show({ a: 1, end: 45 }),
  sag: show({ a: 0.01, end: 20 }, true),
  tenth: show({ a: 0.1, end: 45 }),
  third: show({ a: 0.03, end: 150 }),
  hundredth: show({ a: 0.01, end: 300, fine: 30 }),
  test: show({ a: 1, b: 100, sigma: 0.04, end: 60, fine: 36 }),
});
