import { load, Plate, Film, Panel, captions, connect, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Crystal } from '../models/packard.js';

const SIZE = 255;
// What Gravner and Griffeath proved, for every rule that freezes on one neighbor and not on two.
const PROVEN = {
  1: 'about 63.5%', 13: 'exactly 5/6', 14: 'about 96.9%', 15: 'about 80.3%', 16: 'about 74.0%',
  134: 'exactly 21/22', 135: 'exactly 5/6', 136: '100%', 145: 'about 96.9%', 146: '99.5% or more',
  156: 'about 93.8%', 1345: 'exactly 21/22', 1346: '100%', 1356: '100%', 1456: 'just under 100%', 13456: '100%',
};

const model = await load('packard');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Step', 'Ice', 'Share of its hexagon', 'Proven share in the end');

const crystal = new Crystal(model, SIZE);
const rule = new Set([1]);
let step = 0, wide = 3, target = SIZE, hurry = 1;

const film = new Film(plate, {
  pace: () => hurry * (2 + step / 5),
  grow() {
    if (step >= target) return false;
    slider.value = ++step;
  },
  draw() {
    wide = film.done || !film.playing ? step : wide + (step + 1 - wide) * 0.25; // zoom out smoothly
    crystal.draw(plate, step, { scale: Math.min(plate.width / (2 * wide + 3.2), plate.width / 9), relief: 0 });
    if (film.playing && !film.done) film.changed = true;
    caption(number(step), `${number(crystal.count[step])} cells`, `${number(100 * crystal.density(step))}%`,
      rule.has(2) ? '100%' : PROVEN[[...rule].sort().join('')]);
    chart.dots = [{ x: step, y: crystal.density(step), color: 1 }];
    chart.draw();
  },
});

const chart = new Chart(document.querySelector('#density'), {
  title: 'The share of its hexagon that is ice, after every step. It rises and falls, and peaks one step before each power of two.',
  x: { label: 'Step', min: 1, max: SIZE, ticks: [1, 63, 127, 191, 255], show: v => Math.round(v) },
  y: { label: 'Share of its hexagon that is ice', min: 0, max: 1, show: v => `${Math.round(100 * v)}%`, ticks: [0, 0.25, 0.5, 0.75, 1] },
  show: v => `${number(100 * v)}%`,
  height: 220,
});

function choose(...numbers) {
  rule.clear();
  for (const n of numbers) rule.add(n);
  for (const button of neighbors.children) button.setAttribute('aria-pressed', rule.has(+button.value));
  crystal.grow(rule);
  chart.lines = [{ name: '', color: 1, points: crystal.count.map((_, i) => [i, crystal.density(i)]).slice(1) }];
  film.changed = true;
}

function play({ from = 0, to = SIZE, speed = 1 } = {}) {
  [step, target, hurry] = [from, to, speed];
  wide = Math.max(from, 3);
  slider.value = step;
  film.restart();
  film.play();
}

panel.transport(film, () => play());
const slider = panel.slider({ label: 'Step', min: 0, max: SIZE, step: 1, value: 0, change: value => { step = value; target = SIZE; film.done = false; film.play(false); film.changed = true } });
const neighbors = panel.choice({
  label: 'Frozen neighbors it takes', options: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' }, value: 1,
  change(key) {
    const n = +key;
    if (n !== 1) rule.has(n) ? rule.delete(n) : rule.add(n);
    choose(...rule);
    if (step < 20) play();
  },
}).element;
choose(1);
play();

connect({
  slow: () => { choose(1); play({ to: 8, speed: 0.4 }) },
  again: () => { choose(1); play({ from: 63, to: 127 }) },
  koch: () => { choose(1); play({ from: 64, to: 85, speed: 0.6 }) },
  three: () => { choose(1, 3); play({ to: 127 }) },
  four: () => { choose(1, 4); play({ from: 100, to: 127 }) },
  both: () => { choose(1, 3, 4); play({ from: 100, to: 127 }) },
  trap: () => { choose(1, 4, 5, 6); play({ from: 200 }) },
  two: () => { choose(1, 2); play({ to: 40 }) },
});
