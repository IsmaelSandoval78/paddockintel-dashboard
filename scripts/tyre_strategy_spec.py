#!/usr/bin/env python3
"""
Builds the `tyre_strategy` chart spec for an article (components/blog/charts/TyreStrategyChart.tsx)
from a race's tyre stints, as JSON to paste under `charts:` in the article frontmatter.

Two sources, same output:
  --livetiming FILE   a recording from scripts/livetiming-record.py (TimingAppData stints,
                      final positions, total laps). Available the moment the race ends.
  --openf1 KEY        OpenF1 /stints and /session_result for a session_key (about 30 minutes
                      after the session; the free API is closed while any session is live).

Read-only: never writes to Supabase. Stint laps come from the timing data, so check the chart
against the FIA classification before publishing (a red flag or a retirement can leave odd stints).

Usage:
  python3 scripts/tyre_strategy_spec.py --livetiming race.jsonl --title "Tyre strategy" > spec.json
  python3 scripts/tyre_strategy_spec.py --openf1 11428 --title "Tyre strategy"
"""
import argparse
import json
import sys
import urllib.request


def merge(a, b):
    if isinstance(a, dict) and isinstance(b, dict):
        for k, v in b.items():
            a[k] = merge(a.get(k), v) if k in a else v
        return a
    if isinstance(a, list) and isinstance(b, dict):
        for k, v in b.items():
            i = int(k)
            while len(a) <= i:
                a.append(None)
            a[i] = merge(a[i], v) if a[i] is not None else v
        return a
    return b


def as_list(x):
    if isinstance(x, dict):
        return [x[k] for k in sorted(x, key=int)]
    return x or []


def from_livetiming(path):
    state = {}
    for line in open(path):
        m = json.loads(line)["m"]
        if m.get("type") == 3 and m.get("result"):
            state = dict(m["result"])
        elif m.get("type") == 1 and m.get("target") == "feed":
            topic, data = m["arguments"][0], m["arguments"][1]
            state[topic] = merge(state.get(topic, {}), data) if topic in state else data
    total = int((state.get("LapCount") or {}).get("TotalLaps") or 0)
    drivers = state.get("DriverList", {})
    timing = state.get("TimingData", {}).get("Lines", {})
    app = state.get("TimingAppData", {}).get("Lines", {})
    rows = []
    for num, line in app.items():
        if not isinstance(line, dict):
            continue
        stints, lap = [], 0
        for s in as_list(line.get("Stints")):
            if not s:
                continue
            laps = int(s.get("TotalLaps") or 0) - int(s.get("StartLaps") or 0)
            if laps <= 0:
                continue
            used = int(s.get("StartLaps") or 0) > 0 or str(s.get("New")).lower() == "false"
            stint = {"compound": str(s.get("Compound", "UNKNOWN")).upper(), "from": lap + 1, "to": lap + laps}
            if used:
                stint["used"] = True
            stints.append(stint)
            lap += laps
        t = timing.get(num, {}) if isinstance(timing.get(num), dict) else {}
        retired = bool(t.get("Retired")) or bool(t.get("Stopped"))
        pos = int(t.get("Position") or 99)
        row = {"code": drivers.get(num, {}).get("Tla", num), "stints": stints, "_pos": pos}
        if retired:
            row["status"] = "DNF"
        else:
            row["finish"] = pos
        rows.append(row)
    return total, rows


def from_openf1(key):
    api = "https://api.openf1.org/v1"
    get = lambda p: json.load(urllib.request.urlopen(f"{api}/{p}", timeout=60))
    drivers = {d["driver_number"]: d["name_acronym"] for d in get(f"drivers?session_key={key}")}
    result = {r["driver_number"]: r for r in get(f"session_result?session_key={key}")}
    total = max((r.get("number_of_laps") or 0) for r in result.values()) if result else 0
    by_driver = {}
    for s in get(f"stints?session_key={key}"):
        if s.get("lap_start") is None or s.get("lap_end") is None:
            continue
        stint = {"compound": str(s.get("compound") or "UNKNOWN").upper(), "from": s["lap_start"], "to": s["lap_end"]}
        if (s.get("tyre_age_at_start") or 0) > 0:
            stint["used"] = True
        by_driver.setdefault(s["driver_number"], []).append((s.get("stint_number") or 0, stint))
    rows = []
    for num, stints in by_driver.items():
        r = result.get(num, {})
        pos = r.get("position")
        row = {"code": drivers.get(num, str(num)), "stints": [s for _, s in sorted(stints, key=lambda t: t[0])], "_pos": pos or 99}
        if pos and not (r.get("dnf") or r.get("dns") or r.get("dsq")):
            row["finish"] = pos
        else:
            row["status"] = "DSQ" if r.get("dsq") else "DNS" if r.get("dns") else "DNF"
        rows.append(row)
    return total, rows


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--livetiming")
    g.add_argument("--openf1", type=int)
    ap.add_argument("--title", required=True)
    ap.add_argument("--note")
    args = ap.parse_args()
    total, rows = from_livetiming(args.livetiming) if args.livetiming else from_openf1(args.openf1)
    rows.sort(key=lambda r: (r.get("finish") is None, r["_pos"]))
    for r in rows:
        r.pop("_pos", None)
        if r["stints"]:
            total = max(total, r["stints"][-1]["to"])
    spec = {"type": "tyre_strategy", "title": args.title, "totalLaps": total, "rows": rows}
    if args.note:
        spec["note"] = args.note
    json.dump(spec, sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == "__main__":
    main()
