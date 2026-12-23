"""Gravner and Griffeath's snowfakes: 3D crystals from four simple steps.   python snowfake.py"""
import numpy as np
import matplotlib.pyplot as plt

# How much water a cell needs before it freezes for good. The row says whether there is ice above
# or below it, and the column how many of its six neighbors in the layer are ice (3 means 3 to 6).
beta = np.array([[0, 1.5, 1.5, 1], [1.6, 1.4, 1, 1]])
kappa = 0.1  # share of the vapor that stays vapor at the surface
mu = 0.008  # share of the film that melts back into vapor
rho = 0.1  # vapor in the air
size = 40  # stop when the crystal has this radius
n, layers = 2 * size + 41, 24  # the space is n x n cells, and this many layers from the middle up

# Cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2, so these are its six neighbors.
near = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]


def beside(a):
    return sum(np.roll(a, shift, axis=(0, 1)) for shift in near)


def stacked(a):  # layers below the middle one are a mirror image of those above
    total = np.zeros_like(a)
    total[..., 1:] += a[..., :-1]
    total[..., :-1] += a[..., 1:]
    total[..., 0] += a[..., 1]
    return total


q, r = np.mgrid[:n, :n] - n // 2
ring = np.maximum(np.maximum(abs(q), abs(r)), abs(q + r))
froze = np.full((n, n, layers), np.nan)  # the tick when each cell turned to ice
froze[ring <= 2, 0] = 0  # the seed is a small, thin hexagon
edge = np.maximum(ring[..., None] - n // 2, np.arange(layers) - layers + 1) >= 0
vapor, film = np.full(froze.shape, rho, "f4"), np.zeros(froze.shape, "f4")
tick, changed = 0, True

while np.isnan(froze[ring == size]).all():
    if changed:
        ice = ~np.isnan(froze)
        vapor[ice] = 0
        sides, ends = beside(ice.astype("f4")), stacked(ice.astype("f4"))
        surface = np.nonzero((sides + ends > 0) & ~ice)
        up, side = np.minimum(ends, 1).astype(int)[surface], sides.astype(int)[surface]
        needs = beta[up, np.minimum(side, 3)]
        needs[(up > 0) & (side > 3)] = 0  # these freeze right away
    tick += 1

    # 1. Diffuse. Vapor evens out within each layer and then between them. Ice sends it back.
    vapor = ~ice * ((1 + sides) * vapor + beside(vapor)) / 7
    vapor = ~ice * ((4 + 1.5 * ends) * vapor + 1.5 * stacked(vapor)) / 7
    vapor[edge] = rho  # fresh air comes in from outside
    # 2. Freeze. At the surface most of the vapor joins the film.
    water, left = film[surface] + (1 - kappa) * vapor[surface], kappa * vapor[surface]
    # 3. Attach. A cell with enough water turns to ice.
    full = water >= needs
    froze[surface] = np.where(full, tick, np.nan)
    changed = full.any()
    # 4. Melt. A little of the film goes back to vapor.
    melt = np.where(full, 0, mu * water)
    film[surface], vapor[surface] = water - melt, left + melt

print(f"radius {size} after {tick} ticks, {2 * ice.any((0, 1)).sum() - 1} layers thick")
thick = np.where(ice.any(2), ice.sum(2), np.nan)
plt.figure(figsize=(8, 8), facecolor="black")
plt.pcolormesh(q + r / 2, r * 3**0.5 / 2, thick, cmap="Blues_r", vmax=1.2 * np.nanmax(thick))
plt.axis([-size, size, -size, size])
plt.gca().set_aspect("equal")
plt.axis("off")
plt.savefig("snowfake.png", dpi=150)
