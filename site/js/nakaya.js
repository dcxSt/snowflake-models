// Nakaya's chart, grown instead of drawn: one crystal for every kind of weather, seen from the side.

import { Plate, Panel, mix, ICE, calm, duration, number, percent } from './lab.js';
import { cloud } from './weather.js';
import { shape } from './models/cylinder.js';

const MOISTURE = [0.16, 0.08, 0.04, 0.02, 0.01, 0.005];
const COLD = { wide: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30], narrow: [2, 5, 8, 12, 15, 20, 30] };
const [CELLS, LIMIT, DX] = [36, 24, 0.5]; // the grid, the size of a finished crystal, and µm per cell
// What grows in the lab, and down to what temperature.
const LAB = [[3.5, 'plates'], [9.5, 'columns'], [22, 'plates'], [99, 'columns']];
const PLATE = ICE, BLOCK = { old: [82, 98, 114], new: [222, 230, 238] }, COLUMN = { old: [0, 112, 90], new: [196, 245, 230] };

/** Blue if it is wide, green if it is tall, and gray in between. */
const tint = ratio => {
  const lean = Math.max(-1, Math.min(1, Math.log(ratio) / Math.log(3)));
  const to = lean < 0 ? PLATE : COLUMN;
  return ['old', 'new'].map(when => mix(BLOCK[when], to[when], Math.min(1, 1.6 * Math.abs(lean))));
};

export function nakaya(canvas, controls, picked) {
  const plate = new Plate(canvas);
  const workers = Array.from({ length: Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)) },
    () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
  let crystals = [], cold = [], started = false, over = null;
  const choice = new Panel(controls).choice({
    label: 'Libbrecht’s numbers for', options: { narrow: 'Narrow facets', wide: 'Wide facets' }, value: 'narrow', change: () => grow(),
  });

  function grow() {
    started = true;
    cold = canvas.clientWidth < 620 ? COLD.narrow : COLD.wide;
    canvas.style.aspectRatio = cold === COLD.narrow ? 7 / 7.4 : 14 / 6.9;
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
    const { froze, time, radius, height } = crystal, size = 2 * LIMIT + 2;
    crystal.picture ??= Object.assign(document.createElement('canvas'), { width: size, height: size });
    const pen = crystal.picture.getContext('2d'), image = pen.createImageData(size, size);
    const [old, young] = tint((height + 0.5) / (radius + 0.5));
    for (let r = 0; r <= LIMIT; r++) for (let z = 0; z <= LIMIT; z++) {
      const t = froze[r * CELLS + z];
      if (t < 0) continue;
      const color = mix(old, young, t / time);
      for (const px of [LIMIT + 1 + r, LIMIT - r]) for (const py of [LIMIT + 1 + z, LIMIT - z]) image.data.set([...color, 255], 4 * (py * size + px));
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
    const [left, bottom] = [plate.width < 620 ? 40 : 58, 66];
    return { left, bottom, w: (plate.width - left - 8) / cold.length, h: (plate.height - bottom - 8) / MOISTURE.length };
  };

  function draw() {
    if (!cold.length) return;
    const pen = plate.clean(), { left, w, h } = layout();
    const x = column => left + (column + 0.5) * w, y = row => 8 + (row + 0.5) * h;
    const foot = 8 + MOISTURE.length * h;
    pen.font = '13px system-ui, sans-serif';
    pen.textBaseline = 'middle';
    if (over) {
      pen.fillStyle = '#1b2938';
      pen.fillRect(x(over.column) - w / 2, y(over.row) - h / 2, w, h);
    }
    pen.imageSmoothingEnabled = false;
    const size = Math.min(w, h) * 0.92;
    for (const { picture, row, column } of crystals) {
      if (picture) pen.drawImage(picture, x(column) - size / 2, y(row) - size / 2, size, size);
    }
    pen.fillStyle = '#9db2c6';
    pen.textAlign = 'right';
    MOISTURE.forEach((sigma, row) => pen.fillText(percent(sigma), left - 8, y(row)));
    pen.textAlign = 'center';
    cold.forEach((c, column) => pen.fillText(w > 44 || column % 2 === 0 || cold === COLD.narrow ? `−${c}°` : '', x(column), foot + 14));

    // how moist it is inside a cloud
    const line = sigma => 8 + (0.5 + Math.log2(MOISTURE[0] / sigma)) * h;
    pen.save();
    pen.beginPath();
    pen.rect(left, 8, w * cold.length, foot - 8);
    pen.clip();
    pen.strokeStyle = 'rgb(157 178 198 / .6)';
    pen.setLineDash([4, 5]);
    pen.beginPath();
    cold.forEach((c, column) => pen.lineTo(x(column), line(cloud(c))));
    pen.stroke();
    pen.restore();

    // what the lab says
    const across = c => {
      const next = cold.findIndex(d => d > c);
      if (next <= 0) return next ? left + w * cold.length : left;
      return x(next - 1) + (c - cold[next - 1]) / (cold[next] - cold[next - 1]) * w;
    };
    let from = left;
    for (const [until, name] of LAB) {
      const to = until > cold.at(-1) ? left + w * cold.length : across(until);
      const color = name === 'plates' ? [47, 119, 208] : [0, 138, 110];
      pen.fillStyle = `rgb(${color.join(' ')})`;
      pen.fillRect(from + 1, foot + 30, to - from - 2, 24);
      pen.fillStyle = '#fff';
      if (to - from > 44) pen.fillText(name, (from + to) / 2, foot + 42.5);
      from = to;
    }
    pen.fillStyle = '#9db2c6';
    pen.textAlign = 'right';
    pen.fillText('lab', left - 8, foot + 42.5);
    pen.textBaseline = 'alphabetic';
  }

  const find = event => {
    if (!cold.length) return null;
    const [px, py] = plate.point(event), { left, w, h } = layout();
    const [column, row] = [Math.floor((px - left) / w), Math.floor((py - 8) / h)];
    return crystals.find(c => c.column === column && c.row === row) ?? null;
  };
  const say = () => {
    if (!over?.time) { picked.textContent = 'Point at a crystal to read its story. Press it to grow it in three dimensions.'; return }
    const { cold, sigma, radius, height, time } = over;
    picked.textContent = `−${cold} °C and ${percent(sigma)} supersaturation: ${shape(radius, height)}, ${number(2 * radius * DX)} µm wide and ${number(2 * height * DX)} µm tall after ${duration(time)}.`;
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
