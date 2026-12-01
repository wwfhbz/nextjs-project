// 换乘谜题里的合肥地铁线网图：按真实车站位置画，镜头对准起点、终点和几个候选换乘站
import { GEO } from "../lib/geo";
import { LINES } from "../lib/lines";

const P = (name) => {
  const g = GEO[name];
  if (!g) return null;
  return [(g[1] - 117) * 1000 * 0.85, (32.1 - g[0]) * 1000]; // 经度按纬度 31.8° 缩放，图不变形
};

export default function NetMap({ puzzle, wrong = [], solved = false, onPick }) {
  const focus = [puzzle.A, puzzle.B, ...puzzle.options].map(P).filter(Boolean);
  const xs = focus.map((p) => p[0]), ys = focus.map((p) => p[1]);
  let minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const padX = Math.max(14, (maxX - minX) * 0.25), padY = Math.max(14, (maxY - minY) * 0.3);
  minX -= padX; maxX += padX; minY -= padY; maxY += padY;
  // 至少保持 4:3，手机上也看得清
  const w = Math.max(maxX - minX, (maxY - minY) * 1.2), h = Math.max(maxY - minY, w * 0.62);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const vb = [cx - w / 2, cy - h / 2, w, h];
  const k = w / 100; // 图上 1 个“单位”的大小，用来定圆点和字号

  const hot = (id) => id === puzzle.x || id === puzzle.y;
  const label = (name, color, dy = -2.6) => {
    const p = P(name);
    return (
      <text x={p[0]} y={p[1] + dy * k} textAnchor="middle" fontSize={2.6 * k} fontWeight="900"
        fill={color} stroke="#fff" strokeWidth={0.7 * k} paintOrder="stroke">{name}</text>
    );
  };

  return (
    <svg className="netmap" viewBox={vb.join(" ")} role="img" aria-label="合肥地铁线网图">
      <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill="#f8fbff" />
      {LINES.map((l) => (
        <polyline key={l.id} fill="none" stroke={l.color} strokeLinejoin="round" strokeLinecap="round"
          strokeWidth={(hot(l.id) ? 1.6 : 0.9) * k} opacity={hot(l.id) ? 1 : 0.22}
          points={l.stations.map(P).filter(Boolean).map((p) => p.join(",")).join(" ")} />
      ))}
      {LINES.filter((l) => hot(l.id)).map((l) => l.stations.map((n) => {
        const p = P(n);
        return p && <circle key={l.id + n} cx={p[0]} cy={p[1]} r={0.75 * k} fill="#fff" stroke={l.color} strokeWidth={0.4 * k} />;
      }))}
      {/* 线路号标签 */}
      {[puzzle.x, puzzle.y].map((id, i) => {
        const l = LINES.find((q) => q.id === id);
        const p = P(i === 0 ? puzzle.A : puzzle.B);
        return (
          <g key={id}>
            <circle cx={p[0] + (i ? 4 : -4) * k} cy={p[1] + 4 * k} r={2.2 * k} fill={l.color} />
            <text x={p[0] + (i ? 4 : -4) * k} y={p[1] + 4.9 * k} textAnchor="middle" fontSize={2.6 * k} fontWeight="900" fill="#fff">{id}</text>
          </g>
        );
      })}
      {/* 候选换乘站：黄色圈，可以直接点 */}
      {puzzle.options.map((n, i) => {
        const p = P(n);
        const bad = wrong.includes(n), good = solved && n === puzzle.T;
        return (
          <g key={n} className="netmap-opt" onClick={() => onPick && !bad && onPick(n)} style={{ cursor: "pointer" }}>
            <circle cx={p[0]} cy={p[1]} r={2.6 * k} fill={good ? "#22c55e" : bad ? "#fecaca" : "#fde047"} stroke="#1d2a4d" strokeWidth={0.45 * k}
              className={!bad && !good ? "pulse-ring" : ""} />
            <text x={p[0]} y={p[1] + 0.95 * k} textAnchor="middle" fontSize={2.6 * k} fontWeight="900" fill="#1d2a4d">{good ? "✓" : bad ? "✗" : i + 1}</text>
            {label(n, "#1d2a4d", -3.6)}
          </g>
        );
      })}
      {/* 起点、终点 */}
      {[[puzzle.A, "#16a34a", "起"], [puzzle.B, "#dc2626", "终"]].map(([n, col, t]) => {
        const p = P(n);
        return (
          <g key={t}>
            <circle cx={p[0]} cy={p[1]} r={2.8 * k} fill={col} stroke="#fff" strokeWidth={0.6 * k} />
            <text x={p[0]} y={p[1] + 1 * k} textAnchor="middle" fontSize={2.8 * k} fontWeight="900" fill="#fff">{t}</text>
            {label(n, col, -4)}
          </g>
        );
      })}
    </svg>
  );
}
