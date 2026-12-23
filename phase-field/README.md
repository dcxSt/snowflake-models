# 9. Phase field

[Interactive version](https://dcxst.github.io/snowflake-models/phase-field/) ·
[`phase.py`](phase.py) (62 lines) · [`phase.rs`](phase.rs)

Phase-field models represent the crystal implicitly by a continuous order parameter $\phi$ ($+1$ in ice, $-1$ in
vapor) varying smoothly across a diffuse interface centered at $\phi = 0$, avoiding explicit front tracking and
handling branch mergers automatically. [Demange et al. (2017)](https://doi.org/10.1038/s41524-017-0015-1)
([preprint](https://arxiv.org/abs/1611.03394)) reproduced fifteen 3D snow crystal morphologies with four
dimensionless parameters; this directory implements a 2D reduction.

## Surface-energy anisotropy and corners

Sixfold symmetry enters through anisotropic surface energy $\gamma(\theta) = 1 + \varepsilon\cos 6\theta$.
An orientation $\theta$ is stable only while its surface stiffness remains positive:

```math
\gamma + \gamma'' = 1 - 35\varepsilon\cos 6\theta
```

Above $\varepsilon = 1/35 \approx 0.029$, unstable orientations are excluded from the equilibrium Wulff shape and
replaced by sharp corners. At $\varepsilon = 0.2$ (used by Demange et al. for faceted crystals), the remaining
arc segments are nearly flat:

<img src="img/shapes.png" width="760" alt="Equilibrium Wulff shapes for epsilon = 0, 0.02, 0.05, and 0.2">

*Equilibrium constant-area Wulff shapes. Sharp corners appear past $\varepsilon = 1/35$.*

## Surface energy versus kinetic anisotropy

Real ice facets arise from slow attachment kinetics ($\alpha \ll 1$), not surface energy. In Demange et al.
(2017), computational constraints require an ice-to-vapor density ratio of $O(1)$ instead of $\sim 10^6$, under
which kinetic faceting "is lost" and replaced by $\varepsilon = 0.2$ (a 50% directional variation in surface
energy, whereas ice surface energy is nearly isotropic; [Libbrecht & Walkling 2023](https://arxiv.org/abs/2306.04042)).
Another parameter $\Gamma$ selects plates versus columns manually, and low-supersaturation equilibrium crystals
are computationally inaccessible.

Setting $\gamma = 1$ (isotropic surface energy) and instead slowing $\phi$ relaxation by $20\times$ along facet
normals reproduces both faceted hexagons in dry air and branched stars in moist air, demonstrating that crystal
morphology alone cannot distinguish surface-energy from kinetic faceting.

## Numerical details and running

```sh
python phase.py
```

Runs in ~23 s (2D quarter-domain using fourfold reflection symmetry).

- **Equilibrium profile:** a stationary planar interface satisfies $\phi = \tanh(x/\sqrt{2})$; `cargo test` checks
  convergence to this profile.
- **Grid anisotropy:** at $\varepsilon = 0$, the square grid induces fourfold growth; $\varepsilon = 0.02$ is
  sufficient to restore sixfold symmetry.
- **Regularization past $\varepsilon = 1/35$:** negative-stiffness orientations are ill-posed and replaced by a
  zero-stiffness $\cos\theta$ hull patch.
