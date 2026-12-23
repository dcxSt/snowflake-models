import { load, Plate, Film, Panel, captions, connect, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Cluster } from '../models/dla.js';

const model = await load('dla');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Ice', 'Radius', 'Molecules sent in', 'Dimension so far');

const cluster = new Cluster(model, 190);
let following = false; // one molecule at a time, at walking pace
let walk = null;       // the path of the one being followed, and how far along it is
let wide = 14;         // the radius that fits on the plate
let sizes = [];        // cells and radius as the crystal grew
let highlight = false;

const film = new Film(plate, {
  pace: () => following ? Infinity : speed.value,
  grow() {
    if (following) {
      if (walk && walk.step < walk.path.length / 3) return; // still on its way
      const more = cluster.walk();
      walk = { path: cluster.path.slice(), step: 0 };
      note();
      film.due = 0;
      return more;
    }
    walk = null;
    const more = cluster.walk();
    if (cluster.walkers % 50 === 0 || !more) note();
    return more;
  },
  draw() {
    const goal = Math.max(14, cluster.radius + 7);
    wide += (goal - wide) * (film.playing ? 0.12 : 1);
    if (Math.abs(goal - wide) > 0.05) film.changed = true;
    const scale = Math.min(plate.width, plate.height) / 2 / wide;
    const { cells } = cluster;
    const arriving = walk && walk.step < walk.path.length / 3;
    cluster.draw(plate, {
      scale, now: arriving ? cells - 1.5 : cells,
      hot: highlight ? Math.max(10, cells * 0.05) : following && !arriving ? 1.5 : 0,
    });
    if (arriving) follow(scale);
    caption(`${number(cells)} cells`, `${number(cluster.radius)} cells`, number(cluster.walkers), dimension());
  },
});

/** Draw the path of one molecule, a few jumps at a time. */
function follow(scale) {
  const { pen } = plate, { path } = walk;
  const [x, y] = [i => plate.width / 2 + path[3 * i] * scale, i => plate.height / 2 + path[3 * i + 1] * scale];
  const last = path.length / 3;
  walk.step = Math.min(last, walk.step + Math.max(0.5, last / 75));
  const here = Math.min(last - 1, Math.floor(walk.step));
  pen.lineWidth = 1;
  for (let i = 0; i <= here; i++) {
    const age = here - i;
    if (path[3 * i + 2] > 0.5 && age < 12) {
      pen.strokeStyle = `rgb(150 185 215 / ${0.5 - age / 26})`;
      pen.beginPath();
      pen.arc(x(i), y(i), path[3 * i + 2] * scale, 0, 7);
      pen.stroke();
    }
  }
  pen.strokeStyle = 'rgb(255 160 92 / .75)';
  pen.lineWidth = 1.5;
  pen.beginPath();
  for (let i = 0; i <= here; i++) pen.lineTo(x(i), y(i));
  pen.stroke();
  pen.fillStyle = '#ffa05c';
  pen.beginPath();
  pen.arc(x(here), y(here), Math.max(3.5, scale * 0.35), 0, 7);
  pen.fill();
  film.changed = true;
}

function note() {
  const [radius, cells] = [cluster.radius, cluster.cells];
  if (radius > 4 && (!sizes.length || radius > sizes.at(-1)[0] * 1.03)) {
    sizes.push([radius, cells]);
    chart.lines[1].points = sizes;
    chart.dots = [{ x: radius, y: cells, color: 1 }];
    chart.draw();
  }
}

/** The slope of cells against radius, on logarithmic axes. */
function dimension() {
  const points = sizes.filter(([radius]) => radius > 8).map(([radius, cells]) => [Math.log(radius), Math.log(cells)]);
  if (points.length < 12) return '–';
  const mean = k => points.reduce((sum, p) => sum + p[k], 0) / points.length;
  const [mx, my] = [mean(0), mean(1)];
  return (points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / points.reduce((s, [x]) => s + (x - mx) ** 2, 0)).toFixed(2);
}

const chart = new Chart(document.querySelector('#slope'), {
  title: 'Cells of ice against the radius of the crystal, on logarithmic axes, next to lines for a solid disc and for a crystal of dimension 1.71.',
  x: { label: 'Radius (cells)', min: 5, max: 200, log: true, ticks: [5, 10, 20, 50, 100, 200] },
  y: { label: 'Cells of ice', min: 10, max: 200000, log: true },
  lines: [
    { name: 'a solid disc', color: 0, at: r => 3.63 * r * r, label: [0.55, -10, -6, 'end'] },
    { name: 'this crystal', color: 1, points: [], label: [1, 8, 18, 'start'] },
  ],
  show: x => number(x, 2),
});

function start({ s = stickiness.value, m = hits.value, one = false, pace = speed.value, tips = false } = {}) {
  [stickiness.value, hits.value, speed.value] = [s, m, pace];
  following = one;
  highlight = lit.value = tips;
  mode.value = one ? 'one' : 'many';
  walk = null;
  sizes = [];
  wide = 14;
  cluster.start({ stickiness: s, hits: Math.round(m) });
  if (one) while (cluster.cells < 250) cluster.walk(); // something for it to run into
  film.restart();
  film.play();
}

panel.transport(film, () => start({ one: following, tips: highlight }), { step: false, again: 'New crystal' });
const mode = panel.choice({ label: 'Molecules', options: { one: 'One at a time', many: 'A stream of them' }, value: 'many', change: key => { following = key === 'one'; film.done = false; film.play() } });
const speed = panel.slider({ label: 'Molecules a second', min: 20, max: 200000, log: true, value: 1500, show: x => number(x, 2) });
const stickiness = panel.slider({ label: 'Chance of sticking', note: 's', min: 0.005, max: 1, log: true, value: 1, show: x => number(x, 2), change: () => cluster.change(stickiness.value, Math.round(hits.value)) });
const hits = panel.slider({ label: 'Hits it takes to freeze', note: 'm', min: 1, max: 150, log: true, value: 1, show: x => Math.round(x), change: () => cluster.change(stickiness.value, Math.round(hits.value)) });
const lit = panel.toggle({ label: 'Light up the newest twentieth', change: on => { highlight = on; film.changed = true } });

connect({
  one: () => start({ s: 1, m: 1, one: true }),
  many: () => start({ s: 1, m: 1, pace: 3000 }),
  tips: () => start({ s: 1, m: 1, pace: 3000, tips: true }),
  slippery: () => start({ s: 0.02, m: 1, pace: 3000 }),
  quiet: () => start({ s: 1, m: 60, pace: 200000 }),
});
