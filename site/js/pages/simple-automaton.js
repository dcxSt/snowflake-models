import { load, Plate, Film, Panel, captions, connect, number } from '../lab.js';
import { Flake, Weather } from '../models/reiter.js';

const model = await load('reiter');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Step', 'Arm', 'Pace', 'Fills');

const flake = new Flake(model, 120, 0.35);
let weather = null;
let near = 0; // how far zoomed in, from 0 to 1
let breath = null, breathing;

const film = new Film(plate, {
  pace: () => speed.value,
  grow() {
    if (weather?.blow(flake) || weather) { gamma.value = weather.gamma; beta.value = weather.beta }
    if (breath) flake.breathe(breath, 16, 0.02);
    return flake.step(alpha.value, gamma.value);
  },
  draw() {
    const wide = plate.width / (2 * flake.size + 1);
    const scale = near ? plate.width / 11.5 : wide;
    flake.draw(plate, { scale, relief: near ? 0 : 1 });
    if (near) flake.label(plate, scale);
    if (breath) {
      const { pen } = plate, [x, y] = breath;
      pen.strokeStyle = '#ffa05c';
      pen.beginPath();
      pen.arc(plate.width / 2 + x * wide, plate.height / 2 + y * wide, 16 * wide, 0, 7);
      pen.stroke();
    }
    describe();
  },
});

function describe() {
  const { arm, froze, steps } = flake, pace = froze[arm] - froze[arm - 1];
  caption(number(steps), `${arm} cells`,
    arm > 4 && pace > 0 ? `${pace} ${pace > 1 ? 'steps' : 'step'} per cell` : '–',
    arm > 4 ? `${Math.round(100 * flake.fills)}% of its hexagon` : '–');
}

function start(settings = {}) {
  const { a = alpha.value, b = beta.value, c = gamma.value, windy = false, zoom = false, pace = 160 } = settings;
  [alpha.value, beta.value, gamma.value, speed.value] = [a, b, c, pace];
  weather = windy ? new Weather(b) : null;
  drift.value = windy;
  near = zoom;
  breath = null;
  clearTimeout(breathing);
  flake.start(b);
  film.restart();
  film.play();
}

panel.transport(film, () => start({ windy: drift.value, zoom: near, pace: speed.value }));
const beta = panel.slider({ label: 'Vapor in the air', note: 'β', min: 0, max: 0.95, step: 0.005, value: 0.35, show: x => x.toFixed(3), change: b => { weather = null; drift.value = false; if (flake.beta > 0) flake.moisten(b); else start() } });
const gamma = panel.slider({ label: 'Extra water at the surface', note: 'γ', min: 0.0001, max: 0.02, log: true, value: 0.001, show: x => number(x, 2) });
const alpha = panel.slider({ label: 'How fast vapor spreads', note: 'α', min: 0, max: 2.8, step: 0.01, value: 2.44, show: x => x.toFixed(2) });
const speed = panel.slider({ label: 'Steps a second', min: 1, max: 3000, log: true, value: 160, show: x => number(x, 2) });
const drift = panel.toggle({ label: 'Let the weather change as it falls', change: on => { weather = on ? new Weather(beta.value) : null } });

// Hold the pointer on the plate to breathe on the flake.
const feel = event => {
  const scale = plate.width / (2 * flake.size + 1);
  const [x, y] = plate.point(event);
  breath = [(x - plate.width / 2) / scale, (y - plate.height / 2) / scale];
  film.changed = true;
};
plate.canvas.addEventListener('pointerdown', event => { if (near) return; plate.canvas.setPointerCapture(event.pointerId); feel(event) });
plate.canvas.addEventListener('pointermove', event => { if (breath) feel(event) });
for (const end of ['pointerup', 'pointercancel']) plate.canvas.addEventListener(end, () => { breath = null; film.changed = true });

connect({
  zoom: () => start({ a: 2.44, b: 0.35, c: 0.001, zoom: true, pace: 1.2 }),
  corners: () => start({ a: 2.44, b: 0.35, c: 0.001 }),
  dry: () => start({ a: 2.44, b: 0, c: 0.01, pace: 700 }),
  weather: () => start({ a: 2.44, b: 0.45, c: 0.001, windy: true }),
  breath: () => {
    start({ a: 2.44, b: 0.35, c: 0.001 });
    breath = [70, -10];
    breathing = setTimeout(() => { breath = null }, 6000);
  },
  twelve: () => start({ a: 2.44, b: 0.36, c: 0.001 }),
  one: () => start({ a: 2.44, b: 0.75, c: 0.001, pace: 25 }),
  broken: () => start({ a: 2.73, b: 0.35, c: 0.001 }),
});

// The family portrait: every flake on it grows here too. Click one to put it on the plate.
const family = document.querySelector('#family');
if (family) {
  const chart = new Plate(family);
  const [betas, gammas] = [[0, 0.15, 0.3, 0.35, 0.45, 0.6, 0.8], [0.01, 0.003, 0.001, 0.0001]];
  const flakes = gammas.flatMap((c, row) => betas.map((b, column) => ({ flake: new Flake(model, 45, b), b, c: b ? c : 0.01, column, row, done: false })));
  const place = ({ column, row }) => {
    const [w, h] = [(chart.width - 44) / betas.length, (chart.height - 30) / gammas.length];
    return [44 + column * w, row * h, w, h];
  };
  new Film(chart, {
    grow() {
      const next = flakes.filter(f => !f.done).sort((a, b) => a.flake.arm - b.flake.arm)[0];
      if (!next) return false;
      const { flake } = next, arm = flake.arm;
      while (flake.arm === arm && !next.done) next.done = !flake.step(2.44, next.c) || flake.steps > 12000;
    },
    draw() {
      const pen = chart.clean();
      for (const f of flakes) f.flake.draw(chart, { box: place(f), haze: 0, relief: 0.6 });
      pen.fillStyle = '#8fa5ba';
      pen.font = '12px system-ui, sans-serif';
      pen.textAlign = 'center';
      betas.forEach((b, column) => { const [x, , w] = place({ column, row: 0 }); pen.fillText(b, x + w / 2, chart.height - 10) });
      pen.textAlign = 'right';
      gammas.forEach((c, row) => { const [, y, , h] = place({ column: 0, row }); pen.fillText(c, 40, y + h / 2 + 4) });
    },
  });
  family.addEventListener('click', event => {
    const [px, py] = chart.point(event);
    const chosen = flakes.find(f => { const [x, y, w, h] = place(f); return px >= x && px < x + w && py >= y && py < y + h });
    if (chosen) start({ a: 2.44, b: chosen.b, c: chosen.c });
  });
}
