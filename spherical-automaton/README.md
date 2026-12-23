# 4. Spherical automaton

[Interactive version](https://dcxst.github.io/snowflake-models/spherical-automaton/) ·
[`sphere.py`](sphere.py) (41 lines) · [`sphere.rs`](sphere.rs)

From *Snow Crystals* [§5.2](https://arxiv.org/abs/1910.06389). An isotropic ice sphere admits an exact
closed-form solution for coupled vapor diffusion and surface attachment, defining the crossover length scale and
benchmarking numerical solvers.

## Exact solution and crossover

Solving $\nabla^2 \sigma = 0$ outside a sphere of radius $R$ with boundary flux matching
$v = \alpha v_\text{kin} \sigma_\text{surf}$ yields

```math
v = \frac{\alpha \, \alpha_\text{diff}}{\alpha + \alpha_\text{diff}} \, v_\text{kin} \, \sigma_\infty,
\qquad \alpha_\text{diff} = \frac{X_0}{R}
```

At $-15\,^\circ\text{C}$ and $\sigma_\infty = 10\%$ in standard air ($X_0 = 0.145\,\mu\text{m}$,
$v_\text{kin} = 208\,\mu\text{m/s}$), reducing $\alpha$ from $1$ to $0.01$ has rapidly diminishing effect at
larger radii:

| Radius $R$ | $v$ ($\alpha = 1$) | $v$ ($\alpha = 0.01$) | Ratio |
| --- | --- | --- | --- |
| $1\,\mu\text{m}$ | $2.63\,\mu\text{m/s}$ | $0.195\,\mu\text{m/s}$ | $13.5\times$ |
| $10\,\mu\text{m}$ | $0.297\,\mu\text{m/s}$ | $0.123\,\mu\text{m/s}$ | $2.4\times$ |
| $100\,\mu\text{m}$ | $0.0301\,\mu\text{m/s}$ | $0.0263\,\mu\text{m/s}$ | $1.14\times$ |

Because molecules rebounding from a large sphere diffuse back repeatedly, diffusion masks surface kinetics for
$R \gg X_0/\alpha$. [Libbrecht and Rickerby (2013)](https://doi.org/10.1016/j.jcrysgro.2013.04.037) therefore
measured $\alpha$ using $3$–$30\,\mu\text{m}$ crystals at ~3% atmospheric pressure, lengthening $X_0$ thirtyfold.

## Physical meaning of $X_0$

From $X_0 = (c_\text{sat}/c_\text{ice}) D / v_\text{kin}$, $v_\text{kin} = (c_\text{sat}/c_\text{ice})\bar{v}/4$,
and kinetic-theory diffusivity $D \approx \lambda\bar{v}/3$:

```math
X_0 = \frac{4D}{\bar{v}} \approx \frac{4}{3}\lambda
```

Thus $\alpha_\text{diff}$ is essentially the vapor mean free path $\lambda$ divided by crystal radius $R$.

## Growth time: spheres versus dendrites

In the diffusion-limited regime, $R^2 = 2 X_0 v_\text{kin} \sigma_\infty t$. At $-15\,^\circ\text{C}$ and
$\sigma_\infty = 20\%$, an ice sphere takes 23 hours to reach $R = 1\,\text{mm}$. A stellar dendrite arm reaches
$1\,\text{mm}$ in ~17 minutes (measured tip speed $\approx 5\sigma_\infty\,\mu\text{m/s}$ near $-15\,^\circ\text{C}$)
because its tip maintains a $\sim 1\,\mu\text{m}$ radius of curvature.

## Numerical scheme

Air is discretized into concentric shells of thickness $\Delta r$. Steady-state relaxation satisfies

```math
\sigma_i = \tfrac{1}{2}\left[\left(1 + \tfrac{\Delta r}{r_i}\right)\sigma_{i+1}
+ \left(1 - \tfrac{\Delta r}{r_i}\right)\sigma_{i-1}\right]
```

with inner boundary $\sigma_1 = \sigma_2 / (1 + \alpha\Delta r / X_0)$. Each iteration freezes shell 1 and
advances time by $\Delta r / v$, avoiding explicit vapor time steps.

- **Accuracy:** at $R = 10\,\mu\text{m}$ ($\Delta r = 0.1\,\mu\text{m}$), `python sphere.py` gives $0.294$ and
  $0.123\,\mu\text{m/s}$ against exact $0.297$ and $0.123\,\mu\text{m/s}$.
- **Outer boundary:** truncating at $r_\text{out} = 60\,\mu\text{m}$ with fixed $\sigma_\infty$ overestimates
  $\alpha = 1$ velocity by 20%; setting
  $\sigma_\text{out} = \sigma_\infty - \dot{V}/(4\pi r_\text{out} X_0 v_\text{kin})$ corrects for finite-domain
  error.
- **Direct solve:** because the linear recurrence is homogeneous in $\sigma$, the Rust port solves for all shells
  in a single outward pass (fixing $\sigma_1 = 1$ and rescaling to the outer boundary) rather than sweeping
  iteratively.
