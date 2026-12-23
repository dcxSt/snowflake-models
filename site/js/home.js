import { load, Row, scaleBar } from './lab.js';
import { FAKES, panel as snowfake } from './models/snowfake.js';
import { panel as cluster } from './models/dla.js';
import { panel as cylinder } from './models/cylinder.js';
import { panel as flake } from './models/reiter.js';
import { panel as front } from './models/front.js';
import { panel as packard } from './models/packard.js';
import { panel as phase } from './models/phase.js';
import { panel as solid } from './models/kelly_boyer.js';
import { panel as spheres } from './models/sphere.js';
import { nakaya } from './nakaya.js';

const model = Object.fromEntries(await Promise.all(
  ['reiter', 'packard', 'dla', 'sphere', 'cylinder', 'snowfake', 'kelly_boyer', 'front', 'phase'].map(async name => [name, await load(name)])));

// Figure 1: one crystal from each model
new Row(document.querySelector('#models'), [
  flake(model.reiter, { size: 80, random: true }),
  packard(model.packard, { rule: [1], steps: 42 }),
  cluster(model.dla, { limit: 80 }),
  spheres(model.sphere, { alphas: [1, 0.03], sigma: 0.05, to: 30 }),
  cylinder(model.cylinder, { cold: 5, sigma: 0.04 }),
  snowfake(model.snowfake, { recipe: { ...FAKES.star, rings: 96, layers: 22 }, limit: 60, lean: 38, spin: 8, reach: 62 }),
  solid(model.kelly_boyer, model.cylinder, { weather: { cold: 30, sigma: 0.03 }, until: 12, later: { cold: 15, sigma: 0.04 }, limit: 30, lean: 62 }),
  front(model.front, { slow: 0.1, limit: 45 }),
  phase(model.phase, { limit: 92 }),
], { columns: 3, seconds: 10 });

// Figure 2: the same crystal with faster and slower facets
new Row(document.querySelector('#sticking'), [0.3, 0.1, 0.03, 0.01].map(slow =>
  front(model.front, { label: `<var>α</var> = ${slow} on the facets`, slow, limit: 60, every: 6, radius: 3, mark: (plate, scale) => scaleBar(plate.pen, plate, scale) })), { seconds: 9 });

nakaya(document.querySelector('#nakaya-plate'), document.querySelector('#nakaya-controls'), document.querySelector('#nakaya-said'));
