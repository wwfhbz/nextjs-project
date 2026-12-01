// 本机进度：集站手册、成就、每日挑战成绩（只存在这台设备的浏览器里）
import { LINES, transfersAt } from "./lines";
import { SKINS } from "./skins";

const KEY = "metro-rush-progress-v1";

const empty = () => ({
  visited: {}, // { 线路id: [站名...] }
  trips: 0,
  precise: 0,
  perfect: 0,
  transfers: 0,
  bestPax: 0,
  daily: {}, // { "2026-11-22": { name, passengers, score } }
  unlocked: [], // 成就 id
  coins: 0, // 金币：每上来一位乘客 1 枚
  evo: 0, // 进化到第几代（0 = 老式地铁，4 = 星际地铁），见 lib/skins.js
  skin: "vintage", // 正在开的车型
  maxCombo: 0,
  lateWaits: 0, // 等到迟到乘客的次数
  ontime: 0, // 准点到站的次数
  perfectStarts: 0, // 绿灯后马上起步（完美起步）的次数
  eventsOk: 0, // 处理好区间小事件的次数
  levels: {}, // 闯关：{ 关卡 id: 最多几颗星 }
  vipCards: {}, // 乘客图鉴：{ 乘客类型: 收到几张感谢卡 }
  escorts: 0, // 换乘挑战：送到目的地的次数
  escort: {}, // 换乘挑战故事任务：{ 任务 id: 最多几颗星 }
  escortCards: [], // 送到目的地后收集的目的地卡片（故事任务 id）
  linePos: {}, // 自由模式每条线开到哪了：{ 线路 id: { index 停在第几站, dir 方向 } }
});

// 旧版“换色涂装”的价格：老玩家的进度升级时把这些金币退回去
const OLD_SKIN_PRICES = { night: 300, panda: 800, spring: 1500, ocean: 2500, rainbow: 4000 };

export function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) || {};
    const p = { ...empty(), ...raw };
    // 旧存档：以前默认就是现代地铁，所以老玩家从“现代地铁”起步，不会倒退；买涂装的金币退还
    if (raw.skins && raw.evo === undefined) {
      p.coins += raw.skins.reduce((n, id) => n + (OLD_SKIN_PRICES[id] || 0), 0);
      p.evo = 1;
      p.skin = "modern";
      delete p.skins;
      save(p);
    }
    return p;
  } catch (e) {
    return empty();
  }
}
function save(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {}
}

