// The parts every page shares: loading a model, the plate it is drawn on, and the controls.

const root = new URL('..', import.meta.url);
const loaded = {};

/** Load one of the Rust models. Its functions come back along with views of its memory. */
export function load(name) {
  return loaded[name] ??= (async () => {
    const file = await fetch(new URL(`wasm/${name}.wasm`, root));
    const { instance } = await WebAssembly.instantiate(await file.arrayBuffer());
    const { memory, ...functions } = instance.exports;
    // The memory can move when it grows, so take a fresh view every time.
    const view = Type => (pointer, length) => new Type(memory.buffer, pointer, length);
    return { ...functions, f32: view(Float32Array), f64: view(Float64Array), u32: view(Uint32Array) };
  })();
}

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A canvas that stays as sharp as the screen, and knows whether anyone is looking at it. */
export class Plate {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.visible = false;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([entry]) => this.visible = entry.isIntersecting, { rootMargin: '80px' })
      .observe(canvas);
  }

  resize() {
    const { canvas } = this;
    this.sharpness = Math.min(window.devicePixelRatio || 1, 2);
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map(n => Math.max(1, Math.round(n * this.sharpness)));
    if (canvas.width === width && canvas.height === height) return;
    [canvas.width, canvas.height] = [width, height];
    this.stale = true;
  }

  /** Clear it, and return a pen that draws in CSS pixels. */
  clean(color = '#070b11') {
    const { pen, canvas, sharpness } = this;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalAlpha = 1;
    pen.fillStyle = color;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    return pen;
  }

  get width() { return this.canvas.width / this.sharpness }
  get height() { return this.canvas.height / this.sharpness }

  /** Where a pointer event happened, in CSS pixels from the corner of the plate. */
  point(event) {
    const box = this.canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }
}

/**
 * Keep a model growing for as long as its plate is on screen. `grow` takes one step and returns
 * false once there is nothing left to do. `pace` is how many steps to take per second. A `quiet`
 * film shows only how it ends.
 */
export class Film {
  constructor(plate, { grow, draw, pace = () => Infinity, budget = 9, quiet = false }) {
    Object.assign(this, { plate, grow, draw, pace, budget, quiet, playing: !calm || quiet, done: false, due: 0, last: 0 });
    this.changed = true;
    requestAnimationFrame(now => this.frame(now));
  }

  frame(now) {
    requestAnimationFrame(now => this.frame(now));
    const elapsed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.plate.visible || document.hidden) return;
    if (this.playing && !this.done) {
      const pace = this.quiet ? Infinity : this.pace();
      this.due = pace === Infinity ? Infinity : Math.min(this.due + elapsed * pace, Math.max(1, pace));
      const end = performance.now() + this.budget;
      while (this.due >= 1 && performance.now() < end) {
        this.due -= 1;
        this.changed = true;
        if (this.grow() === false) { this.finish(); break }
      }
      if (pace !== Infinity) this.due = Math.min(this.due, 2 + pace / 20); // don't try to catch up
    }
    if ((this.changed || this.plate.stale) && (this.done || !this.quiet)) {
      this.changed = this.plate.stale = false;
      this.draw(now);
    }
  }

  finish() { this.done = true; this.onchange?.() }
  play(playing = true) { this.playing = playing; this.onchange?.() }
  /** Start over, with whatever `grow` will do next. */
  restart() { this.done = false; this.changed = true; this.due = 1; this.onchange?.() }
  step() { this.play(false); if (!this.done && this.grow() === false) this.finish(); this.changed = true }
}

export const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

/** The controls under a plate. Each method adds one and returns a handle on it. */
export class Panel {
  constructor(element) { this.element = element }

  row(...children) {
    const row = make('div', { className: 'row' }, ...children);
    this.element.append(row);
    return row;
  }

  /** `log` spaces the values by ratio instead of by difference. */
  slider({ label, min, max, value, step, log = false, show = String, note, change }) {
    const [there, back] = log ? [Math.log10, x => 10 ** x] : [x => x, x => x];
    const input = make('input', { type: 'range', min: there(min), max: there(max), step: step ?? 'any' });
    const output = make('output');
    const handle = {
      input,
      get value() { return back(+input.value) },
      set value(x) { input.value = there(x); output.textContent = show(back(+input.value)) },
    };
    handle.value = value;
    input.addEventListener('input', () => {
      output.textContent = show(handle.value);
      change?.(handle.value);
    });
    const name = make('span', { className: 'name' }, label);
    if (note) name.append(make('small', {}, note));
    this.element.append(make('label', { className: 'slider' }, name, input, output));
    return handle;
  }

