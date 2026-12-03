// 换乘挑战：司机护送乘客去目的地。孩子自己选线路、方向、在哪一站换乘。
// 线网上的“状态”= (车站, 线路, 方向)。代价：坐一站 1，换乘一次 TRANSFER_COST。
import { LINES } from "./lines.js";

export const TRANSFER_COST = 4;
const lineById = (id) => LINES.find((l) => l.id === id);
const LINES_AT = {};
LINES.forEach((l) => l.stations.forEach((n, i) => (LINES_AT[n] = [...(LINES_AT[n] || []), { id: l.id, i }])));
export const linesAt = (name) => (LINES_AT[name] || []).map((x) => x.id);
export const isTransfer = (name) => linesAt(name).length > 1;
const idxOn = (name, id) => lineById(id).stations.indexOf(name);
export const terminalOf = (id, dir) => { const s = lineById(id).stations; return dir > 0 ? s[s.length - 1] : s[0]; };

// 从每个状态到终点的最少代价（从终点倒着算），每个任务算一次
export function costToGo(dest) {
  const INF = 1e9;
  const best = new Map(); // key "站|线|方向" → 代价
  const key = (n, id, d) => `${n}|${id}|${d}`;
  // 在终点下车代价为 0：任何到达终点的状态
  const queue = [];
  for (const { id } of LINES_AT[dest]) for (const d of [1, -1]) { best.set(key(dest, id, d), 0); queue.push([0, dest, id, d]); }
  // 简单的 Dijkstra（图很小，用排序数组就够）
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, n, id, d] = queue.shift();
    if (c > (best.get(key(n, id, d)) ?? INF)) continue;
    // 倒推 1：上一站沿同一条线、同方向开过来
    const L = lineById(id), i = L.stations.indexOf(n), prev = L.stations[i - d];
    if (prev) relax(prev, id, d, c + 1);
    // 倒推 2：在 n 站从别的线/方向换乘到 (id, d)
    for (const o of LINES_AT[n]) for (const od of [1, -1]) {
      if (o.id === id && od === d) continue;
      relax(n, o.id, od, c + (o.id === id ? TRANSFER_COST : TRANSFER_COST));
    }
  }
  function relax(n, id, d, c) {
    const k = key(n, id, d);
    if (c < (best.get(k) ?? INF)) { best.set(k, c); queue.push([c, n, id, d]); }
  }
  return {
    // 在 n 站坐 (id, d) 方向的车，到终点还要多少代价（这个方向开不出去就是无穷大）
    ride: (n, id, d) => best.get(key(n, id, d)) ?? INF,
    // 站在 n 站（还没上车），最好的选择是多少
    at: (n) => (n === dest ? 0 : Math.min(...LINES_AT[n].flatMap((o) => [1, -1].map((d) => best.get(key(n, o.id, d)) ?? INF)))),
  };
}

// 最佳路线：每一段 { line, dir, from, to, stops }
// 正向 Dijkstra：状态 (站, 线, 方向)，上车不花代价，坐一站 1，换乘 TRANSFER_COST
export function bestRoute(from, dest) {
  if (from === dest) return { legs: [], stops: 0, transfers: 0 };
  const key = (n, id, d) => `${n}|${id}|${d}`;
  const dist = new Map(), prev = new Map(), queue = [];
  const push = (n, id, d, c, p) => {
    const k = key(n, id, d);
    if (c < (dist.get(k) ?? Infinity)) { dist.set(k, c); prev.set(k, p); queue.push([c, n, id, d]); }
  };
  for (const o of LINES_AT[from]) for (const d of [1, -1]) push(from, o.id, d, 0, null);
  let end = null;
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, n, id, d] = queue.shift();
    const k = key(n, id, d);
    if (c > dist.get(k)) continue;
    if (n === dest) { end = k; break; }
    const L = lineById(id), next = L.stations[L.stations.indexOf(n) + d];
    if (next) push(next, id, d, c + 1, k);
    if (n !== from) for (const o of LINES_AT[n]) for (const od of [1, -1]) {
      if (o.id !== id) push(n, o.id, od, c + TRANSFER_COST, k);
    }
  }
  // 倒着拼出每一段
  const states = [];
  for (let k = end; k; k = prev.get(k)) { const [n, id, d] = k.split("|"); states.unshift({ n, id: +id || id, d: +d }); }
  const legs = [];
  for (const s of states) {
    const last = legs[legs.length - 1];
    if (last && last.line === s.id && last.dir === s.d) { if (s.n !== last.to) { last.to = s.n; last.stops++; } }
    else legs.push({ line: s.id, dir: s.d, from: s.n, to: s.n, stops: 0 });
  }
  return { legs, stops: legs.reduce((s, l) => s + l.stops, 0), transfers: legs.length - 1 };
}

