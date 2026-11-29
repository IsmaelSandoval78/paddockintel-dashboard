// Track dominance map: the circuit drawn from our own position data (scripts/track_dominance_spec.py,
// never F1's official map), split into equal-length mini-sectors, each coloured by the driver who
// was quickest through it on the laps compared. Server-rendered SVG, no client JS.
//
// Colours: three driver slots validated with the dataviz skill's validate_palette.js on a white
// card (lightness, chroma, colour-blind separation and contrast all pass). Mini-sectors closer than
// the spec's threshold are drawn in neutral grey as ties: at ~4 samples a second, smaller
// margins are within measurement error. Identity is never colour alone: the legend names each
// driver with the count of mini-sectors won, every segment has a hover title, and a table lists
// each mini-sector's winner and margin.

export type TrackDominanceSpec = {
  type: 'track_dominance';
  title: string;
  note?: string;
  threshold: number; // seconds
  drivers: { code: string; lap: string; won: number }[];
  path: [number, number][]; // 0..1000 box, y already flipped for SVG
  segments: { start: number; end: number; winner: number | null; gap: number }[];
  labels?: { tie?: string; table?: string; segment?: string; quickest?: string; margin?: string; won?: string };
};

const SLOTS = ['#0A8FA3', '#E0692A', '#7A5BD6'];
const TIE = 'var(--text-3)';

export default function TrackDominanceMap({ spec }: { spec: TrackDominanceSpec }) {
  const { title, note, drivers, path, segments, threshold } = spec;
  if (!path?.length || !segments?.length || !drivers?.length) return null;
  const L = {
    tie: `Within ${threshold.toFixed(2)}s`,
    table: 'Show the data',
    segment: 'Mini-sector',
    quickest: 'Quickest',
    margin: 'Margin',
    won: 'mini-sectors',
    ...spec.labels,
  };

  const xs = path.map((p) => p[0]);
  const ys = path.map((p) => p[1]);
  const pad = 40;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const w = Math.max(...xs) - Math.min(...xs) + pad * 2;
  const h = Math.max(...ys) - Math.min(...ys) + pad * 2;
  const pts = (a: number, b: number) => path.slice(a, b + 1).map((p) => p.join(',')).join(' ');
  const colour = (winner: number | null) => (winner === null ? TIE : SLOTS[winner] ?? TIE);
  const ties = segments.filter((s) => s.winner === null).length;
  const [sx, sy] = path[0];

  return (
    <figure className="my-10">
      <figcaption className="mb-3">
        <span className="block text-[17px] font-semibold text-[color:var(--text-1)]">{title}</span>
      </figcaption>

      <ul className="flex flex-wrap gap-x-5 gap-y-1 mb-2 p-0 list-none font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)] tabular-nums">
        {drivers.map((d, i) => (
          <li key={d.code} className="flex items-center gap-1.5">
            <svg width="14" height="6" aria-hidden="true"><rect width="14" height="6" rx="3" fill={SLOTS[i]} /></svg>
            <span className="text-[color:var(--text-1)] font-semibold">{d.code}</span> {d.lap} · {d.won} {L.won}
          </li>
        ))}
        {ties > 0 && (
          <li className="flex items-center gap-1.5">
            <svg width="14" height="6" aria-hidden="true"><rect width="14" height="6" rx="3" fill={TIE} /></svg>
            {L.tie} · {ties}
          </li>
        )}
      </ul>

      <svg viewBox={`${minX} ${minY} ${w} ${h}`} width="100%" role="img" aria-label={title} className="block max-h-[520px]">
        {/* track base, then mini-sectors on top with round joins */}
        <polyline points={pts(0, path.length - 1)} fill="none" stroke="var(--border)" strokeWidth="26" strokeLinejoin="round" strokeLinecap="round" />
        {segments.map((s, i) => (
          <polyline key={i} points={pts(s.start, s.end)} fill="none" stroke={colour(s.winner)} strokeWidth="16" strokeLinejoin="round" strokeLinecap="round">
            <title>{`${L.segment} ${i + 1}: ${s.winner === null ? L.tie : drivers[s.winner].code} (+${s.gap.toFixed(3)}s)`}</title>
          </polyline>
        ))}
        {/* start/finish line */}
        <circle cx={sx} cy={sy} r="14" fill="var(--surface)" stroke="var(--text-1)" strokeWidth="4" />
      </svg>

      {note && <p className="mt-3 mb-0 text-[13px] leading-[1.5] text-[color:var(--text-2)]">{note}</p>}

      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)]">{L.table}</summary>
        <table className="mt-2 w-full border-collapse font-mono text-[12px] tabular-nums">
          <thead>
            <tr className="text-left text-[color:var(--text-2)]">
              <th className="py-1 pr-3 font-normal">{L.segment}</th>
              <th className="py-1 pr-3 font-normal">{L.quickest}</th>
              <th className="py-1 font-normal">{L.margin}</th>
            </tr>
          </thead>
          <tbody>
            {segments.map((s, i) => (
              <tr key={i} className="border-t border-[color:var(--border-subtle)] text-[color:var(--text-1)]">
                <td className="py-1 pr-3">{i + 1}</td>
                <td className="py-1 pr-3">{s.winner === null ? L.tie : drivers[s.winner].code}</td>
                <td className="py-1">{s.gap.toFixed(3)}s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
