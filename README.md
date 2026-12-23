# Snowflake models

Nine computational models of snow crystal growth, ordered from minimal cellular automata to continuum and
physical-unit models. Each directory contains notes, a concise Python script (26–79 lines), and a Rust
implementation compiled to WebAssembly for the **[interactive pages](https://dcxst.github.io/snowflake-models/)**.
The sequence follows Chapter 5 of Kenneth Libbrecht's *Snow Crystals*
([Princeton, 2021](https://doi.org/10.1515/9780691223629); [preprint](https://arxiv.org/abs/1910.06389)).

<a href="https://dcxst.github.io/snowflake-models/"><img src="assets/nine.jpg" width="830" alt="Representative crystals from all nine models, numbered 1 to 9."></a>

*Representative crystals from models 1–9. Newer ice is lighter.*

## Growth physics

A snow crystal grows by deposition of water vapor from air through two coupled processes: vapor diffusion and
surface attachment.

**Diffusion.** Let $\sigma$ denote the supersaturation (fractional excess vapor density over equilibrium with
ice). Because vapor equilibrates ~10⁴ times faster than the crystal surface advances, $\sigma$ is quasi-static:

```math
\nabla^2 \sigma = 0
```

<img src="simple-automaton/img/snowflake_pngs_alpha=2.43_beta=0.35_gamma=0.001/snowflake_alph2.43_beta0.35_gamma0.001_n300.gif" width="400" alt="Six-armed dendrite growing inside a depleted vapor halo">

*Reiter's automaton showing vapor depletion (dark halo) around a growing dendrite.*

**Attachment.** The crystal surface advances at normal velocity

```math
v = \alpha \, v_\text{kin} \, \sigma_\text{surf}
```

where $v_\text{kin}$ is the kinetic velocity ($208\,\mu\text{m/s}$ at $-15\,^\circ\text{C}$) and $\alpha \in [0,1]$
is the attachment coefficient: $\alpha \approx 1$ on rough surfaces, and $\alpha < 0.01$ on smooth facets.

**Diffusion–attachment crossover.** For a sphere of radius $R$, the exact growth velocity is

```math
v = \frac{\alpha \, \alpha_\text{diff}}{\alpha + \alpha_\text{diff}} \, v_\text{kin} \, \sigma_\infty,
\qquad \alpha_\text{diff} = \frac{X_0}{R}
```

with diffusion length $X_0 \approx 0.145\,\mu\text{m}$ in standard air. The smaller of $\alpha$ and
$\alpha_\text{diff}$ controls growth:

- **$R \ll X_0/\alpha$ (attachment-limited):** slow facets dominate, yielding hexagonal prisms.
- **$R \gg X_0/\alpha$ (diffusion-limited):** protruding corners sample higher $\sigma$, grow faster, and
  amplify via the Mullins–Sekerka instability into arms and side branches.

For a sphere with $\alpha = 0.01$, crossover occurs at $R \approx 15\,\mu\text{m}$; flat facets self-stabilize
by slight concave tilting ([front-tracking](front-tracking/README.md#facet-stabilization)) and persist to
roughly $12 \times X_0/\alpha$.

## The Nakaya diagram and nucleation barriers

Ukichiro Nakaya grew the first laboratory snow crystal in 1936 and mapped crystal habit against temperature and
supersaturation. Cooling from $0\,^\circ\text{C}$ yields alternating habit transitions: plates, columns below
$-4\,^\circ\text{C}$, plates below $-10\,^\circ\text{C}$, and columns below $-22\,^\circ\text{C}$. Higher
supersaturation produces hollow columns, split plates, and dendrites without shifting these boundaries.

Plates form when basal faces grow slower than prism faces; columns form when prism faces are slower. Smooth
facets grow by two-dimensional nucleation of new molecular layers:

```math
\alpha \approx A \, e^{-\sigma_0 / \sigma_\text{surf}}
```

Measurements of $\sigma_0(T)$ on wide facets ([Libbrecht & Rickerby 2013](https://doi.org/10.1016/j.jcrysgro.2013.04.037))
cross only once near $-8\,^\circ\text{C}$, predicting columns at $-15\,^\circ\text{C}$ where thin plates grow.
Libbrecht proposes that on very narrow facets (such as a $\sim 50\,\text{nm}$ plate rim), surface premelting near
$-4\,^\circ\text{C}$ (basal) and $-14\,^\circ\text{C}$ (prism) lowers $\sigma_0$ sharply, creating an
edge-sharpening instability and three curve crossings matching the observed diagram.

<img src="assets/growth_barriers.png" width="820" alt="Nucleation barriers sigma_0 versus temperature on wide facets (one crossing) and narrow facets (three crossings matching laboratory habits).">

*Nucleation barriers from [Libbrecht (2023)](https://arxiv.org/abs/2306.13087) with laboratory habit boundaries
from [Libbrecht (2020)](https://arxiv.org/abs/2012.12916).*

Empirical support includes thin rims growing nearly 30× faster than thick blocks at comparable surface
supersaturation at $-15\,^\circ\text{C}$ ([2012](https://arxiv.org/abs/1209.4932)), a tenfold barrier drop on
hollow-column rims near $-5\,^\circ\text{C}$ ([2013](https://arxiv.org/abs/1302.1231)), plates at low
supersaturation at $-5\,^\circ\text{C}$ ([2019](https://arxiv.org/abs/1912.03230)), and triangular plates near
$-14\,^\circ\text{C}$ ([2021](https://arxiv.org/abs/2106.09809)). Libbrecht
([2023](https://arxiv.org/abs/2306.13087)) nonetheless notes that the physical assumptions remain "somewhat
speculative" while being "the only viable option currently available".

None of the 3D models below resolves facet width; the cylindrical and Kelly–Boyer models here apply narrow-facet
barriers uniformly.

## Models

| # | Directory | Primary reference | Formulation |
| --- | --- | --- | --- |
| 1 | [`simple-automaton`](simple-automaton) | [Reiter 2005](https://doi.org/10.1016/S0960-0779%2804%2900374-1) | 2D hexagonal CA with discrete vapor diffusion and three parameters ($\alpha, \beta, \gamma$). |
| 2 | [`packard-automaton`](packard-automaton) | Packard 1984; [Gravner & Griffeath 2006](https://doi.org/10.1080/10586458.2006.10128978) | Vaporless 2D hexagonal neighbor-counting CA with exact asymptotic density theorems. |
| 3 | [`dla`](dla) | [Witten & Sander 1981](https://doi.org/10.1103/PhysRevLett.47.1400); [Xiao et al. 1988](https://doi.org/10.1103/PhysRevA.38.2447) | Stochastic Laplace solver via random walkers; fractal dimension $D \approx 1.71$ in 2D. |
| 4 | [`spherical-automaton`](spherical-automaton) | *Snow Crystals* §5.2 | Exact and shell-discretized diffusion–attachment growth of an ice sphere in SI units. |
| 5 | [`cylindrical-automaton`](cylindrical-automaton) | *Snow Crystals* §5.3; [Libbrecht 2013](https://doi.org/10.1155/2013/174806) | Axisymmetric 3D $(r, z)$ grid with measured $\sigma_0(T)$ reproducing the Nakaya diagram. |
| 6 | [`gravner-griffeath`](gravner-griffeath) | Gravner & Griffeath [2008](https://doi.org/10.1016/j.physd.2007.09.008), [2009](https://doi.org/10.1103/PhysRevE.79.011601) | 3D stacked-hexagonal CA with 23 parameters reproducing ridges, hollow columns, and double plates. |
| 7 | [`kelly-boyer`](kelly-boyer) | [Kelly & Boyer 2014](https://doi.org/10.1021/cg401862u) | 3D hexagonal Laplace solver with measured attachment kinetics; only $T$ and $\sigma_\infty$ are inputs. |
| 8 | [`front-tracking`](front-tracking) | [Yokoyama & Kuroda 1990](https://doi.org/10.1103/PhysRevA.41.2038); [Barrett et al. 2012](https://doi.org/10.1103/PhysRevE.86.011604) | 2D boundary-integral evolution of a tracked contour comparing kinetic versus surface-energy faceting. |
| 9 | [`phase-field`](phase-field) | [Demange et al. 2017](https://doi.org/10.1038/s41524-017-0015-1) | 2D diffuse-interface PDEs comparing Wulff surface-energy anisotropy against kinetic anisotropy. |

## Open questions

- **First-principles $\alpha$:** nucleation barriers are measured empirically; no molecular calculation predicts
  them from ice surface structure.
- **Quantitative 3D validation:** no 3D model has been systematically tested against Libbrecht's
  [2023](https://arxiv.org/abs/2306.13087) dataset of 206 laboratory crystals with known $T$, $\sigma_\infty$,
  and growth time.
- **Sharp kinetic anisotropy:** $\alpha$ jumps by $10^2$ over 1–2° off a facet; grid automata suffer permanent
  staircase anisotropy ([cylindrical-automaton](cylindrical-automaton)), while published 3D front-tracking and
  phase-field models rely on unphysical surface-energy anisotropy.

## References

- K. G. Libbrecht, *Snow Crystals*, Ch. 3–5 ([preprint](https://arxiv.org/abs/1910.06389)).
- K. G. Libbrecht, "A Quantitative Physical Model of the Snow Crystal Morphology Diagram" ([2019](https://arxiv.org/abs/1910.09067)).
- K. G. Libbrecht, "Quantitative Modeling of Snow Crystal Growth" ([2023](https://arxiv.org/abs/2306.13087)).

## Running

Python scripts require only NumPy and Matplotlib (1–25 s each):

```sh
pip install numpy matplotlib
python simple-automaton/reiter.py
```

Rust implementations have no external dependencies (`cargo test --release`). To build and serve the website locally:

```sh
rustup target add wasm32-unknown-unknown
python site/build.py --serve
```
