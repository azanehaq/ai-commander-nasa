"""TRANSIT offline export: pick ~100 real Kepler dip shapes, score them with the CNN, add catalog facts.

Needs the model, data and code of the original game, kept in the tag space-apps-2026:
    git restore --source=space-apps-2026 -- backend
Run from the repo root (Python 3.12 venv with backend/requirements.txt and Pillow):
    backend/.venv/Scripts/python tools/export_curves.py

Writes  frontend/src/data/curves.json   (shipped with the game)
        tools/out/contact_sheet.png     (for checking by eye, not shipped)
"""
from __future__ import annotations

import csv
import io
import json
import math
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")

from app.config import CHECKPOINT_PATH  # noqa: E402
from app.data_store import signal_features  # noqa: E402
from app.inference import ai  # noqa: E402

OUT_JSON = ROOT / "frontend" / "src" / "data" / "curves.json"
OUT_PNG = ROOT / "tools" / "out" / "contact_sheet.png"
TAP = "https://exoplanetarchive.ipac.caltech.edu/TAP/sync"
COLS = ["koi_prad", "koi_teq", "koi_period", "kepler_name", "koi_disposition", "koi_fpflag_ss"]
N_DEEP, N_FLAT = 30, 14
PTS_PER_DURATION = 128 / 6  # the 128 points span +/-3 transit durations
TOO_DEEP_PPT = 30.0         # 3%: every "planet" is shallower and every "deep" trap is at least 4%
RED_LINE_H = 0.72


def height(depth: float, kind: str) -> float:
    """Depth (ppt) -> drawn height, 0..1 of the plot. Log scale: real depths span 0.3 to 450 ppt.
    Only the height is compressed; the shape of each dip is untouched."""
    if kind == "flat":
        return 0.07
    if kind == "planet":
        t = math.log(max(depth, 0.3) / 0.3) / math.log(TOO_DEEP_PPT / 0.3)
        return round(0.26 + 0.32 * min(1, t), 3)
    t = math.log(max(depth, 40) / 40) / math.log(500 / 40)
    return round(0.86 + 0.14 * min(1, t), 3)


def shape(x: np.ndarray) -> dict[str, float]:
    """Centre and widths of the dip, measured on the lightly smoothed signal near phase 0."""
    s = np.convolve(x, np.ones(3) / 3, mode="same")
    lo, hi = 43, 85  # +/- 1 duration
    m = lo + int(np.argmin(s[lo:hi]))
    d = -s[m]

    def width(frac: float) -> tuple[int, int]:
        a = b = m
        while a > 0 and s[a - 1] < -frac * d:
            a -= 1
        while b < 127 and s[b + 1] < -frac * d:
            b += 1
        return a, b

    a, b = width(0.5)
    a8, b8 = width(0.8)
    a2, b2 = width(0.2)
    phase = np.abs(np.arange(128) - 63.5) / PTS_PER_DURATION
    return {"jagged": float(np.abs(x - s)[phase < 0.5].max() / d), "wobble": float(np.abs(s)[(phase > 1) & (phase < 2.9)].max() / d),
            "center": (a + b) / 2, "width": (b - a + 1) / PTS_PER_DURATION,
            "flatness": (b8 - a8 + 1) / (b2 - a2 + 1)}  # near 1 = box/U shaped, small = V shaped


def fetch_catalog(names: list[str]) -> dict[str, dict]:
    quoted = ",".join(f"'{n}'" for n in names)
    q = f"select kepoi_name,{','.join(COLS)} from cumulative where kepoi_name in ({quoted})"
    body = urllib.parse.urlencode({"query": q, "format": "csv"}).encode()
    with urllib.request.urlopen(urllib.request.Request(TAP, data=body), timeout=90) as r:
        text = r.read().decode("utf-8")
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows or "kepoi_name" not in rows[0]:
        raise RuntimeError("unexpected archive reply: " + text[:200])
    return {r["kepoi_name"]: r for r in rows}


def playable(kind: str, sh: dict[str, float], row: dict) -> bool:
    """Planets used as tap targets must look like a clean dip AND not be refuted by today's catalog
    (the training labels are from DR25; some of those candidates have since become FALSE POSITIVE)."""
    if kind != "planet":
        return True
    radius = num(row.get("koi_prad"), 2)
    return (row.get("koi_disposition") != "FALSE POSITIVE" and 0.6 <= sh["width"] <= 1.0
            and (radius is None or radius <= 25))


