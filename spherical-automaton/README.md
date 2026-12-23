# Spherical automaton

**[Race two balls in your browser](https://dcxst.github.io/snowflake-models/spherical-automaton/)** · [`sphere.py`](sphere.py),
41 lines · [`sphere.rs`](sphere.rs), the version behind the website

Libbrecht compares a growing ball of ice to the hydrogen atom: too simple to be
interesting for itself, but solvable exactly, so everything more complicated gets
checked against it. It also has a surprise in it.

## Make the ice 100 times less sticky

The [exact solution](../README.md#how-a-snowflake-grows) for a ball of radius $R$ is

```math
v = \frac{\alpha \, \alpha_\text{diff}}{\alpha + \alpha_\text{diff}} \, v_\text{kin} \, \sigma_\infty
\qquad \text{where} \qquad \alpha_\text{diff} = \frac{X_0}{R}
```

Take air at −15 °C with 10% supersaturation, where $X_0 = 0.145$ µm and
$v_\text{kin} = 208$ µm/s. Now cut $\alpha$ from 1 to 0.01, so that only one molecule in
a hundred sticks. How much slower does the ball grow?

| Radius | Speed if α = 1 | Speed if α = 0.01 | Slowdown |
| --- | --- | --- | --- |
| 1 µm | 2.63 µm/s | 0.195 µm/s | 13.5 times |
| 10 µm | 0.297 µm/s | 0.123 µm/s | 2.4 times |
| 100 µm | 0.0301 µm/s | 0.0263 µm/s | 1.14 times |

On the biggest ball it hardly matters. A molecule that bounces off a big ball is likely to
hit it again, and again, before it wanders away. So even a surface that turns away 99
hits out of 100 ends up catching most of the molecules that reach it.

That is why $\alpha$ was so hard to measure. Watch a big crystal grow in ordinary air
and you learn about the air. To see the surface you need tiny crystals or hardly any air.
Libbrecht and Rickerby's [2013 experiment](https://doi.org/10.1016/j.jcrysgro.2013.04.037)
used both, with crystals 3 to 30 µm across at about 3% of normal air pressure. The
thinner air alone makes $X_0$ about 30 times longer.

## What that length really is

$X_0$ is defined as $(c_\text{sat}/c_\text{ice}) D / v_\text{kin}$, where
$c_\text{sat}/c_\text{ice}$ is the density of the vapor compared with ice. It looks like
something that fell out of the algebra. But $v_\text{kin}$ is that same ratio times
$\bar{v}/4$, the rate at which molecules of average speed $\bar{v}$ hit a wall, so the ice
cancels. And in the simplest kinetic theory $D = \lambda \bar{v}/3$, where $\lambda$ is
how far a molecule flies between collisions. Put together:

```math
X_0 = \frac{4D}{\bar{v}} = \frac{4}{3} \lambda
```

So $\alpha_\text{diff}$ is just the distance between collisions over the size of the
crystal, give or take a third. A facet with $\alpha = 0.01$ stays in charge until the ball
is about 15 µm in radius. Below that, expect a neat prism. Far above it, expect branches. (A
facet holds out longer than a ball would, thanks to a [trick of its
own](../front-tracking/README.md#a-flat-facet-isnt-flat).)

## Why snowflakes aren't balls

A ball has to drain more and more air as it grows, so it keeps slowing down. Once
diffusion is in charge, $R^2 = 2 X_0 v_\text{kin} \sigma_\infty t$. At −15 °C and 20%
supersaturation it takes 23 hours to reach a radius of 1 mm.

The arm of a real snowflake covers that distance in about 17 minutes, going by
Libbrecht's measured tip speeds ($5\sigma_\infty$ µm/s near −15 °C). The tip keeps a
radius of about 1 µm however long the arm gets, and so it never slows down. Branching is
how a crystal gets big while staying small.

## How the code does it

Divide the air around the ball into thin shells of thickness $\Delta r$. Once the vapor has
settled, the $\sigma$ of each shell is a weighted average of its two neighbors:

```math
\sigma_i = \tfrac{1}{2}\left[\left(1 + \tfrac{\Delta r}{r_i}\right)\sigma_{i+1}
+ \left(1 - \tfrac{\Delta r}{r_i}\right)\sigma_{i-1}\right]
```

The shell touching the ice instead gets
$\sigma_1 = \sigma_2 / (1 + \alpha \Delta r / X_0)$. Then freeze that shell, move the
clock on by $\Delta r / v$, and settle the vapor again. Letting the crystal set the
clock matters, because ice is about a million times denser than the vapor feeding it. With a
fixed time step short enough for the vapor, every shell would take many millions of steps.

- **It checks out.** At 10 µm in the conditions above, `python sphere.py` prints 0.294 and
  0.123 µm/s for the two balls. The exact answers are 0.297 and 0.123. Thinner shells close
  the gap.
- **Mind the wall.** Stop the grid at 60 µm, hold $\sigma_\infty$ there, and the
  $\alpha = 1$ ball grows 20% too fast. The cure is to set the outer shell to what an
  endless atmosphere would have at that distance,
  $\sigma_\text{out} = \sigma_\infty - \dot{V} / (4\pi r_\text{out} X_0 v_\text{kin})$,
  where $\dot{V}$ is how fast the ball's volume is growing.
- **Solve it in one pass.** Averaging over and over takes about 10,000 sweeps with 100 shells.
  The Rust version doesn't sweep at all. It says $\sigma$ is 1 at the ice, which fixes the next
  shell out, and then the next, all the way to the edge. Then it scales the lot to fit the air
  far away. That works because $\sigma$ enters every equation in proportion.

From *Snow Crystals* [§5.2](https://arxiv.org/abs/1910.06389).
