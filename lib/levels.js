// 闯关模式：24 关，4 个章节。每关 1–5 站，3 颗星：⭐ 完成，⭐⭐ 本关目标，⭐⭐⭐ 更难的目标。
import { LINES, buildTrip } from "./lines.js";

// ---------- 星星目标（rs = 这一关每一站的结果，x = 换乘挑战的结果） ----------
const done = (r) => !r.missed;
const G = {
  arrive: { text: "开到终点，不冲站", test: (rs) => rs.every(done) },
  precise: { text: "每一站都精准停车", test: (rs) => rs.every((r) => r.kind === "precise") },
  err: (n) => ({ text: `每一站误差都在 ${n} 米以内`, test: (rs) => rs.every((r) => done(r) && Math.abs(r.err) <= n) }),
  combo: (n) => ({ text: `连击达到 ${n}`, test: (rs) => Math.max(0, ...rs.map((r) => r.combo || 0)) >= n }),
  late: { text: "等到最后跑来的乘客", test: (rs) => rs.some((r) => r.lateHad) && rs.filter((r) => r.lateHad).every((r) => r.lateBonus) },
  event: { text: "路上的事件都处理好", test: (rs) => rs.some((r) => r.event) && rs.filter((r) => r.event).every((r) => r.event === "ok") },
  noOver: { text: "全程不超速", test: (rs) => rs.every((r) => done(r) && !r.penalty && r.event !== "fail") },
  pax: (n) => ({ text: `车上乘客达到 ${n} 人`, test: (rs) => rs.length > 0 && rs[rs.length - 1].onboard >= n }),
  start: { text: "每一站都完美起步（绿灯马上走，不抢跑）", test: (rs) => rs.every((r) => r.start === "perfect") },
  ontime: { text: "每一站都准点到达", test: (rs) => rs.every((r) => done(r) && r.bonus >= 15) },
  vip: { text: "帮特殊乘客完成心愿", test: (rs) => rs.some((r) => r.vip) && rs.filter((r) => r.vip).every((r) => r.vipOk) },
  // 换乘挑战（x = { delivered, mistakes }）
  delivered: { text: "把乘客送到目的地", test: (rs, x) => !!(x && x.delivered) },
  noMistake: { text: "凭记忆走对，一次没坐错", test: (rs, x) => !!(x && x.delivered && x.mistakes === 0) },
  manualPrecise: { text: "自己开的站都精准停车", test: (rs, x) => !!(x && x.delivered) && rs.filter((r) => !r.auto).every((r) => r.kind === "precise") },
};

// 找一段符合要求的区间（关卡每次都一样）
function findRoute(lineId, stops, want) {
  const line = LINES.find((l) => l.id === lineId);
  const n = line.stations.length;
  for (const dir of [1, -1]) {
    for (let first = 0; first < n - stops; first++) {
      const startIndex = dir > 0 ? first : first + stops;
      const trip = buildTrip(line, startIndex, dir, stops);
      if (!want || want(trip)) return { line, startIndex, dir, stops };
    }
  }
  return { line, startIndex: 0, dir: 1, stops };
}
const has = (f) => (trip) => trip.segs.some(f);
const first = (f) => (trip) => f(trip.segs[0]);

export const CHAPTERS = [
  { id: 1, name: "新手司机", line: 1, desc: "学会看信号灯发车、停车、上下乘客" },
  { id: 2, name: "路上有情况", line: 2, desc: "工人、紧急呼叫、施工区、特殊乘客" },
  { id: 3, name: "换乘小达人", line: 3, desc: "护送乘客去目的地，自己选线路、找换乘站" },
  { id: 4, name: "王牌之路", line: 6, desc: "高手线路：没有提示灯，要求更高" },
];

