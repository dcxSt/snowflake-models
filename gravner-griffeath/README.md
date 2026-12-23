# Gravner and Griffeath's snowfakes

**[Grow one in your browser](https://dcxst.github.io/snowflake-models/gravner-griffeath/)** · [`snowfake.py`](snowfake.py),
70 lines · [`snowfake.rs`](snowfake.rs), the version behind the website

Janko Gravner and David Griffeath, the mathematicians who settled
[Packard's automaton](../packard-automaton), call these crystals *snowfakes*. They have
ridges, hollow columns and double plates like the real thing, some of it never seen in a
simulation before. Libbrecht calls the work a significant breakthrough.

## A crystal in four steps

Space is a stack of hexagonal grids, with cells about 1 µm across. A cell touching the ice
can hold two kinds of water: vapor, and a half-frozen film. At every tick:

1. **Diffuse.** Vapor evens out with the neighbors, first within a layer and then between
   layers.
2. **Freeze.** In cells touching the ice, most of the vapor joins the film.
3. **Attach.** A cell whose film has reached a threshold β turns to ice, for good.
4. **Melt.** A small share μ of the film goes back to vapor.

β does the job of $\alpha$. In their standard crystal, a cell sitting on a hexagonal face
needs 2.5 units of water to freeze, one against a side needs 2, and one tucked into a
corner needs only 1. So corners fill in quickly and the faces stay flat.

## Melting makes a better snowflake

Why should a growing crystal have to melt? Because if it doesn't, side branches choke it.
With μ = 0, they write, "it seems impossible to avoid an excessive density of branches."

It works like a flat tax. Melting lets a little vapor leak off the surface, which cuts the
supply by the same amount everywhere. The tips reach into moist air and hardly notice. The
gaps between the branches had very little to begin with, and there the growth stops. A
light tax prunes the crystal, and a heavy one wears away everything interesting.

## Small changes, different snowflakes

In one series they changed nothing but the density of the vapor:

| Vapor density | What grew |
| --- | --- |
| 0.105 | a fern, packed with side branches |
| 0.1 | the classic winter star |
| 0.095 | the same with fewer side branches |
| 0.09 | a bare star |
| 0.082 | a star whose tips split into double plates |

From fern to double plates is a drop of only 22%.

<img src="img/densities.jpg" width="830" alt="Four six-armed snowfakes in a row, for vapor densities of 0.105, 0.1, 0.09 and 0.082. The first two have long side branches, the third has short ones, and the last has broad, smooth arms.">

*Four of the five, grown with the Rust version to a radius of 105 cells.*

The seed matters just as much. Start the standard crystal from a hexagon one cell thick and
you get a branched plate with ridges on the outside. Make the seed three cells thick, and
you get two plates face to face, with the ridges hidden between them. With settings that
favor flat crystals, they write, "there are two stable attractors", and these are the two.

## Where it parts ways with ice

- **It has 23 dials.** There are seven each for freezing, attaching and melting, plus the
  vapor density and a drift, and you can't look up any of them for real ice. The authors
  call choosing them "an arduous and imprecise task". So a lifelike crystal shows what
  these rules can do, but not that ice follows them.
- **The vapor can't keep up.** It is about ten times thinner than the ice, where real vapor
  is about a million times thinner. The standard crystal grows to a radius of 350 cells in
  70,000 ticks, and in that time vapor spreads only about 300 cells. Around a real
  snowflake the vapor has plenty of time to settle.

Both complaints lead to [the next model](../kelly-boyer).

## How the code does it

`python snowfake.py` grows a small star in 15 seconds. The recipes from the paper are on the
[website](https://dcxst.github.io/snowflake-models/gravner-griffeath/), where you can turn the crystals around and cut them open.

- **Weigh the water.** Every step moves water around without making or losing any, so
  vapor, film and ice must always add up to the same total. It is hard to ask for a better
  test, and `cargo test` runs it.
- **Vapor spreads evenly.** Within a layer, a cell and its six neighbors count 1/7 each.
  Between layers, the cell itself counts 4/7 and the ones above and below 3/14 each. With no
  ice around, the mean square distance grows by 3/7 per tick along every axis.
- **Only 1/24 is computed.** The arms are all alike, each arm is its own mirror image, and so
  are top and bottom.
- **Let it fall.** A slow drift of vapor past the crystal gives it a pattern on one side and
  leaves the other nearly blank. It also breaks the symmetry between top and bottom, so there
  the saving is only a factor of 12.
- **Change the weather.** Grow a hollow column, then switch to numbers that favor plates. A
  plate grows on each end, which makes a capped column. They use the Japanese name *tsuzumi*,
  after a drum shaped like an hourglass.

From their [2009 paper](https://doi.org/10.1103/PhysRevE.79.011601)
([free preprint](https://arxiv.org/abs/0711.4020)). Their
[2008 model](https://doi.org/10.1016/j.physd.2007.09.008) takes the same four steps in 2D,
and would make a good warm-up.
