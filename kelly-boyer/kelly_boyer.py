"""Kelly and Boyer's model, and their proof that ice can't have a fixed stickiness: grow a crystal
twice, the second time in air with ten times the humidity.   python kelly_boyer.py"""
import numpy as np
import matplotlib.pyplot as plt

X0, v_kin = 0.145, 208  # µm and µm/s, for ice at -15 °C in ordinary air
dx = 1  # size of a cell in µm
size = 10  # stop when the crystal has this radius, or half this height
n, layers = 2 * size + 21, 14  # the space is n x n cells, and this many layers from the middle up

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


def fixed(sigma):  # the chance of sticking to a hexagonal face, and to one of the six sides
    return 0.1, 0.7


def realistic(sigma):  # in moist air new layers start more easily, so more molecules stay
    return np.exp(-0.026 / sigma), np.exp(-0.0019 / sigma)


q, r = np.mgrid[:n, :n] - n // 2
ring = np.maximum(np.maximum(abs(q), abs(r)), abs(q + r))[..., None] * np.ones(layers, int)
up = np.arange(layers) * np.ones_like(ring)
inside = (ring < n // 2) & (up < layers - 1)  # further out, the air is always fresh


def grow(sigma_far, stick):
    ice, filled, time, sweeps = (ring < 2) & (up < 2), np.zeros(ring.shape), 0, 1000
    sigma = np.full(ring.shape, sigma_far)
    while not ice[(ring == size) | (up == size // 2)].any():
        sides, ends = beside(1.0 * ice), stacked(1.0 * ice)
        surface = (sides + ends > 0) & ~ice
        on_face, on_side = sides == 0, (sides < 3) & (ends == 0)

        for _ in range(sweeps):  # let the vapor settle. Ice counts as having the same sigma
            face, side = stick(np.maximum(sigma, 1e-9))
            alpha = np.where(on_face, face, np.where(on_side, side, 1))  # 1 in the corners
            drain = surface * alpha * dx / X0 * np.where(on_face, 1, 2 / 3**0.5)
            around = 2 / 3 * (beside(sigma) + sides * sigma) + stacked(sigma) + ends * sigma
            sigma = np.where(inside, ~ice * around / (6 + drain), sigma_far)
        sweeps = 40  # after the first time it only has to adjust

        rate = drain * sigma * X0 * v_kin / dx**2  # how much of each cell fills up per second
        wait = 1 / np.max(rate[surface] / (1 - filled[surface]))
        filled += rate * wait
        time += wait
        ice |= surface & (filled > 1 - 1e-9)
    return ice, time


figure, plots = plt.subplots(2, 2, figsize=(9, 8), facecolor="black")
for row, stick in zip(plots, (fixed, realistic)):
    crystals = []
    for plot, sigma_far in zip(row, (0.02, 0.2)):
        ice, time = grow(sigma_far, stick)
        crystals.append(ice)
        plot.set_title(f"{stick.__name__} sticking, {sigma_far:.0%}: {time:.1f} s", color="white")
        thick = np.where(ice.any(2), ice.sum(2), np.nan)
        x, y = q + r / 2, r * 3**0.5 / 2
        plot.scatter(x, y, c=thick, s=110, marker="h", cmap="Blues_r", vmin=0, vmax=6)
        plot.axis([-size - 1, size + 1, -size - 1, size + 1])
        plot.set_aspect("equal")
        plot.axis("off")
    print(f"{stick.__name__} sticking: the same crystal? {np.array_equal(*crystals)}")
plt.savefig("kelly_boyer.png", dpi=150)
