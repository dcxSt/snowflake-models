"""The outline of a crystal, moved forward at the speed the physics asks for.   python front.py"""
import numpy as np
import matplotlib.pyplot as plt

X0, v_kin = 0.145, 208  # µm and µm/s, for ice at -15 °C in ordinary air
sigma_far, wall = 0.05, 1000  # supersaturation of the air, held this many µm away
slow, fast = 0.1, 1  # chance of sticking to a flat facet, and to the roughest surface
spacing = 1  # µm between points
sixth = np.pi / 3


def alpha(facing):
    """Six sharp dips, one for each direction a facet can face."""
    tilt = np.abs(facing % sixth - sixth / 2)
    return slow + (fast - slow) * np.sin(3 * tilt)


def settle(z, step, facing):
    """Supersaturation on every link. Laplace's equation can be turned into one for the surface
    alone, where each link feels every other. No grid is needed out in the air."""
    length, middle = np.abs(step), z + step / 2
    gap = middle - middle[:, None]
    np.fill_diagonal(gap, length / 2 / np.e)
    drain = length * np.log(np.abs(gap) / wall) * alpha(facing) / X0
    screen = -length * np.real(np.exp(1j * facing) / gap)
    np.fill_diagonal(screen, 0)
    equations = np.eye(len(z)) / 2 - (screen + drain) / (2 * np.pi)
    return np.linalg.solve(equations, np.full(len(z), sigma_far))


z = 5 * np.exp(1j * np.linspace(0, 2 * np.pi, 48, endpoint=False))  # points are x + iy
time, drawn = 0, 0
plt.figure(figsize=(8, 8))

while np.abs(z).max() < 40:
    step = np.roll(z, -1) - z  # the links from each point to the next
    facing = np.angle(-1j * step)
    sigma = settle(z, step, facing)

    # Move every point. At a bend the surface faces every way from one link to the next: where it
    # bulges the slowest of those decides, and in a dent the fastest.
    bend = np.angle(np.exp(1j * (facing - np.roll(facing, 1))))
    middle = facing - bend / 2
    facet = np.round(middle / sixth - 0.5) * sixth + sixth / 2
    facet = np.where(np.abs(facet - middle) < np.abs(bend) / 2, facet, facing)
    speeds = [alpha(way) / np.cos(way - middle) for way in (facing, facing - bend, facet)]
    speed = np.where(bend > 0, np.min(speeds, 0), np.max(speeds, 0))
    speed *= v_kin * (sigma + np.roll(sigma, 1)) / 2
    dt = 0.2 * spacing / (fast * v_kin * sigma.max())
    z += speed * dt * np.exp(1j * middle)
    time += dt

    # Points crowd together in some places and drift apart in others.
    z = z[np.abs(np.roll(z, -1) - z) > 0.5 * spacing]
    step = np.roll(z, -1) - z
    wide = np.flatnonzero(np.abs(step) > 1.6 * spacing)
    z = np.insert(z, wide + 1, z[wide] + step[wide] / 2)

    if np.abs(z).max() > drawn:
        plt.plot(*np.append(z, z[0]).view(float).reshape(-1, 2).T, "k-", lw=0.8)
        drawn += 2.5

print(f"{np.abs(z).max():.0f} µm from tip to center after {time / 60:.0f} minutes")
plt.gca().set_aspect("equal")
plt.xlabel("µm")
plt.savefig("front.png", dpi=150)
