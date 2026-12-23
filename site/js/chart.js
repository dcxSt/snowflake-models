// A small line chart. Point at it to read off the numbers.

import { number } from './lab.js';

const SVG = 'http://www.w3.org/2000/svg';
const tag = (name, attributes = {}, ...children) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
};

/** Round numbers that cover an axis. */
function ticks({ min, max, log, ticks }, room) {
  if (ticks) return ticks;
  if (log) {
    const powers = [];
    for (let p = Math.ceil(Math.log10(min) - 1e-9); p <= Math.log10(max) + 1e-9; p++) powers.push(10 ** p);
    if (powers.length > 2) return powers;
    return powers.concat(powers.flatMap(p => [2 * p, 5 * p, p / 2, p / 5])).filter(p => p >= min && p <= max);
  }
  const rough = (max - min) / Math.max(2, room / 70);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(n => n * power).find(n => n >= rough);
  const found = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step * 1e-6; t += step) found.push(+t.toPrecision(12));
  return found;
}

/**
 * Lines are { name, color, points: [[x, y], ...] } or { name, color, at: x => y }. Colors are 1 and
 * 2 for the data, and 0 for a dashed gray line to compare with. `label` places a line's name:
 * how far along it, from 0 to 1, and how many pixels to shift it.
 */
export class Chart {
  constructor(element, { x, y, lines = [], dots = [], height = 250, show = number, title }) {
    Object.assign(this, { element, x, y, lines, dots, height, show });
    element.classList.add('chart');
    this.svg = tag('svg', { role: 'img', 'aria-label': title });
    this.tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true });
    element.append(this.svg, this.tip);
    new ResizeObserver(() => requestAnimationFrame(() => this.draw())).observe(element);
    this.svg.addEventListener('pointermove', event => { this.pointer = event.clientX - this.svg.getBoundingClientRect().left; this.draw() });
    this.svg.addEventListener('pointerleave', () => { this.pointer = null; this.draw() });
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
    const [left, right, top, bottom] = [52, 14, 26, 40];
    const axis = ({ min, max, log }, from, to) => {
      const f = log ? Math.log10 : v => v;
      const across = v => from + (f(v) - f(min)) / (f(max) - f(min)) * (to - from);
      across.back = p => { const v = f(min) + (p - from) / (to - from) * (f(max) - f(min)); return log ? 10 ** v : v };
      return across;
    };
    const [px, py] = [axis(x, left, width - right), axis(y, height - bottom, top)];
    const inside = v => Math.max(top - 2, Math.min(height - bottom + 2, py(v)));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('height', height);
    const parts = [];
    const text = (words, at) => tag('text', at, words);
    for (const t of ticks(y, height)) {
      parts.push(tag('line', { class: 'grid', x1: left, x2: width - right, y1: py(t), y2: py(t) }));
      parts.push(text((y.show ?? this.show)(t), { class: 'tick', x: left - 8, y: py(t) + 4, 'text-anchor': 'end' }));
    }
    for (const t of ticks(x, width)) {
      parts.push(tag('line', { class: 'grid', x1: px(t), x2: px(t), y1: height - bottom, y2: height - bottom + 4 }));
      parts.push(text((x.show ?? this.show)(t), { class: 'tick', x: px(t), y: height - bottom + 17, 'text-anchor': 'middle' }));
    }
    parts.push(text(y.label, { class: 'tick', x: 0, y: 12 }));
    parts.push(text(x.label, { class: 'tick', x: (left + width - right) / 2, y: height - 4, 'text-anchor': 'middle' }));

    for (const line of this.lines) {
      const points = line.at
        ? Array.from({ length: 101 }, (_, i) => px.back(left + i / 100 * (width - left - right))).map(v => [v, line.at(v)])
        : line.points;
      const path = points.filter(([a, b]) => a >= x.min && a <= x.max * 1.0001 && b != null && Number.isFinite(py(b)));
      if (path.length < 2) continue;
      parts.push(tag('polyline', { class: `line c${line.color}`, points: path.map(([a, b]) => `${px(a).toFixed(1)},${inside(b).toFixed(1)}`).join(' ') }));
      const [along, dx = 0, dy = -8, anchor = 'middle'] = line.label ?? [1, 0, -8, 'end'];
      const [a, b] = path[Math.round(along * (path.length - 1))];
      parts.push(text(line.name, { class: 'name', x: px(a) + dx, y: inside(b) + dy, 'text-anchor': anchor }));
    }
    for (const dot of this.dots) {
      if (dot.x < x.min || dot.x > x.max) continue;
      parts.push(tag('circle', { class: `dot c${dot.color}`, cx: px(dot.x), cy: inside(dot.y), r: 5 }));
    }

    const at = this.pointer != null && this.pointer >= left && this.pointer <= width - right ? px.back(this.pointer) : null;
    this.tip.hidden = at === null;
    if (at !== null) {
      parts.push(tag('line', { class: 'cross', x1: px(at), x2: px(at), y1: top, y2: height - bottom }));
      const rows = this.lines.map(line => [line, this.value(line, at)]).filter(([, v]) => v != null);
      this.tip.replaceChildren(...rows.map(([line, v]) => {
        const row = document.createElement('div');
        row.append(
          Object.assign(document.createElement('i'), { className: `c${line.color}` }),
          Object.assign(document.createElement('b'), { textContent: this.show(v) }),
          ` ${line.name}`);
        return row;
      }));
      this.tip.prepend(Object.assign(document.createElement('div'), { textContent: `${x.label}: ${(x.show ?? this.show)(at)}` }));
      const flip = px(at) > width * 0.6;
      Object.assign(this.tip.style, { left: flip ? 'auto' : `${px(at) + 12}px`, right: flip ? `${width - px(at) + 12}px` : 'auto', top: `${top}px` });
    }
    svg.replaceChildren(...parts);
  }
}
