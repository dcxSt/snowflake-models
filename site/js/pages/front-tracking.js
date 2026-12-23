import { load, Plate, Film, Panel, Row, Spot, duration, font, number, percent, scaleBar } from '../lab.js';
import { Chart } from '../chart.js';
import { Front, panel as small } from '../models/front.js';

const model = await load('front');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));

/** Let a crystal grow by 0.4%, however many steps that takes. */
function extend(crystal) {
  const goal = crystal.tip * 1.004, end = performance.now() + 12;
  while (crystal.tip < goal && performance.now() < end) crystal.step();
}

let crystal, limit, wide, kept;

const film = new Film(plate, {
  pace: () => 100,
  grow() {
    extend(crystal);
    if (crystal.tip > kept + limit / 18) { crystal.keep(); kept = crystal.tip }
    return crystal.tip < limit;
  },
  draw() {
    const pen = plate.clean(), goal = Math.max(8, 1.16 * crystal.tip);
    wide += (goal - wide) * 0.1;
    if (Math.abs(wide / goal - 1) > 0.003) film.changed = true;
    const scale = plate.side / 2 / wide, { sag, side } = crystal;
    const wish = 0.1 * crystal.tip / Math.max(sag, 1e-9), power = 10 ** Math.floor(Math.log10(wish));
    const magnify = deeper.value ? Math.max(1, [5, 2, 1].map(n => n * power).find(n => n <= wish)) : 1;
    crystal.draw(pen, [0, 0, plate.width, plate.height], { scale, magnify, air: magnify === 1 });
    scaleBar(pen, plate, scale);
    if (magnify > 1) {
      pen.fillStyle = '#fff';
      pen.font = font(14);
      pen.textAlign = 'right';
      pen.fillText(`depth × ${number(magnify)}`, plate.width - 14, plate.height - 14);
    }
    const facets = side.length && sag > 1e-6 ? ` · <var>σ</var><sub>corner</sub> = ${percent(side[0].sigma)}, <var>σ</var><sub>mid</sub> = ${percent(side.at(-1).sigma)} · sag ${sag < 1 ? `${number(1000 * sag, 2)} nm` : `${number(sag, 2)} µm`}` : '';
    find('said').innerHTML = `<var>t</var> = ${duration(crystal.time)} · ${number(2 * crystal.tip)} µm across${facets}`;
  },
});

function start({ end = Math.min(400, Math.max(20, 4.5 / slow.value)), radius = 5, fine } = {}) {
  limit = end;
  crystal?.discard();
  crystal = new Front(model, { slow: slow.value, fast: fast.value, sigma: far.value, radius, fine });
  [wide, kept] = [8, crystal.tip];
  film.restart();
  film.play();
}
let again = start;

panel.transport(film, () => again());
const change = () => { again = start; crystal.change({ slow: slow.value, fast: fast.value, sigma: far.value }) };
const slow = panel.slider({ label: '<var>α</var> on a facet', min: 0.005, max: 1, log: true, value: 0.1, show: x => number(x, 2), change });
const fast = panel.slider({ label: '<var>α</var> between facets', min: 0.1, max: 100, log: true, value: 1, show: x => number(x, 2), change });
const far = panel.slider({ label: 'Supersaturation <var>σ</var><sub>∞</sub>', min: 0.005, max: 0.3, log: true, value: 0.05, show: x => percent(x), change });
const deeper = panel.toggle({ label: 'exaggerate the depth of the dents', change: () => { film.changed = true } });
start();

/** Grow a crystal in Figure 1 with these settings. */
const show = ({ slow: a, fast: b, sigma, ...rest }) => () => {
  [slow.value, fast.value, far.value, deeper.value] = [a, b, sigma, false];
  again = () => start(rest);
  again();
  plate.canvas.scrollIntoView({ block: 'nearest' });
};

// Figure 2
const chart = new Chart(find('side'), {
  title: 'Along one side of the crystal, from a corner to the middle, the vapor decreases, the attachment coefficient increases, and their product stays the same.',
  x: { label: 'Distance from the corner', min: 0, max: 1, ticks: [0, 0.5, 1], show: x => (x === 0 ? 'corner' : x === 1 ? 'middle' : `${number(x, 2)}`) },
  y: { label: 'Relative to the corner', min: 0.85, max: 1.15, ticks: [0.9, 1, 1.1] },
  height: 250,
});
const hexagon = new Front(model, { slow: 0.01, sigma: 0.05 });
const aside = new Film(new Spot(find('side')), {
  grow() { extend(hexagon); return hexagon.tip < 20 },
  draw() {
    const { side } = hexagon, [corner] = side;
    if (side.length < 3) return;
    const line = value => side.map(s => [1 - s.along / corner.along, value(s) / value(corner)]);
    chart.lines = [
      { name: '*α*', style: 1, points: line(s => s.alpha), label: [0.6, 0, -9, 'middle'] },
      { name: '*ασ*', style: 0, points: line(s => s.alpha * s.sigma), label: [0.6, 0, -7, 'middle'] },
      { name: '*σ*', style: 2, points: line(s => s.sigma), label: [0.6, 0, 19, 'middle'] },
    ];
    chart.draw();
  },
});
aside.quiet = false;

// Figures 3 and 4
const mark = (plate, scale) => scaleBar(plate.pen, plate, scale);
new Row(find('sizes'), [0.3, 0.1, 0.03, 0.01].map(slow => {
  const settings = { slow, fast: 1, sigma: 0.05, radius: 0.35 / slow };
  return small(model, { ...settings, limit: 3.5 / slow, fine: slow < 0.02 ? 24 : 20, mark, label: `<var>α</var><sub>facet</sub> = ${slow}`, load: show({ ...settings, end: 4.5 / slow }) });
}));
new Row(find('test'), [[1, 100], [0.01, 1]].map(([slow, fast]) => {
  const settings = { slow, fast, sigma: 0.04, radius: 5 };
  return small(model, { ...settings, limit: 40, every: 2.5, fine: 30, mark, label: `<var>α</var> from ${slow} to ${fast}`, load: show({ ...settings, end: 60, fine: 36 }) });
}));
