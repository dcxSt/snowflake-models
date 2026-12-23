import { load, Plate, Film, Panel, captions, connect, number, percent, duration, scaleBar } from '../lab.js';
import { Chart } from '../chart.js';
import { Ball, speedOf, X0 } from '../models/sphere.js';

const model = await load('sphere');
const plate = new Plate(document.querySelector('#plate'));
const panel = new Panel(document.querySelector('#panel'));
const caption = captions(document.querySelector('#captions'), 'Clock', 'Left', 'Right', 'Left grows');

let balls = [], time = 0, wide = 3;
const eagerness = 0.2; // the share by which the bigger ball grows each second

const film = new Film(plate, {
  pace: () => 60,
  grow() {
    const [a, b] = balls;
    const bigger = a.radius > b.radius ? a : b;
    time += eagerness * bigger.radius / bigger.speed / 60;
    for (const ball of balls) ball.until(time);
    return bigger.radius < bigger.to;
  },
  draw() {
    const [a, b] = balls;
    const pen = plate.clean();
    const largest = Math.max(a.radius, b.radius);
    wide = largest * 3.4;
    const scale = plate.width / 2 / wide;
    balls.forEach((ball, i) => ball.draw(pen, [i * plate.width / 2, 0, plate.width / 2, plate.height], scale, moisture.value));
    pen.fillStyle = '#c9d8e6';
    pen.font = '14px system-ui, sans-serif';
    pen.textAlign = 'center';
    balls.forEach((ball, i) => pen.fillText(sticks(ball.alpha), plate.width * (0.25 + i / 2), 28));
    pen.fillStyle = '#070b11';
    pen.fillRect(plate.width / 2 - 1, 0, 2, plate.height);
    scaleBar(pen, plate, scale);
    caption(duration(time), `${number(a.radius, 2)} µm`, `${number(b.radius, 2)} µm`, `${number(a.speed / b.speed, a.speed / b.speed < 2 ? 3 : 2)} times faster`);
    chart.dots = balls.map((ball, i) => ({ x: ball.radius, y: ball.speed, color: i + 1 }));
    chart.draw();
  },
});

const sticks = alpha => alpha > 0.97 ? 'every molecule sticks' : `1 in ${number(1 / alpha, 2)} sticks`;

const chart = new Chart(document.querySelector('#speeds'), {
  title: 'Growth speed against radius for both balls, on logarithmic axes. Each line is flat while the ball is small, then bends down, and the two come together when the balls are big.',
  x: { label: 'Radius (µm)', min: 0.1, max: 1000, log: true },
  y: { label: 'Growth speed (µm/s)', min: 0.003, max: 30, log: true, ticks: [0.01, 0.1, 1, 10] },
  height: 270,
});

function start({ a = left.value, b = right.value, from = 1, to = 100 } = {}) {
  [left.value, right.value] = [a, b];
  for (const ball of balls) ball.discard();
  balls = [a, b].map(alpha => new Ball(model, alpha, moisture.value, { from, to, dr: from / 20 }));
  time = 0;
  for (const ball of balls) ball.until(0);
  chart.lines = [
    { name: sticks(a), color: 1, at: r => speedOf(a, moisture.value, r), label: [0.05, 0, -8, 'start'] },
    { name: sticks(b), color: 2, at: r => speedOf(b, moisture.value, r), label: [0.05, 0, 18, 'start'] },
  ];
  film.restart();
  film.play();
}

panel.transport(film, () => start(), { step: false, again: 'Race again' });
const left = panel.slider({ label: 'Sticking, left', note: 'α', min: 0.001, max: 1, log: true, value: 1, show: x => number(x, 2), change: () => start() });
const right = panel.slider({ label: 'Sticking, right', note: 'α', min: 0.001, max: 1, log: true, value: 0.01, show: x => number(x, 2), change: () => start() });
const moisture = panel.slider({ label: 'Supersaturation', note: 'σ', min: 0.01, max: 0.3, log: true, value: 0.1, show: x => percent(x), change: () => start() });
start();

connect({
  race: () => start({ a: 1, b: 0.01 }),
  thousand: () => start({ a: 1, b: 0.001 }),
  tiny: () => start({ a: 1, b: 0.01, from: 0.1, to: 3 }),
});
