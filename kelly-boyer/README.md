# Kelly and Boyer's model

**[Grow one in your browser](https://dcxst.github.io/snowflake-models/kelly-boyer/)** · [`kelly_boyer.py`](kelly_boyer.py),
79 lines · [`kelly_boyer.rs`](kelly_boyer.rs), the version behind the website

James Kelly and Everett Boyer kept the grid from [the snowfakes](../gravner-griffeath) and
replaced the invented rules with ones derived from the physics. One of their first results
amounts to a short proof that the stickiness of ice can't be a fixed number.

## Ten times the humidity, the same snowflake

Suppose $\alpha$ were fixed for each kind of surface. Then everything in the problem would
be proportional to $\sigma$, both the equation for the vapor and the rate at which the
surface takes it up. Make the air ten times more supersaturated and $\sigma$ goes up
tenfold everywhere. Every bit of the crystal grows ten times faster, so it passes through
exactly the same shapes. It is the same film, played faster.

Real snowflakes don't do this. At −15 °C, dry air gives plain plates and moist air gives
ferns. So $\alpha$ has to depend on $\sigma$, and you can tell that from the shapes alone,
before measuring anything.

<img src="img/humidity.png" width="800" alt="Four crystals seen from the side. In the top row, where alpha is fixed, the ones grown at 1% and 10% supersaturation are identical but took 27.8 and 2.8 seconds. In the bottom row, where alpha depends on the humidity, 1% gives a flat plate and 10% a tall bow tie.">

*A trial run of the [cylindrical version](../cylindrical-automaton), cut through the
middle. Each crystal is 15 µm wide, and lighter ice froze later. In the top row the same
462 cells froze in the same order, exactly ten times faster. The bottom row uses the
formula below.*

Kelly and Boyer tried it in 3D, at 0.1%, 1%, 10% and 100%. Their four crystals were
"indistinguishable". The code here agrees. At 2% and at 20% it froze the same 7,335 cells in the
same order, in 203 seconds and in 20.3.

## Why it depends

A water molecule that lands alone on a smooth facet has almost nothing to hold on to, and
soon leaves again. It stays only if a few others land close by and they form an island big
enough to last. That gets much likelier in moister air:

```math
\alpha = A e^{-\sigma_0 / \sigma_\text{surf}}
```

Here $\sigma_0$ is the barrier to starting a new layer, the thing
[Libbrecht's experiments](../README.md#the-puzzle-in-libbrechts-papers) measure.

**A trap:** in the [preprint](https://arxiv.org/abs/1308.4910), equations 12 to 14 have the
ratio upside down. As printed, $e^{-\sigma/\sigma_0}$ would make a facet *less* sticky in
moister air. Their straight-line version should likewise be
$\alpha = \min(\sigma \ln A / \sigma_0, 1)$. Figure 2 and equation 15 have it the right way
up, so it looks like a slip in the typing and not in the model.

## Two steps, over and over

**1. Let the vapor settle.** Replace $\sigma$ in every cell by a weighted average of its
eight neighbors, six beside it and two above and below, until nothing changes:

```math
\sigma \leftarrow \frac{\tfrac{2}{3}\sum_{\text{6 beside}} \sigma_i
+ \sum_{\text{2 above, below}} \sigma_j}{6 + K}
\qquad \text{with} \qquad K = \frac{2}{\sqrt{3}} \, \frac{\alpha \Delta x}{X_0}
```

$K$ is the crystal's share, and it is zero in cells that don't touch ice. A neighbor that is
ice counts as having the same $\sigma$ as the cell itself.

**2. Grow until one cell is full.** Work out when each cell at the surface would fill up at
speed $\alpha v_\text{kin} \sigma$. Jump ahead to the first one, freeze it, and go back to
step 1.

There is no time step to choose, because the crystal sets the clock. What you do have to
supply is $\alpha$ for each arrangement of frozen neighbors.

## A column puts on hats

Give the model Libbrecht's formulas for the barriers, and the only thing left to choose is the
weather. So hold a crystal at −30 °C until it is a stubby column, and then move it to −15 °C, as
if it had fallen further down the cloud:

<img src="img/capped.jpg" width="480" alt="A short six-sided column of ice between two large plates. Each plate has six pointed petals.">

*116 µm across, after about five minutes.*

Nobody told it to put on hats. The ends of the column reach into the freshest air, so that is
where the plates start. The [snowfakes](../gravner-griffeath) needed two sets of made-up numbers
to do this.

## How good is it?

In [2023](https://arxiv.org/abs/2306.13087) Libbrecht wrote that it "may be the closest
representation to date of actual snow-crystal formation." Its authors are harder on it.
Clean facets appear only in very dry air, where the growth times become "outlandish".
Faceted plates come out without ridges, though real ones often have them. And a cell judges
the surface by counting its frozen neighbors, so it can't tell the middle of a wide facet
from the rim of a thin plate.

That last difference is what Libbrecht's explanation of plates and columns
[depends on](../README.md#the-puzzle-in-libbrechts-papers). None of the 3D models in this
collection has it, and this is the natural one to add it to. For now the code uses the numbers
for narrow facets everywhere, which is a shortcut.

Two more things came up while building it. The stars at −15 °C have petals and no side
branches, even at 144 µm across in air of 30% supersaturation. And they depend on the size of the
cells. From the same seed but with cells a third as wide, a star in 4% air reached the same width in
half the time, with about half the ice. Its arms come to a point, and nothing in the model says how
sharp a point may get, so it is always as sharp as one cell. A solid column at −30 °C has no such
trouble. Its volume stays the same to within 2%.

## How the code does it

`python kelly_boyer.py` runs the proof in 8 seconds. It grows a crystal at 2% and at 20%, first
with a fixed $\alpha$ and then with a realistic one, and prints whether the two are the same.

- **It skips the algebra.** They used the straight line for $\alpha$ so they could solve for
  $\sigma$ exactly. Libbrecht points out there's no need. Update $\alpha$ along with
  $\sigma$ on every sweep, and any formula will do.
- **$K$ is different on the hexagonal faces.** The paper worked it out for ice advancing
  sideways. On top of the crystal the same argument gives $\alpha \Delta x / X_0$, without
  the $2/\sqrt{3}$.
- **The air goes on forever.** They put the fine grid (141×72×22 cells) inside a coarse one
  whose cells are ten times bigger. The Rust version uses a formula instead. Seen from the edge
  of the grid, a crystal looks like a ball squashed or stretched to its own width and height, and
  that problem has an exact solution. A dozen cells of air around the crystal then do as well as
  sixty, to within 2%.
- **Only 1/24 is computed**, as in the snowfakes.
