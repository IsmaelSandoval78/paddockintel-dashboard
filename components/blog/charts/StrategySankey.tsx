// Strategy Sankey: how the field split across tyre strategies and which strategy paid. Columns are
// the compound of each stint and then the result band; flow width is the number of drivers.
// The layout is computed here (a handful of nodes per column), so it needs no charting library
// and renders as plain SVG on the server, like the other article charts.
//
// Colour: compound nodes and the flows leaving them use the same compound tones as
// TyreStrategyChart (validated there); result nodes are neutral. Every node carries its label and
// count, every flow has a hover title listing its drivers, and a table repeats each driver's path.

export type StrategySankeySpec = {
  type: 'strategy_sankey';
  title: string;
  note?: string;
  stages: string[]; // column headings, e.g. ["Start", "Stint 2", "Stint 3", "Result"]
  results: string[]; // result bands in display order, e.g. ["Podium", "Points", "No points", "Retired"]
  paths: { code: string; nodes: (string | null)[] }[]; // one entry per stage; null = no such stint
  labels?: { table?: string; driver?: string; path?: string; drivers?: string };
};

const COMPOUND: Record<string, { fill: string; name: string }> = {
  SOFT: { fill: '#D42A1F', name: 'Soft' },
  MEDIUM: { fill: '#D9A300', name: 'Medium' },
  HARD: { fill: '#8E979F', name: 'Hard' },
  INTERMEDIATE: { fill: '#2E8B2E', name: 'Intermediate' },
  WET: { fill: '#1F5FA8', name: 'Wet' },
};
const ORDER = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];