// 成就：check(p) 为真即解锁
export const ACHIEVEMENTS = [
  { id: "first", icon: "🚇", name: "第一次发车", desc: "完成第一趟行程", check: (p) => p.trips >= 1 },
  { id: "perfect", icon: "🎯", name: "分毫不差", desc: "误差 0.5 米以内停车", check: (p) => p.perfect >= 1 },
  { id: "precise10", icon: "🏅", name: "精准小能手", desc: "累计精准停车 10 次", check: (p) => p.precise >= 10 },
  { id: "precise50", icon: "🏆", name: "精准大师", desc: "累计精准停车 50 次", check: (p) => p.precise >= 50 },
  { id: "pax500", icon: "👨‍👩‍👧", name: "满载而归", desc: "一趟结束时车上有 500 人以上", check: (p) => p.bestPax >= 500 },
  { id: "transfer10", icon: "🔀", name: "换乘达人", desc: "在换乘站停车 10 次", check: (p) => p.transfers >= 10 },
  { id: "allLines", icon: "🗺️", name: "线路探险家", desc: "1–7 号线都开过", check: (p) => LINES.every((l) => (p.visited[l.id] || []).length > 0) },
  { id: "daily3", icon: "📅", name: "天天来开车", desc: "完成 3 次每日挑战", check: (p) => Object.keys(p.daily).length >= 3 },
  { id: "combo4", icon: "🔥", name: "连击王", desc: "连续 4 次精准停车", check: (p) => p.maxCombo >= 4 },
  { id: "doors20", icon: "⏰", name: "准点小达人", desc: "准点到站 20 次", check: (p) => (p.ontime || 0) >= 20 },
  { id: "start10", icon: "🚦", name: "起步小能手", desc: "绿灯一亮就出发，完美起步 10 次", check: (p) => (p.perfectStarts || 0) >= 10 },
  { id: "late5", icon: "🏃", name: "暖心司机", desc: "等到 5 位最后跑来的乘客", check: (p) => p.lateWaits >= 5 },
  { id: "skin1", icon: "🧬", name: "第一次进化", desc: "把列车进化一次", check: (p) => p.evo >= 1 },
  { id: "evo4", icon: "🌌", name: "星际司机", desc: "把列车进化成星际地铁", check: (p) => p.evo >= 4 },
  { id: "vipAll", icon: "💌", name: "乘客的好朋友", desc: "集齐 6 种特殊乘客的感谢卡", check: (p) => Object.keys(p.vipCards || {}).length >= 6 },
  { id: "stars30", icon: "⭐", name: "闯关小明星", desc: "闯关模式拿到 30 颗星", check: (p) => Object.values(p.levels || {}).reduce((n, v) => n + v, 0) >= 30 },
  { id: "puzzle5", icon: "🧭", name: "换乘小达人", desc: "换乘挑战送 5 位乘客到目的地", check: (p) => (p.escorts || 0) >= 5 },
  { id: "escort12", icon: "🗺️", name: "合肥活地图", desc: "收集全部 12 张目的地卡片", check: (p) => (p.escortCards || []).length >= 12 },
  { id: "event10", icon: "🛟", name: "应急小能手", desc: "处理好 10 次区间小事件", check: (p) => p.eventsOk >= 10 },
  ...LINES.map((l) => ({
    id: "line" + l.id, icon: String(l.id), color: l.color, name: `${l.name}全收集`,
    desc: `集齐${l.name}全部 ${l.stations.length} 个车站`,
    check: (p) => (p.visited[l.id] || []).length >= l.stations.length,
  })),
];

// 跑完一趟后记录，返回本次新解锁的成就
export function recordTrip(line, trip, results, dailyKey, name) {
  const p = loadProgress();
  const seen = new Set(p.visited[line.id] || []);
  seen.add(trip.names[0]);
  results.forEach((r) => {
    if (!r.missed) seen.add(r.station);
    if (r.kind === "precise") p.precise += 1;
    if (!r.missed && Math.abs(r.err) <= 0.5) p.perfect += 1;
    if (!r.missed && transfersAt(r.station, line.id).length) p.transfers += 1;
    if (!r.missed && r.bonus >= 15) p.ontime = (p.ontime || 0) + 1;
    if (r.lateBonus) p.lateWaits += 1;
    if (r.start === "perfect") p.perfectStarts = (p.perfectStarts || 0) + 1;
    if (r.event === "ok") p.eventsOk += 1;
    if (r.vipOk) p.vipCards = { ...p.vipCards, [r.vip]: (p.vipCards[r.vip] || 0) + 1 };
    p.maxCombo = Math.max(p.maxCombo, r.combo || 0);
    p.coins += r.coins || 0;
  });
  p.visited[line.id] = [...seen];
  p.trips += 1;
  const passengers = results[results.length - 1].onboard;
  p.bestPax = Math.max(p.bestPax, passengers);
  if (dailyKey) {
    const score = results.reduce((s, r) => s + r.total, 0);
    const old = p.daily[dailyKey];
    if (!old || passengers > old.passengers || (passengers === old.passengers && score > old.score)) {
      p.daily[dailyKey] = { name, passengers, score };
    }
  }
  const fresh = ACHIEVEMENTS.filter((a) => !p.unlocked.includes(a.id) && a.check(p));
  p.unlocked = [...p.unlocked, ...fresh.map((a) => a.id)];
  save(p);
  return fresh;
}

