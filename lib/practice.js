import { buildTrip } from "./lines.js";

// 同一个车站的正反向进站分别计纪录。练习不计星、金币或排行榜。
const key = t => "metro-rush-practice-v1:" + [t.lineId, t.startIndex, t.dir].join(":");
export function practiceTrip(line, index, dir) {
  const start = Math.max(0, Math.min(line.stations.length - 1, index));
  const d = start === 0 ? 1 : start === line.stations.length - 1 ? -1 : dir;
  const trip = buildTrip(line, start, d, 1);
  Object.assign(trip.segs[0], { vip: null, late: false, event: null, limit: null });
  return trip;
}
export function bestError(trip) {
  try {
    const raw = localStorage.getItem(key(trip));
    if (raw && Number.isFinite(Number(raw)) && Number(raw) >= 0) return Number(raw);
  } catch {}
  return null;
}
export function recordPractice(trip, result) {
  const previous = bestError(trip);
  const error = Math.abs(result.err);
  if (result.missed || !Number.isFinite(error) || (previous !== null && error >= previous)) return { previous };
  try { localStorage.setItem(key(trip), String(error)); }
  catch { return { previous, unsaved: true }; }
  return { previous, improved: true };
}
