import { load, Plate, Film, Row, Panel, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Crystal, panel as small } from '../models/packard.js';

const SIZE = 170; // a third of the way from one hexagon to the next
// What Gravner and Griffeath proved, for every rule that freezes with one neighbor and not with two.
const PROVEN = {
  '1': '0.6353', '1 3': '5/6', '1 4': '0.9689', '1 5': '0.8026', '1 6': '0.7396', '1 3 4': '21/22', '1 3 5': '5/6', '1 3 6': '1',
  '1 4 5': '0.9689', '1 4 6': 'more than 0.995', '1 5 6': '0.9378', '1 3 4 5': '21/22', '1 3 4 6': '1', '1 3 5 6': '1',
  '1 4 5 6': 'more than 0.9999994', '1 3 4 5 6': '1',
};

const model = await load('packard');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));
const crystal = new Crystal(model, SIZE);
let step = 0, wide = 3;

const film = new Film(plate, {
  pace: () => 2 + step / 5,
  grow() {
    slider.value = ++step;
    return step < SIZE;
  },
  draw() {
    wide = film.done || !film.playing ? step : wide + (step + 1 - wide) * 0.25; // zoom out smoothly
    crystal.draw(plate, step, { scale: Math.min(plate.width / (2 * wide + 3.2), plate.width / 9) });
    if (film.playing && !film.done) film.changed = true;
    find('said').textContent = `Step ${step}. ${number(crystal.count[step])} cells are frozen, ${number(100 * crystal.density(step))}% of the hexagon around them.`;
    chart.dots = [{ x: step, y: crystal.density(step), style: 1 }];
    chart.draw();
  },
});

const chart = new Chart(find('density'), {
  title: 'The fraction of the hexagon that is frozen after every step. It peaks one step before each power of two.',
  x: { label: 'Step *n*', min: 3, max: SIZE, log: true, ticks: [3, 7, 15, 31, 63, 127], show: v => String(Math.round(v)) },
  y: { label: 'Fraction frozen', min: 0, max: 1, show: v => number(v, 2), ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] },
});

function choose(rule) {
  neighbors.value = rule;
  crystal.grow(rule.map(Number));
  chart.lines = [{ name: '', style: 1, points: crystal.count.map((_, i) => [i, crystal.density(i)]).slice(1) }];
  film.changed = true;
}

function play() {
  step = 0;
  wide = 3;
  film.restart();
  film.play();
}

panel.transport(film, play);
const slider = panel.slider({ label: 'Step', min: 0, max: SIZE, step: 1, value: 0, change: value => { step = value; film.done = false; film.play(false); film.changed = true } });
const neighbors = panel.boxes({ label: 'A cell freezes if it has this many frozen neighbors:', options: ['1', '2', '3', '4', '5', '6'], value: ['1'], always: ['1'], change: choose });
choose(['1']);
play();

new Row(find('cycle'), [63, 85, 106, 127].map(steps => {
  const crystal = new Crystal(model, 127);
  crystal.grow([1]);
  return {
    label: `Step ${steps}`, start() {}, grow: () => false, progress: () => 1,
    draw(plate) { crystal.draw(plate, steps, { scale: plate.side / 258 }) },
  };
}), { seconds: 0 });

new Row(find('rules'), Object.entries(PROVEN).map(([key, density]) => {
  const rule = key.split(' ');
  return small(model, { label: `${key}<br>${density}`, rule: rule.map(Number), steps: 42, load() { choose(rule); play(); plate.canvas.scrollIntoView({ block: 'nearest' }) } });
}), { columns: 8, seconds: 6 });
