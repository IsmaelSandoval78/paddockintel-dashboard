// Tyre strategy timeline (a Gantt chart): one row per driver, one bar per stint, coloured by
// compound, across the race laps. Server-rendered SVG like the other article charts, so it is
// in the first HTML, visible to crawlers, and adds no client JS (PERFORMANCE-EXPERT.md).
//
// Colour: the compounds keep Pirelli's convention (soft red, medium yellow, hard white,
// intermediate green, wet blue) because readers already know it; the tones are darkened so they
// read on a white card (validated with the dataviz skill's validate_palette.js: lightness band
// and colour-blind separation pass). The hard tyre stays neutral grey on purpose, which the
// validator flags as "reads grey"; identity is never colour alone: every stint wide enough
// carries its compound letter, the legend names them, and a table view lists every stint.
// Used (scrubbed) sets get a diagonal texture.

export type TyreStint = {
  compound: string; // SOFT | MEDIUM | HARD | INTERMEDIATE | WET
  from: number; // first lap of the stint (1-based)
  to: number; // last lap of the stint
  used?: boolean; // the set had laps on it before the stint
};

export type TyreStrategyRow = {
  code: string;
  finish?: number | null; // classified position; null/undefined when not classified
  status?: string; // e.g. "DNF" when not classified
  stints: TyreStint[];
};

export type TyreStrategyChartSpec = {
  type: 'tyre_strategy';
  title: string;
  note?: string;
  totalLaps: number;
  rows: TyreStrategyRow[];
  labels?: {
    lap?: string;
    used?: string;
    table?: string;
    driver?: string;
    stint?: string;
    compound?: string;
    laps?: string;
    compounds?: Record<string, string>; // localized compound names, keyed SOFT | MEDIUM | ...
  };
};

const COMPOUND: Record<string, { fill: string; ink: string; letter: string; name: string }> = {
  SOFT: { fill: '#D42A1F', ink: '#FFFFFF', letter: 'S', name: 'Soft' },
  MEDIUM: { fill: '#D9A300', ink: 'var(--text-1)', letter: 'M', name: 'Medium' },
  HARD: { fill: '#8E979F', ink: '#FFFFFF', letter: 'H', name: 'Hard' },
  INTERMEDIATE: { fill: '#2E8B2E', ink: '#FFFFFF', letter: 'I', name: 'Intermediate' },
  WET: { fill: '#1F5FA8', ink: '#FFFFFF', letter: 'W', name: 'Wet' },
};
const UNKNOWN = { fill: 'var(--text-3)', ink: '#FFFFFF', letter: '?', name: 'Unknown' };

function compoundOf(c: string) {
  return COMPOUND[c?.toUpperCase()] ?? UNKNOWN;
}