  /** A few options, one of which is on. */
  choice({ label, options, value, change }) {
    const group = make('div', { className: 'choice', role: 'group' });
    if (label) group.setAttribute('aria-label', label);
    const handle = {
      element: group,
      get value() { return value },
      set value(next) {
        value = next;
        for (const button of group.children) button.setAttribute('aria-pressed', button.value === String(value));
      },
    };
    for (const [key, text] of Object.entries(options)) {
      group.append(make('button', { type: 'button', value: key, onclick() { handle.value = key; change?.(key) } }, text));
    }
    handle.value = value;
    if (label) this.row(make('span', { className: 'name' }, label), group); else this.row(group);
    return handle;
  }

  toggle({ label, value = false, change }) {
    const input = make('input', { type: 'checkbox', checked: value });
    input.addEventListener('change', () => change?.(input.checked));
    const element = make('label', { className: 'toggle' }, input, label);
    this.element.append(element);
    return { element, input, get value() { return input.checked }, set value(on) { input.checked = on } };
  }

  /** Play, step and restart. */
  transport(film, restart, { step = true, again = 'Start over' } = {}) {
    const play = make('button', { type: 'button', className: 'play', onclick: () => film.done ? restart() : film.play(!film.playing) });
    const once = make('button', { type: 'button', onclick: () => film.step() }, 'One step');
    const over = make('button', { type: 'button', onclick: restart }, again);
    film.onchange = () => {
      play.textContent = film.done ? 'Grow again' : film.playing ? 'Pause' : 'Play';
      once.disabled = film.done;
      over.hidden = film.done;
    };
    film.onchange();
    return this.row(play, ...(step ? [once] : []), over);
  }
}

/** The numbers in the caption under a plate. Returns a function that updates them. */
export function captions(element, ...labels) {
  const cells = labels.map(label => {
    const value = make('dd', {}, '–');
    element.append(make('div', {}, make('dt', {}, label), value));
    return value;
  });
  return (...values) => values.forEach((value, i) => {
    if (cells[i].textContent !== value) cells[i].textContent = value;
  });
}

/** Connect the buttons in the text: <button data-try="fern"> runs tries.fern(). */
export function connect(tries) {
  const buttons = [...document.querySelectorAll('[data-try]')];
  for (const button of buttons) {
    const run = tries[button.dataset.try];
    if (!run) { console.error(`nothing to try for "${button.dataset.try}"`); continue }
    button.addEventListener('click', () => {
      for (const other of buttons) other.classList.toggle('on', other === button);
      run();
    });
  }
}

export const number = (x, digits = 3) => (x === 0 ? '0' : Math.abs(x) >= 1000
  ? Math.round(x).toLocaleString('en-US')
  : Number(x.toPrecision(digits)).toString()).replace('-', '−');
export const percent = (x, digits = 2) => `${number(100 * x, digits)}%`;
export function duration(s) {
  const [size, unit] = s < 100 ? [1, 's'] : s < 6e3 ? [60, 'min'] : s < 4e5 ? [3600, 'h'] : s < 6e7 ? [86400, 'days'] : [3.156e7, 'years'];
  return `${number(s / size, 2)} ${unit}`;
}

/** A length on a plate, for scale. */
export function scaleBar(pen, plate, pixelsPerUnit, unit = 'µm') {
  const longest = plate.width * 0.22 / pixelsPerUnit;
  const power = 10 ** Math.floor(Math.log10(longest));
  const length = [5, 2, 1].map(n => n * power).find(n => n <= longest);
  const [x, y, w] = [16, plate.height - 16, length * pixelsPerUnit];
  pen.strokeStyle = pen.fillStyle = '#9db2c6';
  pen.lineWidth = 1.5;
  pen.beginPath();
  pen.moveTo(x, y - 4); pen.lineTo(x, y); pen.lineTo(x + w, y); pen.lineTo(x + w, y - 4);
  pen.stroke();
  pen.font = '12px system-ui, sans-serif';
  pen.textAlign = 'left';
  pen.fillText(`${number(length)} ${unit}`, x + 4, y - 7);
}

export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const ICE = { old: [27, 100, 190], new: [204, 227, 253] }; // ice that froze early and late
export const css = ([r, g, b], a = 1) => `rgb(${r | 0} ${g | 0} ${b | 0} / ${a})`;
