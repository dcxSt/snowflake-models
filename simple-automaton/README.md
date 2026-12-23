# Simple automaton

### Inspiration
John Conway, prof. Lin, nature and Cordelia, who loved nature more than anyone.

<img src="img/snowflake_pngs_alpha=2.43_beta=0.35_gamma=0.001/snowflake_alph2.43_beta0.35_gamma0.001_n300.gif" width="410" alt="A six-armed flake with short side branches growing from one frozen cell"> <img src="img/snowflake_pngs_alpha=2.43_beta=0.45_gamma=0.003/snowflake_alpha=2.43_beta=0.45_gamma=0.003.gif" width="410" alt="A broader, more solid six-armed flake growing from one frozen cell">

*Left: α = 2.43, β = 0.35, γ = 0.001. Right: the same α with β = 0.45, γ = 0.003.*

The arms, the side branches and the black halo of dried-out air all come from one short
rule with three numbers in it. Clifford Reiter published it in 2005 as
[*A local cellular model for snow crystal growth*](https://patarnott.com/pdf/SnowCrystalGrowth.pdf).

## Grow one

**[In your browser](https://dcxst.github.io/snowflake-models/simple-automaton/)**, where you can breathe on it, or here:

```sh
pip install numpy matplotlib
python snowflake_gen.py
```

Change `alpha`, `beta`, `gamma` and the frame size `n` at the bottom of the script to
grow a different flake. It saves a picture every 50 steps, and takes a few minutes.

[`reiter.py`](reiter.py) is the same rule in 32 lines and 2 seconds, because it lets NumPy run the
loops. The two agree to within 0.0002 in every cell of the flake. [`reiter.rs`](reiter.rs) is the
version behind the website.

## The rule

Every cell of a hexagonal grid holds some water, and a cell with 1 or more is ice. Start
with a single frozen cell in air where every other cell holds β. Then, at every step:

1. **Collect.** Cells that are ice or touch ice hold on to everything they have and gain a
   little extra, γ. Reiter calls these *receptive*.
2. **Spread.** Water in all the other cells is vapor, and evens out with the six
   neighbors:

```math
u \leftarrow u + \frac{\alpha}{12} \left( \sum_{\text{6 neighbors}} u_\text{nb} - 6u \right)
```

Vapor that spreads into a receptive cell is trapped there. When that cell reaches 1, it
freezes, and the cells around it become receptive in turn.

You can do the first step by hand. With the default numbers (α = 2.44, β = 0.35,
γ = 0.001), a cell beside the seed starts at 0.35, gains 0.001, and receives
2.44/12 × 0.35 = 0.071 from each of the three neighbors that hold vapor. That makes 0.564.
It then climbs through 0.71, 0.84 and 0.96 to 1.07, so the first ring freezes on step 5.

## Why it grows arms

Count neighbors around a solid hexagon of ice. A receptive cell along a flat side touches
two cells of free vapor. One just off a corner touches three. So the corners collect 50%
more, starting with the very first step. They freeze sooner, stick out into fresher air,
and collect more still. This is the same
[runaway](../README.md#how-a-snowflake-grows) that gives real snowflakes their arms.

## A map of the flakes

<img src="img/parameter_map.png" width="830" alt="A grid of 35 simulated flakes. With no vapor in the air they are all solid hexagons. Toward more vapor they turn into stars, then ferns, then sectored plates, then lacy discs. Adding more water at the surface fills in the gaps between the arms.">

*All with α = 2.44, on a 601×601 grid, stopped when an arm is 160 cells long, and drawn on
true hexagons. Lighter ice froze later. The default flake is in the 0.35 column and the
0.001 row.*

- **β is what the arms compete for.** With no vapor in the air (left column) there is
  nothing to win by sticking out, so every flake is a perfect hexagon that adds one ring
  every 1/γ steps.
- **γ fills in the gaps.** It stands for water arriving from above and below the plane, and
  corners and hollows get the same amount. In the 0.35 column, the flake covers 13% of its
  hexagon with no γ and 66% at the top.
- **α is how fast vapor spreads**, and it has a hard limit at 8/3 ≈ 2.67. Beyond that the
  averaging overshoots, so a ripple in the vapor comes back stronger at every step, until
  ice starts to freeze out of thin air. An old run at α = 2.73 caught it in the act, with
  checkered vapor at the edges and pieces of ice that never touched the crystal:

<img src="random_pictures/snowflake_alpha=2.73_beta=0.35_gamma=0.001_iter=999_n=85.png" width="380" alt="A run at alpha 2.73. The vapor near the left and right edges has broken into a checkerboard, and separate pieces of ice surround the central star.">

## The arms keep perfect time

With the default numbers, once an arm is a dozen cells long, every new cell at its tip
takes 13 steps to freeze. That isn't an average. It is 13 every single time, and it stays
13 for any β from about 0.344 to 0.354.

The reason is that a cell never hands on its leftovers. Whatever it collects past 1 stays
put, so each new cell starts from the same position as the last one did, and any fraction
of a step is rounded up. An arm can grow at 1/13 of a cell per step, or at 1/12, but at
nothing in between.

From β ≈ 0.72 upward it takes 1 step per cell, which is as fast as anything can move on
this grid. More vapor can't speed the arm up any further, so the grid itself starts to
shape the flake, and it begins to look like [Packard's automaton](../packard-automaton),
as the 0.9 column shows. Gravner and Griffeath call this the *Packard regime*.

Real arms have no such limit. Their speed goes up
[in proportion to the supersaturation](https://arxiv.org/abs/1910.06389).

## Where it parts ways with ice

- **Every surface is equally sticky.** A cell on a smooth facet collects just as well as one
  on a rough corner. On real ice, facets can be 100 times slower, and that is what
  [the whole puzzle](../README.md#the-puzzle-in-libbrechts-papers) turns on.
- **The air is far too thick.** Here vapor (0.35) is only about three times thinner than
  ice (1). In real air it is about a million times thinner.
- **It is flat.** Libbrecht points out that a model like this really describes an infinitely
  long bar with a snowflake-shaped cross section.

Even so, Gravner and Griffeath, who built the
[next model up](../gravner-griffeath), wrote that it does "a remarkably good job of
emulating stellar dendrites."

## Quirks of this code

- Flakes come out about 15% too tall, because a hexagonal grid is drawn on square pixels.
- The edges wrap around, so vapor that leaves on the left comes back on the right. Reiter
  holds the edges at β instead. It makes no difference until the halo gets there.
- Running it twice with the same numbers stops with `FileExistsError`. Move or delete the
  old output folder first.
- It is slow only because of the Python loops. The same loops compiled with Numba take
  under a second for 1000 steps, and give the same flake down to the last bit.

## Things to try

- Set β to 0 and γ to 0.01, and predict when the tenth ring freezes before you run it.
- Look for the β where 13 steps per cell becomes 12.
- Raise or lower all the vapor halfway through, the way a real flake falls from one kind of
  air into another.
- Imitate a slow facet by letting cells with exactly two frozen neighbors collect only a
  quarter as much. You might expect a hexagon. With the default numbers you get six bare,
  smooth-sided spikes. Why don't the slow sides win?

<details>
<summary><b>Original notes on Reiter's paper</b></summary>

Make you're own snowflake: clone the repository, go in snowflake_gen.py, edit alpha,beta and gamma and run! You can change n to make the frame bigger or smaller.

**Notes on Clifford A. Reiter's "A local cellular model for snow crystal growth"**
[link Reiter paper](https://patarnott.com/pdf/SnowCrystalGrowth.pdf)

- "physical studies have shown that the particular form of a snow crystal is dependend upon *temperature and saturation* in the growth environment." aka alpha and beta
- doesn't derive growth model from physical laws and nasty pdes, "our goal is to create a simple local model for snowflake growth that exhibits the variety of two-dimensional forms seen in snow crystals."
- the model is two dimensional and has only two parameters
- forms in snowflake: sector, stellar, dendrite and plate forms
- "very informally we view the value of any cell as measuring the amount of water at the cellular location. Values of one or higher are taken to correspond to ice, while lower values are taken to represent water in a form that may possibly move to neighboring cells."

### How does the model work?
**The Main Algorithm**

The automata can be described in two stages. Each stage may be computed by using a nearest neighbor hexagonal real-valued cellular automaton. In the lingo "the algorithm is a one-stage automaton on neighborhoods containing two levels.", In English: 'one stage' just means it makes only one computation for each cell at each timestep. 'containing two levels' means that the algorithm takes into account not only the adjacent cells but also those cells adjacent to the adjcacent cells.

The first stage is to determine the receptive sites. These are the sites that are ice or that have an immediate neighbor that is ice. 

The second stage, the values of the cells are given by the values at the receptive sites plus a constant plus a diffusion term. The diffusion term is a local average of a modified cellular field obtained by setting the receptive sites to zero. The receptive sites a viewed as permenantly storing any mass that arrives at that point, the mass in the unreceptive sites is free to move, and hence moves toward an average values.

*The constant gamma*

The constant $\gamma$ added to receptive sites informally captures the idea that some water may be available from outside the plane of growth. It captures the humidity of the environment.

*Background level*

The background level $\beta\in[0,1]$ is how humid the surrounding atmosphere is. We can eventually have this be dependent on the radius $r$ so that the conditions for growth are inhomogeneous.

*Avereaging*

The mass in the unreceptive sites is free to move, and hence moves toward an average value. It's a discrete diffusion equation (think heat equation / laplacian / probabilistic distributions of random walks). We could think of doing things like introducing drift to see what happens. 

Various weighted averages may be used on the unreceptive field. To start off I use the average of the current cell value with the average of it's nearest neighbors --> Thus, the center cell has wight 1/2 while the six neighboring cells each have weight 1/12.

*Diffusion*

The diffusion of vapor at the unreceptive sites at position $P$ and time $t$, denoted $u(t,P)$, is expected to satisfy the diffusion equation; it is correlated with temperature.
$$\frac{\partial u}{\partial t} = k\nabla^2 u$$
where $k$ is the diffusion constant and $\nabla^2 = \Delta = \delta d = d\star d$ is the laplacian. The Laplacian is approximated on the hexagonal lattice via
$$\nabla^2 u = \frac{2}{3}\bigg( -6 u(t,P) + \sum_{N\in nm(P)} u(t,N) \bigg)$$

Where $nm(P)$ are the 6 adjacent cells to $P$. So our discrete equation is 

$$u(t+1,P) = u(t,P) + \frac{\alpha}{12}\bigg( -6 u(t,P) + \sum_{N\in nm(P)} u(t,N) \bigg)$$

Here is a picture of the crucial equation because I don't think markdown renders inline latex
![the main equation](time_evolution_equation.png)

So $\alpha = 8 k$ is a scaled diffusion constant. 

Here is an illustration of how the algorithm works
![illustration of algorithm on small patch](./illustration_of_algorithm_on_small_patch.png)

**Initialization / Seed**
Snowflakes (and water dropplets I think too) form around a seed, which is usually a clump of non-water matter, like a mineral that was dragged up by evaoprating water into the clouds. 

The seed we are using is the simplest kind - a single cell of value 1, in a sea of constant background ($\beta$)

The boundary conditions are taken to be fixed at the background level at a fixed (euclidian distance from the initial cell). The purpose is to make the boundary conditions as isotropic as possible.


The algorithm is beautiful because it is an example of how very simply rules can give rise to complicated emergent properties.



### What is a cellular automata?
It's a grid of cells with some state and a some rules, it's descrete: you itteratively apply the rules on your grid, and update the state; a in our case our grid is hexagonal and the cells are hexagons with values.

Typically, the rule for updating the state of cells is the same for each cell and does not change over time (which is also discrete/ is counted in steps), and is applied to the whole grid simultaneously; you can think of it as like a discrete differential equation on a discrete space - when the rule for updating doesn't change over time this is like a time-independent diff-eq. The exceptions are stochastic cellular automata, where the rule is not deterministic but probabilistic, and asynchronous automata where the cells are updated one-by-one, instead of simultaneously.

Synonyms of cellular automata: cellular spaces, tesselation automata, homogeneous structures, cellular structures, tesselation structes, iterative arrays

</details>
