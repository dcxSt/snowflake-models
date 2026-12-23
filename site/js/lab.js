// What every page shares: loading a model, the plates it is drawn on, and the controls.

const root = new URL('..', import.meta.url);
const loaded = {};

/** Load one of the Rust models. Its functions come back along with views of its memory. */
export function load(name) {
  return loaded[name] ??= (async () => {
    const [file] = await Promise.all([fetch(new URL(`wasm/${name}.wasm`, root)), lettering]);
    const { instance } = await WebAssembly.instantiate(await file.arrayBuffer());
    const { memory, ...functions } = instance.exports;
    // The memory can move when it grows, so take a fresh view every time.
    const view = Type => (pointer, length) => new Type(memory.buffer, pointer, length);
    return { ...functions, f32: view(Float32Array), f64: view(Float64Array), u32: view(Uint32Array) };
  })();
}

/** The typeface of the page, for lettering on a canvas. */
export const font = (size, style = '') => `${style} ${size}px "STIX Two Text", "Times New Roman", serif`;
const lettering = Promise.all(['', 'italic'].map(style => document.fonts.load(font(16, style)))).catch(() => {});

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A part of the page that knows whether it is in view. */
export class Spot {
  constructor(element) {
    this.visible = false;
    new IntersectionObserver(entries => { this.visible = entries.at(-1).isIntersecting }, { rootMargin: '60px' }).observe(element);
  }
}

/** A canvas that stays as sharp as the screen. */
export class Plate extends Spot {
  constructor(canvas) {
    super(canvas);
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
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
  clean() {
    const { pen, canvas, sharpness } = this;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalAlpha = 1;
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    return pen;
  }

  get width() { return this.canvas.width / this.sharpness }
  get height() { return this.canvas.height / this.sharpness }
  get side() { return Math.min(this.width, this.height) }

  /** Where a pointer event happened, in CSS pixels from the corner of the plate. */
  point(event) {
    const box = this.canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }
}

// Crystals get this many milliseconds of every frame, shared by all the figures in view.
const BUDGET = 10;
const films = [];

requestAnimationFrame(function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const seen = films.filter(film => film.plates.some(plate => plate.visible));
  const busy = seen.filter(film => film.playing && !film.done);
  const attempt = (film, act) => {
    try { act() } catch (error) { films.splice(films.indexOf(film), 1); reportError(error) } // the others go on
  };
  for (const film of busy) attempt(film, () => film.advance(now, BUDGET / busy.length));
  for (const film of seen) attempt(film, () => film.show(now));
});

/**
 * Grows a crystal for as long as its plate is in view. `grow` takes one step and returns false once
 * the crystal is finished. `pace` is the number of steps per second. A `quiet` film shows only the
 * finished crystal, for readers who prefer less motion.
 */
export class Film {
  constructor(plate, { grow, draw, pace = () => Infinity }) {
    Object.assign(this, { plates: [plate], grow, draw, pace, playing: true, done: false, changed: true, quiet: calm, due: 0, last: 0 });
    films.push(this);
  }

  advance(now, budget) {
    const elapsed = Math.min(0.1, (now - this.last) / 1000), end = performance.now() + budget;
    this.last = now;
    const pace = this.quiet ? Infinity : this.pace();
    this.due = pace === Infinity ? Infinity : Math.min(this.due + elapsed * pace, Math.max(1, pace));
    while (this.due >= 1 && performance.now() < end) {
      this.due -= 1;
      this.changed = true;
      if (this.grow() === false) { this.finish(); break }
    }
    if (pace !== Infinity) this.due = Math.min(this.due, 2 + pace / 20); // don't try to catch up
  }

  show(now) {
    const [plate] = this.plates;
    if (!(this.changed || plate.stale) || (this.quiet && !this.done)) return;
    this.changed = plate.stale = false;
    this.draw(now);
  }

  finish() { this.done = true; this.quiet = false; this.onchange?.() }
  play(playing = true) { this.playing = playing; this.onchange?.() }
  /** Start over, with whatever `grow` will do next. */
  restart() { this.done = false; this.changed = true; this.due = 1; this.onchange?.() }
  step() { this.play(false); this.quiet = false; if (!this.done && this.grow() === false) this.finish(); this.changed = true }
}

/**
 * Small plates whose crystals grow side by side, all at the same rate for their final size. Each
 * panel has a label, start(), grow() as in a film, progress() from 0 to 1, and draw(plate). Pressing
 * a plate calls the panel's load(), if it has one. A row that takes 0 seconds shows only the end.
 */
export class Row extends Film {
  constructor(element, panels, { columns = panels.length, seconds = 7 } = {}) {
    super(null, {});
    element.classList.add('plates');
    element.style.setProperty('--columns', columns);
    Object.assign(this, { panels, seconds });
    const ready = element.querySelectorAll('canvas'); // the front page comes with its plates
    this.plates = panels.map(({ label, load }, i) => {
      if (ready[i]) return new Plate(ready[i]);
      const canvas = make('canvas', { role: 'img', ariaLabel: label.replace(/<[^>]*>/g, '') });
      const frame = load ? make('button', { type: 'button', title: 'Load into Figure 1', onclick: load }, canvas) : canvas;
      element.append(make('div', {}, frame, make('p', { innerHTML: label })));
      return new Plate(canvas);
    });
    this.again = make('button', { type: 'button', className: 'link', textContent: 'Grow again', hidden: true, onclick: () => this.restart() });
    if (seconds) element.closest('figure').querySelector('figcaption').append(' ', this.again);
    this.restart();
  }

