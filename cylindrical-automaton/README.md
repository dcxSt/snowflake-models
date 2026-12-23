# Cylindrical automaton

**[Grow a coin or a pencil in your browser](https://dcxst.github.io/snowflake-models/cylindrical-automaton/)** ·
[`cylinder.py`](cylinder.py), 71 lines · [`cylinder.rs`](cylinder.rs), the version behind the
website

Swap every hexagon for a circle. A plate becomes a coin, a column becomes a pencil stub,
and two numbers are enough to say where you are: the distance $r$ from the axis and the
height $z$. The arms and side branches are gone. What survives is the contest between the
flat faces and the sides, in real 3D, for the price of a 2D grid.

That contest is [the puzzle](../README.md#the-puzzle-in-libbrechts-papers) at the center
of Libbrecht's work, so this plain-looking model is the one that was held up against real
crystals.

## Three crystals, one temperature

For a [2015 paper](https://arxiv.org/abs/1512.03389), Libbrecht and five colleagues grew
crystals at −15 °C on the tips of ice needles, each 3 mm long and about 0.2 µm across at
the point. From one crystal to the next they changed only the humidity. Then they ran this
model until it matched each crystal's shape and how fast its rim grew:

| Supersaturation of the air | What grew on the tip | Supersaturation at its rim | Barrier σ₀ that fits |
| --- | --- | --- | --- |
| 4.6% | a block | 0.47 ± 0.07% | 1.5% |
| 7.0% | a thick plate | not given | 0.6% |
| 11.3% | a thin plate | 0.50 ± 0.05% | 0.15% |

The barrier says how hard it is to start a new layer of ice, through
$\alpha = e^{-\sigma_0/\sigma_\text{surf}}$.

Compare the rims. By the time the vapor had made its way in, the air touching the block and
the air touching the thin plate were equally moist. The temperature was the same, and so
was the kind of facet. Yet $\alpha$ had to be about 0.04 on the block's rim and close to 1
on the plate's.

One difference is left: the plate's rim is very narrow. So they let the barrier sink on
narrow facets, with a single new number to say how narrow is narrow, and that one rule gave
all three crystals. As far as they know, no model of growing ice had matched measurements
over a range of humidity before.

## The whole diagram

Now give the model Libbrecht's [2023 formulas](https://arxiv.org/abs/2306.13087) for the barriers
on narrow facets, and let it loose on every kind of weather:

<img src="img/nakaya.png" width="830" alt="A chart of 84 small crystals by temperature and supersaturation. From warm to cold they are plates, columns, plates and columns. Moister air makes them hollow or splits them. A strip at the bottom shows plates, columns, plates and columns in the lab, at nearly the same temperatures.">

*Each crystal is seen from the side and is 24 µm across. Blue ones are wider than they are tall,
green ones are taller, and lighter ice froze later. The dashed line is how moist it gets inside a
cloud.*

Plates, columns, plates, columns, in the right order and at nearly the right temperatures. The
formulas for wide facets give plates down to about −8 °C and columns below that. The
[front page of the website](https://dcxst.github.io/snowflake-models/#puzzle) grows both charts
while you watch.

It isn't a proof. The dips in the barriers were first put where they would reproduce the diagram,
and only measured afterwards. And this model uses the narrow-facet numbers on every facet, however
wide, which is a shortcut.

## A nuisance put to work

How did they know how moist the air really was? The needle told them. A big crystal in
ordinary air
[says a lot about the air and hardly anything about the ice](../spherical-automaton/README.md#make-the-ice-100-times-less-sticky).
That is usually a nuisance, but it makes the needle's bare sides, well away from the tip, a
good humidity gauge. Libbrecht calls them a *witness surface*.

Good needles took some luck. Put 2,000 volts on a frosty wire in very damp air at −6 °C, and
they shoot out at 100 to 150 µm a second. In 1997 one batch came out perfectly lined up
with the crystal axis, and for months nobody in the lab could repeat it. Suspecting fumes
from the chamber's silicone caulk, they baked it for several weeks to drive them off. After
that there were no good needles at all. The fumes had been the missing ingredient. Vinegar
works nearly as well, and nobody knows why.

## On this grid, π is 3.31

A slope on a square grid is a staircase. A cell in the corner of a step touches ice on two
sides, but it should count as √2 sides, the length of its diagonal. Then flat sides and 45°
slopes both grow at the right speed. In between, a rough surface grows up to 8% too fast,
and smaller cells don't help, because the staircase has the same shape at every size.

It is the joke proof that π = 4. Trace a circle one unit across with a staircase, and its
length comes to 4 however fine the steps are. Let the steps cut corners and you get 3.31,
which is closer, but it will never reach 3.14.

How much this matters for snowflakes isn't known yet. It may not be much, since facets are
what control the growth, and those are directions the grid gets right.

## How the code does it

`python cylinder.py` grows a crystal at −5 °C and one at −15 °C in 7 seconds. The vapor settles
by averaging each cell with its four neighbors, where the one further from the axis counts for
slightly more:

```math
\sigma \leftarrow \tfrac{1}{4}\left[\left(1 + \tfrac{\Delta r}{2r}\right)\sigma_\text{outer}
+ \left(1 - \tfrac{\Delta r}{2r}\right)\sigma_\text{inner}
+ \sigma_\text{above} + \sigma_\text{below}\right]
```

Cells touching a facet work the same way as in the
[ball of ice](../spherical-automaton/README.md#how-the-code-does-it). One cell freezes at a time,
and the vapor settles again after each.

- **It agrees with the ball.** Stack these cells into a ball 20 cells in radius, and it takes in
  2.2% more vapor than the exact solution allows. That is the price of a surface made of steps.
- **The air goes on forever.** Seen from the edge of the grid, the crystal is a point that takes
  in vapor. So the Rust version sets the edge to $\sigma_\infty$ less a bit that falls off as
  1/distance. The Python version simply stops at 24 µm.
- **Thin edges evaporate more easily.** This is the Gibbs–Thomson effect,
  $v = \alpha v_\text{kin} (\sigma - d \kappa)$, where $\kappa$ is the curvature of the edge
  and $d$ is about 1 nm. It matters. At −15 °C and 4% it slows the rim to half the speed.
- **Smaller cells give the same plate.** At −15 °C and 4%, with cells of 0.5, 0.25 and 0.125 µm,
  it took 30.0, 29.6 and 30.5 seconds to get 24 µm wide. The hollow column at −5 °C and 2% is
  fussier, and came out a third heavier with the smallest cells.
- **Try halving the air pressure.** In `cylinder.py` that means doubling `X0`. Double `dx` and
  `size` too, and you get the same crystal,
  ["double the size in double the time"](https://arxiv.org/abs/0807.2616). It stops being true
  once a rule brings in a length of its own, like the 1 nm above.
