# Diffusion-limited aggregation (DLA)

**[Watch it grow in your browser](https://dcxst.github.io/snowflake-models/dla/)** · [`dla.py`](dla.py), 32 lines ·
[`dla.rs`](dla.rs), the version behind the website

Let a particle wander at random until it bumps into the crystal, and freeze it where it
hits. Then release another. After a hundred thousand particles you have something that
looks like frost, or coral, or lightning.

<img src="img/cluster.png" width="480" alt="A sprawling cluster of thin, crooked branches. Each one splits into smaller ones, and they reach out unevenly from the center.">

*A trial run with 100,000 particles. The lighter ones arrived later.*

[Thomas Witten and Leonard Sander](https://doi.org/10.1103/PhysRevLett.47.1400) invented
this in 1981 to explain wispy smoke. The idea was "motivated by physics, though not the
right physics, as it turned out", Sander
[wrote later](https://doi.org/10.1080/001075100409698), because smoke forms when whole
clumps collide. But metal deposits, bacterial colonies and air pushed into oil all
turned out to grow this way. Sander also remembered a colleague asking about the racket from
the pen plotter. They were studying the shape of crystals, Sander explained. By
simulating them molecule by molecule? "I will never forget the are-you-crazy look on his
face when I said yes."

## Why a random walk can grow a crystal

A random walker *is* diffusion, one molecule at a time. The chance $p$ of finding it at
any given spot settles down to

```math
\nabla^2 p = 0 \qquad \text{with} \qquad p = 0 \text{ on the crystal,}
```

which is the [equation for the vapor](../README.md#how-a-snowflake-grows) when every
molecule that lands sticks ($\alpha = 1$). So DLA solves the diffusion problem by
rolling dice.

It is also the equation for the voltage around a charged conductor, and so DLA has a
lightning-rod effect. Most walkers hit the tips, and hardly any find their way down the
fjords between the branches. Of the last 10,000 in the picture above, only one got more
than three quarters of the way to the center. A tip that gets ahead stays ahead.

## It gets thinner as it grows

The number of particles in a cluster of radius $R$ grows like $R^{1.71}$ in two
dimensions and $R^{2.49}$ in three. A flat cluster ten times wider therefore has about
51 times as many particles, not 100. Every time it gets ten times wider, its average
density halves.

Nobody has derived that 1.71. One of Sander's friends heard about DLA and went home to
solve it exactly that weekend. "He could not do it," Sander wrote in 2000, "and no one
has succeeded since then."

## Why it isn't a snowflake

DLA grows bushes. It lacks two things that ice has.

**A sense of direction.** Nothing tells a tip which way to go, so chance keeps splitting
it. In theory even an arbitrarily small preference for certain directions is enough to
hold a tip steady. A grid has such a preference, but on a square one the noise hides it:
clusters under 100,000 particles look as if the grid weren't there, and only near a
million do they stretch out along its axes.

**Slow facets.** Everything sticks at first touch, so nothing ever grows flat. Xiao,
Alexander and Rosenberger [set out to change that in
1988](https://doi.org/10.1103/PhysRevA.38.2447), by making particles likelier to stay
where they have more neighbors to hold on to. By
[1990](https://doi.org/10.1016/0022-0248%2890%2990231-9) the particles could also creep
along the surface, and the model gave every shape from fully faceted to branched. A
crystal could keep its flat faces only up to a critical size, proportional to how far a
molecule flies between collisions. The exact solution for a ball of ice says
[the same thing](../spherical-automaton/README.md#what-that-length-really-is).

## Running it

`python dla.py` grows 5,000 particles in 7 seconds and saves `dla.png`. Particles stop wherever
they touch the crystal. In the browser they land on a hexagonal grid instead, which makes two
more experiments possible.

- **It takes big steps.** A walker whose nearest ice is a distance $d$ away jumps straight
  to a random point on the circle of radius $d$ around it. By symmetry, that is where it
  would first have reached that circle anyway.
- **Slow it down.** Let a walker stick with probability $s$, and otherwise bounce off. Here $s$
  plays the part of $\alpha$. At $s = 0.02$ you get a compact lump. At a radius of 40 cells it
  fills 53% of its circle, where sticking every time fills 18%. It should start to branch at a
  size of roughly $1/s$ cells.
- **Quiet the noise.** Freeze a cell only once 60 walkers have hit it. With chance averaged
  away, the grid's faint sense of direction is enough, and out come six main arms.
- **Measure the slope.** One small cluster is not much to go on. Of 100 grown to a radius of 190
  cells, 90 gave a slope between 1.66 and 1.96. Four of 100,000 particles gave 1.71 to 1.77.
