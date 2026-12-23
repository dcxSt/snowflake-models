import { load, Plate, Film, Panel, number, percent, duration, font, gray, scaleBar } from '../lab.js';
import { Chart } from '../chart.js';
import { Ball, speedOf } from '../models/sphere.js';

const model = await load('sphere');
const find = id => document.getElementById(id);
const plate = new Plate(find('plate')), panel = new Panel(find('panel'));
const [FROM, TO] = [1, 100]; // µm

let balls = [], time = 0;

/** The next number that is 1, 2 or 5 times a power of ten. */
const round = x => {
  const power = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 5, 10].map(n => n * power).find(n => n >= x);
};

const film = new Film(plate, {
  pace: () => 60,
  grow() {
    const bigger = balls[0].radius > balls[1].radius ? balls[0] : balls[1];
    time += 0.0035 * bigger.radius / bigger.speed; // the bigger one grows by the same factor every second
    for (const ball of balls) ball.until(time);
    return bigger.radius < TO;
  },
  draw() {
    const pen = plate.clean(), width = plate.width / 2;
    const scale = 0.42 * width / Math.max(...balls.map(ball => ball.radius));
    const unit = time < 100 ? 1 : 60, interval = round(Math.max(time, 1e-3) / unit / 12) * unit;
    balls.forEach((ball, i) => ball.draw(pen, [i * width, 0, width, plate.height], scale, moisture.value, interval));
    pen.fillStyle = gray(0);
    pen.fillRect(width - 1, 0, 2, plate.height);
    pen.fillStyle = gray(255);
    pen.textAlign = 'left';
    balls.forEach((ball, i) => {
      const x = i * width + 14;
      pen.font = font(15, 'italic');
      pen.fillText('α', x, 24);
      const end = x + pen.measureText('α').width;
      pen.font = font(15);
      pen.fillText(` = ${number(ball.alpha, 2)}`, end, 24);
    });
    scaleBar(pen, { width, height: plate.height }, scale);
    const [a, b] = balls;
    find('said').innerHTML = `<var>t</var> = ${duration(time)} · <var>R</var> = ${number(a.radius, 2)}, ${number(b.radius, 2)} µm · <var>v</var> = ${number(a.speed)}, ${number(b.speed)} µm/s · ring = ${number(interval / unit)} ${unit > 1 ? 'min' : 's'}`;
    chart.dots = balls.map((ball, i) => ({ x: ball.radius, y: ball.speed, style: i + 1 }));
    chart.draw();
  },
});

const chart = new Chart(find('speeds'), {
  title: 'Growth speed against radius for both spheres, on logarithmic axes. Each curve is flat for small spheres and falls as 1/R for large ones, where the two come together.',
  x: { label: 'Radius *R* (µm)', min: 0.1, max: 1000, log: true, show: String },
  y: { label: 'Speed *v* (µm/s)', min: 0.003, max: 30, log: true, ticks: [0.01, 0.1, 1, 10] },
  height: 300,
});

function start() {
  for (const ball of balls) ball.discard();
  const [a, b] = [left.value, right.value];
  balls = [a, b].map(alpha => new Ball(model, alpha, moisture.value, { from: FROM, to: TO, dr: FROM / 20 }));
  time = 0;
  for (const ball of balls) ball.until(0);
  chart.lines = [
    { name: `*α* = ${number(a, 2)}`, style: 1, at: r => speedOf(a, moisture.value, r), label: [0.03, 0, -8, 'start'] },
    { name: `*α* = ${number(b, 2)}`, style: 2, at: r => speedOf(b, moisture.value, r), label: [0.03, 0, 19, 'start'] },
  ];
  film.restart();
  film.play();
}

panel.transport(film, start, { step: false });
const left = panel.slider({ label: '<var>α</var> of the left sphere', min: 0.001, max: 1, log: true, value: 1, show: x => number(x, 2), change: start });
const right = panel.slider({ label: '<var>α</var> of the right sphere', min: 0.001, max: 1, log: true, value: 0.01, show: x => number(x, 2), change: start });
const moisture = panel.slider({ label: 'Supersaturation <var>σ</var><sub>∞</sub>', min: 0.01, max: 0.3, log: true, value: 0.1, show: x => percent(x), change: start });
start();
