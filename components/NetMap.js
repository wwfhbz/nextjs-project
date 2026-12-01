// 换乘挑战里的合肥地铁线网图：按真实车站位置画
// from 起点、to 目的地、here 现在在哪；route（可选）= 推荐路线，画粗线并标出换乘站
import { GEO } from "../lib/geo";
import { LINES } from "../lib/lines";

const P = (name) => {
  const g = GEO[name];
  if (!g) return null;
  return [(g[1] - 117) * 1000 * 0.85, (32.1 - g[0]) * 1000]; // 经度按纬度 31.8° 缩放，图不变形
};
// 一段路线经过的车站
function legStations(leg) {
  const s = LINES.find((l) => l.id === leg.line).stations;
  const a = s.indexOf(leg.from), b = s.indexOf(leg.to);
  return a <= b ? s.slice(a, b + 1) : s.slice(b, a + 1).reverse();
}

export default function NetMap({ from, to, here, route }) {
  const legs = route ? route.legs : [];
  const routeNames = legs.flatMap(legStations);
  const focus = [from, to, here, ...routeNames].filter(Boolean).map(P).filter(Boolean);
  const xs = focus.map((p) => p[0]), ys = focus.map((p) => p[1]);
  let minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const padX = Math.max(14, (maxX - minX) * 0.22), padY = Math.max(14, (maxY - minY) * 0.25);
  minX -= padX; maxX += padX; minY -= padY; maxY += padY;
  // 至少保持 4:3，手机上也看得清
  const w = Math.max(maxX - minX, (maxY - minY) * 1.2), h = Math.max(maxY - minY, w * 0.62);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const vb = [cx - w / 2, cy - h / 2, w, h];
  const k = w / 100; // 图上 1 个“单位”的大小，用来定圆点和字号

  const label = (name, color, dy = -2.6, size = 2.6) => {
    const p = P(name);
    return p && (
      <text x={p[0]} y={p[1] + dy * k} textAnchor="middle" fontSize={size * k} fontWeight="900"
        fill={color} stroke="#fff" strokeWidth={0.7 * k} paintOrder="stroke">{name}</text>
    );
  };
  const transfers = legs.slice(1).map((l) => l.from);

  return (
    <svg className="netmap" viewBox={vb.join(" ")} role="img" aria-label="合肥地铁线网图">
      <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill="#f8fbff" />
      {LINES.map((l) => (
        <polyline key={l.id} fill="none" stroke={l.color} strokeLinejoin="round" strokeLinecap="round"
          strokeWidth={0.9 * k} opacity={route ? 0.25 : 0.85}
          points={l.stations.map(P).filter(Boolean).map((p) => p.join(",")).join(" ")} />
      ))}
      {/* 线路号：画在线上离镜头中心最近的车站旁 */}
      {LINES.map((l) => {
        let bestP = null, bd = Infinity;
        l.stations.forEach((n) => {
          const p = P(n);
          if (!p || p[0] < vb[0] || p[0] > vb[0] + vb[2] || p[1] < vb[1] || p[1] > vb[1] + vb[3]) return;
          const d = Math.hypot(p[0] - cx, p[1] - cy);
          if (d < bd) { bd = d; bestP = p; }
        });
        return bestP && (
          <g key={"n" + l.id} opacity={route && !legs.some((g) => g.line === l.id) ? 0.35 : 1}>
            <circle cx={bestP[0] + 3 * k} cy={bestP[1] + 3 * k} r={2 * k} fill={l.color} />
            <text x={bestP[0] + 3 * k} y={bestP[1] + 3.9 * k} textAnchor="middle" fontSize={2.5 * k} fontWeight="900" fill="#fff">{l.id}</text>
          </g>
        );
      })}
      {/* 推荐路线 */}
      {legs.map((g, i) => {
        const col = LINES.find((l) => l.id === g.line).color;
        const pts = legStations(g).map(P).filter(Boolean);
        return (
          <g key={"leg" + i}>
            <polyline fill="none" stroke={col} strokeWidth={2 * k} strokeLinejoin="round" strokeLinecap="round"
              points={pts.map((p) => p.join(",")).join(" ")} />
            {pts.map((p, j) => <circle key={j} cx={p[0]} cy={p[1]} r={0.75 * k} fill="#fff" stroke={col} strokeWidth={0.4 * k} />)}
          </g>
        );
      })}
      {transfers.map((n) => {
        const p = P(n);
        return p && (
          <g key={"t" + n}>
            <circle cx={p[0]} cy={p[1]} r={2.4 * k} fill="#fde047" stroke="#1d2a4d" strokeWidth={0.45 * k} />
            <text x={p[0]} y={p[1] + 0.95 * k} textAnchor="middle" fontSize={2.4 * k} fontWeight="900" fill="#1d2a4d">换</text>
            {label(n, "#1d2a4d", -3.6)}
          </g>
        );
      })}
      {/* 起点、目的地 */}
      {[[from, "#16a34a", "起"], [to, "#dc2626", "终"]].map(([n, col, t]) => {
        const p = P(n);
        return p && (
          <g key={t}>
            <circle cx={p[0]} cy={p[1]} r={2.8 * k} fill={col} stroke="#fff" strokeWidth={0.6 * k} />
            <text x={p[0]} y={p[1] + 1 * k} textAnchor="middle" fontSize={2.8 * k} fontWeight="900" fill="#fff">{t}</text>
            {label(n, col, -4)}
          </g>
        );
      })}
      {/* 现在的位置 */}
      {here && here !== from && here !== to && P(here) && (
        <g>
          <circle cx={P(here)[0]} cy={P(here)[1]} r={3 * k} fill="#2563eb" stroke="#fff" strokeWidth={0.6 * k} className="pulse-ring" />
          <text x={P(here)[0]} y={P(here)[1] + 1.1 * k} textAnchor="middle" fontSize={3 * k}>🚇</text>
          {label(here, "#2563eb", 5.6)}
        </g>
      )}
    </svg>
  );
}
