"""Diffusion-limited aggregation: particles wander until they hit the crystal.   python dla.py"""
import numpy as np
import matplotlib.pyplot as plt

particles = 5000
rng = np.random.default_rng(1)


def random_direction():
    angle = rng.uniform(0, 2 * np.pi)
    return np.array([np.cos(angle), np.sin(angle)])


ice = np.zeros((particles, 2))  # discs of diameter 1. The first one is the seed
radius = 0.0
for n in range(1, particles):
    walker = (radius + 5) * random_direction()
    while True:
        gap = np.hypot(*(ice[:n] - walker).T).min() - 1  # how far until it could touch something
        if gap < 0.01:
            break
        walker += gap * random_direction()  # nothing is closer than that, so jump there in one go
        if np.hypot(*walker) > 20 * (radius + 5):  # lost: release it again
            walker = (radius + 5) * random_direction()
    ice[n] = walker
    radius = max(radius, np.hypot(*walker))

plt.figure(figsize=(8, 8), facecolor="black")
plt.scatter(*ice.T, c=np.arange(particles), s=4, cmap="Blues_r", vmax=1.3 * particles)
plt.gca().set_aspect("equal")
plt.axis("off")
plt.savefig("dla.png", dpi=150)
