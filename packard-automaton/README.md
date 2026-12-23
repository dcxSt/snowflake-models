# 2. Packard's automaton

[Interactive version](https://dcxst.github.io/snowflake-models/packard-automaton/) ·
[`packard.py`](packard.py) (26 lines) · [`packard.rs`](packard.rs)

Norman Packard's 1984 cellular automaton omits vapor transport completely. On a hexagonal lattice, an empty cell
freezes if exactly one of its six neighbors is frozen; frozen cells remain ice permanently. This encodes
tip-favored growth locally: cells ahead of tips have one frozen neighbor, while cells along edges have two.

```python
from collections import Counter

near = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]
ice = {(0, 0)}
for step in range(1, 8):
    touching = Counter((q + a, r + b) for q, r in ice for a, b in near)
    ice |= {cell for cell, n in touching.items() if n == 1}
    print(step, len(ice))
```

The first four steps from a single seed:

```text
     step 1               step 2               step 3               step 4

    . . . . .            . . . . .            . . . . .            # . . . #
   . . . . . .          . . . . . .          . # # # # .          . # # # # .
  . . . . . . .        . . # . # . .        . # # . # # .        . # # . # # .
 . . . # # . . .      . . . # # . . .      . # . # # . # .      . # . # # . # .
. . . # # # . . .    . . # # # # # . .    . # # # # # # # .    # # # # # # # # #
 . . . # # . . .      . . . # # . . .      . # . # # . # .      . # . # # . # .
  . . . . . . .        . . # . # . .        . # # . # # .        . # # . # # .
   . . . . . .          . . . . . .          . # # # # .          . # # # # .
    . . . . .            . . . . .            . . . . .            # . . . #
```

## Power-of-two periodicity

At steps $n = 2^k - 1$ ($1, 3, 7, 15, 31, \dots$), the bounding outline closes into a complete hexagon with
frozen density $\approx 0.64$. On step $2^k$ only the six corner cells freeze, restarting the cycle. One third
through each cycle the outline approximates a Koch snowflake.

<img src="img/cycle.png" width="780" alt="Steps 63, 85, and 127 at fixed scale">

*Rule `{1}` at steps 63, 85, and 127 at fixed scale. Newer ice is lighter.*

## Asymptotic densities of the sixteen rules

Requiring freezing on 1 neighbor and forbidding it on 2 leaves $2^4 = 16$ rules over $\{3, 4, 5, 6\}$.
[Gravner and Griffeath (2006)](https://www.math.ucdavis.edu/~gravner/hl.pdf) proved that every rule converges to
a seed-independent asymptotic density:

| Freezing neighbors | Asymptotic density |
| --- | --- |
| 1 | $\approx 0.6353$ |
| 1, 3 | $5/6$ (exact) |
| 1, 3, 4 | $21/22 \approx 0.9545$ (exact) |
| 1, 4 | $\approx 0.9689$ |
| 1, 4, 5, 6 | $> 0.9999994$, strictly $< 1$ |

Density is non-monotonic: adding 3 to `{1, 4}` reduces density from $0.9689$ to $21/22$. Rule `{1, 4, 5, 6}`
appears solid from a single seed at any renderable scale, yet leaves holes past diameter $2^{30}$ cells.

## Limitations

As [Gravner and Griffeath (2008)](https://doi.org/10.1016/j.physd.2007.09.008) note, real snow crystals do not
branch below $\sim 1\,\mu\text{m}$, initiate branching at lagging facet centers rather than hexagon corners, and
do not periodically close back into solid hexagonal envelopes. Without a vapor field, non-local diffusive
screening is absent ([`simple-automaton`](../simple-automaton)).

## Running and verification

```sh
python packard.py
```

Runs in ~1 s and saves `packard.png` (edit `freezes_on` at the top to switch rules). `cargo test` checks:

- Frozen counts against [OEIS A151723](https://oeis.org/A151723) ($1, 7, 13, 31, 37, 55, 85, 127, \dots$;
  originally noted by Stanislaw Ulam in 1962).
- Complete hexagonal boundary at $n = 2^k - 1$ for all 16 rules.
- Empirical densities at step 511 against exact limits ($0.8330$ vs $5/6$ for `{1, 3}`; $0.9545$ vs $21/22$ for
  `{1, 3, 4}`).
