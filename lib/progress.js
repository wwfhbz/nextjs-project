// 本机进度：集站手册、成就、每日挑战成绩（只存在这台设备的浏览器里）
import { ALL_LINES, LINES, badgeOf, transfersAt } from "./lines.js";
import { SKINS } from "./skins.js";
import { LEVEL_LIST } from "./levels.js";
import { STORY_MISSIONS } from "./escort.js";
import { VIP_ORDER } from "./vips.js";

const KEY = "metro-rush-progress-v1";
const BACKUP = KEY + "-backup";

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

const lines = new Map(ALL_LINES.map((line) => [String(line.id), line]));
const levelIds = new Set(LEVEL_LIST.map((level) => String(level.id)));
const storyIds = new Set(STORY_MISSIONS.map((story) => story.id));
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const count = (v) => Number.isSafeInteger(v) && v >= 0;
const stars = (v) => count(v) && v <= 3;
const validPosition = (line, v) => line && isObject(v) &&
  count(v.index) && v.index < line.stations.length && (v.dir === 1 || v.dir === -1);

// 先按剩余容量限制增量，避免下次读档把超出安全整数范围的累计值丢掉。
function increment(stats, key, amount = 1) {
  const current = stats[key] || 0;
  const added = Math.min(amount, Number.MAX_SAFE_INTEGER - current);
  stats[key] = current + added;
  return added;
}

function dailyResult(key, v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = new Date(key);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key &&
    isObject(v) && Object.keys(v).length === 3 && typeof v.name === "string" &&
    count(v.passengers) && count(v.score);
}

// 本机旧档允许缺字段，坏条目单独剔除。导入则要求完整，任何修正都意味着拒绝。
function decode(text, strict = false) {
  const raw = JSON.parse(text);
  const p = empty();
  if (!isObject(raw) || !Object.keys(raw).some((k) => hasOwn(p, k) || k === "skins")) {
    throw new TypeError("无法识别地铁冲冲冲存档");
  }
  let damaged = false;
  function check(ok) {
    if (!ok) {
      if (strict) throw new TypeError("存档字段缺失或格式错误");
      damaged = true;
    }
    return ok;
  }
  function list(value = [], valid) {
    if (!check(Array.isArray(value))) return [];
    const items = new Set();
    for (const item of value) {
      if (check(valid(item) && !items.has(item))) items.add(item);
    }
    return [...items];
  }
  function entries(key, valid) {
    const values = raw[key];
    if (values === undefined || !check(isObject(values))) return;
    for (const [id, value] of Object.entries(values)) {
      if (check(valid(id, value))) p[key][id] = value;
    }
  }

  // 早期版本还有开门和谜题计数，保留历史数据，不计入准点、护送统计。
  for (const key of ["goodDoors", "puzzles"]) {
    if (hasOwn(raw, key)) p[key] = 0;
  }
  const complete = Object.keys(p).every((k) => hasOwn(raw, k));
  if (strict) {
    check(complete);
    check(Object.keys(raw).every((k) => hasOwn(p, k)));
  }
  for (const [key, value] of Object.entries(p)) {
    if (typeof value === "number" && raw[key] !== undefined && check(count(raw[key]))) {
      p[key] = raw[key];
    }
  }
  if (!check(p.evo < SKINS.length)) p.evo = SKINS.length - 1;
  const legacy = Array.isArray(raw.skins) && raw.evo === undefined;
  if (legacy) {
    // 老玩家从现代地铁起步，旧涂装每种只退一次，迁移后不再保存 skins。
    for (const id of new Set(raw.skins)) {
      if (typeof id === "string" && hasOwn(OLD_SKIN_PRICES, id)) {
        increment(p, "coins", OLD_SKIN_PRICES[id]);
      }
    }
    p.evo = 1;
    p.skin = "modern";
  } else if (raw.skin !== undefined) {
    const index = SKINS.findIndex((s) => s.id === raw.skin);
    p.skin = check(index >= 0 && index <= p.evo) ? raw.skin : SKINS[p.evo].id;
  }

  p.unlocked = list(raw.unlocked, (id) => ACHIEVEMENTS.some((a) => a.id === id));
  p.escortCards = list(raw.escortCards, (id) => storyIds.has(id));
  if (raw.visited !== undefined && check(isObject(raw.visited))) {
    for (const [id, names] of Object.entries(raw.visited)) {
      const line = lines.get(id);
      if (check(line)) p.visited[id] = list(names, (name) => line.stations.includes(name));
    }
  }
  entries("daily", dailyResult);
  entries("levels", (id, v) => levelIds.has(id) && stars(v));
  entries("escort", (id, v) => storyIds.has(id) && stars(v));
  entries("vipCards", (id, v) => VIP_ORDER.includes(id) && count(v));
  entries("linePos", (id, v) => validPosition(lines.get(id), v) && Object.keys(v).length === 2);
  return { p, damaged, complete };
}

