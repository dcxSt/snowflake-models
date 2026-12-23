// A small line chart, framed like the plots in a journal. Point at it to read off the numbers.

import { number } from './lab.js';

const tag = (name, attributes = {}, ...children) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
};
/** Text in which *this* is italic. */
const words = (text, attributes) => tag('text', attributes,
  ...text.split('*').map((part, i) => i % 2 ? tag('tspan', { 'font-style': 'italic' }, part) : part));
const plain = text => text.replaceAll('*', '');

/** Round numbers that cover an axis. */
function ticks({ min, max, log, ticks }, room) {
  if (ticks) return ticks;
  if (log) {
    const powers = [];
    for (let p = Math.ceil(Math.log10(min) - 1e-9); p <= Math.log10(max) + 1e-9; p++) powers.push(10 ** p);
    return powers;
  }
  const rough = (max - min) / Math.max(2, room / 60);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(n => n * power).find(n => n >= rough);
  const found = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step * 1e-6; t += step) found.push(+t.toPrecision(12));
  return found;
}

/**
 * Lines are { name, style, points: [[x, y], ...] } or { name, style, at: x => y }. The styles are 1
 * for a solid line, 2 for a dashed one, and 0 for a thin one to compare with. `label` places the
 * name of a line: how far along it, from 0 to 1, how many pixels to shift it, and its anchor. Dots
 * are { x, y, style, size }, and notes { x, y, text, upright }. With `pick`, pressing on the chart
 * calls it with the x and y there.
 */
export class Chart {
  constructor(element, { x, y, lines = [], dots = [], notes = [], height = 230, show = number, title, pick }) {
    Object.assign(this, { element, x, y, lines, dots, notes, height, show });
    element.classList.add('chart');
    this.svg = tag('svg', { role: 'img', 'aria-label': title });
    this.tip = Object.assign(document.createElement('p'), { className: 'tip', hidden: true });
    element.append(this.svg, this.tip);
    new ResizeObserver(() => requestAnimationFrame(() => this.draw())).observe(element);
    if (pick) return this.listen(pick);
    this.svg.addEventListener('pointermove', event => { this.pointer = event.clientX - this.svg.getBoundingClientRect().left; this.draw() });
    this.svg.addEventListener('pointerleave', () => { this.pointer = null; this.draw() });
  }

  listen(pick) {
    const { svg } = this;
    let held = false;
    const at = event => {
      const box = svg.getBoundingClientRect(), within = (v, { min, max }) => Math.max(min, Math.min(max, v));
      pick(within(this.px.back(event.clientX - box.left), this.x), within(this.py.back(event.clientY - box.top), this.y));
    };
    svg.style.cursor = 'crosshair';
    svg.addEventListener('pointerdown', event => { held = true; svg.setPointerCapture(event.pointerId); at(event) });
    svg.addEventListener('pointermove', event => held && at(event));
    for (const end of ['pointerup', 'pointercancel']) svg.addEventListener(end, () => { held = false });
  }

  value(line, x) {
    if (line.at) return line.at(x);
    const { points } = line;
    const next = points.findIndex(p => p[0] >= x);
    if (next < 0 || (next === 0 && points[0][0] > x)) return null;
    if (next === 0) return points[0][1];
    const [[a, b], [c, d]] = [points[next - 1], points[next]];
    return b + (d - b) * (x - a) / (c - a || 1);
  }

  draw() {
    const { svg, x, y, height, element } = this;
    const width = element.clientWidth;
    if (!width) return;
    const [left, right, top, bottom] = [54, width - 14, 8, height - 44];
    const axis = ({ min, max, log }, from, to) => {
      const f = log ? Math.log10 : v => v;
      const across = v => from + (f(v) - f(min)) / (f(max) - f(min)) * (to - from);
      across.back = p => { const v = f(min) + (p - from) / (to - from) * (f(max) - f(min)); return log ? 10 ** v : v };
      return across;
    };
    const [px, py] = [this.px, this.py] = [axis(x, left, right), axis(y, bottom, top)];
    const inside = v => Math.max(top - 2, Math.min(bottom + 2, py(v)));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('height', height);
    const parts = [];
    const tick = (x1, y1, x2, y2) => parts.push(tag('line', { x1, y1, x2, y2 }));
    for (const t of ticks(y, height)) {
      tick(left, py(t), left + 5, py(t));
      tick(right, py(t), right - 5, py(t));
      parts.push(words((y.show ?? this.show)(t), { x: left - 7, y: py(t) + 5, 'text-anchor': 'end' }));
    }
    for (const t of ticks(x, width)) {
      tick(px(t), bottom, px(t), bottom - 5);
      tick(px(t), top, px(t), top + 5);
      const text = (x.show ?? this.show)(t);
      parts.push(words(text, { x: Math.min(px(t), width - 3.6 * text.length), y: bottom + 18, 'text-anchor': 'middle' }));
    }
    parts.push(words(x.label, { x: (left + right) / 2, y: height - 6, 'text-anchor': 'middle' }));
    parts.push(words(y.label, { transform: `translate(13 ${(top + bottom) / 2}) rotate(-90)`, 'text-anchor': 'middle' }));

    const names = [];
    for (const line of this.lines) {
      const points = line.at
        ? Array.from({ length: 101 }, (_, i) => px.back(left + i / 100 * (right - left))).map(v => [v, line.at(v)])
        : line.points;
      const path = points.filter(([a, b]) => a >= x.min && a <= x.max * 1.0001 && b != null && Number.isFinite(py(b)));
      if (path.length < 2) continue;
      parts.push(tag('polyline', { class: `s${line.style}`, points: path.map(([a, b]) => `${px(a).toFixed(1)},${inside(b).toFixed(1)}`).join(' ') }));
      if (!line.name) continue;
      const [along, dx = 0, dy = -8, anchor = 'middle'] = line.label ?? [1, 0, -8, 'end'];
      const [a, b] = path[Math.round(along * (path.length - 1))];
      names.push(words(line.name, { class: 'name', x: px(a) + dx, y: inside(b) + dy, 'text-anchor': anchor }));
    }
    for (const note of this.notes) names.push(words(note.text, { class: 'name', transform: `translate(${px(note.x)} ${py(note.y)}) rotate(${note.upright ? -90 : 0})`, dy: 5, 'text-anchor': 'middle' }));
    for (const dot of this.dots) {
      if (dot.x >= x.min && dot.x <= x.max) parts.push(tag('circle', { class: `s${dot.style}`, cx: px(dot.x), cy: inside(dot.y), r: dot.size ?? 4.5 }));
    }
    parts.push(tag('rect', { x: left, y: top, width: right - left, height: bottom - top }), ...names);

    const at = this.pointer != null && this.pointer >= left && this.pointer <= right ? px.back(this.pointer) : null;
    const rows = at === null ? [] : this.lines.map(line => [line, this.value(line, at)]).filter(([, v]) => v != null);
    this.tip.hidden = !rows.length;
    if (rows.length) {
      parts.push(tag('line', { class: 's0', x1: px(at), x2: px(at), y1: top, y2: bottom }));
      this.tip.innerText = [`${plain(x.label)}: ${(x.show ?? this.show)(at)}`,
        ...rows.map(([line, v]) => `${plain(line.name || y.label)}: ${this.show(v)}`)].join('\n');
      const flip = px(at) > width * 0.6;
      Object.assign(this.tip.style, { left: flip ? 'auto' : `${px(at) + 8}px`, right: flip ? `${width - px(at) + 8}px` : 'auto', top: `${top + 8}px` });
    }
    svg.replaceChildren(...parts);
  }
}
