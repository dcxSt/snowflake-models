import { load, Plate, Film, Panel, captions, connect, number, duration, percent, scaleBar } from '../lab.js';
import { turntable } from '../solid.js';
import { Weather, cloud } from '../weather.js';
import { Crystal } from '../models/kelly_boyer.js';

const [model, measured] = await Promise.all([load('kelly_boyer'), load('cylinder')]);
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Time', 'Wide and tall', 'Cells frozen');

const BOX = { rings: 90, layers: 70 }, WIDEST = 58, TALLEST = 46, MOST = 60000;
let crystals = []; // one, or two to compare
let pilot = null;  // changes the weather along the way
let blown = false; // whether the weather has just changed

const film = new Film(plate, {
  budget: 12,
  pace: () => crystals.length === 2 ? 60 : Infinity,
  grow() {
    if (crystals.length === 2) {
      // Let the one that is behind go first.
      const [a, b] = crystals;
      const next = (a.radius - b.radius || a.cells - b.cells) <= 0 ? a : b;
      next.step();
      return Math.min(a.radius, b.radius) < 30;
    }
    const [crystal] = crystals;
    pilot?.(crystal);
    if (blown) {
      crystal.change(weather);
      weather.mark();
      blown = false;
    }
    crystal.step();
    return crystal.radius < WIDEST && crystal.height < TALLEST && crystal.cells < MOST;
  },
  draw() {
    const pen = plate.clean(), turn = table.turn();
    const look = { zoom: table.zoom, cut: table.cut, last: film.done || !film.playing };
    if (crystals.length === 1) {
      const [crystal] = crystals;
      const scale = crystal.draw(plate, turn, look);
      scaleBar(pen, plate, scale / crystal.dx);
      caption(duration(crystal.time), size(crystal), number(crystal.cells));
    } else {
      crystals.forEach((crystal, i) => {
        const [x, width] = [i * plate.width / 2, plate.width / 2];
        crystal.draw(plate, turn, { ...look, box: [x, 0, width, plate.height] });
        pen.textAlign = 'center';
        pen.fillStyle = '#9db2c6';
        pen.font = '15px system-ui, sans-serif';
        pen.fillText(`${percent(crystal.sigma)} supersaturation`, x + width / 2, 32);
        pen.fillStyle = '#e6eff7';
        pen.font = '600 24px system-ui, sans-serif';
        pen.fillText(`${number(crystal.time)} s`, x + width / 2, plate.height - 26);
      });
      const both = show => crystals.map(show).join(' and ');
      caption(both(c => `${number(c.time)} s`), both(size), both(c => number(c.cells)));
    }
    if (crystals.some(c => c.restless)) film.changed = true;
  },
});
const size = c => `${number(2 * c.radius * c.dx)} × ${number(2 * c.height * c.dx)} µm`;

function grow(...recipes) {
  for (const crystal of crystals) crystal.discard();
  crystals = recipes.map(recipe => Object.assign(new Crystal(model, measured, { ...BOX, ...recipe }), { sigma: recipe.sigma }));
  weather.forget();
  weather.mark();
  weather.draw();
  blown = false;
  film.restart();
  film.play();
}

/** Grow one crystal, starting in this weather. */
function one({ cold = weather.cold, sigma = weather.sigma } = {}, way = null, view = 'tilt') {
  weather.set(cold, sigma);
  pilot = way;
  table.look(view);
  grow({ cold, sigma });
}

let again = () => one();
panel.transport(film, () => again());
const table = turntable(panel, film, 'tilt');
const weather = new Weather(panel, {
  cold: 15, sigma: 0.05,
  change: () => {
    pilot = null;
    if (crystals.length === 1 && !film.done) blown = true; else { again = () => one(); again() }
  },
});

/** Let the weather drift to another place, once the crystal is big enough. */
const drift = (when, { cold, sigma }) => {
  let ready = false;
  return crystal => {
    ready ||= when(crystal);
    if (!ready || (weather.cold === cold && weather.sigma === sigma)) return;
    const next = Math.abs(weather.cold - cold) <= 0.5 ? cold : weather.cold + 0.5 * Math.sign(cold - weather.cold);
    const left = Math.abs(cold - next);
    weather.set(next, left ? sigma + (weather.sigma - sigma) * left / (left + 0.5) : sigma);
    blown = true;
  };
};

/** A trip that is never the same twice, always close to what the inside of a cloud is like. */
const wander = () => {
  let [goal, wait] = [weather.cold, 0];
  return () => {
    if (wait-- > 0) return;
    if (Math.abs(goal - weather.cold) < 0.5) goal = 3 + 25 * Math.random();
    const cold = weather.cold + 0.5 * Math.sign(goal - weather.cold);
    weather.set(cold, Math.max(0.01, cloud(cold) * (0.45 + 0.35 * Math.sin(1.7 * cold))));
    blown = true;
    wait = 20;
  };
};

const run = trial => () => { again = trial; trial() };
const pair = fixed => run(() => {
  table.look('tilt');
  pilot = null;
  weather.set(15, 0.05);
  grow(...[0.01, 0.1].map(sigma => ({ cold: 15, sigma, fixed })));
});
connect({
  star: run(() => one({ cold: 15, sigma: 0.05 })),
  plate: run(() => one({ cold: 20, sigma: 0.01 })),
  column: run(() => one({ cold: 30, sigma: 0.02 })),
  skeleton: run(() => one({ cold: 8, sigma: 0.01 })),
  same: pair([0.7, 0.1]),
  different: pair(null),
  capped: run(() => one({ cold: 30, sigma: 0.03 }, drift(({ height }) => height >= 18, { cold: 15, sigma: 0.04 }))),
  wander: run(() => { const cold = Math.round(6 + 20 * Math.random()); one({ cold, sigma: 0.6 * cloud(cold) }); pilot = wander() }),
});
// The chart on the front page links here with the weather in the address, like #15,0.04
const [, cold, sigma] = location.hash.match(/^#([\d.]+),([\d.]+)$/) ?? [];
if (cold) again = () => one({ cold: Math.min(32, Math.max(1, +cold)), sigma: Math.min(0.32, Math.max(0.005, +sigma)) });
again();
