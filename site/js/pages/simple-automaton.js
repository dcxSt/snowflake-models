import { load, Plate, Film, Row, Panel, Spot, ICE, font, gray, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Flake, panel as small } from '../models/reiter.js';

const model = await load('reiter');
const find = id => document.getElementById(id);
const DEFAULT = { alpha: 2.44, beta: 0.35, gamma: 0.001 };

// Figure 1
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));
const flake = new Flake(model, 120, DEFAULT.beta);
let touch = null; // where the reader adds vapor

const film = new Film(plate, {
  pace: () => speed.value,
  grow() {
    if (touch) flake.breathe(touch, 14, 0.02);
    return flake.step(alpha.value, gamma.value);
  },
  draw() {
    const scale = flake.draw(plate);
    if (touch) {
      const { pen } = plate;
      pen.strokeStyle = gray(255);
      pen.beginPath();
      pen.arc(plate.width / 2 + touch[0] * scale, plate.height / 2 + touch[1] * scale, 14 * scale, 0, 7);
      pen.stroke();
    }
    const { arm, froze, steps } = flake, pace = froze[arm] - froze[arm - 1];
    find('said').textContent = `Step ${number(steps)}. The arms are ${arm} cells long`
      + (arm > 4 ? `, the last cell took ${pace} step${pace === 1 ? '' : 's'}, and ${Math.round(100 * flake.fills)}% of the hexagon around them is ice.` : '.');
  },
});

function start(settings) {
  for (const [key, value] of Object.entries(settings ?? {})) sliders[key].value = value;
  touch = null;
  flake.start(beta.value);
  film.restart();
  film.play();
}
/** Load the settings of another figure. */
const show = settings => { start({ ...DEFAULT, ...settings }); plate.canvas.scrollIntoView({ block: 'nearest' }) };

panel.transport(film, () => start());
const beta = panel.slider({ label: 'Initial vapor <var>β</var>', min: 0, max: 0.95, step: 0.005, value: DEFAULT.beta, show: x => x.toFixed(3), change: () => start() });
const gamma = panel.slider({ label: 'Added per step <var>γ</var>', min: 0.0001, max: 0.02, log: true, value: DEFAULT.gamma, show: x => number(x, 2) });
const alpha = panel.slider({ label: 'Diffusion <var>α</var>', min: 0, max: 2.8, step: 0.01, value: DEFAULT.alpha, show: x => x.toFixed(2) });
const speed = panel.slider({ label: 'Steps per second', min: 1, max: 3000, log: true, value: 160, show: x => number(x, 2) });
const sliders = { alpha, beta, gamma };

const feel = event => {
  const [x, y] = plate.point(event), scale = plate.width / (2 * flake.size + 1);
  touch = [(x - plate.width / 2) / scale, (y - plate.height / 2) / scale];
  film.changed = true;
};
plate.canvas.addEventListener('pointerdown', event => { plate.canvas.setPointerCapture(event.pointerId); feel(event) });
plate.canvas.addEventListener('pointermove', event => touch && feel(event));
for (const end of ['pointerup', 'pointercancel']) plate.canvas.addEventListener(end, () => { touch = null; film.changed = true });

// Figure 2: the first steps, with the numbers in the cells
new Row(find('steps'), [0, 1, 4, 5].map(steps => {
  const flake = new Flake(model, 8, DEFAULT.beta);
  while (flake.steps < steps) flake.step(DEFAULT.alpha, DEFAULT.gamma);
  return {
    label: `Step ${steps}`, start() {}, grow: () => false, progress: () => 1,
    draw(plate) { flake.draw(plate, { scale: plate.width / 5.4, relief: 0, old: ICE.new }); flake.label(plate, plate.width / 5.4) },
  };
}), { seconds: 0 });

// Figure 3: the map of all flakes
const map = new Plate(find('map'));
const [betas, gammas] = [[0, 0.15, 0.3, 0.35, 0.45, 0.6, 0.8], [0.01, 0.003, 0.001, 0.0001]];
const flakes = gammas.flatMap((c, row) => betas.map((b, column) =>
  ({ flake: new Flake(model, 45, b), beta: b, gamma: c, pace: b ? c : 0.01, column, row, done: false }))); // without vapor only the clock depends on gamma
const place = ({ column, row }) => {
  const [w, h] = [(map.width - 58) / betas.length, (map.height - 34) / gammas.length];
  return [58 + column * w, row * h, w, h];
};
new Film(map, {
  grow() {
    const next = flakes.reduce((a, b) => !b.done && (!a || b.flake.arm < a.flake.arm) ? b : a, null);
    if (!next) return false;
    const { flake } = next, { arm } = flake;
    while (flake.arm === arm && !next.done) next.done = !flake.step(DEFAULT.alpha, next.pace);
  },
  draw() {
    const pen = map.clean();
    for (const f of flakes) f.flake.draw(map, { box: place(f), haze: 0, relief: 0.8 });
    pen.fillStyle = gray(225);
    pen.font = font(15);
    pen.textAlign = 'center';
    betas.forEach((b, column) => { const [x, , w] = place({ column, row: 0 }); pen.fillText(b, x + w / 2, map.height - 13) });
    pen.textAlign = 'right';
    gammas.forEach((c, row) => { const [, y, , h] = place({ column: 0, row }); pen.fillText(c, 50, y + h / 2 + 5) });
    pen.textAlign = 'left';
    pen.font = font(16, 'italic');
    pen.fillText('γ', 8, 18);
    pen.fillText('β', 40, map.height - 13);
  },
});
map.canvas.addEventListener('click', event => {
  const [px, py] = map.point(event);
  const chosen = flakes.find(f => { const [x, y, w, h] = place(f); return px >= x && px < x + w && py >= y && py < y + h });
  if (chosen) show({ beta: chosen.beta, gamma: chosen.gamma });
});

// Figure 4: how long the tip of an arm takes for one cell
const chart = new Chart(find('pace'), {
  title: 'Steps per cell against beta. The curve goes down in stairs, from 28 at 0.25 to 1 at 0.72.',
  x: { label: '*β*', min: 0.25, max: 0.85, ticks: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8] },
  y: { label: 'Steps per cell', min: 0, max: 30 },
});
const measured = [];
new Film(new Spot(find('pace')), {
  grow() {
    const beta = 0.25 + 0.00125 * measured.length, flake = new Flake(model, 50, beta);
    while (flake.arm < 20) flake.step(DEFAULT.alpha, DEFAULT.gamma);
    const steps = flake.froze[20] - flake.froze[19];
    measured.push([beta, measured.at(-1)?.[1] ?? steps], [beta, steps]); // the curve is made of stairs
    flake.discard();
    return beta < 0.85;
  },
  draw() { chart.lines = [{ name: '', style: 1, points: measured }]; chart.draw() },
});

// Figures 5 and 6
new Row(find('weather'), [1, 2, 3, 4].map(i => small(model, { label: `Flake ${i}`, size: 80, random: true })));
new Row(find('unstable'), [2.62, 2.73].map(alpha => small(model, { label: `<var>α</var> = ${alpha}`, size: 85, alpha, load: () => show({ alpha }) })));
