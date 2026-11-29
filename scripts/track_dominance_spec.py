#!/usr/bin/env python3
"""
Builds the `track_dominance` chart spec (components/blog/charts/TrackDominanceMap.tsx) from
OpenF1: the circuit drawn from the reference driver's own position data, split into equal-length
mini-sectors, each coloured by the driver who was quickest through it on the laps compared.

Method:
  1. Each driver's lap (fastest by default, or --laps) and its start time from /laps.
  2. Car positions (x, y) through that lap from /location (about 4 samples a second).
  3. The reference driver's points form the track; every driver's points are projected onto it
     to get distance along the lap, then time at each mini-sector boundary is interpolated.
  4. A mini-sector goes to the quickest driver only if the margin is at least --threshold
     seconds (default 0.02); closer than that, sampling cannot separate them and it is a tie.

The script prints checks to stderr: each driver's summed mini-sector time against the official
lap time, and the official sector times, so the map can be verified before publishing.
Read-only: never writes to Supabase. OpenF1's free API is closed while any session is live.

Usage:
  python3 scripts/track_dominance_spec.py --session 11424 --drivers 63,12 --title "..." > spec.json
  python3 scripts/track_dominance_spec.py --session 11424 --drivers 63,12 --laps 8,14 --segments 24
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


def lap_points(session, num, lap_no):
    laps = [l for l in get(f"laps?session_key={session}&driver_number={num}") if l.get("lap_duration")]
    lap = min(laps, key=lambda l: l["lap_duration"]) if lap_no is None else next(l for l in laps if l["lap_number"] == lap_no)
    t0 = ts(lap["date_start"])
    dur = lap["lap_duration"]
    lo = (t0 - timedelta(seconds=1)).isoformat().replace("+00:00", "")
    hi = (t0 + timedelta(seconds=dur + 1)).isoformat().replace("+00:00", "")
    pts = get(f"location?session_key={session}&driver_number={num}&date>={lo}&date<={hi}")
    pts = sorted(((ts(p["date"]) - t0).total_seconds(), p["x"], p["y"]) for p in pts)
    pts = [p for p in pts if not (p[1] == 0 and p[2] == 0)]
    return lap, dur, pts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--session", type=int, required=True)
    ap.add_argument("--drivers", required=True, help="driver numbers, reference first, e.g. 63,12")
    ap.add_argument("--laps", help="lap numbers per driver, same order; default fastest")
    ap.add_argument("--segments", type=int, default=24)
    ap.add_argument("--threshold", type=float, default=0.02)
    ap.add_argument("--title", required=True)
    ap.add_argument("--note")
    args = ap.parse_args()

    nums = [int(n) for n in args.drivers.split(",")]
    lap_nos = [int(n) for n in args.laps.split(",")] if args.laps else [None] * len(nums)
    names = {d["driver_number"]: d["name_acronym"] for d in get(f"drivers?session_key={args.session}")}

    data = [lap_points(args.session, n, l) for n, l in zip(nums, lap_nos)]

    # Reference track: driver 1's points inside the lap.
    _, ref_dur, ref_pts = data[0]
    ref = [(x, y) for t, x, y in ref_pts if 0 <= t <= ref_dur]
    cum = [0.0]
    for (x0, y0), (x1, y1) in zip(ref, ref[1:]):
        cum.append(cum[-1] + math.hypot(x1 - x0, y1 - y0))
    total = cum[-1]

    def project(x, y, hint):
        # nearest reference vertex within a forward window, to keep distance monotonic
        best, bi = None, hint
        for i in range(max(0, hint - 5), min(len(ref), hint + 40)):
            d = (ref[i][0] - x) ** 2 + (ref[i][1] - y) ** 2
            if best is None or d < best:
                best, bi = d, i
        return bi

    bounds = [total * k / args.segments for k in range(args.segments + 1)]
    seg_times = []
    for lap, dur, pts in data:
        dist, times, hint = [], [], 0
        for t, x, y in pts:
            if t < 0 or t > dur:
                continue
            hint = project(x, y, hint)
            d = cum[hint]
            if dist and d < dist[-1]:
                d = dist[-1]
            dist.append(d)
            times.append(t)
        # anchor the lap ends: distance 0 at t=0, full lap at t=dur
        dist = [0.0] + dist + [total]
        times = [0.0] + times + [dur]

        def t_at(dd):
            i = bisect.bisect_left(dist, dd)
            if i <= 0:
                return times[0]
            if i >= len(dist):
                return times[-1]
            d0, d1, t0, t1 = dist[i - 1], dist[i], times[i - 1], times[i]
            return t0 if d1 == d0 else t0 + (t1 - t0) * (dd - d0) / (d1 - d0)

        bt = [t_at(b) for b in bounds]
        seg_times.append([bt[k + 1] - bt[k] for k in range(args.segments)])
        print(f"{names.get(lap['driver_number'])} lap {lap['lap_number']}: official {dur:.3f}, summed {sum(seg_times[-1]):.3f}; "
              f"sectors {lap.get('duration_sector_1')} / {lap.get('duration_sector_2')} / {lap.get('duration_sector_3')}", file=sys.stderr)

    # Simplify the drawn path to ~300 points and map mini-sector bounds onto it.
    step = max(1, len(ref) // 300)
    keep = list(range(0, len(ref), step))
    if keep[-1] != len(ref) - 1:
        keep.append(len(ref) - 1)
    xs = [ref[i][0] for i in keep]
    ys = [ref[i][1] for i in keep]
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    scale = 1000 / max(maxx - minx, maxy - miny)
    path = [[round((x - minx) * scale, 1), round((maxy - y) * scale, 1)] for x, y in zip(xs, ys)]  # y flipped for SVG
    kcum = [cum[i] for i in keep]

    segments = []
    for k in range(args.segments):
        i0 = max(0, bisect.bisect_left(kcum, bounds[k]) - (1 if k else 0))
        i1 = min(len(path) - 1, bisect.bisect_left(kcum, bounds[k + 1]))
        tt = [st[k] for st in seg_times]
        order = sorted(range(len(tt)), key=lambda j: tt[j])
        margin = tt[order[1]] - tt[order[0]] if len(tt) > 1 else 0
        segments.append({"start": i0, "end": i1, "winner": order[0] if margin >= args.threshold else None, "gap": round(margin, 3)})

    drivers = []
    for j, (lap, dur, _) in enumerate(data):
        drivers.append({"code": names.get(lap["driver_number"], str(lap["driver_number"])), "lap": fmt_lap(dur),
                        "won": sum(1 for s in segments if s["winner"] == j)})
    spec = {"type": "track_dominance", "title": args.title, "threshold": args.threshold, "drivers": drivers, "path": path, "segments": segments}
    if args.note:
        spec["note"] = args.note
    json.dump(spec, sys.stdout, ensure_ascii=False)
    print()


if __name__ == "__main__":
    main()
