const LINES = [
  { d: "M-20 120C120 120 150 300 300 300S470 130 640 150", c: "var(--c-cyan)", w: 3 },
  { d: "M-20 210C100 210 170 120 300 150S480 330 640 300", c: "#9cc4ff", w: 2 },
  { d: "M-20 330C140 330 160 210 300 222S460 250 640 226", c: "var(--c-blue)", w: 3 },
  { d: "M-20 400C120 420 190 300 300 300S500 410 640 380", c: "#3b5fa8", w: 2 },
];
const NODES = [
  { x: 300, y: 300, r: 15, c: "var(--c-cyan)" }, { x: 300, y: 150, r: 9, c: "#9cc4ff" }, { x: 300, y: 222, r: 6, c: "#ffffff" },
  { x: 127, y: 190, r: 7, c: "#ffffff" }, { x: 437, y: 231, r: 10, c: "#ffffff" }, { x: 520, y: 161, r: 6, c: "var(--c-cyan)" },
];

/** Caminhos diferentes que se cruzam em pessoas. Decorativo. */
export function FlowArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 460" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      {LINES.map((l, i) => (
        <path key={l.d} d={l.d} pathLength={1} fill="none" stroke={l.c} strokeWidth={l.w} strokeLinecap="round"
          className="flow-line" style={{ "--d": `${i * 0.15}s` } as React.CSSProperties} />
      ))}
      {NODES.map((n, i) => (
        <g key={`${n.x}-${n.y}`} className="flow-node" style={{ "--d": `${0.9 + i * 0.1}s` } as React.CSSProperties}>
          <circle cx={n.x} cy={n.y} r={n.r + 7} fill={n.c} opacity="0.18" />
          <circle cx={n.x} cy={n.y} r={n.r} fill={n.c} />
        </g>
      ))}
    </svg>
  );
}