// ---------- 每日挑战：同一天所有人开同一条线、同一段路 ----------
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function todayKey(d = new Date()) {
  // 按北京时间算日期，全国同一天同一题
  const bj = new Date(d.getTime() + (d.getTimezoneOffset() + 480) * 60000);
  const m = String(bj.getMonth() + 1).padStart(2, "0");
  const day = String(bj.getDate()).padStart(2, "0");
  return `${bj.getFullYear()}-${m}-${day}`;
}
export function dailyPlan(key = todayKey()) {
  const h = hash("ditie-" + key);
  const line = LINES[h % LINES.length];
  const stops = 5;
  const n = line.stations.length;
  const dir = (h >> 4) & 1 ? 1 : -1;
  const first = (h >> 8) % (n - stops);
  const startIndex = dir > 0 ? first : first + stops;
  return { key, line, stops, dir, startIndex };
}

// ---------- 列车进化：按顺序一级一级升级 ----------
export function evolve() {
  const p = loadProgress();
  const next = SKINS[p.evo + 1];
  if (!next || p.coins < next.price) return { ok: false, p, fresh: [] };
  p.coins -= next.price;
  p.evo += 1;
  p.skin = next.id;
  const fresh = ACHIEVEMENTS.filter((a) => !p.unlocked.includes(a.id) && a.check(p));
  p.unlocked = [...p.unlocked, ...fresh.map((a) => a.id)];
  save(p);
  return { ok: true, p, fresh };
}
// 已经进化到的车型都可以随时换着开
export function equipSkin(id) {
  const p = loadProgress();
  const i = SKINS.findIndex((x) => x.id === id);
  if (i >= 0 && i <= p.evo) { p.skin = id; save(p); }
  return p;
}

// ---------- 闯关：记录星星；第一次拿到的星送金币 ----------
export function saveLevel(id, stars, starCoins) {
  const p = loadProgress();
  const old = p.levels[id] || 0;
  const gained = Math.max(0, stars - old);
  if (stars > old) p.levels = { ...p.levels, [id]: stars };
  p.coins += gained * starCoins;
  const fresh = ACHIEVEMENTS.filter((a) => !p.unlocked.includes(a.id) && a.check(p));
  p.unlocked = [...p.unlocked, ...fresh.map((a) => a.id)];
  save(p);
  return { p, gained, coins: gained * starCoins, fresh };
}
// ---------- 换乘挑战：送到一位乘客 ----------
// storyId：故事任务 id（随机任务为 null）。第一次拿到的星送金币，故事任务送目的地卡片
export function saveEscort(storyId, stars, starCoins) {
  const p = loadProgress();
  p.escorts = (p.escorts || 0) + 1;
  let coins = 0, newCard = false;
  if (storyId) {
    const old = (p.escort || {})[storyId] || 0;
    coins = Math.max(0, stars - old) * starCoins;
    if (stars > old) p.escort = { ...(p.escort || {}), [storyId]: stars };
    if (!(p.escortCards || []).includes(storyId)) { p.escortCards = [...(p.escortCards || []), storyId]; newCard = true; }
  } else coins = stars * 5;
  p.coins += coins;
  const fresh = ACHIEVEMENTS.filter((a) => !p.unlocked.includes(a.id) && a.check(p));
  p.unlocked = [...p.unlocked, ...fresh.map((a) => a.id)];
  save(p);
  return { p, coins, newCard, fresh };
}
export const totalStars = (p) => Object.values((p && p.levels) || {}).reduce((n, v) => n + v, 0);

// ---------- 自由模式：记住每条线开到哪一站，下一趟接着开 ----------
export function saveLinePos(lineId, index, dir) {
  const p = loadProgress();
  p.linePos = { ...(p.linePos || {}), [lineId]: { index, dir } };
  save(p);
  return p;
}
export function clearLinePos(lineId) {
  const p = loadProgress();
  const lp = { ...(p.linePos || {}) };
  delete lp[lineId];
  p.linePos = lp;
  save(p);
  return p;
}
// 下一趟从哪开：接着上次的站和方向；到终点就掉头往回开
export function nextLeg(line, pos, stops) {
  const n = line.stations.length;
  let index = pos ? pos.index : 0, dir = pos ? pos.dir : 1, turned = false;
  const left = (d) => (d > 0 ? n - 1 - index : index);
  if (left(dir) === 0) { dir = -dir; turned = true; }
  return { startIndex: index, dir, stops: Math.min(stops, left(dir)), turned };
}
