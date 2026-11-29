#!/usr/bin/env python3
"""
Builds the `track_dominance` chart spec (components/blog/charts/TrackDominanceMap.tsx) from
OpenF1: the circuit drawn from the reference driver's own position data, split into equal-length
mini-sectors, each coloured by the driver who was quickest through it on the laps compared.

Method:
  1. Each driver's lap (fastest by default, or --laps), its official sector times, and its start
     time, from /laps.
  2. Distance along the lap from /car_data: speed integrated over time (about 4 samples a second),
     normalised to the lap's own length so drivers on slightly different lines compare by fraction
     of the lap. Position samples (/location) are not used for timing: their timestamps are too
     irregular (gaps from 0.04s to nearly 1s), and in testing on the 2026 Qatar pole laps they
     produced swings of +/-0.2s per mini-sector, far more than the real gap.
  3. Each driver's time-at-distance is aligned to the official sector times: the sector lines sit
     where the reference driver's integrated time equals his official splits, and within each
     sector every driver's time is scaled so the sector adds up to the official figure. Mini-sector
     times therefore always sum to the official lap and sector times; the shape inside each sector
     comes from the speed data.
  4. A mini-sector goes to the quickest driver only if the margin is at least --threshold seconds
     (default 0.02); closer than that it is drawn as a tie.
  5. The circuit is drawn from the reference driver's /location points for the same lap.

Fewer, longer mini-sectors are more reliable: the default is 12. The script prints checks to
stderr: each driver's integrated lap against the official time, the size of the sector alignment
(a large correction means the speed data and the official timing disagree, so check before
publishing), and the per-sector deltas. Read-only: never writes to Supabase. OpenF1's free API is
closed while any session is live.

Usage:
  python3 scripts/track_dominance_spec.py --session 11424 --drivers 63,12 --title "..." > spec.json
  python3 scripts/track_dominance_spec.py --session 11424 --drivers 63,12 --laps 8,14 --segments 12
"""
import argparse
import bisect
import json
import math
import sys
import urllib.request
from datetime import datetime, timedelta

API = "https://api.openf1.org/v1"


def get(path):
    return json.load(urllib.request.urlopen(f"{API}/{path}", timeout=90))


def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def fmt_lap(sec):
    m, s = divmod(sec, 60)
    return f"{int(m)}:{s:06.3f}"


def interp(xs, ys, x):
    i = bisect.bisect_left(xs, x)
    i = max(1, min(i, len(xs) - 1))
    x0, x1 = xs[i - 1], xs[i]
    return ys[i - 1] if x1 == x0 else ys[i - 1] + (ys[i] - ys[i - 1]) * (x - x0) / (x1 - x0)


def window(t0, dur, margin=1.0):
    lo = (t0 - timedelta(seconds=margin)).isoformat().replace("+00:00", "")
    hi = (t0 + timedelta(seconds=dur + margin)).isoformat().replace("+00:00", "")
    return lo, hi


