# 7. Kelly and Boyer's automaton

[Interactive version](https://dcxst.github.io/snowflake-models/kelly-boyer/) ·
[`kelly_boyer.py`](kelly_boyer.py) (79 lines) · [`kelly_boyer.rs`](kelly_boyer.rs)

[Kelly and Boyer (2014)](https://doi.org/10.1021/cg401862u) ([preprint](https://arxiv.org/abs/1308.4910)) retain
the stacked hexagonal lattice of [Gravner–Griffeath](../gravner-griffeath) while replacing its heuristic rules
with quasi-static Laplace diffusion and measured attachment kinetics. Ambient temperature $T$ and supersaturation
$\sigma_\infty$ are the sole inputs.

## Linearity argument for $\alpha(\sigma)$

If $\alpha$ were constant for each surface type, both $\nabla^2 \sigma = 0$ and the kinetic boundary condition
would be strictly linear in $\sigma$. Scaling $\sigma_\infty$ by $10\times$ would accelerate growth tenfold
without altering the order in which cells freeze. At $\sigma_\infty = 2\%$ and $20\%$ with fixed $\alpha$, the
code freezes the exact same 7,335 cells in identical order in $203\,\text{s}$ and $20.3\,\text{s}$.

Because real crystals at $-15\,^\circ\text{C}$ transition from plates in dry air to dendrites in moist air,
$\alpha$ must depend nonlinearly on $\sigma$, consistent with 2D nucleation
$\alpha = A e^{-\sigma_0/\sigma_\text{surf}}$.

*(Note: equations 12–14 of the [preprint](https://arxiv.org/abs/1308.4910) invert the ratio as
$e^{-\sigma/\sigma_0}$; Figure 2 and equation 15 use the correct orientation.)*

<img src="img/humidity.png" width="780" alt="Cylindrical comparison of constant alpha (identical shapes at 1% and 10%) versus nucleation-limited alpha(sigma) (habit changes with supersaturation)">

*Axisymmetric test ($15\,\mu\text{m}$ width): constant $\alpha$ (top, identical 462-cell sequence in 27.8 s vs
2.8 s) versus $\alpha(\sigma)$ (bottom).*

## Algorithm

1. **Relax $\sigma$ to steady state** on the fixed crystal geometry:

```math
\sigma \leftarrow \frac{\tfrac{2}{3}\sum_{\text{6 beside}} \sigma_i
+ \sum_{\text{2 above, below}} \sigma_j}{6 + K},
\qquad K = \frac{2}{\sqrt{3}}\,\frac{\alpha\Delta x}{X_0}
```

with $K = 0$ away from ice, $K = \alpha\Delta x/X_0$ on basal faces, and frozen neighbors taking the cell's own
value. Updating $\alpha(\sigma)$ inside each sweep handles arbitrary nonlinear attachment laws directly.

2. **Event-driven freeze:** compute each boundary cell's fill time from $v = \alpha v_\text{kin}\sigma$, advance
   the clock to the earliest event, freeze that cell, and return to step 1.

## Variable ambient conditions

Growing a column at $-30\,^\circ\text{C}$ and shifting to $-15\,^\circ\text{C}$ nucleates hexagonal plates on the
exposed column ends, reproducing capped columns from ambient temperature alone:

<img src="img/capped.jpg" width="440" alt="Simulated 3D capped column grown by shifting from -30 C to -15 C">

*Capped column, $116\,\mu\text{m}$ wide after ~5 minutes.*

## Limitations

Libbrecht ([2023](https://arxiv.org/abs/2306.13087)) notes this model "may be the closest representation to date
of actual snow-crystal formation," though several limitations remain:

- **No side branches or ridges:** stars at $-15\,^\circ\text{C}$ stay smooth-petaled even at $144\,\mu\text{m}$
  width and $\sigma_\infty = 30\%$, and plates lack surface ridges.
- **Grid-spacing dependence of tips:** without a curvature length scale, pointed tips narrow to $\Delta x$;
  refining $\Delta x$ by $3\times$ halves growth time for a star at 4% (solid column volume changes by $< 2\%$).
- **No facet-width sensing:** local neighbor counts cannot distinguish wide facets from thin rims, so narrow-facet
  barriers are applied uniformly.

## Running

```sh
python kelly_boyer.py
```

Verifies the $\sigma$-linearity proof in ~8 s. `kelly_boyer.rs` exploits 24-fold symmetry and uses an analytic
oblate/prolate spheroid far-field boundary condition (matching a $5\times$ larger air box within 2%).
