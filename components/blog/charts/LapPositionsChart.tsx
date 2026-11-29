// Lap chart (a bump chart): every driver's running position at the end of each lap, from the
// starting grid (lap 0) to the flag. Built from our own live timing recording
// (scripts/lap_positions_spec.py). Server-rendered SVG like the other article charts.
//
// With 20+ lines the chart is only readable if most of them step back, so up to four drivers
// named in `highlight` are drawn in colour, on top, with their pit stops marked; everyone else is
// a thin neutral line. The four slots were validated with the dataviz skill's
// validate_palette.js on a white card (lightness, chroma, colour-blind and normal-vision
// separation, contrast: all pass). Identity is never colour alone: the legend names each
// highlighted driver with grid and finish, the right edge labels every classified driver, each
// line has a hover title, and a table repeats the positions.

export type LapPositionsDriver = {
  code: string;
  positions: (number | null)[]; // index 0 = grid, then position at the end of each lap
  pits?: number[]; // laps at whose end the driver pitted
  finish?: number | null;
  status?: string; // e.g. "DNF"
};

export type LapPositionsChartSpec = {
  type: 'lap_positions';
  title: string;
  note?: string;
  totalLaps: number;
  highlight?: string[];
  drivers: LapPositionsDriver[];
  labels?: {
    lap?: string;
    grid?: string;
    finish?: string;
    pit?: string;
    others?: string;
    table?: string;
    driver?: string;
    afterLap?: string;
    pits?: string;
  };
};

const SLOTS = ['#0A8FA3', '#E0692A', '#7A5BD6', '#C2185B'];