def load_lap(session, num, lap_no):
    laps = [l for l in get(f"laps?session_key={session}&driver_number={num}") if l.get("lap_duration")]
    lap = min(laps, key=lambda l: l["lap_duration"]) if lap_no is None else next(l for l in laps if l["lap_number"] == lap_no)
    sectors = [lap.get("duration_sector_1"), lap.get("duration_sector_2"), lap.get("duration_sector_3")]
    if not all(sectors):
        sys.exit(f"driver {num} lap {lap['lap_number']}: official sector times missing, cannot align")
    t0, dur = ts(lap["date_start"]), lap["lap_duration"]
    lo, hi = window(t0, dur)

    # distance from speed (km/h) integrated over time, inside the lap only
    cd = sorted(((ts(c["date"]) - t0).total_seconds(), c["speed"]) for c in get(f"car_data?session_key={session}&driver_number={num}&date>={lo}&date<={hi}"))
    cd = [c for c in cd if 0 <= c[0] <= dur]
    times, dist = [0.0], [0.0]
    prev_t, prev_v = 0.0, cd[0][1]
    for t, v in cd + [(dur, cd[-1][1])]:
        if t <= prev_t:
            continue
        dist.append(dist[-1] + (prev_v + v) / 2 / 3.6 * (t - prev_t))
        times.append(t)
        prev_t, prev_v = t, v
    length = dist[-1]
    frac = [d / length for d in dist]

    loc = sorted(((ts(p["date"]) - t0).total_seconds(), p["x"], p["y"]) for p in get(f"location?session_key={session}&driver_number={num}&date>={lo}&date<={hi}"))
    loc = [(x, y) for t, x, y in loc if 0 <= t <= dur and not (x == 0 and y == 0)]
    return lap, dur, sectors, frac, times, length, loc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--session", type=int, required=True)
    ap.add_argument("--drivers", required=True, help="driver numbers, reference first, e.g. 63,12")
    ap.add_argument("--laps", help="lap numbers per driver, same order; default fastest")
    ap.add_argument("--segments", type=int, default=12)
    ap.add_argument("--threshold", type=float, default=0.02)
    ap.add_argument("--title", required=True)
    ap.add_argument("--note")
    args = ap.parse_args()

    nums = [int(n) for n in args.drivers.split(",")]
    lap_nos = [int(n) for n in args.laps.split(",")] if args.laps else [None] * len(nums)
    names = {d["driver_number"]: d["name_acronym"] for d in get(f"drivers?session_key={args.session}")}
    data = [load_lap(args.session, n, l) for n, l in zip(nums, lap_nos)]

    # sector lines: where the reference driver's integrated time equals his official splits
    _, _, ref_sec, ref_frac, ref_times, _, _ = data[0]
    f1 = interp(ref_times, ref_frac, ref_sec[0])
    f2 = interp(ref_times, ref_frac, ref_sec[0] + ref_sec[1])
    lines = [0.0, f1, f2, 1.0]

    bounds = [k / args.segments for k in range(args.segments + 1)]
    seg_times = []
    for lap, dur, sec, frac, times, length, _ in data:
        official = [0.0, sec[0], sec[0] + sec[1], sum(sec)]
        measured = [interp(frac, times, f) for f in lines]

        def t_at(f):
            j = 0 if f < f1 else 1 if f < f2 else 2
            return official[j] + (interp(frac, times, f) - measured[j]) * (official[j + 1] - official[j]) / (measured[j + 1] - measured[j])

        bt = [t_at(b) for b in bounds]
        seg_times.append([bt[k + 1] - bt[k] for k in range(args.segments)])
        corr = [round((measured[j + 1] - measured[j]) - (official[j + 1] - official[j]), 3) for j in range(3)]
        print(f"{names.get(lap['driver_number'])} lap {lap['lap_number']}: official {dur:.3f} (sectors {sec[0]} / {sec[1]} / {sec[2]}), "
              f"integrated length {length:.0f} m, sector alignment {corr[0]:+} / {corr[1]:+} / {corr[2]:+} s, "
              f"mini-sectors sum {sum(seg_times[-1]):.3f}", file=sys.stderr)
        if max(abs(c) for c in corr) > 0.1:
            print("  WARNING: a sector needed more than 0.1s of alignment; check the speed data before publishing", file=sys.stderr)
    for j in range(1, len(data)):
        d = [round(b - a, 3) for a, b in zip(data[0][2], data[j][2])]
        print(f"official sector deltas {names.get(data[j][0]['driver_number'])} vs {names.get(data[0][0]['driver_number'])}: {d} (+ = reference quicker)", file=sys.stderr)

    # Drawn path: the reference driver's location points, simplified to ~300 points.
    ref = data[0][6]
    step = max(1, len(ref) // 300)
    keep = list(range(0, len(ref), step))
    if keep[-1] != len(ref) - 1:
        keep.append(len(ref) - 1)
    pts = [ref[i] for i in keep]
    cum = [0.0]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        cum.append(cum[-1] + math.hypot(x1 - x0, y1 - y0))
    pfrac = [c / cum[-1] for c in cum]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    scale = 1000 / max(maxx - minx, maxy - miny)
    path = [[round((x - minx) * scale, 1), round((maxy - y) * scale, 1)] for x, y in pts]  # y flipped for SVG

    segments = []
    for k in range(args.segments):
        i0 = max(0, bisect.bisect_left(pfrac, bounds[k]) - (1 if k else 0))
        i1 = min(len(path) - 1, bisect.bisect_left(pfrac, bounds[k + 1]))
        tt = [st[k] for st in seg_times]
        order = sorted(range(len(tt)), key=lambda j: tt[j])
        margin = tt[order[1]] - tt[order[0]] if len(tt) > 1 else 0
        segments.append({"start": i0, "end": i1, "winner": order[0] if margin >= args.threshold else None, "gap": round(margin, 3)})

    drivers = []
    for j, (lap, dur, *_rest) in enumerate(data):
        drivers.append({"code": names.get(lap["driver_number"], str(lap["driver_number"])), "lap": fmt_lap(dur),
                        "won": sum(1 for s in segments if s["winner"] == j)})
    spec = {"type": "track_dominance", "title": args.title, "threshold": args.threshold, "drivers": drivers, "path": path, "segments": segments}
    if args.note:
        spec["note"] = args.note
    json.dump(spec, sys.stdout, ensure_ascii=False)
    print()


if __name__ == "__main__":
    main()
