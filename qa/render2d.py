"""Orthographic painter render of the preview geometry (QA only)."""
import importlib.util
import sys
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection


def load():
    spec = importlib.util.spec_from_file_location("pv", "qa/preview.py")
    pv = importlib.util.module_from_spec(spec)
    sys.modules["pv"] = pv
    spec.loader.exec_module(pv)
    return pv


def render(parts, out, width_mm, height_mm=16, px=2200, yaw=0.0, pitch=0.06, bg="#ffffff"):
    tris, cols = [], []
    for t, c in parts:
        tris.extend(t)
        cols.extend([c] * len(t))
    tris = np.array(tris)
    cols = np.array(cols, float)

    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    ln[ln == 0] = 1
    n = n / ln
    L = np.array([-0.45, 0.62, 0.64])
    L /= np.linalg.norm(L)
    lam = np.clip(n @ L, 0, 1)
    V = np.array([0, 0, 1.0])
    spec = np.clip((n @ ((L + V) / np.linalg.norm(L + V))) ** 42, 0, 1) * 0.55
    shade = 0.2 + 0.8 * lam
    face = np.clip(cols * shade[:, None] + spec[:, None], 0, 1)

    # camera: look along -z, up +y ; axis is model y -> screen x
    cy, sy = np.cos(yaw), np.sin(yaw)
    cp, sp = np.cos(pitch), np.sin(pitch)
    R1 = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    R2 = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    Q = tris @ R1.T @ R2.T
    sx = Q[:, :, 1]
    syp = -Q[:, :, 2]
    depth = Q[:, :, 0] + Q[:, :, 1] * 0.0

    order = np.argsort(depth.mean(1))
    polys = [np.stack([sx[i], syp[i]], 1) for i in order]

    fig = plt.figure(figsize=(px / 100, px * (height_mm / width_mm) / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, width_mm)
    ax.set_ylim(-height_mm / 2, height_mm / 2)
    ax.axis("off")
    ax.add_collection(PolyCollection(polys, facecolors=face[order], edgecolors="none", antialiased=False))
    fig.patch.set_facecolor(bg)
    fig.savefig(out, dpi=100, facecolor=bg)
    plt.close(fig)
    print("wrote", out, len(tris))


if __name__ == "__main__":
    pv = load()
    o = dict(pv.MAIN)
    o["rowsPerTurn"] = 22
    o["segA"] = 140
    parts = pv.build(o)
    render(parts, "qa/render_main_side.png", 100, 17)
    render(parts, "qa/render_main_persp.png", 100, 17, yaw=0.5, pitch=0.10)
