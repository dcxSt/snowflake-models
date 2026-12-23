# 3. Diffusion-limited aggregation (DLA)

[Interactive version](https://dcxst.github.io/snowflake-models/dla/) ·
[`dla.py`](dla.py) (32 lines) · [`dla.rs`](dla.rs)

In diffusion-limited aggregation ([Witten & Sander 1981](https://doi.org/10.1103/PhysRevLett.47.1400)), particles
are released far from a seed, perform random walks until contacting the cluster, and stick irreversibly one at a
time. Although originally proposed for smoke, DLA describes electrodeposition, viscous fingering, and certain
bacterial colonies ([Sander 2000](https://doi.org/10.1080/001075100409698)).

<img src="img/cluster.png" width="460" alt="100,000-particle 2D DLA cluster">

*100,000-particle cluster. Newer particles are lighter.*

## Equivalence to Laplace's equation

The steady-state probability $p(\mathbf{x})$ of locating a random walker satisfies

```math
\nabla^2 p = 0 \qquad \text{with} \qquad p = 0 \text{ on the crystal,}
```

matching quasi-static vapor diffusion in the unit-sticking limit ($\alpha = 1$). Because harmonic measure
concentrates at exposed tips, interior cavities are strongly screened: in the $10^5$-particle cluster above, only
one of the final $10^4$ walkers penetrated past three quarters of the radius.

## Fractal dimension

Cluster mass scales with radius as $N \propto R^{D}$ with $D \approx 1.71$ in 2D and $D \approx 2.49$ in 3D. A
tenfold increase in 2D radius increases mass by only ~51×, halving mean density. No analytical derivation of
$D \approx 1.71$ is known. Small clusters exhibit wide variance: 90% of 100 clusters at radius 190 yield slopes
between 1.66 and 1.96, while four $10^5$-particle runs yield 1.71–1.77.

## Modifications for crystal growth

Standard DLA produces isotropic, unfaceted branches because every contact sticks and single-particle shot noise
masks lattice anisotropy. Two standard modifications restore crystal-like features:

- **Sticking probability $s < 1$:** walkers rebound with probability $1 - s$, playing the role of $\alpha$. At
  $s = 0.02$, clusters remain compact up to radius $\sim 1/s$ (53% fill at $R = 40$ vs 18% at $s = 1$).
- **Noise reduction ($m > 1$):** requiring $m$ hits before a site freezes averages out shot noise; at $m = 60$,
  sixfold hexagonal lattice anisotropy stabilizes six primary arms.

[Xiao, Alexander, and Rosenberger (1988](https://doi.org/10.1103/PhysRevA.38.2447),
[1990)](https://doi.org/10.1016/0022-0248%2890%2990231-9) added neighbor-dependent sticking and surface diffusion,
reproducing faceted prisms transitioning to dendrites above a critical size proportional to the vapor mean free
path.

## Running

```sh
python dla.py
```

Grows 5,000 off-lattice particles in ~7 s and saves `dla.png`. Walkers jump directly across empty space by
stepping to a random point on the circle of radius $d$ (distance to nearest ice). The Rust/WebAssembly version
runs on a hexagonal lattice to support $s$ and $m$.