export const LEVEL_LIST = [
  // 第一章：新手司机（1 号线）
  { id: 1, ch: 1, title: "第一次发车", line: 1, stops: 1, goals: [G.arrive, G.precise, G.err(1)] },
  { id: 2, ch: 1, title: "看信号灯发车", line: 1, stops: 1, goals: [G.arrive, G.start, G.precise] },
  { id: 3, ch: 1, title: "两站连开", line: 1, stops: 2, goals: [G.arrive, G.precise, G.combo(2)] },
  { id: 4, ch: 1, title: "等等迟到乘客", line: 1, stops: 1, want: first((s) => s.late), goals: [G.arrive, G.late, G.precise] },
  { id: 5, ch: 1, title: "认识特殊乘客", line: 1, stops: 1, vip: "student", goals: [G.arrive, G.vip, G.precise] },
  { id: 6, ch: 1, title: "新手小考试", line: 1, stops: 2, goals: [G.arrive, G.pax(260), G.err(1)] },
  // 第二章：路上有情况（2 号线）
  { id: 7, ch: 2, title: "鸣笛提醒工人", line: 2, stops: 1, want: first((s) => s.event && s.event.type === "horn"), goals: [G.arrive, G.event, G.precise] },
  { id: 8, ch: 2, title: "乘客紧急呼叫", line: 2, stops: 1, want: first((s) => s.event && s.event.type === "intercom"), goals: [G.arrive, G.event, G.precise] },
  { id: 9, ch: 2, title: "施工区慢慢开", line: 2, stops: 1, want: first((s) => s.event && s.event.type === "work"), goals: [G.arrive, G.noOver, G.precise] },
  { id: 10, ch: 2, title: "老爷爷怕快", line: 2, stops: 1, vip: "grandpa", goals: [G.arrive, G.vip, G.precise] },
  { id: 11, ch: 2, title: "快递小哥赶时间", line: 2, stops: 1, vip: "courier", goals: [G.arrive, G.vip, G.ontime] },
  { id: 12, ch: 2, title: "路上综合考试", line: 2, stops: 3, want: (t) => t.segs.filter((s) => s.event).length >= 2, goals: [G.arrive, G.event, G.pax(380)] },
  // 第三章：换乘小达人（换乘挑战故事任务，见 lib/escort.js）
  ...[["s3", "送朵朵去博物院"], ["s6", "小明去图书馆"], ["s8", "全家去爬山"], ["s1", "乐乐接奶奶"], ["s4", "李博士做实验"], ["s5", "张阿姨去购物"]].map(([escort, title], k) => ({
    id: 13 + k, ch: 3, title, escort, goals: [G.delivered, G.noMistake, G.manualPrecise],
  })),
  // 第四章：王牌之路（高手线路）
  { id: 19, ch: 4, title: "抱宝宝的妈妈", line: 5, stops: 1, vip: "mom", goals: [G.arrive, G.vip, G.err(1)] },
  { id: 20, ch: 4, title: "外国游客 Tom", line: 6, stops: 1, vip: "tourist", goals: [G.arrive, G.vip, G.precise] },
  { id: 21, ch: 4, title: "宇航员来了", line: 6, stops: 1, vip: "astronaut", want: first((s) => /量子|科学|先研院|科大/.test(s.to)), goals: [G.arrive, G.vip, G.err(0.5)] },
  { id: 22, ch: 4, title: "三站连击", line: 5, stops: 3, goals: [G.arrive, G.combo(3), G.err(1)] },
  { id: 23, ch: 4, title: "高峰大挑战", line: 6, stops: 4, goals: [G.arrive, G.pax(500), G.precise] },
  { id: 24, ch: 4, title: "王牌毕业考", line: 7, stops: 5, goals: [G.arrive, G.pax(600), { text: "每一站都精准又准点", test: (rs) => G.precise.test(rs) && G.ontime.test(rs) }] },
];

// 关卡要开的区间（第三章是换乘挑战，不走这里）
export function levelPlan(level) {
  const r = findRoute(level.line, level.stops, level.want);
  const trip = buildTrip(r.line, r.startIndex, r.dir, r.stops);
  // 关卡要干净：特殊乘客只在讲他的那一关出现；第一章（新手）去掉路上的事件和迟到乘客（第 4 关专门练迟到乘客）
  trip.segs = trip.segs.map((s, i) => ({
    ...s,
    vip: level.vip && i === 0 ? level.vip : null,
    event: level.ch === 1 ? null : s.event,
    late: level.ch === 1 && level.id !== 4 ? false : s.late,
  }));
  return { line: r.line, trip };
}

// 每个目标对应一颗星，达成几个目标就几颗星；但必须先完成（第一颗星）才算过关
export function evalLevel(level, rs, x) {
  const got = level.goals.map((g) => g.test(rs, x));
  if (!got[0]) return { stars: 0, got: [false, false, false] };
  return { stars: got.filter(Boolean).length, got };
}

export const STAR_COINS = 20; // 第一次拿到的每颗星送 20 金币

export function rankByStars(n) {
  if (n >= 60) return { name: "王牌司机", icon: "👑", next: null };
  if (n >= 35) return { name: "金牌司机", icon: "🥇", next: 60 };
  if (n >= 15) return { name: "正式司机", icon: "🚇", next: 35 };
  return { name: "实习司机", icon: "🌱", next: 15 };
}