let status = "ok";
let sessionOnly = false;
let lastMain; // 读取失败时不能用空进度覆盖尚未读到的主档。
let pending = null; // 主档写不下时，后续结算和导出仍使用本次会话的最新快照。

export function saveStatus() {
  return status;
}

// 把完整的同步读改写放进同一个 action。Web Locks 默认独占，调用方可统一 await。
// 仅在 API 不可用时同步降级；请求失败或 action 抛错时不能重放结算。
export function withSaveLock(action) {
  if (sessionOnly) return action();
  let locks;
  try {
    if (typeof navigator !== "undefined") locks = navigator.locks;
  } catch {
    return action();
  }
  if (typeof locks?.request !== "function") return action();
  // 同步执行 action，将异常转成拒绝的 Promise，确保锁管理器能正常释放锁。
  return locks.request(KEY, async () => action());
}

function read(text) {
  if (text == null) return null;
  try { return decode(text); } catch { return null; }
}

// 无权获得锁时仅在内存中游玩。不得在未加锁时修复、覆盖或导入磁盘存档。
export function sessionProgress() {
  let source;
  try { source = read(localStorage.getItem(KEY)) || read(localStorage.getItem(BACKUP)); } catch {}
  if (!pending) pending = JSON.stringify(source?.p || empty());
  sessionOnly = true;
  status = "unavailable";
  return JSON.parse(pending);
}

export function loadProgress() {
  if (pending !== null) return JSON.parse(pending);
  let backup;
  try {
    lastMain = localStorage.getItem(KEY);
    backup = localStorage.getItem(BACKUP);
  } catch {
    status = "unavailable";
    return read(lastMain)?.p ?? empty();
  }
  const current = read(lastMain);
  if (!current || current.damaged || !current.complete) {
    const copy = read(backup);
    if (copy && !copy.damaged && (copy.complete || !current || current.damaged)) {
      save(copy.p, "recovered");
      return copy.p;
    }
    if (current && !current.damaged) {
      // 只有旧版主档，补齐新字段并持久化迁移结果。
      save(current.p);
      return current.p;
    }
    if (current || copy) {
      status = "recovered";
      return (current || copy).p;
    }
    status = lastMain === null && backup === null ? "ok" : "unavailable";
    return empty();
  }
  if (status === "unavailable") status = "ok";
  if (lastMain !== backup) {
    // 升级前只有主档，或上次备份因配额不足而失败。
    try {
      const text = JSON.stringify(current.p);
      if (backup !== text) localStorage.setItem(BACKUP, text);
    } catch {
      status = "unavailable";
    }
  }
  return current.p;
}

function save(p, success = "ok") {
  const text = JSON.stringify(p);
  pending = text;
  if (sessionOnly) return;
  try {
    // 读不到原档，或配额失败后别的标签页已更新时，只保留会话进度供导出。
    if (lastMain === undefined || localStorage.getItem(KEY) !== lastMain) {
      status = "unavailable";
      return;
    }
    localStorage.setItem(KEY, text);
    lastMain = text;
    pending = null;
    localStorage.setItem(BACKUP, text);
    status = success;
  } catch {
    status = "unavailable";
  }
}

