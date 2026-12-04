"""CPU preview of the sjtool 3D tap geometry (mirror of js/sjtool3d.js).

Builds the same vertices the browser builds, then shades them with a simple
Lambert model and saves an image so the shape can be compared with the
catalogue photo. Not shipped; QA only.
"""
import math
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

TAU = math.pi * 2


def thread_radius_at(t, rootR, crestR, crestHalf=0.0625):
    h = crestR - rootR
    d = abs(t - 0.5)
    if d <= crestHalf:
        return crestR
    rootHalf = crestHalf * 2
    if d >= 0.5 - rootHalf:
        return rootR
    k = (d - crestHalf) / (0.5 - rootHalf - crestHalf)
    k = min(1.0, max(0.0, k))
    return crestR - h * k


def flute_section(u):
    a = u / 0.82 if u < 0 else u
    q = abs(a)
    if q >= 1:
        return 0.0
    return math.cos(q * math.pi * 0.5) ** 0.72


def thread_mesh(o):
    P = o["pitch"]
    rootR = o["coreR"]
    crestR = o["threadR"]
    tlen = o["threadLen"]
    rollen = o.get("runoutLen", 0)
    bodyLen = tlen + rollen
    tipLen = min(o["tipLen"], tlen * 0.5)
    flutes = o["flutes"]
    rowsPerTurn = o.get("rowsPerTurn", 24)
    rows = max(40, round((bodyLen / P) * rowsPerTurn))
    segA = o.get("segA", 128)
    runout = o.get("runout", 0.8)

    pos = np.zeros((rows + 1, segA + 1, 3))
    for i in range(rows + 1):
        y = bodyLen * i / rows
        inRun = rollen > 0 and y > tlen
        runT = (y - tlen) / rollen if inRun else 0.0
        runFade = (1 - runT) ** 0.85 if inRun else 1.0
        taper = 1.0
        if not inRun and y < tipLen:
            taper = 0.17 + 0.83 * (y / tipLen) ** 0.7
        runK = 1.0
        if not inRun:
            remain = tlen - y
            if remain < runout:
                runK = 0.06 + 0.94 * (remain / runout)
        depth = o["fluteDepth"]
        if inRun:
            depth *= runFade
        else:
            depth *= 0.94 + 0.16 * (1 - y / tlen)
        if not inRun and y < tipLen * 1.25:
            depth *= 0.35 + 0.65 * (y / (tipLen * 1.25))
        half = o["fluteHalf"] * ((1 - runT) ** 0.6 if inRun else 1.0)
        fluteBottom = rootR - (crestR - rootR) * depth
        for j in range(segA + 1):
            phi = TAU * j / segA
            if inRun:
                r = rootR
            else:
                t = y / P + phi / TAU
                t -= math.floor(t)
                r = thread_radius_at(t, rootR, crestR)
                r = rootR + (r - rootR) * runK
                r *= taper
            if flutes > 0 and half > 0.004:
                for f in range(flutes):
                    ang = o["fluteOffset"] + TAU * f / flutes + y * o["fluteTwist"]
                    sd = phi - ang
                    sd -= round(sd / TAU) * TAU
                    b = flute_section(sd / half)
                    if b > 0:
                        cut = r - (r - fluteBottom) * b
                        if cut < r:
                            r = cut
            r = max(r, 0.06)
            pos[i, j] = (math.cos(phi) * r, y, math.sin(phi) * r)
    return pos, rows, segA


def drive_mesh(o):
    half = o["driveHalf"]
    startR = o["shankR"]
    ln = o["driveLen"]
    trans = min(o.get("driveTrans", ln * 0.22), ln * 0.5)
    cham = min(0.95, ln * 0.1)
    rows, segA = 40, 96
    pos = np.zeros((rows + 1, segA + 1, 3))
    for i in range(rows + 1):
        y = ln * i / rows
        t = min(1.0, y / trans) if trans > 0 else 1.0
        s = t * t * (3 - 2 * t)
        h = startR + (half - startR) * s
        n = 2 + 4.5 * s
        k = 1.0
        if y > ln - cham:
            k = 1 - 0.13 * ((y - (ln - cham)) / cham)
        for j in range(segA + 1):
            phi = TAU * j / segA
            cs = abs(math.cos(phi))
            sn = abs(math.sin(phi))
            rr = h * (cs ** n + sn ** n) ** (-1 / n) * k
            pos[i, j] = (math.cos(phi) * rr, y, math.sin(phi) * rr)
    return pos, rows, segA


def lathe(points, segA=64):
    pts = np.array(points)
    pos = np.zeros((len(pts), segA + 1, 3))
    for i, (r, y) in enumerate(pts):
        for j in range(segA + 1):
            phi = TAU * j / segA
            pos[i, j] = (math.cos(phi) * r, y, math.sin(phi) * r)
    return pos


