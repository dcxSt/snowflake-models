# Packard's automaton

**[Watch it grow in your browser](https://dcxst.github.io/snowflake-models/packard-automaton/)** · [`packard.py`](packard.py),
26 lines · [`packard.rs`](packard.rs), the version behind the website

A vapor cell freezes if exactly one of its six neighbors is ice. That is the whole
model. It has no temperature, no humidity and no air.

```python
from collections import Counter

near = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]
ice = {(0, 0)}
for step in range(1, 8):
    touching = Counter((q + a, r + b) for q, r in ice for a, b in near)
    ice |= {cell for cell, n in touching.items() if n == 1}
    print(step, len(ice))
```

It prints 7, 13, 31, 37, 55, 85, 127. The first four steps can be checked by eye:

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

Norman Packard's reasoning was that growth favors tips. A cell with one frozen neighbor
is just off a tip, so it freezes. A cell with two lies along an edge, so it doesn't.
Ice never melts here, so that cell stays empty for good.

## It keeps starting over

After 1, 3, 7, 15, 31… steps, one less than each power of two, the outline is a complete
hexagon. On the next step only six corner cells grow, and the crystal starts again from
those. A third of the way to the next hexagon, the outline is closing in on a version of
the Koch snowflake.

<img src="img/cycle.png" width="800" alt="Three stages of the crystal at the same scale. At step 63 it is a hexagon, at step 85 a hexagon with a Koch-like bud on each corner, and at step 127 a hexagon twice as wide.">

*The rule above at three moments, all at the same scale. Lighter cells froze later.*

## The proof that beat the computer

This rule has 15 siblings. Always freeze on one neighbor, never on two, and choose what
happens with three, four, five or six. Stephen Wolfram showed one of them in *Scientific
American* in 1984 and wrote that "the only practical way to generate the pattern is by
computer simulation."

In 2006 Janko Gravner and David Griffeath
[proved where all 16 end up](https://www.math.ucdavis.edu/~gravner/hl.pdf). Each one
fills a fixed share of the plane, whatever shape you start from:

| Freezes on | Share of cells frozen in the end |
| --- | --- |
| 1 | about 0.6353 |
| 1 or 3 | exactly 5/6 |
| 1, 3 or 4 | exactly 21/22, or 0.9545 |
| 1 or 4 | about 0.9689 |
| 1, 4, 5 or 6 | more than 0.9999994, but less than 1 |

Two of these are strange. Going from "1 or 4" to "1, 3 or 4" gives a cell one more way
to freeze, and the crystal ends up *emptier*.

The last row is a warning. Start that rule from one cell and it seems to fill the plane
solid, for as long as you care to watch. The proof says it leaves holes. The first one
can't appear until the crystal is more than 2³⁰ cells across, which is about a billion.

## Is it a snowflake?

It has the look, and Wolfram later argued that real snowflakes also alternate between
branched and faceted shapes. Gravner and Griffeath
[disagree](https://doi.org/10.1016/j.physd.2007.09.008), for three reasons. A real
crystal doesn't branch at all until it is about a micron across. Its first instability
starts in the middle of a facet, not at the corners. And its main arms outrun their side
branches, so there is little sign of the outline closing up again and again.

What's missing is the air. A real corner wins because it reaches fresher vapor, and
that is what [`simple-automaton`](../simple-automaton) adds. It is a simpler version of
another model in the same paper by Packard, one where cells hold a varying amount of
water.

## Running it

`python packard.py` takes a second and saves `packard.png`. Change `freezes_on` at the top to
try any of the other rules.

So much is known exactly about this model that it is easy to check, and `cargo test` does:

- **Counts.** 1, 7, 13, 31, 37, 55, 85, 127, 133, 151, 181, 235…, which is
  [OEIS A151723](https://oeis.org/A151723). That page cites a 1962 paper by Stanislaw
  Ulam, two decades before Packard, and still wishes for a recurrence.
- **Outline.** The outer ring is completely frozen after 2ⁿ − 1 steps, whichever of the
  16 rules you pick.
- **Density.** After 511 steps "1 or 3" covers 0.8330 of its hexagon and "1, 3 or 4" covers
  0.9545, against 5/6 and 21/22 in the end.

The Rust version is fast because of one observation: nothing can change for a cell unless one
of its neighbors has just frozen. So each step only looks around the cells that froze in the
last one.