// 孩子在 n 站能选的车：每条线的两个方向（终点站只有一个方向）
export function choicesAt(n) {
  return LINES_AT[n].flatMap(({ id, i }) => {
    const L = lineById(id);
    return [1, -1].filter((d) => L.stations[i + d]).map((d) => ({ line: id, dir: d, terminal: terminalOf(id, d) }));
  });
}

// ---------- 任务 ----------
// 12 个故事任务：乘客、出发站、目的地、故事、送到后的目的地卡片
export const STORY_MISSIONS = [
  { id: "s1", from: "天鹅湖", to: "合肥火车站", who: "🎒", name: "乐乐", story: "我要去合肥火车站接奶奶！", card: "🚄 合肥站：坐火车去远方" },
  { id: "s2", from: "大蜀山", to: "包公园", who: "👴", name: "王爷爷", story: "我想去包公园看看包公祠。", card: "⚖️ 包公园：包公清正廉洁的故事" },
  { id: "s3", from: "合肥南站", to: "省博物院", who: "👧", name: "朵朵", story: "听说省博物院有好大的青铜鼎！", card: "🏺 省博物院：安徽的老宝贝" },
  { id: "s4", from: "三孝口", to: "量子科学中心", who: "🧑‍🔬", name: "李博士", story: "我要去量子科学中心做实验。", card: "⚛️ 量子科学中心：合肥是科学城" },
  { id: "s5", from: "翡翠公园", to: "大东门", who: "👩", name: "张阿姨", story: "我要去大东门买东西。", card: "🛍️ 大东门：老合肥的热闹地方" },
  { id: "s6", from: "骆岗", to: "图书馆", who: "📚", name: "小明", story: "周末去图书馆看书！", card: "📖 合肥市图书馆：书的海洋" },
  { id: "s7", from: "合肥西站", to: "滨湖会展中心", who: "🧳", name: "陈叔叔", story: "我要去滨湖会展中心参加展会。", card: "🏢 滨湖会展中心：大型展览馆" },
  { id: "s8", from: "海棠", to: "大蜀山", who: "🧒", name: "豆豆", story: "我们全家去大蜀山爬山！", card: "⛰️ 大蜀山：合肥城里的山" },
  { id: "s9", from: "南岗", to: "合肥南站", who: "👵", name: "刘奶奶", story: "我要去合肥南站坐高铁看孙子。", card: "🚅 合肥南站：高铁通往全国" },
  { id: "s10", from: "龙岗", to: "天鹅湖", who: "📷", name: "摄影师小周", story: "天鹅湖边拍照最好看！", card: "🦢 天鹅湖：政务区的大湖" },
  { id: "s11", from: "瑶海公园", to: "合肥大剧院", who: "🎻", name: "小提琴手", story: "今晚在大剧院演出，不能迟到！", card: "🎭 合肥大剧院：看演出的地方" },
  { id: "s12", from: "撮镇", to: "骆岗", who: "✈️", name: "航空迷乐乐", story: "我要去骆岗公园看飞机！", card: "🛩️ 骆岗公园：以前是飞机场" },
];

// 出发前司机都会先听一遍路线讲解，路上凭记忆开。freeHint：忘了路线时听提示不扣星
export const DIFFICULTY = {
  easy: { label: "简单", stars: "⭐", freeHint: true, maxTransfers: 1, maxStops: 9, desc: "换乘 1 次 · 忘了可以免费听提示" },
  medium: { label: "中等", stars: "⭐⭐", freeHint: false, maxTransfers: 1, maxStops: 18, desc: "换乘 1 次 · 路更长，听提示要扣星" },
  hard: { label: "困难", stars: "⭐⭐⭐", freeHint: false, maxTransfers: 2, maxStops: 24, desc: "换乘 2 次 · 考验记性" },
};
export function difficultyOf(route) {
  if (route.transfers >= 2) return "hard";
  return route.stops <= DIFFICULTY.easy.maxStops ? "easy" : "medium";
}

const PASSENGERS = [["🎒", "乐乐"], ["👧", "朵朵"], ["👴", "王爷爷"], ["👵", "刘奶奶"], ["🧒", "豆豆"], ["👩", "张阿姨"], ["🧑", "小周"], ["🧳", "陈叔叔"]];
// 随机任务：两个不是换乘站的站，按难度挑换乘次数和站数合适的
export function randomMission(level, seed = Math.random()) {
  let r = seed * 9301 + 49297;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  const D = DIFFICULTY[level];
  const all = Object.keys(LINES_AT).filter((n) => !isTransfer(n));
  for (let k = 0; k < 400; k++) {
    const from = all[Math.floor(rnd() * all.length)], to = all[Math.floor(rnd() * all.length)];
    if (from === to) continue;
    const route = bestRoute(from, to);
    const want = level === "hard" ? route.transfers === 2 : route.transfers === 1;
    const minStops = level === "easy" ? 3 : level === "medium" ? DIFFICULTY.easy.maxStops + 1 : 6;
    if (!want || route.stops > D.maxStops || route.stops < minStops) continue;
    const [who, name] = PASSENGERS[Math.floor(rnd() * PASSENGERS.length)];
    return { id: `r-${from}-${to}`, from, to, who, name, story: `我要去${to}，麻烦司机送我一程！`, card: null, level };
  }
  return { ...STORY_MISSIONS[0], level };
}

