import { load, Plate, Film, Row, Panel, number } from '../lab.js';
import { turntable } from '../solid.js';
import { Snowfake, FAKES, panel as small } from '../models/snowfake.js';

const NAMES = {
  plate: 'plate with ridges', thick: 'double plate', fern: 'fern', star: 'star with side branches', bare: 'bare star', tips: 'broad tips',
  hollow: 'hollow column', needle: 'needle', drum: 'capped column', butterfly: 'butterflake', sprouts: 'plate, then ferns', falling: 'falling crystal',
};
const model = await load('snowfake');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));

let recipe = FAKES.plate, flake;

const film = new Film(plate, {
  grow() {
    flake.step();
    return Math.max(flake.radius, flake.height) < recipe.limit && flake.time < 60000;
  },
  draw() {
    plate.clean();
    flake.draw(plate, table.turn(), { zoom: table.zoom, cut: table.cut, last: film.done || !film.playing });
    if (flake.restless) film.changed = true;
    find('said').textContent = `Step ${number(flake.time)} · ${2 * flake.radius + 1} cells across · ${flake.thickness} layers thick`;
  },
});

function start() {
  flake?.discard();
  flake = new Snowfake(model, recipe);
  film.restart();
  film.play();
}

function use(settings, view = 'top', cut = false) {
  recipe = settings;
  const at = (numbers, i) => Array.isArray(numbers) ? numbers[i] : numbers;
  [rho.value, mu.value, face.value, side.value] = [recipe.rho, at(recipe.mu, 1), at(recipe.beta, 0), at(recipe.beta, 1)];
  table.look(view, cut);
  start();
}

/** Change the rule of the growing crystal. */
function change(rule) {
  recipe = { ...recipe, ...rule, then: null };
  flake.next = null;
  flake.change(recipe);
}
const beta = () => {
  const [, , , ...rest] = Array.isArray(recipe.beta) ? recipe.beta : Array(7).fill(recipe.beta);
  return [face.value, side.value, side.value, ...rest];
};

panel.transport(film, start);
const kind = panel.select({ label: 'Parameters', options: NAMES, value: 'plate', change: name => use(FAKES[name], ['thick', 'hollow', 'needle', 'drum', 'butterfly'].includes(name) ? 'tilt' : 'top') });
const rho = panel.slider({ label: 'Vapor density <var>ρ</var>', min: 0.05, max: 0.16, step: 0.001, value: recipe.rho, show: x => x.toFixed(3), change: rho => { recipe = { ...recipe, rho }; start() } });
const mu = panel.slider({ label: 'Melting <var>μ</var>', min: 0, max: 0.04, step: 0.001, value: recipe.mu, show: x => x.toFixed(3), change: mu => change({ mu }) });
const face = panel.slider({ label: 'Threshold <var>β</var> on a face', min: 1, max: 6, step: 0.05, value: 2.5, show: x => x.toFixed(2), change: () => change({ beta: beta() }) });
const side = panel.slider({ label: 'Threshold <var>β</var> on a side', min: 1, max: 6, step: 0.05, value: 2, show: x => x.toFixed(2), change: () => change({ beta: beta() }) });
const table = turntable(panel, film);
start();

/** A small version of a crystal. Pressing it grows a big one in Figure 1, with `rule` changed in the same way. */
const sample = (name, label, box, { rule, view = 'top', cut = false, ...look } = {}) => small(model, {
  label, recipe: { ...FAKES[name], ...rule, ...box }, cut, ...look,
  load() { kind.value = rule ? null : name; use({ ...FAKES[name], ...rule }, view, cut); plate.canvas.scrollIntoView({ block: 'nearest' }) },
});
const flat = { rings: 96, layers: 22, limit: 60 };

new Row(find('densities'), [0.16, 0.12, 0.09, 0.08].map(rho =>
  sample('star', `<var>ρ</var> = ${rho}`, rho < 0.09 ? { rings: 120, layers: 26, limit: 60 } : flat, { rule: { rho } })));
new Row(find('melting'), [0, 0.008, 0.012, 0.014].map(mu =>
  sample('star', `<var>μ</var> = ${mu}`, flat, { rule: { rho: 0.12, mu } })));

// Each of these two crystals is shown twice.
const seeds = [['plate', 'one layer'], ['thick', 'three layers']].flatMap(([name, label]) => {
  const whole = sample(name, `${label}, from above`, { rings: 100, layers: 34, limit: 45 });
  const half = sample(name, `${label}, cut in half`, {}, { view: 'side', cut: true });
  return [whole, { ...half, start() {}, grow: () => !whole.done, progress: whole.progress, draw: plate => whole.draw(plate, null, { lean: 82, cut: true }) }];
});
new Row(find('seeds'), seeds);

const tilted = { view: 'tilt', lean: 62, spin: 14 };
new Row(find('others'), [
  sample('hollow', 'hollow column', { rings: 60, layers: 70, limit: 45 }, tilted),
  sample('needle', 'needle', { rings: 50, layers: 70, limit: 45 }, tilted),
  sample('drum', 'capped column', { rings: 84, layers: 60, limit: 40 }, { ...tilted, reach: 54 }),
  sample('butterfly', 'butterflake', { rings: 90, layers: 30, limit: 34 }, { ...tilted, reach: 40 }),
]);