def num(v: str | None, nd: int) -> float | None:
    return round(float(v), nd) if v not in (None, "") else None


def contact_sheet(recs: list[dict]) -> None:
    from PIL import Image, ImageDraw

    cols, tw, th = 10, 190, 150
    color = {"planet": (80, 220, 160), "deep": (255, 110, 110), "flat": (160, 170, 190)}
    title = {"planet": "PLANETS (green = used as tap target, grey = shipped but NOT used)", "deep": "DEEP FALSE POSITIVES (trap)", "flat": "FLAT / NOISY (don't tap)"}
    groups = [(k, [r for r in recs if r["type"] == k]) for k in ("planet", "deep", "flat")]
    h = sum(30 + th * math.ceil(len(g) / cols) for _, g in groups)
    im = Image.new("RGB", (cols * tw, h), (8, 12, 26))
    dr = ImageDraw.Draw(im)
    y0 = 0
    for k, g in groups:
        dr.text((8, y0 + 9), f"{title[k]}: {len(g)}   (heights as drawn in the game; red = 'too deep' line)", fill=(255, 255, 255))
        y0 += 30
        for i, r in enumerate(g):
            ox, oy = (i % cols) * tw, y0 + (i // cols) * th
            dr.rectangle((ox, oy, ox + tw - 2, oy + th - 2), outline=(35, 48, 85))
            base, H = oy + 40, 95
            red = base + RED_LINE_H * H
            dr.line((ox + 2, red, ox + tw - 4, red), fill=(150, 40, 50))
            sig = np.array(r["signal"]) / 999 * r["scale"]
            unit = r["h"] / (r["depth"] if k != "flat" else max(abs(sig).max(), 1e-6))
            dr.line([(ox + 4 + j * (tw - 10) / 127, base - float(np.clip(v * unit, -1.1, 0.25)) * H)
                     for j, v in enumerate(sig)], fill=color[k] if r["playable"] else (95, 95, 80), width=2)
            dr.text((ox + 4, oy + 2), f"{r['koi']}  {r['depth']:g}ppt", fill=(225, 230, 245))
            dr.text((ox + 4, oy + 14), f"AI {r['aiScore']:.2f}  {r['name'] or (r['disposition'] or '?')[:14]}", fill=(140, 155, 190))
        y0 += th * math.ceil(len(g) / cols)
    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT_PNG)


