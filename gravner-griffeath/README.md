# 6. Gravner and Griffeath's automaton

[Interactive version](https://dcxst.github.io/snowflake-models/gravner-griffeath/) ·
[`snowfake.py`](snowfake.py) (70 lines) · [`snowfake.rs`](snowfake.rs)

Janko Gravner and David Griffeath ([2009](https://doi.org/10.1103/PhysRevE.79.011601),
[preprint](https://arxiv.org/abs/0711.4020); 2D precursor in
[2008](https://doi.org/10.1016/j.physd.2007.09.008)) formulated a 3D stacked-hexagonal cellular automaton that
reproduces ridges, hollow columns, capped columns, and double plates.

## Update rule

Each cell stores diffusive vapor $d$; boundary cells adjacent to ice also store an unfrozen boundary film $b$.
Each step applies:

1. **Diffusion:** in-plane averaging with six neighbors (weight $1/7$ each) followed by vertical averaging
   ($4/7$ center, $3/14$ above and below), giving isotropic mean-square displacement $3/7$ per step; ice
   neighbors reflect vapor back.
2. **Freezing:** boundary cells transfer $(1 - \kappa)d$ from vapor to film.
3. **Attachment:** boundary cells freeze permanently when $b \ge \beta$.
4. **Melting:** boundary cells return fraction $\mu b$ from film to vapor.

The parameters $(\kappa, \beta, \mu)$ vary across seven local ice-neighbor configurations (1, 2, or $\ge 3$
in-plane neighbors, with or without vertical ice). Higher thresholds on flat faces ($\beta = 2.5$ basal, $2$
prism) than at inner corners ($\beta = 1$) maintain flat facets.

## Role of melting, vapor density, and seed thickness

- **Melting ($\mu$):** returning a small mass fraction to vapor everywhere barely slows exposed tips in moist air
  while arresting growth in depleted bays. With $\mu = 0$, the authors report it "seems impossible to avoid an
  excessive density of branches."
- **Vapor density ($\rho$):** a 22% drop in $\rho$ shifts morphology continuously from dense ferns to broad-tipped
  double-plate stars:

| $\rho$ | Habit |
| --- | --- |
| 0.105 | dense fern |
| 0.100 | stellar dendrite |
| 0.095 | sparse dendrite |
| 0.090 | bare star |
| 0.082 | star with split double-plate tips |

<img src="img/densities.jpg" width="820" alt="Four 3D snowfakes across vapor densities 0.105, 0.1, 0.09, and 0.082">

*$\rho = 0.105, 0.100, 0.090, 0.082$, grown to radius 105 cells.*

- **Seed thickness:** under standard plate parameters, a 1-layer seed produces a single plate with external
  ridges, whereas a 3-layer seed splits into a double plate with inward-facing ridges (two stable attractors).

## Limitations

- **23 empirical parameters** (seven each for $\kappa, \beta, \mu$, plus $\rho$ and vertical drift) with no
  mapping to measured ice properties ("an arduous and imprecise task").
- **Non-quasi-static vapor:** the vapor-to-ice density ratio is $\sim 0.1$ rather than $10^{-6}$; a crystal
  reaches radius 350 cells in 70,000 steps while vapor diffuses only ~300 cells.

Both limitations motivate the [Kelly–Boyer model](../kelly-boyer).

## Running and verification

```sh
python snowfake.py
```

Runs in ~15 s. Exploiting 24-fold symmetry (12-fold with vertical drift), `snowfake.rs` computes only the
fundamental wedge and `cargo test` verifies exact total mass conservation (vapor + film + ice).
