// Nakaya's diagram, computed: the cross section of a crystal for every temperature and supersaturation.

import { Plate, Panel, ICE, calm, duration, font, gray, number, percent } from './lab.js';
import { cloud } from './weather.js';
import { shape } from './models/cylinder.js';

const MOISTURE = [0.16, 0.08, 0.04, 0.02, 0.01, 0.005];
const COLD = { wide: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30], narrow: [2, 5, 8, 12, 15, 20, 30] };
const [CELLS, LIMIT, DX] = [36, 24, 0.5]; // the grid, the size of a finished crystal, and µm per cell
const LAB = [[3.5, 'plates'], [9.5, 'columns'], [22, 'plates'], [99, 'columns']]; // what grows in the lab, and down to where

export function nakaya(canvas, controls, picked) {
  const plate = new Plate(canvas);
  const workers = Array.from({ length: Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)) },
    () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
  let crystals = [], cold = [], started = false, over = null;
  const choice = new Panel(controls).choice({
    label: 'Barriers measured on', options: { narrow: 'narrow facets', wide: 'wide facets' }, value: 'narrow', change: () => grow(),
  });

  function grow() {
    started = true;
    cold = canvas.clientWidth < 620 ? COLD.narrow : COLD.wide;
    canvas.style.aspectRatio = cold === COLD.narrow ? 7 / 7.6 : 14 / 7;
    crystals = MOISTURE.flatMap((sigma, row) => cold.map((c, column) => ({ id: row * cold.length + column, sigma, cold: c, row, column })));
    workers.forEach((worker, w) => worker.postMessage({
      crystals: crystals.filter(({ id }) => id % workers.length === w).map(({ id, cold, sigma }) => ({ id, cold, sigma })),
      narrow: choice.value === 'narrow', cells: CELLS, dx: DX, limit: LIMIT,
    }));
    say();
    later();
  }

  for (const worker of workers) worker.onmessage = ({ data }) => {
    if (data.narrow !== (choice.value === 'narrow') || !crystals[data.id]) return;
    Object.assign(crystals[data.id], data);
    paint(crystals[data.id]);
    if (over?.id === data.id) say();
    if (!calm || crystals.every(c => c.done)) later();
  };

  /** Turn a crystal into a small picture. */
  function paint(crystal) {
    const { froze, time } = crystal, size = 2 * LIMIT + 2;
    crystal.picture ??= Object.assign(document.createElement('canvas'), { width: size, height: size });
    const pen = crystal.picture.getContext('2d'), image = pen.createImageData(size, size);
    for (let r = 0; r <= LIMIT; r++) for (let z = 0; z <= LIMIT; z++) {
      const t = froze[r * CELLS + z];
      if (t < 0) continue;
      const level = ICE.old + (ICE.new - ICE.old) * t / time;
      for (const px of [LIMIT + 1 + r, LIMIT - r]) for (const py of [LIMIT + 1 + z, LIMIT - z]) {
        image.data.set([level, level, level, 255], 4 * (py * size + px));
      }
    }
    pen.putImageData(image, 0, 0);
  }

  let waiting = false;
  const later = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; draw() });
  };

  /** The sizes of the margins and of a cell of the chart. */
  const layout = () => {
    const [left, bottom] = [plate.width < 620 ? 46 : 64, 78];
    return { left, bottom, w: (plate.width - left - 8) / cold.length, h: (plate.height - bottom - 8) / MOISTURE.length };
  };

  function draw() {
    if (!cold.length) return;
    const pen = plate.clean(), { left, w, h } = layout(), right = left + w * cold.length;
    const x = column => left + (column + 0.5) * w, y = row => 8 + (row + 0.5) * h;
    const foot = 8 + MOISTURE.length * h;
    if (over) {
      pen.fillStyle = gray(48);
      pen.fillRect(x(over.column) - w / 2, y(over.row) - h / 2, w, h);
    }
    pen.imageSmoothingEnabled = false;
    const size = Math.min(w, h) * 0.9;
    for (const { picture, row, column } of crystals) {
      if (picture) pen.drawImage(picture, x(column) - size / 2, y(row) - size / 2, size, size);
    }
    pen.font = font(15);
    pen.fillStyle = gray(225);
    pen.textAlign = 'right';
    MOISTURE.forEach((sigma, row) => pen.fillText(percent(sigma), left - 10, y(row) + 5));
    pen.textAlign = 'center';
    cold.forEach((c, column) => pen.fillText(`−${c}`, x(column), foot + 16));

    // how moist it is inside a cloud
    const line = sigma => 8 + (0.5 + Math.log2(MOISTURE[0] / sigma)) * h;
    pen.save();
    pen.beginPath();
    pen.rect(left, 8, w * cold.length, foot - 8);
    pen.clip();
    pen.strokeStyle = gray(200);
    pen.setLineDash([4, 5]);
    pen.beginPath();
    cold.forEach((c, column) => pen.lineTo(x(column), line(cloud(c))));
    pen.stroke();
    pen.restore();

    // what grows in the lab
    const across = c => {
      const next = cold.findIndex(d => d > c);
      if (next <= 0) return next ? right : left;
      return x(next - 1) + (c - cold[next - 1]) / (cold[next] - cold[next - 1]) * w;
    };
    let from = left;
    pen.strokeStyle = gray(225);
    for (const [until, name] of LAB) {
      const to = until > cold.at(-1) ? right : across(until);
      pen.beginPath();
      pen.moveTo(from + 3, foot + 36);
      pen.lineTo(to - 3, foot + 36);
      pen.stroke();
      if (to - from > 40) pen.fillText(name, (from + to) / 2, foot + 54);
      from = to;
    }
    pen.textAlign = 'right';
    pen.fillText('°C', left - 10, foot + 16);
    pen.fillText('lab', left - 10, foot + 41);
  }

  const find = event => {
    if (!cold.length) return null;
    const [px, py] = plate.point(event), { left, w, h } = layout();
    const [column, row] = [Math.floor((px - left) / w), Math.floor((py - 8) / h)];
    return crystals.find(c => c.column === column && c.row === row) ?? null;
  };
  const say = () => {
    if (!over?.time) { picked.textContent = 'Hover a crystal for dimensions and growth time; click to grow in 3D.'; return }
    const { cold, sigma, radius, height, time } = over;
    picked.innerHTML = `−${cold} °C · <var>σ</var><sub>∞</sub> = ${percent(sigma)} · ${shape(radius, height)} (${number(2 * radius * DX)} × ${number(2 * height * DX)} µm) · <var>t</var> = ${duration(time)}`;
  };
  canvas.addEventListener('pointermove', event => { const next = find(event); if (next !== over) { over = next; say(); later() } });
  canvas.addEventListener('pointerleave', () => { over = null; say(); later() });
  canvas.addEventListener('click', event => {
    const chosen = find(event);
    if (chosen) location.href = `kelly-boyer/#${chosen.cold},${chosen.sigma}`;
  });

  // Start when it comes into view, and draw it again when its size changes.
  new IntersectionObserver(([entry], watch) => { if (entry.isIntersecting && !started) { watch.disconnect(); grow() } }).observe(canvas);
  new ResizeObserver(() => {
    if (!started) return;
    if ((canvas.clientWidth < 620 ? COLD.narrow : COLD.wide) !== cold) grow(); else later();
  }).observe(canvas);
  say();
}