export function missionLevel(m) {
  return m.level || difficultyOf(bestRoute(m.from, m.to));
}

// ---------- 走错路判断 ----------
// 选的车比最好的选择差这么多才算走错（差一点点的绕路不算）
const SLACK = 2;
// 在 at 站选了 (line, dir)：好不好？
export function judgeChoice(C, at, line, dir) {
  const c = C.ride(at, line, dir), best = C.at(at);
  if (c <= best + SLACK) return { ok: true };
  // 同一条线、另一个方向更好 → 坐反了；否则是坐错线
  const other = C.ride(at, line, -dir);
  return { ok: false, why: other <= best + SLACK ? "dir" : "line" };
}
// 坐 (line, dir) 停在 n 站：继续坐、下车换乘各要多少代价
function stayOrOff(C, n, line, dir) {
  const L = lineById(line), next = L.stations[L.stations.indexOf(n) + dir];
  const stay = next ? C.ride(next, line, dir) + 1 : Infinity;
  let off = Infinity;
  for (const o of LINES_AT[n]) for (const d of [1, -1]) {
    if (o.id === line) continue;
    const L2 = lineById(o.id), nx = L2.stations[L2.stations.indexOf(n) + d];
    if (nx) off = Math.min(off, C.ride(nx, o.id, d) + 1 + TRANSFER_COST);
  }
  return { stay, off };
}
// 在换乘站选“继续坐”：是不是错过了换乘
export function judgeStay(C, n, line, dir) {
  const { stay, off } = stayOrOff(C, n, line, dir);
  return stay <= off + SLACK ? { ok: true } : { ok: false, why: "transfer" };
}
// 在换乘站选“下车换乘”：这站是不是根本不用下车
export function judgeOff(C, n, line, dir) {
  const { stay, off } = stayOrOff(C, n, line, dir);
  return off <= stay + SLACK ? { ok: true } : { ok: false, why: "stay" };
}
// 最好的那个选择（简单难度高亮用）
export function bestChoice(C, at) {
  let pick = null;
  for (const ch of choicesAt(at)) {
    const c = C.ride(at, ch.line, ch.dir);
    if (!pick || c < pick.c) pick = { ...ch, c };
  }
  return pick;
}
// 从 at 站出发，乘客把整条路线说出来（第二次走错后直接告诉司机）
export function sayPlan(from, dest) {
  const r = bestRoute(from, dest);
  return r.legs.map((l, i) =>
    `${i === 0 ? "先" : "然后"}坐${l.line}号线，往${terminalOf(l.line, l.dir)}方向，坐${l.stops}站到${l.to}${l.to === dest ? "" : "下车换乘"}`
  ).join("，") + "。";
}

// 出发前的路线讲解：一步一句，给小朋友记在脑子里
// 返回 [{ line, text: [普通字, {b: 重点字}...], speech }]
const NUM = ["一", "二", "三", "四", "五", "六"];
export function routeSteps(from, dest) {
  const r = bestRoute(from, dest), out = [];
  r.legs.forEach((l, i) => {
    const term = terminalOf(l.line, l.dir);
    out.push(i === 0
      ? { line: l.line, icon: "🚉", text: ["在 ", { b: l.from }, " 上车，坐 ", { b: `${l.line}号线` }, "，开往 ", { b: term }, " 方向"],
          speech: `在${l.from}上车，坐${l.line}号线，开往${term}方向。` }
      : { line: l.line, icon: "🔀", text: ["换乘 ", { b: `${l.line}号线` }, "，开往 ", { b: term }, " 方向"],
          speech: `换乘${l.line}号线，开往${term}方向。` });
    const last = l.to === dest;
    out.push({ line: l.line, icon: last ? "🏁" : "🚶", text: ["坐 ", { b: `${l.stops} 站` }, "，到 ", { b: l.to }, last ? " 就到啦！" : " 下车"],
      speech: `坐${l.stops}站，到${l.to}${last ? "，就到啦！" : "下车。"}` });
  });
  return out.map((st, i) => ({ ...st, speech: `第${NUM[i] || i + 1}步，${st.speech}` }));
}
// 忘了路线时的提示：只说眼下这一步该怎么做
export function nextHint(C, at, dest, ride) {
  if (ride) {
    const stay = judgeStay(C, at, ride.line, ride.dir).ok;
    if (stay) return `这站不用下车，继续坐${ride.line}号线。`;
  }
  const b = bestChoice(C, at);
  const leg = bestRoute(at, dest).legs[0];
  return `${ride ? "在这站下车，" : ""}坐${b.line}号线，开往${terminalOf(b.line, b.dir)}方向${leg ? `，坐${leg.stops}站到${leg.to}` : ""}。`;
}
