// The cards on the front page. Each one grows a small crystal of its own, and again when you point at it.

import { load, Plate, Film, calm } from './lab.js';
import { pose } from './solid.js';

/** For each model: how to start over, take a step and draw, and how many steps to take per second. */
const DEMOS = {
  async reiter(model) {
    const { Flake } = await import('./models/reiter.js');
    const flake = new Flake(model, 62, 0.4);
    return { pace: 130, start: () => flake.start(0.4), grow: () => flake.step(2.44, 0.001), draw: plate => flake.draw(plate) };
  },
  async packard(model) {
    const { Crystal } = await import('./models/packard.js');
    const crystal = new Crystal(model, 63);
    crystal.grow([1, 3]);
    let step = 0;
    return { pace: 9, start: () => { step = 0 }, grow: () => ++step < 63, draw: plate => crystal.draw(plate, step, { scale: Math.min(plate.width, plate.height) / 130 }) };
  },
  async dla(model) {
    const { Cluster } = await import('./models/dla.js');
    const cluster = new Cluster(model, 78);
    return { pace: 700, start: () => cluster.start(), grow: () => cluster.walk(), draw: plate => cluster.draw(plate, { scale: Math.min(plate.width, plate.height) / 166 }) };
  },
  async sphere(model) {
    const { Ball } = await import('./models/sphere.js');
    let balls = [], time;
    return {
      pace: 60,
      start() {
        for (const ball of balls) ball.discard();
        balls = [1, 0.03].map(alpha => new Ball(model, alpha, 0.05, { from: 0.4, to: 30, dr: 0.02 }));
        time = 0;
        for (const ball of balls) ball.until(0);
      },
      grow() {
        time += 0.012 * balls[0].radius / balls[0].speed;
        for (const ball of balls) ball.until(time);
        return balls[0].radius < 30;
      },
      draw(plate) {
        const scale = Math.min(plate.width / 2, plate.height) * 0.42 / balls[0].radius;
        balls.forEach((ball, i) => ball.draw(plate.pen, [i * plate.width / 2, 0, plate.width / 2, plate.height], scale, 0.05));
      },
    };
  },
  async cylinder(model) {
    const { Crystal } = await import('./models/cylinder.js');
    let crystal;
    return {
      pace: 90,
      start() { crystal?.discard(); crystal = new Crystal(model, { cold: 5, sigma: 0.04, cells: 48 }) },
      grow() { crystal.step(); return Math.max(crystal.radius, crystal.height) < 32 },
      draw(plate) { crystal.draw(plate.pen, [0, 0, plate.width, plate.height], { reach: 36 }) },
    };
  },
  async snowfake(model) {
    const { Snowfake, FAKES } = await import('./models/snowfake.js');
    let flake;
    return {
      turning: true,
      start() { flake?.discard(); flake = new Snowfake(model, { ...FAKES.fern, rings: 96, layers: 22 }) },
      grow() { flake.step(); return flake.radius < 60 },
      draw(plate, now) { flake.draw(plate, pose(38, now / 130)) },
    };
  },
  async kelly_boyer(model) {
    const [{ Crystal }, measured] = [await import('./models/kelly_boyer.js'), await load('cylinder')];
    let crystal, capped;
    return {
      turning: true,
      start() { crystal?.discard(); crystal = new Crystal(model, measured, { cold: 30, sigma: 0.03, rings: 50, layers: 36 }); capped = false },
      grow() {
        if (!capped && crystal.height >= 11) { crystal.change({ cold: 15, sigma: 0.04 }); capped = true }
        crystal.step();
        return crystal.radius < 27;
      },
      draw(plate, now) { crystal.draw(plate, pose(60, now / 130)) },
    };
  },
  async front(model) {
    const { Front } = await import('./models/front.js');
    let crystal, kept;
    return {
      pace: 70,
      start() { crystal?.discard(); crystal = new Front(model, { slow: 0.1, fine: 30 }); kept = 5 },
      grow() {
        const goal = crystal.tip * 1.006;
        for (let i = 0; i < 60 && crystal.tip < goal; i++) crystal.step();
        if (crystal.tip > kept + 2.5) { crystal.keep(); kept = crystal.tip }
        return crystal.tip < 42;
      },
      draw(plate) { crystal.draw(plate.pen, [0, 0, plate.width, plate.height], { scale: Math.min(plate.width, plate.height) / 100 }) },
    };
  },
  async phase(model) {
    const { Phase } = await import('./models/phase.js');
    let crystal;
    return {
      start() { crystal?.discard(); crystal = new Phase(model, { size: 116 }) },
      grow() { crystal.step(); return crystal.arm < 92 },
      draw(plate) { crystal.draw(plate, { scale: Math.min(plate.width, plate.height) / 212 }) },
    };
  },
};

export function gallery(cards) {
  for (const card of cards) {
    const canvas = card.querySelector('canvas'), name = canvas.dataset.model;
    // Wait until it is nearly on screen.
    new IntersectionObserver(async ([entry], watch) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      const demo = await DEMOS[name](await load(name));
      const plate = new Plate(canvas);
      demo.start();
      const film = new Film(plate, {
        budget: 2.5,
        quiet: calm,
        pace: () => demo.pace ?? Infinity,
        grow: demo.grow,
        draw(now) {
          plate.clean();
          demo.draw(plate, calm ? 0 : now);
          if (demo.turning && !calm) film.changed = true;
        },
      });
      card.addEventListener('pointerenter', () => { if (film.done) { demo.start(); film.restart() } });
    }, { rootMargin: '200px' }).observe(canvas);
  }
}
