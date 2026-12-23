# Front tracking

**[Grow one in your browser](https://dcxst.github.io/snowflake-models/front-tracking/)** · [`front.py`](front.py), 66 lines ·
[`front.rs`](front.rs), the version behind the website

No cells this time. The surface of the crystal is a curve, or in 3D a mesh of triangles,
and each point on it moves forward at the speed the physics asks for,
$v = \alpha v_\text{kin} \sigma_\text{surf}$. It is the most literal way to turn the
equations into a program. It is also where a disagreement about snowflakes comes into the
open: what makes a facet?

## Two papers, opposite answers

**Sticking.** In 1990 Etsuro Yokoyama and Toshio Kuroda
[grew a flat crystal](https://doi.org/10.1103/PhysRevA.41.2038) from a round seed. The six
facet directions were special in only one way: $\alpha$ dropped sharply there. The circle
turned into a hexagon, and then the hexagon grew six branches.

**Surface energy.** In 2012 John Barrett, Harald Garcke and Robert Nürnberg
[went to 3D](https://doi.org/10.1103/PhysRevE.86.011604)
([free preprint](https://arxiv.org/abs/1202.1272)) and grew plates, hollow columns, needles
and capped columns. Their facets came from making a flat facet cost less energy than any
surface tilted away from it. At Libbrecht's suggestion they also let only the sticking vary,
and got six branches but no facets. Sticking alone, they concluded, isn't enough.

## A test that couldn't tell

Libbrecht thinks that conclusion is
["likely not correct"](https://arxiv.org/abs/1910.06389). The argument is that ice has nearly
the same surface energy in every direction, at least above −15 °C, so a crystal left alone to
find its cheapest shape would end up almost round. Nobody has managed to watch that happen. By
Libbrecht's estimate, a crystal 0.1 mm wide would need about eight days.

There is also a catch in the test itself. $\alpha$ is a probability, so it can't be more
than 1, and on a facet it is often below 0.01. In the test it ran from 1 on the facets to
1000 in between. With sticking that good everywhere, the crystal is
[held back only by the air](../spherical-automaton/README.md#make-the-ice-100-times-less-sticky),
and nothing makes the facets lag. The 1990 crystal had slow facets and this one didn't, so
the two results don't really clash.

Running the test again here, in 2D, bears that out. With $\alpha$ from 1 to 100, the sides bulge
out at first and later cave in. They are straight only in passing. Let $\alpha$ go from 0.01 to 1
instead, and they stay straight to within half a percent until the crystal is about 140 µm in
radius.

## A flat facet isn't flat

The corners of a hexagon reach into moister air than the middle of each side does. So how
can a whole facet move forward in step?

By sagging. As the middle falls behind, the surface there tilts a little. A tilted surface
is a staircase of molecular steps, and steps are where molecules stick. So $\alpha$ rises in
the middle just enough to make up for the drier air. The facet looks flat, but it is very
slightly dished.

<img src="img/facet.png" width="800" alt="Sketch of a facet from the side. Its surface goes down in steps from both corners to the middle, and the steps get closer together on the way. Equal arrows show the corners and the middle moving outward at the same speed.">

*Not to scale. On a real crystal the steps are one molecule high, and the dish is too
shallow to see even through a microscope.*

It doesn't take much. A tilt of 1.7° puts a step every 10 nm. Molecules are thought to
wander at least that far over the surface before they leave, so most of them find a step and
$\alpha$ comes close to 1. It can't go any higher. So on a facet that keeps getting wider,
there comes a point where no amount of sagging makes up the difference, and the middle is
left behind for good. A hexagon starts to branch, and a column starts to go hollow.

In numbers, from the model here: take a hexagon 40 µm across in 5% air, with $\alpha = 0.01$ on
its facets. From a corner to the middle of a side the vapor drops from 0.80% to 0.71%, and
$\alpha$ rises from 0.0101 to 0.0113. So every part of the side grows equally fast, to within half
a percent. All that takes is a sag of less than 3 nm, which is seven or eight layers of
molecules.

It works until the crystal is roughly 1.7 µm divided by $\alpha$ in radius. By then the middle is
2% behind. That makes 17 µm for $\alpha = 0.1$ and 170 µm for $\alpha = 0.01$, which is about
twelve times $X_0/\alpha$, the size at which a [ball](../spherical-automaton) of the same ice
starts to be held back by the air.

This is what makes the method hard. The mesh has to get $\alpha$ right where it changes a
hundredfold within a degree or two.

## How the code does it

`python front.py` grows a round seed into a hexagon and then a star in 3 seconds. It is 2D, so
strictly speaking the crystal is an endless bar.

- **There is no grid.** As in the 1990 paper, a Green's function turns the equation for the vapor
  into one for the surface alone. Each stretch of surface feels every other, and nothing out in
  the air needs to be computed.
- **At a corner the slowest direction wins.** Between two links of the chain, the surface faces
  every way in between. Where it bulges, the slowest of those sets the speed, and in a dent the
  fastest. This is what lets facets take over.
- **A circle checks out.** With the same $\alpha$ all the way around, $\sigma$ comes out within
  0.2% of the exact solution. That is the one for the ball, but with
  $\alpha_\text{diff} = X_0 / (R \ln(R_\text{wall}/R))$.
- **The wall never stops mattering.** The air ends 1 mm away. Move that out to 36 mm, and a bar 5 µm
  in radius still slows by 40%. A random walker in a plane is sure to come back sooner or later,
  while one in space may not, so an endless bar ends up draining all of the air.
- **Ripples need watching.** Thin tips evaporate more easily, which wears down small ripples. But
  if the vapor is updated too rarely, that overshoots and makes them bigger. So the time between
  updates has to shrink with the distance between points.
