"""A ball of ice grows from vapor, one thin shell at a time.   python sphere.py"""
import numpy as np
import matplotlib.pyplot as plt

X0, v_kin = 0.145, 208  # µm and µm/s, for ice at -15 °C in ordinary air
sigma_far = 0.1  # supersaturation far from the ball: 10%
dr, shells = 0.1, 400  # thickness of a shell in µm, and how many there are

r = (np.arange(shells) + 0.5) * dr  # middle of each shell


def settle(i, alpha):
    """Supersaturation in every shell around a ball made of the first i shells."""
    equations, known = np.eye(shells), np.zeros(shells)
    equations[i, i + 1] = -1 / (1 + alpha * dr / X0)  # this shell touches the ice
    for k in range(i + 1, shells - 1):  # the others are an average of their two neighbors
        equations[k, k + 1] = -(1 + dr / r[k]) / 2
        equations[k, k - 1] = -(1 - dr / r[k]) / 2
    equations[-1, i] = (i * dr) ** 2 * alpha / (X0 * r[-1])  # beyond the last one, air goes on
    known[-1] = sigma_far
    return np.linalg.solve(equations, known)


for alpha in (1, 0.01):
    radius, speed, time = [], [], 0
    for i in range(10, shells // 2):  # freeze one shell after another
        sigma = settle(i, alpha)
        radius.append(i * dr)
        speed.append(alpha * v_kin * sigma[i])
        time += dr / speed[-1]
    radius = np.array(radius)
    exact = alpha * (X0 / radius) / (alpha + X0 / radius) * v_kin * sigma_far
    print(f"alpha {alpha}: at {radius[90]:.0f} µm it grows {speed[90]:.3f} µm/s, exactly {exact[90]:.3f}")
    print(f"           from {radius[0]:.0f} to {radius[-1] + dr:.0f} µm in {time:.0f} s")
    plt.loglog(radius, speed, "o", ms=3, label=f"alpha = {alpha}")
    plt.loglog(radius, exact, "k-", lw=0.8)

plt.xlabel("radius (µm)")
plt.ylabel("growth speed (µm/s)")
plt.legend()
plt.savefig("sphere.png", dpi=150)
