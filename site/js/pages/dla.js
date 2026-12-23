import { load, Plate, Film, Row, Panel, gray, number } from '../lab.js';
import { Chart } from '../chart.js';
import { Cluster, panel as small } from '../models/dla.js';

const model = await load('dla');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));

const cluster = new Cluster(model, 190);
let walk = null; // the path of the walker being followed, and how far along it is
let wide = 14;   // the radius that fits on the plate
let sizes = [];  // radius and number of cells as the cluster grew

const film = new Film(plate, {
  pace: () => single.value ? Infinity : speed.value,
  grow() {
    if (single.value) {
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
    const scale = plate.side / 2 / wide, { cells } = cluster;
    const arriving = walk && walk.step < walk.path.length / 3;
    cluster.draw(plate, { scale, now: arriving ? cells - 1.5 : cells });
    if (arriving) follow(scale);
    const slope = dimension();
    find('said').textContent = `${number(cells)} cells within a radius of ${number(cluster.radius)}, from ${number(cluster.walkers)} walkers.`
      + (slope ? ` Slope so far: ${slope}.` : '');
  },
});

/** Draw the path of one walker, a few jumps at a time. */
function follow(scale) {
  const { pen } = plate, { path } = walk;
  const [x, y] = [i => plate.width / 2 + path[3 * i] * scale, i => plate.height / 2 + path[3 * i + 1] * scale];
  const last = path.length / 3;
  walk.step = Math.min(last, walk.step + Math.max(0.5, last / 75));
  const here = Math.min(last - 1, Math.floor(walk.step));
  pen.lineWidth = 1;
  for (let i = Math.max(0, here - 11); i <= here; i++) {
    if (path[3 * i + 2] < 0.5) continue;
    pen.strokeStyle = gray(255, 0.6 - (here - i) / 20);
    pen.beginPath();
    pen.arc(x(i), y(i), path[3 * i + 2] * scale, 0, 7);
    pen.stroke();
  }
  pen.strokeStyle = gray(255, 0.8);
  pen.beginPath();
  for (let i = 0; i <= here; i++) pen.lineTo(x(i), y(i));
  pen.stroke();
  pen.fillStyle = gray(255);
  pen.beginPath();
  pen.arc(x(here), y(here), Math.max(3, scale * 0.3), 0, 7);
  pen.fill();
  film.changed = true;
}

function note() {
  const [radius, cells] = [cluster.radius, cluster.cells];
  if (radius > 4 && (!sizes.length || radius > sizes.at(-1)[0] * 1.03)) {
    sizes.push([radius, cells]);
    chart.lines[1].points = sizes;
    chart.dots = [{ x: radius, y: cells, style: 1 }];
    chart.draw();
  }
}

/** The slope of cells against radius, on logarithmic axes. */
function dimension() {
  const points = sizes.filter(([radius]) => radius > 8).map(([radius, cells]) => [Math.log(radius), Math.log(cells)]);
  if (points.length < 12) return null;
  const mean = k => points.reduce((sum, p) => sum + p[k], 0) / points.length;
  const [mx, my] = [mean(0), mean(1)];
  return (points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / points.reduce((s, [x]) => s + (x - mx) ** 2, 0)).toFixed(2);
}

const chart = new Chart(find('slope'), {
  title: 'Frozen cells against the radius of the cluster, on logarithmic axes. The cluster falls further and further below the line for a solid disc.',
  x: { label: 'Radius *R*', min: 5, max: 200, log: true, ticks: [5, 10, 20, 50, 100, 200] },
  y: { label: 'Frozen cells', min: 10, max: 200000, log: true, show: v => ({ 10: '10', 100: '10²', 1000: '10³', 10000: '10⁴', 100000: '10⁵' })[v] },
  lines: [
    { name: 'solid disc', style: 0, at: r => 3.63 * r * r, label: [0.6, -10, -4, 'end'] },
    { name: 'cluster', style: 1, points: [], label: [0.55, 8, 18, 'start'] },
  ],
  show: x => number(x, 2),
});

function start(settings) {
  if (settings) [stickiness.value, hits.value, speed.value, single.value] = [settings.stickiness ?? 1, settings.hits ?? 1, settings.pace ?? 1500, false];
  walk = null;
  sizes = [];
  wide = 14;
  cluster.start({ stickiness: stickiness.value, hits: Math.round(hits.value) });
  if (single.value) while (cluster.cells < 250) cluster.walk(); // something for it to run into
  film.restart();
  film.play();
}
const show = settings => { start(settings); plate.canvas.scrollIntoView({ block: 'nearest' }) };
const change = () => cluster.change(stickiness.value, Math.round(hits.value));

panel.transport(film, () => start(), { step: false });
const single = panel.toggle({ label: 'follow single walkers', change: () => { if (film.done || cluster.cells < 250) start(); else film.play() } });
const speed = panel.slider({ label: 'Walkers per second', min: 20, max: 200000, log: true, value: 1500, show: x => number(x, 2) });
const stickiness = panel.slider({ label: 'Probability of sticking <var>s</var>', min: 0.005, max: 1, log: true, value: 1, show: x => number(x, 2), change });
const hits = panel.slider({ label: 'Hits before a cell freezes <var>m</var>', min: 1, max: 150, log: true, value: 1, show: x => Math.round(x), change });
start();

new Row(find('kinds'), [
  { label: '<var>s</var> = 1, <var>m</var> = 1', stickiness: 1, hits: 1 },
  { label: '<var>s</var> = 0.2', stickiness: 0.2, hits: 1 },
  { label: '<var>s</var> = 0.02', stickiness: 0.02, hits: 1 },
  { label: '<var>m</var> = 60', stickiness: 1, hits: 60 },
].map(({ label, ...settings }) => small(model, { label, limit: 70, ...settings, load: () => show({ ...settings, pace: settings.hits > 1 ? 100000 : 3000 }) })), { seconds: 9 });
