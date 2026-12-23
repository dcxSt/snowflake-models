# Snowflake models

Computer models of how snowflakes grow, one directory per model, working up from
toy rules to real physics. The starting list comes from Chapter 5 of Kenneth
Libbrecht's textbook *Snow Crystals* ([Princeton, 2021](https://doi.org/10.1515/9780691223629);
[free preprint](https://arxiv.org/abs/1910.06389)).

**Status:** one model is implemented, [`simple-automaton`](simple-automaton), which
grew the flake below. The rest are [planned](#the-models).

<img src="simple-automaton/img/snowflake_pngs_alpha=2.43_beta=0.35_gamma=0.001/snowflake_alph2.43_beta0.35_gamma0.001_n300.gif" width="420" alt="A six-armed snowflake growing outward from a single frozen cell">

*Light is ice and dark gray is vapor. The black halo is air the crystal has already
drained.*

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

Temperature sets which facets are slower. If it is the two hexagonal faces, the
crystal becomes a plate; if it is the six sides, a column. In the lab, crystals grow
as plates just below 0 °C, columns and needles near −5 °C, and plates and stars near
−15 °C, with more elaborate shapes in moister air. This chart of shapes is called the
*Nakaya diagram*, and a complete model would reproduce all of it.

## The models

Solving for the vapor is the easy part. The models differ mainly in how they treat
the surface. Most are *cellular automata*: space is a grid of cells, each ice or
vapor, that update according to their neighbors. The plan is to build them in this
order:

| | Directory | Based on | Idea |
| --- | --- | --- | --- |
| 1 | [`simple-automaton`](simple-automaton) (done) | [Reiter 2005](https://doi.org/10.1016/S0960-0779%2804%2900374-1); in 3D, [Ning & Reiter 2007](https://doi.org/10.1016/j.cag.2007.02.015) | Vapor spreads over a hexagonal grid, and cells touching ice collect it until they freeze. Three parameters give lifelike branches, but the freezing rule is not physical. |
| 2 | `packard-automaton` | Packard 1986, analyzed by [Gravner & Griffeath 2006](https://doi.org/10.1080/10586458.2006.10128978) | One of the earliest. A cell freezes depending on how many of its neighbors are frozen. There is no vapor at all. |
| 3 | `dla` | [Witten & Sander 1981](https://doi.org/10.1103/PhysRevLett.47.1400), [Xiao et al. 1988](https://doi.org/10.1103/PhysRevA.38.2447) | Diffusion-limited aggregation: particles wander at random until they hit the crystal and stick. Xiao et al. made sticking depend on the surface and got both facets and branches. |
| 4 | `spherical-automaton` | *Snow Crystals* §5.2 | The equations above for a growing ball of ice, in real units. The exact solution checks the code. |
| 5 | `cylindrical-automaton` | *Snow Crystals* §5.3, [Libbrecht 2013](https://doi.org/10.1155/2013/174806) | Treats plates as discs and columns as cylinders. Among the first models compared with measured growth rates. |
| 6 | `gravner-griffeath` | Gravner & Griffeath [2008](https://doi.org/10.1016/j.physd.2007.09.008) (2D), [2009](https://doi.org/10.1103/PhysRevE.79.011601) (3D) | The first convincing 3D crystals, with facets, branches and ridges. Its parameters have no clear link to the measured properties of ice. |
| 7 | `kelly-boyer` | [Kelly & Boyer 2014](https://doi.org/10.1021/cg401862u) | A 3D automaton with rules derived from the physics above. Libbrecht thinks it may be the closest yet to real crystals. |
| 8 | `front-tracking` | [Yokoyama & Kuroda 1990](https://doi.org/10.1103/PhysRevA.41.2038) (2D), [Barrett et al. 2012](https://doi.org/10.1103/PhysRevE.86.011604) (3D) | The surface is a moving curve or mesh instead of a set of cells. |
| 9 | `phase-field` | [Demange et al. 2017](https://doi.org/10.1038/s41524-017-0015-1) | The surface is a smooth blend from vapor to ice, so nothing has to be tracked. |

## Open questions

- **What sets α?** Whether a crystal becomes a plate or a column comes down mainly to
  how $\alpha$ on the two kinds of facet changes with temperature. Nobody can yet
  derive that from molecular physics. Libbrecht has a proposal, but calls parts of it
  speculative.
- **Do the 3D models match real crystals?** In
  [2023](https://arxiv.org/abs/2306.13087) Libbrecht wrote that it is not clear any of
  them can reproduce his lab crystals under the conditions they grew in. That paper
  records 206 crystals with known temperature, humidity and growth time, so it is the
  natural test for the 3D models here.
- **Which method handles facets best?** Tilt a facet by a degree or two and $\alpha$ can
  jump from below 0.01 to about 1. Automata cope with that, but their grid adds a
  directional error that finer cells do not remove. The 3D front-tracking and
  phase-field models above got their facets from surface energy instead, which
  Libbrecht considers unrealistic for ice.

## Run it

```sh
cd simple-automaton
pip install numpy matplotlib
python snowflake_gen.py
```

This takes a few minutes and saves a picture every 50 steps. To grow a different
flake, change `alpha`, `beta` and `gamma` at the bottom of the script. The
[model's README](simple-automaton/README.md) explains what they do.