export default function TyreStrategyChart({ spec }: { spec: TyreStrategyChartSpec }) {
  const { title, note, totalLaps, rows } = spec;
  if (!rows || rows.length === 0 || !totalLaps) return null;
  const L = {
    lap: 'Lap',
    used: 'Used set',
    table: 'Show the data',
    driver: 'Driver',
    stint: 'Stint',
    compound: 'Compound',
    laps: 'Laps',
    ...spec.labels,
  };
  const nameOf = (c: string) => L.compounds?.[c.toUpperCase()] ?? compoundOf(c).name;

  const W = 720;
  const labelW = 64;
  const padR = 8;
  const rowH = 22;
  const barH = 14;
  const top = 8;
  const axisH = 24;
  const plotW = W - labelW - padR;
  const H = top + rows.length * rowH + axisH;
  const x = (lap: number) => labelW + (lap / totalLaps) * plotW;
  const ticks: number[] = [];
  for (let t = 0; t <= totalLaps; t += 10) ticks.push(t);
  // Last lap gets its own tick unless it would collide with the previous one.
  if (totalLaps - ticks[ticks.length - 1] >= 5) ticks.push(totalLaps);
  else ticks[ticks.length - 1] = totalLaps;

  const present = Array.from(new Set(rows.flatMap((r) => r.stints.map((s) => s.compound.toUpperCase()))));
  const order = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];
  const legend = order.filter((c) => present.includes(c));
  const anyUsed = rows.some((r) => r.stints.some((s) => s.used));

  return (
    <figure className="my-10">
      <figcaption className="mb-3">
        <span className="block text-[17px] font-semibold text-[color:var(--text-1)]">{title}</span>
      </figcaption>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 mb-3 p-0 list-none font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)]">
        {legend.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" rx="3" fill={compoundOf(c).fill} /></svg>
            {nameOf(c)}
          </li>
        ))}
        {anyUsed && (
          <li className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden="true">
              <rect width="12" height="12" rx="3" fill="var(--text-3)" />
              <rect width="12" height="12" rx="3" fill="url(#tyre-used)" />
            </svg>
            {L.used}
          </li>
        )}
      </ul>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          role="img"
          aria-label={title}
          className="block min-w-[560px] font-mono tabular-nums"
        >
          <defs>
            <pattern id="tyre-used" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="#FFFFFF" strokeWidth="1.6" strokeOpacity="0.55" />
            </pattern>
          </defs>

          {/* recessive lap grid */}
          {ticks.map((t) => (
            <line key={t} x1={x(t)} x2={x(t)} y1={top - 2} y2={top + rows.length * rowH} stroke="var(--border-subtle)" strokeWidth="1" />
          ))}

          {rows.map((r, i) => {
            const cy = top + i * rowH + rowH / 2;
            const pos = r.finish ? String(r.finish).padStart(2, ' ') : r.status ?? '—';
            return (
              <g key={r.code}>
                <text x={4} y={cy + 4} fontSize="11" fill="var(--text-3)">{pos}</text>
                <text x={28} y={cy + 4} fontSize="11.5" fontWeight="600" fill="var(--text-1)">{r.code}</text>
                {r.stints.map((s, j) => {
                  const c = compoundOf(s.compound);
                  // 2px surface gap between consecutive stints
                  const x0 = x(s.from - 1) + (j > 0 ? 1 : 0);
                  const x1 = x(s.to) - (j < r.stints.length - 1 ? 1 : 0);
                  const w = Math.max(1, x1 - x0);
                  const laps = s.to - s.from + 1;
                  return (
                    <g key={j}>
                      <title>{`${r.code} · ${L.stint} ${j + 1} · ${nameOf(s.compound)}${s.used ? ` (${L.used.toLowerCase()})` : ''} · ${L.laps} ${s.from}–${s.to} (${laps})`}</title>
                      <rect x={x0} y={cy - barH / 2} width={w} height={barH} rx="4" fill={c.fill} />
                      {s.used && <rect x={x0} y={cy - barH / 2} width={w} height={barH} rx="4" fill="url(#tyre-used)" />}
                      {w >= 20 && (
                        <text x={x0 + w / 2} y={cy + 3.8} fontSize="10" fontWeight="700" textAnchor="middle" fill={c.ink}>
                          {c.letter}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* lap axis */}
          {ticks.map((t) => (
            <text key={t} x={x(t)} y={H - 6} fontSize="10.5" textAnchor="middle" fill="var(--text-2)">{t}</text>
          ))}
          <text x={4} y={H - 6} fontSize="10.5" fill="var(--text-3)">{L.lap}</text>
        </svg>
      </div>

      {note && <p className="mt-3 mb-0 text-[13px] leading-[1.5] text-[color:var(--text-2)]">{note}</p>}

      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)]">{L.table}</summary>
        <table className="mt-2 w-full border-collapse font-mono text-[12px] tabular-nums">
          <thead>
            <tr className="text-left text-[color:var(--text-2)]">
              <th className="py-1 pr-3 font-normal">{L.driver}</th>
              <th className="py-1 pr-3 font-normal">{L.stint}</th>
              <th className="py-1 pr-3 font-normal">{L.compound}</th>
              <th className="py-1 font-normal">{L.laps}</th>
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((r) =>
              r.stints.map((s, j) => (
                <tr key={`${r.code}-${j}`} className="border-t border-[color:var(--border-subtle)] text-[color:var(--text-1)]">
                  <td className="py-1 pr-3">{j === 0 ? r.code : ''}</td>
                  <td className="py-1 pr-3">{j + 1}</td>
                  <td className="py-1 pr-3">{nameOf(s.compound)}{s.used ? ` (${L.used.toLowerCase()})` : ''}</td>
                  <td className="py-1">{s.from}–{s.to} ({s.to - s.from + 1})</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