export default function LapPositionsChart({ spec }: { spec: LapPositionsChartSpec }) {
  const { title, note, totalLaps, drivers } = spec;
  if (!drivers?.length || !totalLaps) return null;
  const L = {
    lap: 'Lap',
    grid: 'Grid',
    finish: 'Finish',
    pit: 'Pit stop',
    others: 'Other drivers',
    table: 'Show the data',
    driver: 'Driver',
    afterLap: 'Lap',
    pits: 'Pit stops',
    ...spec.labels,
  };
  const highlight = (spec.highlight ?? []).slice(0, SLOTS.length);
  const colourOf = (code: string) => {
    const i = highlight.indexOf(code);
    return i >= 0 ? SLOTS[i] : null;
  };

  const rows = drivers.length;
  const W = 720;
  const padL = 30;
  const padR = 52;
  const top = 10;
  const rowH = 16;
  const axisH = 24;
  const plotW = W - padL - padR;
  const H = top + (rows - 1) * rowH + axisH + 8;
  const x = (lap: number) => padL + (lap / totalLaps) * plotW;
  const y = (p: number) => top + (p - 1) * rowH;

  const ticks: number[] = [];
  for (let t = 0; t <= totalLaps; t += 10) ticks.push(t);
  if (totalLaps - ticks[ticks.length - 1] >= 5) ticks.push(totalLaps);
  else ticks[ticks.length - 1] = totalLaps;

  // consecutive non-null runs, so a missing lap breaks the line instead of bridging it
  const runs = (ps: (number | null)[]) => {
    const out: string[] = [];
    let cur: string[] = [];
    ps.forEach((p, lap) => {
      if (p == null) {
        if (cur.length > 1) out.push(cur.join(' '));
        cur = [];
      } else cur.push(`${x(lap).toFixed(1)},${y(p).toFixed(1)}`);
    });
    if (cur.length > 1) out.push(cur.join(' '));
    return out;
  };
  const lastPoint = (d: LapPositionsDriver) => {
    for (let i = d.positions.length - 1; i >= 0; i--) if (d.positions[i] != null) return { lap: i, p: d.positions[i] as number };
    return null;
  };
  const describe = (d: LapPositionsDriver) =>
    `${d.code} · ${L.grid} ${d.positions[0] ?? '—'} → ${d.finish ? `${L.finish} ${d.finish}` : d.status ?? '—'}` +
    (d.pits?.length ? ` · ${L.pits}: ${d.pits.join(', ')}` : '');

  const back = drivers.filter((d) => !colourOf(d.code));
  const front = highlight.map((c) => drivers.find((d) => d.code === c)).filter((d): d is LapPositionsDriver => !!d);
  const sampleLaps = ticks.filter((t) => t > 0 && t < totalLaps);

  return (
    <figure className="my-10">
      <figcaption className="mb-3">
        <span className="block text-[17px] font-semibold text-[color:var(--text-1)]">{title}</span>
      </figcaption>

      <ul className="flex flex-wrap gap-x-5 gap-y-1 mb-3 p-0 list-none font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)] tabular-nums">
        {front.map((d) => (
          <li key={d.code} className="flex items-center gap-1.5">
            <svg width="16" height="6" aria-hidden="true"><rect width="16" height="6" rx="3" fill={colourOf(d.code) ?? undefined} /></svg>
            <span className="font-semibold text-[color:var(--text-1)]">{d.code}</span> {d.positions[0] ?? '—'} → {d.finish ?? d.status ?? '—'}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <svg width="16" height="6" aria-hidden="true"><rect y="2" width="16" height="2" rx="1" fill="var(--text-3)" fillOpacity="0.5" /></svg>
          {L.others}
        </li>
        {front.length > 0 && (
          <li className="flex items-center gap-1.5">
            <svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="3.5" fill="var(--surface)" stroke="var(--text-2)" strokeWidth="1.5" /></svg>
            {L.pit}
          </li>
        )}
      </ul>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} className="block min-w-[560px] font-mono tabular-nums">
          {/* recessive lap grid */}
          {ticks.map((t) => (
            <line key={t} x1={x(t)} x2={x(t)} y1={top - 6} y2={y(rows) + 6} stroke="var(--border-subtle)" strokeWidth="1" />
          ))}
          {/* position scale on the left */}
          {drivers.map((_, i) => (
            <text key={i} x={padL - 8} y={y(i + 1) + 3.5} fontSize="9.5" textAnchor="end" fill="var(--text-3)">{i + 1}</text>
          ))}

          {/* everyone else: thin neutral lines */}
          {back.map((d) => (
            <g key={d.code}>
              <title>{describe(d)}</title>
              {runs(d.positions).map((pts, i) => (
                <polyline key={i} points={pts} fill="none" stroke="var(--text-3)" strokeOpacity="0.45" strokeWidth="1.25" strokeLinejoin="round" />
              ))}
            </g>
          ))}

          {/* highlighted drivers on top, with a surface halo where lines cross */}
          {front.map((d) => {
            const c = colourOf(d.code) ?? 'var(--text-1)';
            return (
              <g key={d.code}>
                <title>{describe(d)}</title>
                {runs(d.positions).map((pts, i) => (
                  <g key={i}>
                    <polyline points={pts} fill="none" stroke="var(--surface)" strokeWidth="5" strokeLinejoin="round" />
                    <polyline points={pts} fill="none" stroke={c} strokeWidth="2.25" strokeLinejoin="round" />
                  </g>
                ))}
                {(d.pits ?? []).map((lap) =>
                  d.positions[lap] != null ? (
                    <circle key={lap} cx={x(lap)} cy={y(d.positions[lap] as number)} r="3.5" fill="var(--surface)" stroke={c} strokeWidth="1.75" />
                  ) : null,
                )}
              </g>
            );
          })}

          {/* retirements: a cross where the line ends */}
          {drivers.filter((d) => !d.finish).map((d) => {
            const lp = lastPoint(d);
            if (!lp) return null;
            const cx = x(lp.lap), cy = y(lp.p);
            return (
              <path key={d.code} d={`M${cx - 3},${cy - 3} L${cx + 3},${cy + 3} M${cx - 3},${cy + 3} L${cx + 3},${cy - 3}`} stroke={colourOf(d.code) ?? 'var(--text-3)'} strokeWidth="1.5">
                <title>{describe(d)}</title>
              </path>
            );
          })}

          {/* finishing order on the right: text in text tokens, highlighted drivers in bold */}
          {drivers.filter((d) => d.finish).map((d) => (
            <text key={d.code} x={W - padR + 8} y={y(d.finish as number) + 3.5} fontSize="10" fontWeight={colourOf(d.code) ? 700 : 400} fill={colourOf(d.code) ? 'var(--text-1)' : 'var(--text-2)'}>
              {d.code}
            </text>
          ))}

          {/* lap axis */}
          {ticks.map((t) => (
            <text key={t} x={x(t)} y={H - 6} fontSize="10.5" textAnchor="middle" fill="var(--text-2)">{t === 0 ? L.grid : t}</text>
          ))}
          <text x={W - padR + 8} y={H - 6} fontSize="10.5" fill="var(--text-3)">{L.lap}</text>
        </svg>
      </div>

      {note && <p className="mt-3 mb-0 text-[13px] leading-[1.5] text-[color:var(--text-2)]">{note}</p>}

      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)]">{L.table}</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full border-collapse font-mono text-[12px] tabular-nums">
            <thead>
              <tr className="text-left text-[color:var(--text-2)]">
                <th className="py-1 pr-3 font-normal">{L.driver}</th>
                <th className="py-1 pr-3 font-normal">{L.grid}</th>
                {sampleLaps.map((t) => (
                  <th key={t} className="py-1 pr-3 font-normal">{L.afterLap} {t}</th>
                ))}
                <th className="py-1 pr-3 font-normal">{L.finish}</th>
                <th className="py-1 font-normal">{L.pits}</th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((d) => (
                <tr key={d.code} className="border-t border-[color:var(--border-subtle)] text-[color:var(--text-1)]">
                  <td className="py-1 pr-3">{d.code}</td>
                  <td className="py-1 pr-3">{d.positions[0] ?? '—'}</td>
                  {sampleLaps.map((t) => (
                    <td key={t} className="py-1 pr-3">{d.positions[t] ?? '—'}</td>
                  ))}
                  <td className="py-1 pr-3">{d.finish ?? d.status ?? '—'}</td>
                  <td className="py-1">{d.pits?.join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
