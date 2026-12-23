"""The rule of snowflake_gen.py in a few lines of NumPy.   python reiter.py"""
import numpy as np
import matplotlib.pyplot as plt

alpha, beta, gamma = 2.44, 0.35, 0.001  # how fast vapor spreads, vapor at the start, extra water
n, steps = 301, 1000

# Cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2, so these are its six neighbors.
near = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]


def six_neighbors(a):
    return [np.roll(a, shift, axis=(0, 1)) for shift in near]


water = np.full((n, n), beta)
water[n // 2, n // 2] = 1  # one frozen cell

for step in range(steps):
    ice = water >= 1
    receptive = np.any([ice, *six_neighbors(ice)], axis=0)  # ice, or touching ice
    vapor = np.where(receptive, 0, water)
    spread = vapor + alpha / 12 * (sum(six_neighbors(vapor)) - 6 * vapor)
    water = np.where(receptive, water + gamma, 0) + spread

q, r = np.mgrid[:n, :n] - n // 2
plt.figure(figsize=(8, 8), facecolor="black")
plt.pcolormesh(q + r / 2, r * 3**0.5 / 2, water, cmap="gray", vmax=1.5)
plt.axis([-0.3 * n, 0.3 * n, -0.3 * n, 0.3 * n])
plt.gca().set_aspect("equal")
plt.axis("off")
plt.savefig("reiter.png", dpi=150)
