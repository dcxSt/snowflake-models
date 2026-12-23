"""Plates and columns, with every hexagon replaced by a circle.   python cylinder.py"""
import numpy as np
import matplotlib.pyplot as plt

X0, v_kin = 0.145, 208  # µm and µm/s (at -15 °C. It only sets the clock)
sigma_far = 0.015  # supersaturation at the edge of the grid
dx = 0.3  # size of a cell in µm
nr, nz = 80, 80  # cells outward and upward. The lower half is a mirror image


def barriers(cold):
    """How hard it is to start a new layer on the sides and on the faces, `cold` °C below zero.
    Libbrecht's fit for narrow facets (arXiv 2306.13087)."""
    dip = lambda depth, where, width: 1 - depth * np.exp(-np.log10(cold / where) ** 2 / width)
    sides = (0.015 * cold**2 + 0.02 * cold**0.6) * dip(0.95, 14.4, 0.06)
    faces = (0.02 * cold**1.75 + 0.3) * dip(0.87, 4.5, 0.07)
    return sides / 100, faces / 100


def grow(cold, size=12):
    sides, faces = barriers(cold)
    r = np.arange(nr)[:, None] + 0.5  # distance from the axis, in cells
    checker = np.add.outer(np.arange(nr), np.arange(nz)) % 2 == 0
    ice = np.zeros((nr, nz), bool)
    ice[:4, :3] = True
    sigma = np.where(ice, 0, sigma_far)
    filled, time, sweeps = np.zeros((nr, nz)), 0, 2000

    while not (ice[int(size / dx)].any() or ice[:, int(size / dx)].any()):
        inner, outer = np.roll(ice, 1, 0), np.roll(ice, -1, 0)  # is the neighbor on that side ice?
        below, above = np.roll(ice, 1, 1), np.roll(ice, -1, 1)
        inner[0] = outer[-1] = below[:, 0] = above[:, -1] = False
        across, along = inner | outer, below | above
        corner = across & along
        touching = (across | along) & ~ice

        for _ in range(sweeps):  # let the vapor settle
            alpha = np.exp(-np.where(across, sides, faces) / np.maximum(sigma, 1e-9))
            alpha[corner] = 2**0.5  # corners are rough: alpha = 1, on a slope √2 times as long
            sink = np.where(touching, alpha * dx / X0, 0)
            for color in (checker, ~checker):
                s = sigma
                average = (
                    (1 + 0.5 / r) * np.where(outer, s, np.roll(s, -1, 0))
                    + (1 - 0.5 / r) * np.where(inner, s, np.roll(s, 1, 0))
                    + np.where(above, s, np.roll(s, -1, 1))
                    + np.where(below | (np.arange(nz) == 0), s, np.roll(s, 1, 1))
                ) / (4 + sink)
                average[-1], average[:, -1] = sigma_far, sigma_far
                sigma = np.where(color & ~ice, s + 1.7 * (average - s), s)
        sweeps = 15  # after the first time it only has to adjust

        rate = np.where(touching, alpha * v_kin * sigma / dx, 0)  # freeze until one cell is full
        wait = 1 / np.max(rate[touching] / (1 - filled[touching]))
        filled += rate * wait
        time += wait
        ice |= touching & (filled > 1 - 1e-9)
        sigma[ice] = 0
    return ice, time


plt.figure(figsize=(9, 5), facecolor="black")
for i, cold in enumerate((5, 15)):
    ice, time = grow(cold)
    width, height = 2 * dx * ice.any(1).sum(), 2 * dx * ice.any(0).sum()
    print(f"-{cold} °C: {width:.0f} µm wide and {height:.0f} µm tall after {time:.0f} s")
    section = np.block([[ice[::-1, ::-1], ice[::-1]], [ice[:, ::-1], ice]]).T
    plt.subplot(1, 2, i + 1).set_title(f"−{cold} °C", color="white")
    plt.imshow(section, cmap="Blues_r", extent=2 * [-nr * dx, nr * dx])
    plt.axis("off")
plt.savefig("cylinder.png", dpi=150)
