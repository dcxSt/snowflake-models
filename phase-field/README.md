# Phase field

**[Grow one in your browser](https://dcxst.github.io/snowflake-models/phase-field/)** · [`phase.py`](phase.py), 62 lines ·
[`phase.rs`](phase.rs), the version behind the website

The other models all have to know where the surface is. This one never asks. Every point in
space has a number φ, which is −1 in vapor and +1 in ice and slides smoothly from one to
the other over a few cells. The surface is wherever φ happens to cross zero. Nothing has to
be tracked, and when two arms touch, they simply merge.

In 2017 Gilles Demange and three colleagues
[grew fifteen snowflakes](https://doi.org/10.1038/s41524-017-0015-1) this way
([free preprint](https://arxiv.org/abs/1611.03394)), from ferns and sectored plates to
hollow prisms and capped columns, by changing four numbers. For a twelve-armed star they
let two six-armed ones grow into each other, with a twist of 30° between them.

## The trick with 1/35

A surface like this likes to be smooth and round, and for a long time people assumed it
couldn't make facets. The way in is surface tension. Let it vary a little with direction,
six times around the circle:

```math
\gamma(\theta) = 1 + \varepsilon \cos 6\theta
```

Whether a surface is willing to face a given way depends on its *stiffness*,
$\gamma + \gamma''$, and differentiating twice brings down a factor of 36:

```math
\gamma + \gamma'' = 1 - 35 \varepsilon \cos 6\theta
```

The 35 is 6² − 1. So a wobble of just 1/35, less than 3%, is enough to turn the stiffness
negative in some directions. A surface facing one of those can lower its energy by folding
up like a paper fan, so the crystal skips them altogether. A skipped direction is a corner.
At $\varepsilon = 0.2$, which they used for flat crystals, what is left between the corners
is almost flat.

<img src="img/shapes.png" width="800" alt="Four shapes in a row. At epsilon 0 it is a circle, at 0.02 a rounded hexagon with no corners, at 0.05 a hexagon with sharp corners and bulging sides, and at 0.2 a hexagon with nearly straight sides.">

*The shape with the least surface energy for the same amount of ice. Corners appear once
ε passes 1/35, about 0.029.*

## Right shapes, wrong reason

Real snowflakes have facets because molecules
[stick to them slowly](../README.md#how-a-snowflake-grows). Here that effect, in the
authors' own words, "is lost", and the facets are put back by way of surface tension.

It was lost to save time. Real ice is about a million times denser than the vapor feeding
it, so it grows extremely slowly, and waiting for it on a computer would take forever. In
this model the ice is only a few times denser than the vapor.

The price is that the numbers no longer describe ice. With $\varepsilon = 0.2$, surface
tension is 50% higher in some directions than in others, while
[Libbrecht argues](https://arxiv.org/abs/2306.04042) that on real ice it hardly varies.
Another number, Γ, decides by hand whether you get a plate or a column. And dry air, where
the simplest crystals grow, is out of reach.

## The other way around

So try it the way ice does. Leave surface tension the same in every direction, and let φ respond
20 times more slowly on the facets, which is what a small $\alpha$ looks like in a phase field.
That grows a hexagon as well, and later arms with flat ends, much like
[front tracking](../front-tracking).

The [snowfakes](../gravner-griffeath) get their facets from sticking too, and look just as
lifelike. So you can't tell from the pictures which of the two real ice does.

## How the code does it

`python phase.py` takes 23 seconds. This is a flat version of their model. In 3D they used
400×400×64 cells for plates and 128×128×256 for columns.

- **It starts from something exact.** At rest a flat surface has the profile
  $\phi = \tanh(x/\sqrt{2})$, with $x$ in units of the model's surface thickness. `cargo test`
  checks that it settles to that.
- **A little $\varepsilon$ goes a long way.** With $\varepsilon = 0$ you get four arms, because the
  square grid has a sense of direction of its own. 2% is enough to drown that out and give six
  rounded petals. At 0.2 they have corners.
- **Past 1/35 the surface tension needs a patch.** Where the stiffness is negative the equations
  blow up at small scales. So in the skipped directions $\gamma$ gives way to a curve whose
  stiffness is exactly zero, $\cos\theta$ times a constant.
- **Only a quarter is computed.** The rest is mirror images.
