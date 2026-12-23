import { load, Plate, Film, Panel, captions, connect, number } from '../lab.js';
import { turntable } from '../solid.js';
import { Snowfake, FAKES } from '../models/snowfake.js';

const model = await load('snowfake');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Tick', 'Across', 'Thick', 'Vapor at the start');

let recipe = FAKES.plate, flake;

const film = new Film(plate, {
  budget: 12,
  grow() {
    flake.step();
    return Math.max(flake.radius, flake.height) < recipe.limit && flake.time < 60000;
  },
  draw() {
    plate.clean();
    flake.draw(plate, table.turn(), { zoom: table.zoom, cut: table.cut, last: film.done || !film.playing });
    if (flake.restless) film.changed = true;
    caption(number(flake.time), `${2 * flake.radius + 1} cells`, `${flake.thickness} cell${flake.thickness > 1 ? 's' : ''}`, number(flake.rule.rho));
  },
});

function start() {
  flake?.discard();
  flake = new Snowfake(model, recipe);
  film.restart();
  film.play();
}

panel.transport(film, start);
const table = turntable(panel, film);

// A number for the slider, from a table with seven.
const first = (numbers, i = 0) => Array.isArray(numbers) ? numbers[i] : numbers;
const beta = () => {
  const [, , , ...rest] = Array.isArray(recipe.beta) ? recipe.beta : Array(7).fill(recipe.beta);
  return [face.value, side.value, side.value, ...rest];
};
const change = rule => { recipe = { ...recipe, ...rule, then: null }; flake.rule = { ...flake.rule, ...rule }; flake.next = null; flake.change(recipe) };
const rho = panel.slider({ label: 'Vapor density', note: 'ρ', min: 0.05, max: 0.16, step: 0.001, value: recipe.rho, show: x => x.toFixed(3), change: rho => { recipe = { ...recipe, rho }; start() } });
const mu = panel.slider({ label: 'Melting', note: 'μ', min: 0, max: 0.04, step: 0.001, value: recipe.mu, show: x => `${number(100 * x)}% a tick`, change: mu => change({ mu }) });
const face = panel.slider({ label: 'To freeze on a face', note: 'β', min: 1, max: 6, step: 0.05, value: 2.5, show: x => `${x.toFixed(2)} units`, change: () => change({ beta: beta() }) });
const side = panel.slider({ label: 'To freeze on a side', note: 'β', min: 1, max: 6, step: 0.05, value: 2, show: x => `${x.toFixed(2)} units`, change: () => change({ beta: beta() }) });

function grow(name, view = 'top', more = {}) {
  recipe = { ...FAKES[name], ...more };
  [rho.value, mu.value, face.value, side.value] = [recipe.rho, first(recipe.mu, 1), first(recipe.beta), first(recipe.beta, 1)];
  table.look(view);
  start();
}
start();

connect({
  plate: () => grow('plate'),
  fern: () => grow('fern'),
  star: () => grow('star'),
  bare: () => grow('bare'),
  tips: () => grow('tips'),
  solid: () => grow('star', 'top', { mu: 0 }),
  thick: () => grow('thick', 'tilt'),
  open: () => table.look('side', true, 1.6),
  drum: () => grow('drum', 'tilt'),
  sprouts: () => grow('sprouts'),
  hollow: () => { grow('hollow', 'tilt') },
  butterfly: () => grow('butterfly', 'tilt'),
  falling: () => grow('falling'),
});
