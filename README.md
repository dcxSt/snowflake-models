# Snowflake models

Nine computer models of how snowflakes grow, working up from toy rules to real physics.

**[Grow them all in your browser](https://dcxst.github.io/snowflake-models/)**, take them apart, and
see what each one gets wrong.

<a href="https://dcxst.github.io/snowflake-models/"><img src="assets/nine.jpg" width="830" alt="Nine simulated crystals, numbered. 1 is a six-armed fern, 2 a hexagon with a fine pattern of holes and a bud on each corner, 3 a sprawling random cluster, 4 two balls of ice with growth rings, 5 a butterfly-shaped cross section, 6 a thick star with ragged arms, 7 a column between two petaled plates, 8 a hexagon beginning to grow arms, and 9 a star with faceted arms."></a>

*One crystal from each of [the models](#the-models). Light ice froze last.*

Every model has a directory with a write-up, a Python version as short as it can be, and a Rust
version that runs on the website. The starting list comes from Chapter 5 of Kenneth Libbrecht's
textbook *Snow Crystals* ([Princeton, 2021](https://doi.org/10.1515/9780691223629);
[free preprint](https://arxiv.org/abs/1910.06389)).

## How a snowflake grows

By *snowflake* we mean a snow crystal: a single crystal of ice grown from water
vapor. Two things have to happen. Vapor **diffuses** through the air to the crystal,
and then it **attaches** to the surface.

**Diffusion.** Let $\sigma$ be the supersaturation, the fraction by which the water
vapor exceeds the amount that would be in equilibrium with ice. The crystal drains
the air around it, so $\sigma$ falls from $\sigma_\infty$ far away to
$\sigma_\text{surf}$ at the surface. The vapor typically settles more than 10,000
times faster than the crystal grows, so at every moment it has reached a steady state:

```math
\nabla^2 \sigma = 0
```

You can watch the air being drained in this one. Light is ice, gray is vapor, and the black halo
is air that the crystal has already used up:

<img src="simple-automaton/img/snowflake_pngs_alpha=2.43_beta=0.35_gamma=0.001/snowflake_alph2.43_beta0.35_gamma0.001_n300.gif" width="420" alt="A six-armed snowflake growing outward from a single frozen cell, with a black halo around it">

**Attachment.** The surface then advances at speed

```math
v = \alpha \, v_\text{kin} \, \sigma_\text{surf}
```

where $v_\text{kin}$ depends only on temperature. The *attachment coefficient*
$\alpha$ is the chance that a molecule hitting the surface sticks. On rough ice
$\alpha \approx 1$. A smooth facet offers few places to bond, and there $\alpha$ can
be below 0.01.

**Which one is in charge?** For a ball of ice of radius $R$ the problem can be solved
exactly:

```math
v = \frac{\alpha \, \alpha_\text{diff}}{\alpha + \alpha_\text{diff}} \, v_\text{kin} \, \sigma_\infty
\qquad \text{where} \qquad \alpha_\text{diff} = \frac{X_0}{R}
```

and $X_0$, a length set by how fast vapor diffuses, is about 0.15 µm in ordinary air.
The smaller of $\alpha$ and $\alpha_\text{diff}$ is the bottleneck:

- **Small crystals are limited by attachment, which makes facets.** Rough spots fill
  in quickly until only the slow, smooth facets are left. That is why snowflakes
  start out as hexagonal prisms.
- **Large crystals are limited by diffusion, which makes branches.** A corner that
  sticks out reaches moister air, so it grows faster and sticks out further. This
  runaway is the Mullins–Sekerka instability. It turns six corners into six arms,
  then gives the arms side branches.

For a ball of ice with $\alpha = 0.01$ the changeover comes at a radius of about 15 µm. A flat side
holds out for longer, because it
[gets stickier when it falls behind](front-tracking/README.md#a-flat-facet-isnt-flat). In the
front-tracking model here it lasts until the crystal is about twelve times that size.

A snow crystal has two kinds of facet, the two hexagonal faces (called *basal*) and the
six sides (called *prism*). If the faces are the slower ones, it becomes a plate. If the
sides are, it becomes a column.

## The puzzle in Libbrecht's papers

In March 1936 Ukichiro Nakaya grew the first artificial snowflake, on a rabbit hair. Silk,
cotton, wire and a strand of spider's web had only collected frost. With snowflakes made to
order, Nakaya could chart which shape grows in which weather, and the chart is baffling.
As the air gets colder you get plates, then columns, then plates again, then columns again.
Moister air makes each of them more elaborate. This *Nakaya diagram* went unexplained for
some 75 years, and most of Libbrecht's snowflake papers are about why it looks this way.

**On wide facets, the measurements give the wrong answer.** A molecule alone on a smooth
facet soon leaves again. A new layer gets going only when a few of them land close together
and form an island, which makes

```math
\alpha \approx A \, e^{-\sigma_0 / \sigma_\text{surf}}
```

where the barrier $\sigma_0$ depends on the temperature and on the kind of facet. Libbrecht
and Mark Rickerby [measured it in 2013](https://doi.org/10.1016/j.jcrysgro.2013.04.037), and
the two curves cross only once (top half of the chart). That predicts plates at −5 °C, where
needles grow, and columns at −15 °C, where the thinnest plates of all grow.

<img src="assets/growth_barriers.png" width="820" alt="Two charts of the growth barrier against temperature for the two kinds of ice facet. On wide facets the curves cross once, near minus 8 degrees, which predicts plates above and columns below. On narrow facets the basal barrier dips near minus 4 degrees and the prism barrier near minus 14, so the curves cross three times, giving plates, columns, plates, columns, the same order as in the lab.">

*Drawn from the formulas in [Libbrecht 2023](https://arxiv.org/abs/2306.13087), with the lab
ranges from [Libbrecht 2020](https://arxiv.org/abs/2012.12916).*

**Edges play by different rules.** The rim of a thin plate is a facet too, but its outermost
strip can be only about 50 nm wide, less than 200 molecules. Libbrecht's idea is that
molecules leak onto such a strip from the corners beside it and help new layers get started.
It works only around the temperature where that kind of facet first begins to melt at its
surface. (Ice does that well below 0 °C, at about −4 °C on the hexagonal faces and −14 °C on
the sides.) At −15 °C it cuts the barrier on a plate's rim from 3.5% to 0.19%.

Then it runs away. A sharper edge has a lower barrier, so it grows faster, which makes it
sharper still. Libbrecht calls this the *edge-sharpening instability*. With it, the curves
cross three times, in the right order (bottom half of the chart).

**The evidence so far:**

- **Nearly the same air, very different speeds.** At −15 °C the edges of a thick plate and a
  thin one were in air of 0.51% and 0.67% supersaturation. The thin one grew
  [nearly 30 times faster](https://arxiv.org/abs/1209.4932).
- **It works on the other facet too.** To get columns near −5 °C, the hexagonal faces must do
  the same thing there. On the thin rims of hollow columns, the barrier turned out to be
  [about ten times lower](https://arxiv.org/abs/1302.1231) than on a wide face.
- **It contradicted the diagram and was right.** It says that at −5 °C, dry enough air should
  give plates and not columns. [It does](https://arxiv.org/abs/1912.03230).
- **It makes sense of triangles.** Near −14 °C, in a narrow band of humidity, nearly every
  crystal [grows as a triangle](https://arxiv.org/abs/2106.09809). By plain geometry, the
  small facets at its corners have to grow exactly twice as fast as its long sides, although
  they are the same kind of facet in the same air. That fits, because they are narrower.

**How sure is Libbrecht?** Not entirely. The dips were first put where they would reproduce the
diagram, and mapped out in the lab afterwards
([−14 °C](https://arxiv.org/abs/2009.08404), [−4 °C](https://arxiv.org/abs/2011.02353)).
Libbrecht grants that a reader may find
["too many epicycles"](https://arxiv.org/abs/1912.03230) in the model. A
[2023 paper](https://arxiv.org/abs/2306.13087) still calls its physical assumptions "somewhat
speculative", but the effect itself "the only viable option currently available".

**Why it matters here.** If this is right, $\alpha$ depends on temperature, on humidity *and* on
how wide the facet is, at a scale much smaller than a grid cell. Libbrecht built that into a
[cylindrical model](cylindrical-automaton) in 2015. The one here takes a shortcut and uses the
narrow-facet numbers everywhere, and that alone
[grows the whole diagram](cylindrical-automaton/README.md#the-whole-diagram). None of the 3D models
below can tell a narrow facet from a wide one, so that is the obvious next thing to try.

## The models

Solving for the vapor is the easy part. The models differ mainly in how they treat
the surface. Most are *cellular automata*: space is a grid of cells, each ice or
vapor, that update according to their neighbors.

| | Directory | Based on | Idea |
| --- | --- | --- | --- |
| 1 | [`simple-automaton`](simple-automaton) | [Reiter 2005](https://doi.org/10.1016/S0960-0779%2804%2900374-1); in 3D, [Ning & Reiter 2007](https://doi.org/10.1016/j.cag.2007.02.015) | Vapor spreads over a hexagonal grid, and cells touching ice collect it until they freeze. Three numbers give lifelike branches, but the freezing rule is not physical. |
| 2 | [`packard-automaton`](packard-automaton) | Packard 1986, analyzed by [Gravner & Griffeath 2006](https://doi.org/10.1080/10586458.2006.10128978) | A cell freezes if exactly one neighbor is ice. There is no vapor at all, and yet what it grows into took a theorem to settle. |
| 3 | [`dla`](dla) | [Witten & Sander 1981](https://doi.org/10.1103/PhysRevLett.47.1400), [Xiao et al. 1988](https://doi.org/10.1103/PhysRevA.38.2447) | Diffusion-limited aggregation: particles wander at random until they hit the crystal and stick. Xiao et al. made sticking depend on the surface and got both facets and branches. |
| 4 | [`spherical-automaton`](spherical-automaton) | *Snow Crystals* §5.2 | The equations above for a growing ball of ice, in real units. The exact solution checks the code, and explains why $\alpha$ is so hard to measure. |
| 5 | [`cylindrical-automaton`](cylindrical-automaton) | *Snow Crystals* §5.3, [Libbrecht 2013](https://doi.org/10.1155/2013/174806) | Treats plates as discs and columns as cylinders. The one Libbrecht matched to crystals grown in the lab. |
| 6 | [`gravner-griffeath`](gravner-griffeath) | Gravner & Griffeath [2008](https://doi.org/10.1016/j.physd.2007.09.008) (2D), [2009](https://doi.org/10.1103/PhysRevE.79.011601) (3D) | The first convincing 3D crystals, with facets, branches and ridges. Its 23 parameters have no clear link to the measured properties of ice. |
| 7 | [`kelly-boyer`](kelly-boyer) | [Kelly & Boyer 2014](https://doi.org/10.1021/cg401862u) | A 3D automaton with rules derived from the physics above. Libbrecht thinks it may be the closest yet to real crystals. Move one to other weather and it grows a capped column by itself. |
| 8 | [`front-tracking`](front-tracking) | [Yokoyama & Kuroda 1990](https://doi.org/10.1103/PhysRevA.41.2038) (2D), [Barrett et al. 2012](https://doi.org/10.1103/PhysRevE.86.011604) (3D) | The surface is a moving curve or mesh instead of a set of cells. The two papers disagree about what makes a facet, and the code here shows why. |
| 9 | [`phase-field`](phase-field) | [Demange et al. 2017](https://doi.org/10.1038/s41524-017-0015-1) | The surface is a smooth blend from vapor to ice, so nothing has to be tracked. |

## Open questions

- **What sets α?** The barriers and their dips have been measured, but nobody can yet
  calculate them from how water molecules behave.
- **Do the 3D models match real crystals?** In
  [2023](https://arxiv.org/abs/2306.13087) Libbrecht wrote that it is not clear any of
  them can reproduce lab crystals under the conditions they grew in. That paper
  records 206 crystals with known temperature, humidity and growth time, so it is the
  natural test for the 3D models here.
- **Which method handles facets best?** Tilt a facet by a degree or two and $\alpha$ can
  jump from below 0.01 to about 1. Automata cope with that, but their grid adds an
  [error that smaller cells don't remove](cylindrical-automaton). The published 3D
  [front-tracking](front-tracking) and [phase-field](phase-field) models got their facets
  from surface energy instead, which Libbrecht considers unrealistic for ice.

## Where to start reading

- *Snow Crystals* ([free preprint](https://arxiv.org/abs/1910.06389)). Chapters 3 to 5 cover
  diffusion, attachment and the models.
- [Libbrecht 2019](https://arxiv.org/abs/1910.09067), where the explanation of the Nakaya
  diagram is laid out in full.
- [Libbrecht 2023](https://arxiv.org/abs/2306.13087), the 206 crystals.

## Run it

The Python versions need only NumPy and Matplotlib. Each one takes between 1 and 25 seconds and
saves a picture, and the numbers worth changing are at the top of the file.

```sh
pip install numpy matplotlib
python simple-automaton/reiter.py
```

The Rust versions have no dependencies at all, and `cargo test --release` checks them against exact
solutions and published results.

## The website

[`site/`](site) holds the pages, in plain HTML and JavaScript. To build it you need Python and
[Rust](https://rustup.rs) with its WebAssembly target:

```sh
rustup target add wasm32-unknown-unknown
python site/build.py --serve
```

That compiles the models, puts the site together in `dist/`, and shows it at
http://localhost:8000. Edit any file and reload the page to see the change.

**To put it online,** switch GitHub Pages on once, under Settings → Pages → Source: *GitHub
Actions*. From then on every push to `master` runs the tests, builds the site and publishes it at
[dcxst.github.io/snowflake-models](https://dcxst.github.io/snowflake-models/).
