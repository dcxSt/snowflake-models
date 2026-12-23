# 5. Cylindrical automaton

[Interactive version](https://dcxst.github.io/snowflake-models/cylindrical-automaton/) ·
[`cylinder.py`](cylinder.py) (71 lines) · [`cylinder.rs`](cylinder.rs)

From *Snow Crystals* §5.3 and [Libbrecht (2013)](https://doi.org/10.1155/2013/174806). Replacing hexagonal
symmetry with cylindrical symmetry reduces 3D vapor diffusion to a 2D $(r, z)$ grid. Arms and side branches are
omitted, but basal–prism competition is retained in physical units and has been fitted directly to laboratory
crystals.

## Comparison with experiment

[Libbrecht et al. (2015)](https://arxiv.org/abs/1512.03389) grew crystals at $-15\,^\circ\text{C}$ on the tips
of ice needles across three supersaturations (calibrated via the diffusion-limited shank of the needle as a
witness surface) and fitted $\sigma_0$ in $\alpha = e^{-\sigma_0/\sigma_\text{surf}}$ to match each crystal's
shape and rim growth speed:

| $\sigma_\infty$ | Habit | $\sigma_\text{rim}$ | Fitted $\sigma_0$ |
| --- | --- | --- | --- |
| 4.6% | block | $0.47 \pm 0.07\%$ | 1.5% |
| 7.0% | thick plate | — | 0.6% |
| 11.3% | thin plate | $0.50 \pm 0.05\%$ | 0.15% |

Despite identical temperature and rim supersaturation, the block and thin plate required $\alpha \approx 0.04$
and $\alpha \approx 0.7$, motivating width-dependent nucleation barriers on narrow facets.

## Simulated Nakaya diagram

Applying [Libbrecht's (2023)](https://arxiv.org/abs/2306.13087) narrow-facet barrier parameterizations across
$(T, \sigma_\infty)$ reproduces all four laboratory habit regions in order:

<img src="img/nakaya.png" width="820" alt="84 cylindrical cross sections across temperature and supersaturation showing plates, columns, plates, and columns matching laboratory boundaries">

*Axial cross sections grown to $24\,\mu\text{m}$ diameter. Newer ice is lighter; dashed curve marks water
saturation.*

Wide-facet barriers yield only a single plate–column transition near $-8\,^\circ\text{C}$. The model here uses
narrow-facet barriers uniformly rather than coupling $\sigma_0$ to local facet width.

## Numerical scheme and grid anisotropy

Steady-state axisymmetric Laplace relaxation updates each air cell by

```math
\sigma \leftarrow \tfrac{1}{4}\left[\left(1 + \tfrac{\Delta r}{2r}\right)\sigma_\text{outer}
+ \left(1 - \tfrac{\Delta r}{2r}\right)\sigma_\text{inner}
+ \sigma_\text{above} + \sigma_\text{below}\right]
```

Boundary cells follow the same kinetic condition as the [spherical automaton](../spherical-automaton); one cell
freezes per time increment.

- **Staircase anisotropy:** on a square $(r, z)$ grid, oblique surfaces form staircases. Weighting diagonal step
  corners by $\sqrt{2}$ makes $0^\circ$, $45^\circ$, and $90^\circ$ exact while intermediate orientations grow up
  to 8% too fast independent of resolution (an effective circle circumference of $3.31 D$). Basal and prism
  facets align with the grid axes and avoid this error.
- **Validation:** a 20-cell sphere absorbs 2.2% more vapor than the exact spherical solution due to grid
  staircasing. At $-15\,^\circ\text{C}$, $\sigma_\infty = 4\%$, growth time to $24\,\mu\text{m}$ is $30.0$,
  $29.6$, and $30.5\,\text{s}$ for $\Delta x = 0.5, 0.25, 0.125\,\mu\text{m}$.
- **Gibbs–Thomson curvature:** including $v = \alpha v_\text{kin}(\sigma - d\kappa)$ ($d \approx 1\,\text{nm}$)
  halves rim speed at $-15\,^\circ\text{C}$, $\sigma_\infty = 4\%$.
- **Far-field boundary:** `cylinder.rs` applies a $1/r$ point-sink far-field correction at the domain edge;
  `cylinder.py` truncates at $24\,\mu\text{m}$ and runs in ~7 s.
- **Pressure scaling:** without the curvature length $d$, doubling $X_0$, $\Delta x$, and domain size scales size
  and time identically ([Libbrecht 2008](https://arxiv.org/abs/0807.2616)).