def main() -> None:
    d = np.load(CHECKPOINT_PATH, allow_pickle=False)
    X, y = d["X"], d["y"].astype(int)
    koi = [str(k) for k in d["kepoi_name"]]
    feats = [signal_features(x) for x in X]
    depth = np.array([f["depth_ppt"] for f in feats])
    snr = np.array([f["snr"] for f in feats])
    shp = [shape(x) for x in X]

    ai.load()
    if not ai.ready:
        sys.exit(f"CNN not available: {ai.error}")
    score = ai.predict_batch(X)

    cat: dict[str, dict] = {}
    try:
        cat = fetch_catalog(koi)
        print(f"Catalog: joined {len(cat)} of {len(koi)} KOIs from the NASA Exoplanet Archive (cumulative table)")
    except Exception as exc:  # noqa: BLE001
        print(f"WARNING: catalog download failed, those fields will be null: {exc}")

    planets = [i for i in np.argsort(-snr) if y[i] == 1 and snr[i] >= 5 and depth[i] < TOO_DEEP_PPT]

    # Deep traps: flagged as stellar eclipses when the catalog is available, centred, normal width.
    # The most V-shaped 30 win, so the visual tell is real.
    def deep_ok(i: int) -> bool:
        row = cat.get(koi[i])
        return (y[i] == 0 and snr[i] >= 7 and depth[i] >= 40 and (row is None or row["koi_fpflag_ss"] == "1")
                and abs(shp[i]["center"] - 63.5) < 5 and 0.25 <= shp[i]["width"] <= 1.1
                and shp[i]["jagged"] < 0.15 and shp[i]["wobble"] < 0.25)

    deep_pool = [i for i in range(len(y)) if deep_ok(i)]
    deep = sorted(deep_pool, key=lambda i: shp[i]["flatness"])[:N_DEEP]
    # Flat: no readable dip. Those the CNN most wrongly calls planets first (material for the robot later).
    flat = sorted((i for i in range(len(y)) if y[i] == 0 and snr[i] < 3), key=lambda i: -score[i])[:N_FLAT]

    recs = []
    for kind, idx in (("planet", planets), ("deep", deep), ("flat", flat)):
        for i in idx:
            row = cat.get(koi[i], {})
            m = float(np.abs(X[i]).max())
            ss = row.get("koi_fpflag_ss")
            recs.append({
                "id": int(d["kepid"][i]), "koi": koi[i], "type": kind, "playable": playable(kind, shp[i], row),
                "depth": round(float(depth[i]), 2), "snr": round(float(snr[i]), 1), "h": height(float(depth[i]), kind),
                "center": round(shp[i]["center"], 1), "width": round(shp[i]["width"], 2),
                "aiScore": round(float(score[i]), 3), "scale": round(m, 4),
                "name": row.get("kepler_name") or None, "disposition": row.get("koi_disposition") or None,
                "radius": num(row.get("koi_prad"), 2), "teq": num(row.get("koi_teq"), 0), "period": num(row.get("koi_period"), 3),
                "eclipseFlag": int(ss) if ss not in (None, "") else None,
                "signal": [int(v) for v in np.round(X[i] / m * 999)],
            })

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text("[\n" + ",\n".join(json.dumps(r, separators=(",", ":")) for r in recs) + "\n]\n", encoding="utf-8")
    contact_sheet(recs)

    # ------------------------------------------------------------------ summary
    thr = float(ai.config["threshold"])
    print(f"\n{'group':8}{'count':>6}  {'CNN says planet':>16}  dispositions")
    for k in ("planet", "deep", "flat"):
        g = [r for r in recs if r["type"] == k]
        disp: dict[str, int] = {}
        for r in g:
            disp[str(r["disposition"])] = disp.get(str(r["disposition"]), 0) + 1
        print(f"{k:8}{len(g):>6}  {sum(r['aiScore'] >= thr for r in g):>16}  {disp}")
    used = [r for r in recs if r["type"] == "planet" and r["playable"]]
    print(f"planets used as tap targets: {len(used)} ({sum(r['disposition'] == 'CONFIRMED' for r in used)} CONFIRMED)")
    print("not used:", ", ".join(f"{r['koi']} ({r['disposition']})" for r in recs if not r["playable"]))
    print(f"deep pool before picking the {N_DEEP} most V-shaped: {len(deep_pool)}")

    def hz(t: float | None) -> bool:
        return t is not None and 180 <= t <= 310

    mine = [r for r in recs if r["type"] == "planet" and hz(r["teq"])]
    print(f"Habitable-zone range (teq 180-310 K) among shipped planets: {len(mine)}")
    for r in mine:
        print("  ", r["koi"], r["name"], r["disposition"], f"teq={r['teq']} radius={r['radius']} snr={r['snr']}")
    rest = [i for i in range(len(y)) if y[i] == 1 and i not in planets and hz(num(cat.get(koi[i], {}).get("koi_teq"), 0))]
    print(f"Other candidates in that range, dip too faint to ship: {len(rest)}")
    for i in rest:
        r = cat[koi[i]]
        print("  ", koi[i], r["kepler_name"] or "-", r["koi_disposition"], f"teq={r['koi_teq']} radius={r['koi_prad']} snr={snr[i]:.1f}")
    periods = [float(cat[k]["koi_period"]) for k in koi if k in cat]
    if periods:
        print(f"Orbital periods in the whole dataset: {min(periods):.1f} to {max(periods):.1f} days")
    import gzip
    raw = OUT_JSON.read_bytes()
    print(f"\n{OUT_JSON.relative_to(ROOT)}: {len(raw) / 1024:.1f} KB, gzipped {len(gzip.compress(raw)) / 1024:.1f} KB")
    print(OUT_PNG.relative_to(ROOT))


if __name__ == "__main__":
    main()
