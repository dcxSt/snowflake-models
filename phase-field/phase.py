"""A crystal whose surface is smeared out over a few cells.   python phase.py"""
import numpy as np
import matplotlib.pyplot as plt

epsilon = 0.2  # how much surface tension varies with direction. Corners appear past 1/35
moisture, density = 0.8, 1.6  # of the air, and of the ice compared with the vapor
n, dx, dt = 125, 0.8, 0.025  # a quarter of the crystal is n x n cells. The rest mirrors it
push = 3  # how hard moist air drives the surface outward
spread = 0.6267 * push  # how fast vapor spreads

# Past 1/35, 1 + epsilon * cos(6 * angle) has to give way to size * cos(angle) near the corners
angles = np.linspace(0.001, np.pi / 6, 10000)
tension = 1 + epsilon * np.cos(6 * angles)
limit = angles[np.argmin(np.abs(6 * epsilon * np.sin(6 * angles) / np.tan(angles) - tension))]
size = (1 + epsilon * np.cos(6 * limit)) / np.cos(limit)


def surface_tension(angle):
    """How strong it is on a surface facing this way, and how fast that changes with the angle."""
    a, slope = 1 + epsilon * np.cos(6 * angle), -6 * epsilon * np.sin(6 * angle)
    if epsilon > 1 / 35:
        from_corner = (angle + np.pi / 6) % (np.pi / 3) - np.pi / 6
        skipped = np.abs(from_corner) < limit
        a = np.where(skipped, size * np.cos(from_corner), a)
        slope = np.where(skipped, -size * np.sin(from_corner), slope)
    return a, slope


def gradient(f):
    return (f[2:, 1:-1] - f[:-2, 1:-1]) / (2 * dx), (f[1:-1, 2:] - f[1:-1, :-2]) / (2 * dx)


def laplacian(f):
    around = f[2:, 1:-1] + f[:-2, 1:-1] + f[1:-1, 2:] + f[1:-1, :-2]
    return (around - 4 * f[1:-1, 1:-1]) / dx**2


x, y = np.mgrid[:n, :n] + 0.5
phi = np.tanh((8 - np.hypot(x, y)) * dx / 2**0.5)  # 1 in ice and -1 in vapor
u = np.full((n, n), float(moisture))

while phi[int(0.8 * n), 0] < 0:  # until an arm gets most of the way to the edge
    p = np.pad(phi, 2, mode="symmetric")
    px, py = gradient(p)
    a, slope = surface_tension(np.arctan2(py, px))
    (ax, ay), (bx, by) = gradient(a * a), gradient(a * slope)
    p, a, px, py = p[1:-1, 1:-1], a[1:-1, 1:-1], px[1:-1, 1:-1], py[1:-1, 1:-1]
    smoothing = a * a * laplacian(p) + ax * px + ay * py + by * px - bx * py
    change = phi - phi**3 + push * u * (1 - phi**2) ** 2 + smoothing
    change *= dt / a**2

    v = np.pad(u, 1, mode="symmetric")
    vx, vy = gradient(v)
    u += dt * spread * ((1 - phi) * laplacian(v) - px * vx - py * vy) - density / 2 * change
    u[-1] = u[:, -1] = moisture
    phi += change

whole = np.block([[phi[::-1, ::-1], phi[::-1]], [phi[:, ::-1], phi]])
plt.figure(figsize=(8, 8), facecolor="black")
plt.imshow(whole, cmap="gray", vmin=-1, vmax=1)
plt.axis("off")
plt.savefig("phase.png", dpi=150)
