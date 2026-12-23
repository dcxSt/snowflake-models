import { load, Plate, Film, calm, number, scaleBar } from './lab.js';
import { Flake, Weather } from './models/reiter.js';
import { Front } from './models/front.js';
import { nakaya } from './nakaya.js';
import { gallery } from './gallery.js';

// A flake that falls through weather of its own. No two are alike.
const sky = new Plate(document.querySelector('#hero'));
const flake = new Flake(await load('reiter'), 140, 0.42);
let weather = new Weather(), rest = 0;
const falling = new Film(sky, {
  pace: () => 190,
  budget: 8,
  quiet: calm,
  grow() {
    weather.blow(flake);
    return flake.step(2.44, weather.gamma);
  },
  draw() {
    sky.clean();
    flake.draw(sky, { scale: 0.86 * Math.min(sky.width, sky.height) / (2 * flake.size + 1) });
  },
});
function another() {
  clearTimeout(rest);
  weather = new Weather(0.3 + 0.3 * Math.random());
  flake.start(weather.beta);
  falling.restart();
  falling.play();
}
falling.onchange = () => { if (falling.done && !calm) rest = setTimeout(another, 12000) };
document.querySelector('#another').addEventListener('click', another);

// Four outlines that differ only in how well their flat sides hold on to molecules.
const STICKING = [0.01, 0.03, 0.1, 0.3], [SMALLEST, LARGEST] = [6, 80];
const row = new Plate(document.querySelector('#sizes'));
const slider = document.querySelector('#size'), size = document.querySelector('#size-now');
const front = await load('front');
const outlines = STICKING.map(slow => ({ slow, crystal: new Front(front, { slow, radius: 4, fine: 26 }), sizes: [] }));
let dragging = calm; // until then the slider moves by itself
slider.max = Math.log(LARGEST / SMALLEST);
slider.value = 0;
const wanted = () => SMALLEST * Math.exp(+slider.value);
const known = () => Math.min(...outlines.map(({ sizes }) => sizes.at(-1)?.tip ?? 0));
const lined = new Film(row, {
  budget: 9,
  grow() {
    // Let the smallest one catch up first.
    const next = outlines.reduce((a, b) => (a.sizes.at(-1)?.tip ?? 0) <= (b.sizes.at(-1)?.tip ?? 0) ? a : b);
    const { crystal, sizes } = next, goal = Math.max(SMALLEST, (sizes.at(-1)?.tip ?? 0) * 1.03), end = performance.now() + 9;
    while (crystal.tip < goal && performance.now() < end) crystal.step();
    if (crystal.tip >= goal) sizes.push({ tip: crystal.tip, outline: crystal.outline.map(a => a.slice()) });
    if (!dragging) slider.value = Math.log(Math.max(SMALLEST, known()) / SMALLEST);
    return known() < LARGEST;
  },
  draw() {
    const pen = row.clean(), columns = row.width < 560 ? 2 : 4;
    const [w, h] = [row.width / columns, row.height / (outlines.length / columns)];
    const tip = Math.max(SMALLEST, Math.min(wanted(), known())), scale = Math.min(w, h - 26) * 0.42 / tip;
    outlines.forEach(({ crystal, sizes, slow }, i) => {
      const at = sizes.findLast(s => s.tip <= tip * 1.0001) ?? sizes[0];
      const [x, y] = [(i % columns + 0.5) * w, (Math.floor(i / columns) + 0.5) * h - 12];
      if (at) {
        pen.fillStyle = '#a9cbf5';
        pen.fill(crystal.path(at.outline, [x, y], scale * tip / at.tip));
      }
      pen.fillStyle = '#c3d3e2';
      pen.font = '14px system-ui, sans-serif';
      pen.textAlign = 'center';
      pen.fillText(`1 in ${number(1 / slow, 1)} stays`, x, y + h / 2 - 4);
    });
    if (columns === 4) scaleBar(pen, { width: row.width * 0.5, height: 40 }, scale);
    size.textContent = `${number(2 * tip, 2)} µm`;
  },
});
slider.addEventListener('input', () => { dragging = true; lined.changed = true });
lined.play();

nakaya(document.querySelector('#nakaya'), document.querySelector('#nakaya-controls'), document.querySelector('#nakaya-says'));
gallery(document.querySelectorAll('.card'));