export default function StrategySankey({ spec }: { spec: StrategySankeySpec }) {
  const { title, note, stages, results, paths } = spec;
  if (!paths?.length || !stages?.length) return null;
  const L = { table: 'Show the data', driver: 'Driver', path: 'Strategy and result', drivers: 'drivers', ...spec.labels };
  const last = stages.length - 1;

  // nodes per column, in fixed order
  const cols: string[][] = stages.map((_, c) => {
    const present = new Set(paths.map((p) => p.nodes[c]).filter((n): n is string => !!n));
    return c === last ? results.filter((r) => present.has(r)) : ORDER.filter((k) => present.has(k));
  });
  const count = (c: number, n: string) => paths.filter((p) => p.nodes[c] === n).length;

  const W = 720, unit = 13, gap = 14, nodeW = 14, top = 28;
  const colX = (c: number) => 70 + (c * (W - 70 - 150)) / last;
  const colH = cols.map((ns, c) => ns.reduce((h, n) => h + count(c, n) * unit, 0) + gap * (ns.length - 1));
  const H = top + Math.max(...colH) + 8;
  const nodeY: Record<string, number> = {};
  cols.forEach((ns, c) => {
    let y = top + (Math.max(...colH) - colH[c]) / 2;
    ns.forEach((n) => { nodeY[`${c}:${n}`] = y; y += count(c, n) * unit + gap; });
  });

  // links between consecutive non-null nodes of each path
  type Link = { c0: number; n0: string; c1: number; n1: string; codes: string[] };
  const linkMap = new Map<string, Link>();
  paths.forEach((p) => {
    const seq = p.nodes.map((n, c) => ({ n, c })).filter((x): x is { n: string; c: number } => !!x.n);
    for (let i = 0; i < seq.length - 1; i++) {
      const key = `${seq[i].c}:${seq[i].n}>${seq[i + 1].c}:${seq[i + 1].n}`;
      const l = linkMap.get(key) ?? { c0: seq[i].c, n0: seq[i].n, c1: seq[i + 1].c, n1: seq[i + 1].n, codes: [] };
      l.codes.push(p.code);
      linkMap.set(key, l);
    }
  });
  const links = [...linkMap.values()];
  // stack offsets: outgoing ordered by target position, incoming by source position
  const outOff: Record<string, number> = {}, inOff: Record<string, number> = {};
  const pos = (c: number, n: string) => nodeY[`${c}:${n}`];
  const sorted = [...links].sort((a, b) => pos(a.c1, a.n1) - pos(b.c1, b.n1) || a.c1 - b.c1);
  const geo = new Map<Link, { y0: number; y1: number; h: number }>();
  sorted.forEach((l) => {
    const k0 = `${l.c0}:${l.n0}`; const h = l.codes.length * unit;
    geo.set(l, { y0: pos(l.c0, l.n0) + (outOff[k0] ?? 0), y1: 0, h });
    outOff[k0] = (outOff[k0] ?? 0) + h;
  });
  [...links].sort((a, b) => pos(a.c0, a.n0) - pos(b.c0, b.n0) || a.c0 - b.c0).forEach((l) => {
    const k1 = `${l.c1}:${l.n1}`; const g = geo.get(l)!;
    g.y1 = pos(l.c1, l.n1) + (inOff[k1] ?? 0);
    inOff[k1] = (inOff[k1] ?? 0) + g.h;
  });

  const fillOf = (n: string) => COMPOUND[n]?.fill ?? 'var(--text-3)';
  const nameOf = (n: string) => COMPOUND[n]?.name ?? n;

  return (
    <figure className="my-10">
      <figcaption className="mb-3">
        <span className="block text-[17px] font-semibold text-[color:var(--text-1)]">{title}</span>
      </figcaption>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title} className="block min-w-[560px] font-mono tabular-nums">
          {stages.map((s, c) => (
            <text key={s} x={colX(c) + nodeW / 2} y={14} fontSize="10.5" textAnchor="middle" fill="var(--text-2)" className="uppercase">{s}</text>
          ))}
          {links.map((l, i) => {
            const g = geo.get(l)!;
            const x0 = colX(l.c0) + nodeW, x1 = colX(l.c1), mx = (x0 + x1) / 2;
            const d = `M${x0},${g.y0} C${mx},${g.y0} ${mx},${g.y1} ${x1},${g.y1} L${x1},${g.y1 + g.h} C${mx},${g.y1 + g.h} ${mx},${g.y0 + g.h} ${x0},${g.y0 + g.h} Z`;
            return (
              <path key={i} d={d} fill={fillOf(l.n0)} fillOpacity="0.35" stroke="var(--surface)" strokeWidth="1">
                <title>{`${nameOf(l.n0)} → ${nameOf(l.n1)}: ${l.codes.length} ${L.drivers} (${l.codes.join(', ')})`}</title>
              </path>
            );
          })}
          {cols.map((ns, c) =>
            ns.map((n) => {
              const y = nodeY[`${c}:${n}`]; const h = count(c, n) * unit;
              const isResult = c === last;
              return (
                <g key={`${c}:${n}`}>
                  <rect x={colX(c)} y={y} width={nodeW} height={h} rx="3" fill={isResult ? 'var(--text-2)' : fillOf(n)} />
                  <text x={isResult ? colX(c) + nodeW + 6 : colX(c) - 6} y={y + h / 2 + 4} fontSize="11" textAnchor={isResult ? 'start' : 'end'} fill="var(--text-1)">
                    {isResult ? `${n} · ${count(c, n)}` : `${nameOf(n).charAt(0)} ${count(c, n)}`}
                  </text>
                </g>
              );
            }),
          )}
        </svg>
      </div>
      {note && <p className="mt-3 mb-0 text-[13px] leading-[1.5] text-[color:var(--text-2)]">{note}</p>}
      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--text-2)]">{L.table}</summary>
        <table className="mt-2 w-full border-collapse font-mono text-[12px] tabular-nums">
          <thead>
            <tr className="text-left text-[color:var(--text-2)]">
              <th className="py-1 pr-3 font-normal">{L.driver}</th>
              <th className="py-1 font-normal">{L.path}</th>
            </tr>
          </thead>
          <tbody>
            {paths.map((p) => (
              <tr key={p.code} className="border-t border-[color:var(--border-subtle)] text-[color:var(--text-1)]">
                <td className="py-1 pr-3">{p.code}</td>
                <td className="py-1">{p.nodes.filter(Boolean).map((n, i, a) => (i === a.length - 1 ? n : nameOf(n as string))).join(' → ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