def cylinder(r, y0, y1, segA=64, rows=1):
    pos = np.zeros((rows + 1, segA + 1, 3))
    for i in range(rows + 1):
        y = y0 + (y1 - y0) * i / rows
        for j in range(segA + 1):
            phi = TAU * j / segA
            pos[i, j] = (math.cos(phi) * r, y, math.sin(phi) * r)
    return pos


def grid_tris(pos, rows, segA):
    tri = []
    for a in range(rows):
        for b in range(segA):
            p0 = pos[a, b]
            p1 = pos[a, b + 1]
            p2 = pos[a + 1, b]
            p3 = pos[a + 1, b + 1]
            tri.append((p0, p2, p1))
            tri.append((p1, p2, p3))
    return tri


def build(o):
    parts = []
    pos, rows, segA = thread_mesh(o)
    parts.append((grid_tris(pos, rows, segA), o["cutColor"]))
    y0 = o["threadLen"] + o.get("runoutLen", 0)
    neckR = o.get("neckR") or o["coreR"] * 0.97
    neckLen = max(1.8, o.get("neckLen", 2))
    lip = min(0.9, neckLen * 0.45)
    prof = [
        (o["coreR"] * 0.995, y0),
        (o["coreR"] * 0.995, y0 + 0.1),
        (neckR * 1.03, y0 + 0.55),
        (neckR, y0 + 1.0),
        (neckR, y0 + neckLen - lip),
        (neckR + (o["shankR"] - neckR) * 0.2, y0 + neckLen - lip * 0.66),
        (neckR + (o["shankR"] - neckR) * 0.68, y0 + neckLen - lip * 0.26),
        (o["shankR"] * 0.996, y0 + neckLen - 0.06),
        (o["shankR"], y0 + neckLen + 0.02),
    ]
    lp = lathe(prof, 64)
    parts.append((grid_tris(lp, len(prof) - 1, 64), o["cutColor"]))
    shankTop = y0 + neckLen + o["shankLen"]
    sp = cylinder(o["shankR"], y0 + neckLen - 0.05, shankTop, 64, 2)
    parts.append((grid_tris(sp, 2, 64), o["shankColor"]))
    dp, dr, ds = drive_mesh(o)
    dp[:, :, 1] += shankTop - 0.3
    parts.append((grid_tris(dp, dr, ds), o["driveColor"]))
    return parts


def render(parts, out, size=(1500, 420), light=(-0.5, 0.75, 0.45)):
    tris, cols = [], []
    for t, c in parts:
        tris.extend(t)
        cols.extend([c] * len(t))
    tris = np.array(tris)
    cols = np.array(cols, dtype=float)
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    ln[ln == 0] = 1
    n = n / ln
    L = np.array(light, dtype=float)
    L /= np.linalg.norm(L)
    lam = np.clip(n @ L, 0, 1)
    shade = 0.22 + 0.78 * lam
    face = np.clip(cols * shade[:, None], 0, 1)

    # axis y -> image x, x -> -image y
    P = np.stack([tris[:, :, 1], -tris[:, :, 2], tris[:, :, 0]], axis=-1)

    fig = plt.figure(figsize=(size[0] / 100, size[1] / 100), dpi=100)
    ax = fig.add_subplot(111, projection="3d")
    coll = Poly3DCollection(P, facecolors=face, edgecolors="none", linewidths=0)
    ax.add_collection3d(coll)
    allp = P.reshape(-1, 3)
    lo, hi = allp.min(0), allp.max(0)
    ax.set_xlim(lo[0], hi[0])
    ax.set_ylim(lo[1], hi[1])
    ax.set_zlim(lo[2], hi[2])
    ax.set_proj_type("ortho")
    ax.view_init(elev=6, azim=-88)
    ax.set_box_aspect((hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]))
    ax.set_axis_off()
    fig.subplots_adjust(0, 0, 1, 1)
    fig.savefig(out, facecolor="#ffffff")
    plt.close(fig)
    print("wrote", out, len(tris), "tris")


MAIN = dict(
    threadR=8, coreR=6.88, pitch=2, threadLen=44, runoutLen=6.5, tipLen=6.4,
    runout=1.6, flutes=3, fluteHalf=0.64, fluteTwist=0.098, fluteDepth=1.25,
    fluteOffset=0.9, shankR=6.25, shankLen=33, neckLen=2.0, driveHalf=4.5,
    driveLen=13.5, driveTrans=2.6, rowsPerTurn=14, segA=88,
    cutColor=(0.42, 0.39, 0.20), shankColor=(0.72, 0.78, 0.84),
    driveColor=(0.16, 0.20, 0.27),
)

if __name__ == "__main__":
    render(build(MAIN), "qa/preview_main.png")
