import { load, Plate, Film, Row, Panel, duration, font, number, percent, scaleBar } from '../lab.js';
import { turntable } from '../solid.js';
import { Weather } from '../weather.js';
import { Crystal, panel as small } from '../models/kelly_boyer.js';

const [model, measured] = await Promise.all([load('kelly_boyer'), load('cylinder')]);
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));

const BOX = { rings: 90, layers: 70 }, WIDEST = 58, TALLEST = 46, MOST = 60000;
const largest = ({ radius, height }) => Math.max(radius, height);

let crystal, trip = null; // the weather to come, as { later, until }
let moved = false;        // whether the weather has changed since the last step

const film = new Film(plate, {
  grow() {
    if (trip && largest(crystal) >= trip.until) {
      weather.set(trip.later.cold, trip.later.sigma);
      trip = null;
      moved = true;
    }
    if (moved) { crystal.change(weather); weather.mark(); moved = false }
    crystal.step();
    return crystal.radius < WIDEST && crystal.height < TALLEST && crystal.cells < MOST;
  },
  draw() {
    const pen = plate.clean();
    const scale = crystal.draw(plate, table.turn(), { zoom: table.zoom, cut: table.cut, last: film.done || !film.playing });
    scaleBar(pen, plate, scale / crystal.dx);
    if (crystal.restless) film.changed = true;
    find('said').textContent = `After ${duration(crystal.time)}: ${number(2 * crystal.radius * crystal.dx)} µm wide and ${number(2 * crystal.height * crystal.dx)} µm tall, ${number(crystal.cells)} cells.`;
  },
});

function start() {
  crystal?.discard();
  crystal = new Crystal(model, measured, { ...BOX, cold: weather.cold, sigma: weather.sigma });
  moved = false;
  weather.forget();
  weather.mark();
  weather.draw();
  film.restart();
  film.play();
}

/** Grow a crystal in this weather, or in one kind of weather and then another. */
let first = { cold: 15, sigma: 0.05 };
function use({ weather: { cold, sigma }, later, until }) {
  first = { cold, sigma, later, until };
  again();
}
function again() {
  weather.set(first.cold, first.sigma);
  trip = first.later ? { later: first.later, until: first.until } : null;
  start();
}

// The chart on the front page links here with the weather in the address, like #15,0.04
const [, cold, sigma] = location.hash.match(/^#([\d.]+),([\d.]+)$/) ?? [];
if (cold) first = { cold: Math.min(32, Math.max(1, +cold)), sigma: Math.min(0.32, Math.max(0.005, +sigma)) };

panel.transport(film, again);
const weather = new Weather(panel, { ...first, change(cold, sigma) {
  if (trip || film.done) first = { cold, sigma };
  trip = null;
  if (film.done) start(); else moved = true;
} });
const table = turntable(panel, film, 'tilt');
start();

/** A small plate. Pressing it grows a larger crystal in Figure 1. */
const sample = (label, conditions, more) => small(model, measured, {
  label, limit: 40, ...conditions, ...more,
  load() { table.look('tilt'); use(conditions); plate.canvas.scrollIntoView({ block: 'nearest' }) },
});
const name = ({ cold, sigma }) => `−${cold} °C, ${percent(sigma)}`;

new Row(find('habits'), [[2, 0.03], [5, 0.02], [15, 0.02], [30, 0.05]].map(([cold, sigma]) => {
  const weather = { cold, sigma };
  return sample(name(weather), { weather }, { layers: 56, reach: 50 });
}));

new Row(find('changes'), [
  { weather: { cold: 30, sigma: 0.03 }, later: { cold: 15, sigma: 0.04 }, until: 13 },
  { weather: { cold: 5, sigma: 0.02 }, later: { cold: 15, sigma: 0.04 }, until: 13 },
  { weather: { cold: 20, sigma: 0.01 }, later: { cold: 15, sigma: 0.08 }, until: 16 },
  { weather: { cold: 15, sigma: 0.04 }, later: { cold: 5, sigma: 0.03 }, until: 16 },
].map(({ weather, later, until }) =>
  sample(`${name(weather)}, then ${name(later)}`, { weather, later, until }, { limit: 34, reach: later.cold === 5 ? 46 : 38 })));

// The same crystal twice, with a clock
new Row(find('linear'), [[true, 0.01], [true, 0.1], [false, 0.01], [false, 0.1]].map(([fixed, sigma]) => {
  const one = small(model, measured, {
    label: `${fixed ? 'constant <var>α</var>' : '<var>α</var>(<var>σ</var>)'}, <var>σ</var><sub>∞</sub> = ${percent(sigma)}`,
    weather: { cold: 15, sigma, fixed: fixed ? [0.2, 0.05] : null }, limit: 30, layers: 36,
  });
  return { ...one, draw(plate) {
    const more = one.draw(plate), { pen } = plate;
    pen.font = font(15);
    pen.fillStyle = '#fff';
    pen.textAlign = 'left';
    pen.fillText(duration(one.crystal.time), 10, plate.height - 11);
    return more;
  } };
}));