  restart() {
    this.goal = 0;
    for (const panel of this.panels) { panel.start(); Object.assign(panel, { done: false, size: 0, changed: true }) }
    super.restart();
    this.again.hidden = true;
  }

  finish() { super.finish(); this.again.hidden = calm }

  advance(now, budget) {
    const elapsed = Math.min(0.1, (now - this.last) / 1000), end = performance.now() + budget;
    this.last = now;
    this.goal = this.quiet || !this.seconds ? 1 : this.goal + elapsed / this.seconds;
    let behind;
    do {
      behind = this.panels.reduce((a, b) => !b.done && (!a || b.size < a.size) ? b : a, null);
      if (!behind) return this.finish();
      if (behind.size > this.goal) return;
      behind.done = behind.grow() === false;
      behind.size = behind.done ? 1 : behind.progress();
      behind.changed = true;
    } while (performance.now() < end);
    this.goal = Math.min(this.goal, behind.size + 0.1); // don't try to catch up
  }

  show(now) {
    if (this.quiet && !this.done) return;
    this.panels.forEach((panel, i) => {
      const plate = this.plates[i];
      if (!plate.visible || !(panel.changed || plate.stale)) return;
      plate.stale = false;
      plate.clean();
      panel.changed = panel.draw(plate, now) === true; // whether there is more to come
    });
  }
}

export const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

/** The controls beside a plate. Each method adds one and returns a handle on it. */
export class Panel {
  constructor(element) { this.element = element }

  /** `log` spaces the values by ratio instead of by difference. */
  slider({ label, min, max, value, step, log = false, show = String, change }) {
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
    this.element.append(make('label', { className: 'slider' }, make('span', { innerHTML: label }), output, input));
    return handle;
  }

  /** A list to pick from. Setting the value to null shows that none of them applies. */
  select({ label, options, value, change }) {
    const select = make('select', {}, ...Object.entries(options).map(([key, text]) => make('option', { value: key }, text)));
    select.addEventListener('change', () => change?.(select.value));
    this.element.append(make('label', { className: 'select' }, make('span', {}, label), select));
    const handle = { get value() { return select.value }, set value(key) { if (key === null) select.selectedIndex = -1; else select.value = key } };
    handle.value = value;
    return handle;
  }

  /** A few options, one of which is on. */
  choice({ label, options, value, change }) {
    const name = `choice${document.querySelectorAll('.choice').length}`;
    const inputs = Object.keys(options).map(key => make('input', { type: 'radio', name, value: key, onchange: () => change?.(key) }));
    this.element.append(make('fieldset', { className: 'choice' }, make('legend', {}, label),
      make('div', {}, ...Object.values(options).map((text, i) => make('label', {}, inputs[i], text)))));
    const handle = {
      get value() { return inputs.find(input => input.checked)?.value ?? null },
      set value(key) { for (const input of inputs) input.checked = input.value === key },
    };
    handle.value = value;
    return handle;
  }

  /** Several options, any of which can be on. The ones in `always` can't be turned off. */
  boxes({ label, options, value, always = [], change }) {
    const inputs = options.map(text => make('input', { type: 'checkbox', value: text, disabled: always.includes(text), onchange: () => change(handle.value) }));
    this.element.append(make('fieldset', { className: 'choice' }, make('legend', {}, label),
      make('div', {}, ...inputs.map(input => make('label', {}, input, input.value)))));
    const handle = {
      get value() { return inputs.filter(input => input.checked).map(input => input.value) },
      set value(on) { for (const input of inputs) input.checked = on.includes(input.value) },
    };
    handle.value = value;
    return handle;
  }

  toggle({ label, value = false, change }) {
    const input = make('input', { type: 'checkbox', checked: value });
    input.addEventListener('change', () => change?.(input.checked));
    this.element.append(make('label', { className: 'toggle' }, input, label));
    return { get value() { return input.checked }, set value(on) { input.checked = on } };
  }

  /** Pause, step and restart. */
  transport(film, restart, { step = true } = {}) {
    const play = make('button', { type: 'button', onclick: () => film.play(!film.playing) });
    const once = make('button', { type: 'button', onclick: () => film.step() }, 'Step');
    const over = make('button', { type: 'button', onclick: restart }, 'Restart');
    film.onchange = () => {
      play.textContent = film.playing || film.done ? 'Pause' : 'Continue';
      play.disabled = once.disabled = film.done;
    };
    film.onchange();
    this.element.append(make('p', { className: 'buttons' }, play, ...(step ? [once] : []), over));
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
  const [x, y, w] = [14, plate.height - 14, length * pixelsPerUnit], text = `${number(length)} ${unit}`;
  pen.font = font(plate.width < 200 ? 12 : 14);
  pen.textAlign = 'center';
  Object.assign(pen, { strokeStyle: gray(0, 0.75), lineWidth: 3, lineJoin: 'round' }); // legible on top of ice, too
  pen.strokeText(text, x + w / 2, y - 8);
  pen.fillStyle = '#fff';
  pen.fillRect(x, y - 2, w, 2);
  pen.fillText(text, x + w / 2, y - 8);
}

export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const gray = (level, a = 1) => `rgb(${level | 0} ${level | 0} ${level | 0} / ${a})`;
export const ICE = { old: 90, new: 246 }; // the grays of ice that froze early and late
export const AIR = 78; // the gray of vapor that the crystal has not touched
