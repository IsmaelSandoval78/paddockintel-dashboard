#!/usr/bin/env python3
"""
Builds the `lap_positions` chart spec (components/blog/charts/LapPositionsChart.tsx) from our own
recording of Formula 1's live timing (scripts/livetiming-record.py): each driver's running
position at the end of every lap, plus the laps on which they pitted.

Method:
  - Replays the JSONL (snapshot + deltas, one or more files in time order) and records a driver's
    `Position` from TimingData each time their `NumberOfLaps` increases, i.e. their position as
    they complete the lap. Lapped cars are recorded against their own lap count.
  - Lap 0 is the starting grid, passed with --grid (codes in grid order, from the FIA's starting
    grid or the results table), because the timing feed has no grid row.
  - Pit laps are the laps before each new stint in TimingAppData (stint 2 starting on lap 12
    means the driver pitted at the end of lap 11).
  - Positions during a pit-stop cycle are real running positions, so a car that has not yet
    stopped can lead for a lap or two; the note on the chart should say so where it matters.

Read-only: never writes to Supabase. Prints checks to stderr: final recorded position against the
final timing order, and drivers with gaps in their lap record.

Usage:
  python3 scripts/lap_positions_spec.py race.jsonl [race-b.jsonl] --grid RUS,ANT,NOR,... \
      --highlight ANT,RUS,BOR,BEA --title "..." [--note "..."] > spec.json
"""
import argparse
import json
import sys


def merge(a, b):
    if isinstance(a, dict) and isinstance(b, dict):
        for k, v in b.items():
            a[k] = merge(a.get(k), v) if k in a else v
        return a
    if isinstance(a, list) and isinstance(b, dict):  # list patched by index
        for k, v in b.items():
            i = int(k)
            while len(a) <= i:
                a.append(None)
            a[i] = merge(a[i], v) if a[i] is not None else v
        return a
    return b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--grid", required=True, help="driver codes in starting-grid order")
    ap.add_argument("--highlight", default="", help="up to 4 driver codes drawn in colour")
    ap.add_argument("--title", required=True)
    ap.add_argument("--note")
    args = ap.parse_args()

    state, pos, last = {}, {}, {}
    for f in args.files:
        for line in open(f):
            m = json.loads(line)["m"]
            if m.get("type") == 3 and m.get("result"):
                state = dict(m["result"])
                continue
            if not (m.get("type") == 1 and m.get("target") == "feed"):
                continue
            topic, data = m["arguments"][0], m["arguments"][1]
            state[topic] = merge(state.get(topic, {}), data) if topic in state else data
            if topic != "TimingData":
                continue
            dl = state.get("DriverList", {})
            for num, L in state["TimingData"].get("Lines", {}).items():
                if not isinstance(L, dict):
                    continue
                n = L.get("NumberOfLaps")
                if n and last.get(num) != n and L.get("Position"):
                    last[num] = n
                    pos.setdefault(dl.get(num, {}).get("Tla", num), {})[int(n)] = int(L["Position"])

    dl = state.get("DriverList", {})
    lines = state.get("TimingData", {}).get("Lines", {})
    app = state.get("TimingAppData", {}).get("Lines", {})
    code_of = {num: dl.get(num, {}).get("Tla", num) for num in lines}
    total = max(max(p) for p in pos.values())
    grid = args.grid.split(",")
    highlight = [c for c in args.highlight.split(",") if c][:4]

    drivers = []
    for num, L in sorted(lines.items(), key=lambda kv: int(kv[1].get("Position") or 99)):
        code = code_of[num]
        laps = pos.get(code, {})
        done = max(laps) if laps else 0
        positions = [grid.index(code) + 1 if code in grid else None] + [laps.get(i) for i in range(1, done + 1)]
        stints = app.get(num, {}).get("Stints", {})
        stints = list(stints.values()) if isinstance(stints, dict) else stints or []
        pits, lap_acc = [], 0
        for s in stints[:-1]:
            lap_acc += int(s.get("TotalLaps") or 0) - int(s.get("StartLaps") or 0)
            pits.append(lap_acc)
        retired = bool(L.get("Retired")) or done < total - 3  # a classified car is at most a few laps down
        d = {"code": code, "positions": positions, "pits": [p for p in pits if 0 < p <= done]}
        if retired:
            d["status"] = "DNF"
        else:
            d["finish"] = int(L.get("Position"))
        drivers.append(d)
        gaps = [i for i in range(1, done + 1) if laps.get(i) is None]
        if gaps:
            print(f"{code}: no position recorded for laps {gaps}", file=sys.stderr)

    finals = {d["code"]: d["positions"][-1] for d in drivers if "finish" in d}
    mismatch = {d["code"]: (finals[d["code"]], d["finish"]) for d in drivers if "finish" in d and finals[d["code"]] != d["finish"]}
    print(f"{total} laps, {len(drivers)} drivers; final recorded vs timing order mismatches: {mismatch or 'none'}", file=sys.stderr)

    spec = {"type": "lap_positions", "title": args.title, "totalLaps": total, "highlight": highlight, "drivers": drivers}
    if args.note:
        spec["note"] = args.note
    json.dump(spec, sys.stdout, ensure_ascii=False)
    print()


if __name__ == "__main__":
    main()
