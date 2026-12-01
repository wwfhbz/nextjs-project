// 换乘小谜题：从 A 站（X 号线）去 B 站（Y 号线），要在哪一站换乘？
// 答对后分两段开：先开 X 号线到换乘站 T，再开 Y 号线到 B。
import { LINES } from "./lines.js";

// 可以从种子复现的随机数（关卡里的谜题每次都一样）
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 站名 → 经过它的线路 id
const LINES_AT = {};
LINES.forEach((l) => l.stations.forEach((n) => (LINES_AT[n] = [...(LINES_AT[n] || []), l.id])));
const lineById = (id) => LINES.find((l) => l.id === id);
export const isTransfer = (name) => (LINES_AT[name] || []).length > 1;

// 所有合适的题目：A、B 都不是换乘站，离换乘站 1–2 站
const CANDIDATES = [];
Object.keys(LINES_AT).filter(isTransfer).sort().forEach((T) => {
  const ids = LINES_AT[T];
  ids.forEach((x) => ids.forEach((y) => {
    if (x === y) return;
    const X = lineById(x), Y = lineById(y);
    const iT = X.stations.indexOf(T), jT = Y.stations.indexOf(T);
    [1, 2].forEach((k1) => [-1, 1].forEach((d1) => [1, 2].forEach((k2) => [-1, 1].forEach((d2) => {
      const iA = iT - d1 * k1, jB = jT + d2 * k2;
      const A = X.stations[iA], B = Y.stations[jB];
      if (!A || !B || isTransfer(A) || isTransfer(B) || A === B) return;
      CANDIDATES.push({ T, x, y, iA, iT, jT, jB });
    }))));
  }));
});

export function makePuzzle(seed) {
  const r = rng(seed);
  const c = CANDIDATES[Math.floor(r() * CANDIDATES.length)];
  const X = lineById(c.x), Y = lineById(c.y);
  // 干扰选项：X 号线或 Y 号线上的其他换乘站（不能同时在 X 和 Y 上，否则也算对）
  const near = (L, i0) => L.stations
    .map((n, i) => ({ n, d: Math.abs(i - i0) }))
    .filter(({ n }) => n !== c.T && isTransfer(n) && !(LINES_AT[n].includes(c.x) && LINES_AT[n].includes(c.y)))
    .sort((p, q) => p.d - q.d)
    .map(({ n }) => n);
  const pool = [...new Set([...near(X, c.iT).slice(0, 2), ...near(Y, c.jT).slice(0, 2)])];
  const wrong = [];
  while (wrong.length < 2 && pool.length) wrong.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const options = [c.T, ...wrong].sort(() => r() - 0.5);
  return {
    seed,
    A: X.stations[c.iA], B: Y.stations[c.jB], T: c.T, x: c.x, y: c.y, options,
    legs: [
      { line: c.x, startIndex: c.iA, dir: Math.sign(c.iT - c.iA), stops: Math.abs(c.iT - c.iA) },
      { line: c.y, startIndex: c.jT, dir: Math.sign(c.jB - c.jT), stops: Math.abs(c.jB - c.jT) },
    ],
  };
}

export const linesAt = (name) => LINES_AT[name] || [];
