# 8. Front tracking

[Interactive version](https://dcxst.github.io/snowflake-models/front-tracking/) ·
[`front.py`](front.py) (66 lines) · [`front.rs`](front.rs)

Front tracking represents the crystal boundary explicitly as a curve (2D) or triangulated mesh (3D) advancing at
$v = \alpha v_\text{kin} \sigma_\text{surf}$. Converting $\nabla^2\sigma = 0$ into a boundary integral
eliminates any grid in the vapor phase.

## Kinetic anisotropy versus surface energy

Two benchmark front-tracking studies reached opposing conclusions on the origin of ice facets:

- **Kinetic anisotropy:** [Yokoyama and Kuroda (1990)](https://doi.org/10.1103/PhysRevA.41.2038) grew 2D faceted
  hexagons and dendrites from a circular seed using orientation-dependent $\alpha(\theta)$ alone.
- **Surface energy:** [Barrett, Garcke, and Nürnberg (2012)](https://doi.org/10.1103/PhysRevE.86.011604)
  ([preprint](https://arxiv.org/abs/1202.1272)) grew 3D plates, hollow columns, and capped columns via
  anisotropic surface energy; varying only $\alpha$ produced unfaceted arms.

[Libbrecht (2019)](https://arxiv.org/abs/1910.06389) considers that negative result "likely not correct": ice
surface energy is nearly isotropic above $-15\,^\circ\text{C}$, and the kinetic test used
$\alpha \in [1, 1000]$ rather than physical facet values $\alpha < 0.01$. With $\alpha \ge 1$ everywhere, growth
is immediately diffusion-limited. Re-running the comparison in 2D here confirms that $\alpha \in [1, 100]$ never
sustains flat sides, whereas $\alpha \in [0.01, 1]$ maintains flat facets within 0.5% up to $R \approx 140\,\mu\text{m}$.

## Facet stabilization

Although corners sample higher $\sigma$ than facet midpoints, a facet advances uniformly by developing a minute
concave tilt. Tilted surfaces expose dense molecular step staircases with elevated $\alpha$, offsetting the lower
midpoint supersaturation.

<img src="img/facet.png" width="760" alt="Schematic of a slightly concave facet with molecular step density increasing toward the center to maintain uniform normal growth velocity">

*Schematic (not to scale): increasing step density toward the facet center compensates for vapor depletion.*

In this model, a $40\,\mu\text{m}$ hexagon at $\sigma_\infty = 5\%$ and $\alpha_\text{facet} = 0.01$ shows
$\sigma$ dropping from $0.80\%$ at the corner to $0.71\%$ at mid-facet while $\alpha$ rises from $0.0101$ to
$0.0113$, keeping $v$ uniform within 0.5% for a center sag under $3\,\text{nm}$ (~8 molecular layers). A tilt of
$1.7^\circ$ places steps every $10\,\text{nm}$, pushing $\alpha \to 1$. Once tilt compensation saturates—near
$R \approx 1.7\,\mu\text{m}/\alpha_\text{facet}$ ($\approx 12 X_0/\alpha_\text{facet}$)—the facet center lags
and branching begins.

## Numerical details and running

```sh
python front.py
```

Grows a 2D circular seed into a hexagon and six-armed star in ~3 s.

- **Boundary integral:** Green's function formulation solves for $\sigma$ solely on the boundary nodes.
- **Corner selection:** convex corners take the minimum $\alpha$ across spanned orientations (allowing slow facets
  to dominate); concave corners take the maximum.
- **Validation:** for isotropic $\alpha$, surface $\sigma$ matches the exact 2D cylindrical solution
  $\alpha_\text{diff} = X_0 / [R\ln(R_\text{wall}/R)]$ within 0.2%. (In 2D, the outer boundary $R_\text{wall}$
  always affects growth rate logarithmically.)
- **Stability:** Gibbs–Thomson curvature damps grid ripples, requiring time steps to shrink with node spacing.