export function exportProgress() {
  return JSON.stringify(loadProgress());
}

export function importProgress(jsonText) {
  if (sessionOnly) throw new Error("无法安全写入本机存储");
  if (typeof jsonText !== "string") throw new TypeError("请提供 JSON 存档文本");
  const { p } = decode(jsonText, true);
  const text = JSON.stringify(p);
  // 先校验，再写备份，最后提交主档。主档写失败时还原原备份。
  try {
    const old = localStorage.getItem(BACKUP);
    localStorage.setItem(BACKUP, text);
    try {
      localStorage.setItem(KEY, text);
    } catch (error) {
      if (old === null) localStorage.removeItem(BACKUP);
      else localStorage.setItem(BACKUP, old);
      throw error;
    }
  } catch (error) {
    status = "unavailable";
    throw error;
  }
  lastMain = text;
  pending = null;
  status = "ok";
  return p;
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
  ...ALL_LINES.map((l) => ({
    id: "line" + l.id, icon: badgeOf(l), color: l.color, name: `${l.name}全收集`,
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
    if (r.kind === "precise") increment(p, "precise");
    if (!r.missed && Math.abs(r.err) <= 0.5) increment(p, "perfect");
    if (!r.missed && transfersAt(r.station, line.id).length) increment(p, "transfers");
    if (!r.missed && r.bonus >= 15) increment(p, "ontime");
    if (r.lateBonus) increment(p, "lateWaits");
    if (r.start === "perfect") increment(p, "perfectStarts");
    if (r.event === "ok") increment(p, "eventsOk");
    if (r.vipOk) increment(p.vipCards, r.vip);
    p.maxCombo = Math.max(p.maxCombo, r.combo || 0);
    const credited = increment(p, "coins", r.coins || 0);
    if (credited !== (r.coins || 0)) r.credited = credited;
  });
  p.visited[line.id] = [...seen];
  increment(p, "trips");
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
  return new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}
export function dailyPlan(key = todayKey()) {
  const h = hash("ditie-" + key);
  const line = LINES[h % LINES.length];
  const stops = 5;
  const n = line.stations.length;
  const dir = (h >>> 4) & 1 ? 1 : -1;
  const first = (h >>> 8) % (n - stops);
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
  const coins = increment(p, "coins", gained * starCoins);
  const fresh = ACHIEVEMENTS.filter((a) => !p.unlocked.includes(a.id) && a.check(p));
  p.unlocked = [...p.unlocked, ...fresh.map((a) => a.id)];
  save(p);
  return { p, gained, coins, fresh };
}
// ---------- 换乘挑战：送到一位乘客 ----------
// storyId：故事任务 id（随机任务为 null）。第一次拿到的星送金币，故事任务送目的地卡片
export function saveEscort(storyId, stars, starCoins) {
  const p = loadProgress();
  increment(p, "escorts");
  let reward, newCard = false;
  if (storyId) {
    const old = (p.escort || {})[storyId] || 0;
    reward = Math.max(0, stars - old) * starCoins;
    if (stars > old) p.escort = { ...(p.escort || {}), [storyId]: stars };
    if (!(p.escortCards || []).includes(storyId)) { p.escortCards = [...(p.escortCards || []), storyId]; newCard = true; }
  } else reward = stars * 5;
  const coins = increment(p, "coins", reward);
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
  if (!validPosition(line, pos)) pos = null;
  let index = pos ? pos.index : 0, dir = pos ? pos.dir : 1, turned = false;
  const left = (d) => (d > 0 ? n - 1 - index : index);
  if (left(dir) === 0) { dir = -dir; turned = true; }
  return { startIndex: index, dir, stops: Math.min(stops, left(dir)), turned };
}
