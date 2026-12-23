"""Packard's snowflake: a cell freezes if exactly one neighbor is ice.   python packard.py"""
from collections import Counter

import matplotlib.pyplot as plt

freezes_on = {1}  # how many frozen neighbors it takes. Try {1, 3} or {1, 3, 4}
steps = 63

# Cell (q, r) sits at x = q + r/2, y = r * sqrt(3)/2, so these are its six neighbors.
near = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]

ice = {(0, 0): 0}  # which cells are frozen, and since which step
for step in range(1, steps + 1):
    touching = Counter((q + a, r + b) for q, r in ice for a, b in near)
    for cell, count in touching.items():
        if count in freezes_on and cell not in ice:
            ice[cell] = step
    print(step, len(ice))

x = [q + r / 2 for q, r in ice]
y = [r * 3**0.5 / 2 for q, r in ice]
plt.figure(figsize=(8, 7), facecolor="black")
plt.scatter(x, y, c=list(ice.values()), s=11, marker="h", cmap="Blues_r", vmax=1.3 * steps)
plt.gca().set_aspect("equal")
plt.axis("off")
plt.savefig("packard.png", dpi=150)
