const test = require("node:test");
const assert = require("node:assert/strict");
const { LINES, buildTrip } = require("../lib/lines.js");
const { todayKey, dailyPlan } = require("../lib/progress.js");

const KEY = "metro-rush-progress-v1";
const BACKUP = KEY + "-backup";
let version = 0;
const reload = () => import("../lib/progress.js?test=" + version++);

async function setup(t, initial) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map();
  if (initial !== undefined) data.set(KEY, JSON.stringify(initial));
  const storage = {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, text) {
      if (this.full || this.blocked === key) throw new DOMException("空间不足", "QuotaExceededError");
      data.set(key, text);
    },
    removeItem(key) { data.delete(key); },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  return { m: await reload(), data, storage };
}

test("北京时间 0 点换题，跨年、闰日和设备夏令时不影响日期", () => {
  const old = process.env.TZ;
  try {
    for (const tz of ["UTC", "Asia/Shanghai", "America/New_York", "Europe/Berlin", "Australia/Sydney"]) {
      process.env.TZ = tz;
      assert.equal(todayKey(new Date("2026-12-31T15:59:59.999Z")), "2026-12-31");
      assert.equal(todayKey(new Date("2026-12-31T16:00:00Z")), "2027-01-01");
      assert.equal(todayKey(new Date("2024-02-28T16:00:00Z")), "2024-02-29");
      assert.equal(todayKey(new Date("2024-02-29T16:00:00Z")), "2024-03-01");
      assert.equal(todayKey(new Date("2026-03-07T15:30:00Z")), "2026-03-07");
      assert.equal(todayKey(new Date("2026-10-03T16:30:00Z")), "2026-10-04");
      assert.equal(todayKey(new Date("2026-10-31T16:30:00Z")), "2026-11-01");
    }
  } finally {
    if (old === undefined) delete process.env.TZ;
    else process.env.TZ = old;
  }
});

test("连续十年每日挑战可重复生成，双向起终点、沿途各站及区间距离有效", () => {
  const directions = new Set();
  for (let ms = Date.UTC(2024, 0, 1); ms < Date.UTC(2034, 0, 1); ms += 86400000) {
    const key = new Date(ms).toISOString().slice(0, 10);
    const plan = dailyPlan(key);
    assert.deepEqual(plan, dailyPlan(key));
    assert.equal(plan.key, key);
    const { line, startIndex, dir, stops } = plan;
    assert.ok(LINES.includes(line));
    assert.equal(stops, 5);
    assert.ok(dir === 1 || dir === -1);
    directions.add(dir);
    for (let i = 0; i <= stops; i++) {
      const index = startIndex + i * dir;
      assert.ok(Number.isInteger(index) && index >= 0 && index < line.stations.length, key);
    }
    const trip = buildTrip(line, startIndex, dir, stops);
    assert.ok(trip.names.every(Boolean), key);
    assert.ok(trip.segs.every((s) => Number.isFinite(s.len) && s.len > 0), key);
  }
  assert.equal(directions.size, 2);
});

function drive(m) {
  const line = LINES[0];
  const trip = buildTrip(line, 5, 1, 1);
  return m.recordTrip(line, trip, [{
    station: trip.names[1], kind: "precise", err: 0.2, combo: 1, bonus: 20, total: 120,
    onboard: 170, coins: 350, vip: "student", vipOk: true, lateBonus: true,
    start: "perfect", event: "ok",
  }], "2026-12-01", "小司机");
}

test("全业务字段往返，备份与导入只涉及主进度", async (t) => {
  const { m, data } = await setup(t);
  for (const key of ["leaderboard", "settings", "practice"]) data.set(key, "独立数据");
  assert.equal(m.saveStatus(), "ok");
  assert.ok(drive(m).some((a) => a.id === "first"));
  assert.ok(m.evolve().ok);
  m.equipSkin("vintage");
  assert.equal(m.saveLevel(1, 2, 20).coins, 40);
  assert.equal(m.saveLevel(1, 1, 20).coins, 0);
  assert.equal(m.saveEscort("s1", 3, 20).newCard, true);
  m.saveLinePos(1, 25, 1);
  m.saveLinePos("sky", 4, -1);
  const text = m.exportProgress();
  const p = JSON.parse(text);
  assert.deepEqual(p, {
    visited: { 1: ["明光路", "大东门"] }, trips: 1, precise: 1, perfect: 1, transfers: 1,
    bestPax: 170, daily: { "2026-12-01": { name: "小司机", passengers: 170, score: 120 } },
    unlocked: ["first", "perfect", "skin1"], coins: 150, evo: 1, skin: "vintage",
    maxCombo: 1, lateWaits: 1, ontime: 1, perfectStarts: 1, eventsOk: 1,
    levels: { 1: 2 }, vipCards: { student: 1 }, escorts: 1, escort: { s1: 3 },
    escortCards: ["s1"], linePos: { 1: { index: 25, dir: 1 }, sky: { index: 4, dir: -1 } },
  });
  assert.equal(data.get(BACKUP), text);
  m.clearLinePos(1);
  drive(m);
  assert.deepEqual(m.importProgress(text), p);
  assert.deepEqual((await reload()).loadProgress(), p);
  assert.deepEqual(m.nextLeg(LINES[0], p.linePos[1], 5), { startIndex: 25, dir: -1, stops: 5, turned: true });
  assert.equal(m.totalStars(p), 2);
  assert.equal(data.size, 5);
  for (const key of ["leaderboard", "settings", "practice"]) assert.equal(data.get(key), "独立数据");
});

test("旧版涂装只退一次，保留历史统计和已获得的成就", async (t) => {
  const { m, data } = await setup(t, {
    coins: 50, skins: ["standard", "night", "night", "panda", "constructor", {}],
    skin: "night", trips: 9, goodDoors: 20, puzzles: 5, unlocked: ["doors20", "puzzle5"],
  });
  const p = m.loadProgress();
  assert.equal(p.coins, 1150);
  assert.equal(p.evo, 1);
  assert.equal(p.skin, "modern");
  assert.equal(p.goodDoors, 20);
  assert.equal(p.puzzles, 5);
  assert.equal(p.trips, 9);
  assert.deepEqual(p.unlocked, ["doors20", "puzzle5"]);
  assert.ok(!("skins" in JSON.parse(data.get(KEY))));
  assert.deepEqual((await reload()).loadProgress(), p);
  assert.deepEqual(m.importProgress(m.exportProgress()), p);
});

test("畸形旧档按条目修复，仍能结算、升级、续开和导出", async (t) => {
  const { m } = await setup(t, {
    coins: "90", trips: -5, precise: 1.5, perfect: [], skins: {}, skin: "star", evo: -1,
    unlocked: null, escortCards: {}, escort: { s1: 2, s2: -1 }, levels: { 1: 3, 2: 100 },
    visited: { 1: {}, 2: ["南岗", null, "南岗"], 9: [] }, vipCards: null,
    linePos: { 1: { index: -1, dir: 1 }, 2: { index: 4, dir: -1 }, 3: null },
    daily: { "2026-02-29": { name: "x", passengers: 1, score: 1 }, "2026-12-01": null },
  });
  const p = m.loadProgress();
  assert.equal(p.coins, 0);
  assert.equal(p.skin, "vintage");
  assert.deepEqual(p.daily, {});
  assert.deepEqual(p.visited[2], ["南岗"]);
  assert.deepEqual(p.linePos, { 2: { index: 4, dir: -1 } });
  assert.deepEqual(p.escort, { s1: 2 });
  assert.deepEqual(p.levels, { 1: 3 });
  assert.equal(m.nextLeg(LINES[0], { index: 99, dir: 0 }, 3).startIndex, 0);
  drive(m);
  assert.equal(m.loadProgress().trips, 1);
  assert.ok(m.evolve().ok);
  assert.equal(m.saveEscort("s1", 3, 20).coins, 20);
  assert.deepEqual(m.importProgress(m.exportProgress()), m.loadProgress());
});

test("主档丢失、语法损坏或字段损坏时，从最新备份恢复并修复主档", async (t) => {
  const { m, data } = await setup(t);
  drive(m);
  m.saveLevel(2, 3, 20);
  const text = m.exportProgress();
  for (const bad of [null, "{", "null", "[]", "{}", '{"trips":0}', '{"noise":3}', JSON.stringify({ ...JSON.parse(text), daily: [] })]) {
    if (bad === null) data.delete(KEY);
    else data.set(KEY, bad);
    const fresh = await reload();
    assert.equal(fresh.exportProgress(), text);
    assert.equal(fresh.saveStatus(), "recovered");
    assert.equal(data.get(KEY), text);
    assert.equal(data.get(BACKUP), text);
    assert.deepEqual(fresh.loadProgress(), JSON.parse(text));
    assert.equal(fresh.saveStatus(), "recovered");
  }
  data.set(BACKUP, "{");
  assert.equal(m.exportProgress(), text);
  assert.equal(data.get(BACKUP), text);
});

test("严格拒绝非存档、缺字段、非法类型和嵌套坏值，两个键均不变", async (t) => {
  const { m, data } = await setup(t);
  drive(m);
  const before = new Map(data);
  const p = m.loadProgress();
  const bad = [null, p, "{", "null", "true", "[]", "{}", '{"coins":1}', '{"board":{}}'];
  for (const change of [
    { trips: undefined }, { coins: "10" }, { coins: -1 }, { trips: 2 ** 53 }, { evo: 0.1 },
    { skin: "star" }, { unlocked: null }, { unlocked: ["first", "first"] }, { settings: {} },
    { visited: { 1: ["南岗"] } }, { levels: { 1: 4 } }, { escort: { s1: "3" } },
    { vipCards: { student: -1 } }, { escortCards: [1] }, { linePos: { 1: { index: 26, dir: 1 } } },
    { linePos: { 1: { index: 1, dir: 0 } } }, { daily: { "2026-02-29": p.daily["2026-12-01"] } },
    { daily: { "2026-12-01": { name: [], passengers: 1, score: 5 } } },
    { levels: JSON.parse('{"__proto__":3}') }, { ["__proto__"]: {} },
  ]) bad.push(JSON.stringify({ ...p, ...change }));
  for (const text of bad) {
    assert.throws(() => m.importProgress(text));
    assert.deepEqual(data, before);
    assert.equal(m.saveStatus(), "ok");
  }
});

test("配额不足保留会话进度和磁盘原档，恢复后下一次结算写回", async (t) => {
  const { m, data, storage } = await setup(t);
  drive(m);
  const before = new Map(data);
  storage.full = true;
  m.saveLevel(1, 3, 20);
  m.saveEscort("s2", 2, 20);
  assert.equal(JSON.parse(m.exportProgress()).coins, 450);
  assert.equal(m.saveStatus(), "unavailable");
  assert.throws(() => m.importProgress(before.get(KEY)), { name: "QuotaExceededError" });
  assert.equal(m.loadProgress().coins, 450);
  assert.deepEqual(data, before);
  storage.full = false;
  m.saveLinePos(1, 4, -1);
  assert.equal(m.saveStatus(), "ok");
  assert.equal((await reload()).loadProgress().coins, 450);
  assert.equal(data.get(KEY), data.get(BACKUP));
});

test("导入任一写入失败均抛错，原主档和备份不变", async (t) => {
  const { m, storage, data } = await setup(t);
  const text = m.exportProgress();
  drive(m);
  const before = new Map(data);
  for (const key of [KEY, BACKUP]) {
    storage.blocked = key;
    assert.throws(() => m.importProgress(text), { name: "QuotaExceededError" });
    assert.equal(m.saveStatus(), "unavailable");
    assert.deepEqual(data, before);
  }
});

test("浏览器拒绝访问存储时游戏仍可继续，导入报错", async (t) => {
  const { m } = await setup(t);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, get() { throw new Error("拒绝访问"); },
  });
  const blank = m.exportProgress();
  assert.equal(m.saveStatus(), "unavailable");
  drive(m);
  assert.throws(() => m.importProgress(blank), /拒绝访问/);
  assert.equal(m.loadProgress().trips, 1);
});

test("只读失败时不会拿空进度覆盖已有存档", async (t) => {
  const { m, data, storage } = await setup(t, { trips: 98 });
  const before = new Map(data);
  const getItem = storage.getItem;
  storage.getItem = () => { throw new Error("暂时无法读取"); };
  drive(m);
  storage.getItem = getItem;
  m.saveLevel(1, 1, 20);
  assert.deepEqual(data, before);
  assert.equal(m.saveStatus(), "unavailable");
  assert.equal(JSON.parse(m.exportProgress()).trips, 1);
});

test("备份写不下时主档仍可保存，空间恢复后补齐备份", async (t) => {
  const { m, data, storage } = await setup(t);
  storage.blocked = BACKUP;
  drive(m);
  assert.equal(m.loadProgress().trips, 1);
  assert.equal(m.saveStatus(), "unavailable");
  assert.ok(!data.has(BACKUP));
  storage.blocked = null;
  assert.equal(m.loadProgress().trips, 1);
  assert.equal(data.get(KEY), data.get(BACKUP));
  assert.equal(m.saveStatus(), "ok");
});

test("旧档退款时配额不足，重试不会重复退款或覆盖另一标签页的新进度", async (t) => {
  const { m, data, storage } = await setup(t, { coins: 10, skins: ["night"] });
  storage.full = true;
  assert.equal(m.loadProgress().coins, 310);
  assert.equal(m.loadProgress().coins, 310);
  storage.full = false;
  const other = await reload();
  other.saveLevel(1, 3, 20);
  const before = new Map(data);
  m.saveLevel(1, 2, 20);
  assert.equal(m.saveStatus(), "unavailable");
  assert.equal(m.loadProgress().coins, 350);
  assert.deepEqual(data, before);
  assert.equal(other.loadProgress().coins, 370);
});

test("主档修复写入失败时仍能读出备份，后续结算可重试", async (t) => {
  const { m, data, storage } = await setup(t);
  drive(m);
  const text = m.exportProgress();
  storage.full = true;
  data.set(KEY, "{");
  assert.equal(m.exportProgress(), text);
  assert.equal(data.get(BACKUP), text);
  assert.equal(m.saveStatus(), "unavailable");
  storage.full = false;
  drive(m);
  assert.equal(m.saveStatus(), "ok");
  assert.equal((await reload()).loadProgress().trips, 2);
});

test("初次导入主档写入失败，不能留下会被自动恢复的备份", async (t) => {
  const { m, data, storage } = await setup(t);
  storage.blocked = KEY;
  assert.throws(() => m.importProgress(m.exportProgress()), { name: "QuotaExceededError" });
  assert.equal(data.size, 0);
});

test("没有 Object.hasOwn 也能读档、退款、恢复和严格导入", async (t) => {
  const { m, data } = await setup(t, {
    trips: 12, goodDoors: 4, coins: 7, skins: ["night", "constructor"], hasOwnProperty: false,
  });
  const original = Object.hasOwn;
  try {
    Object.hasOwn = undefined;
    const p = m.loadProgress();
    assert.equal(p.trips, 12);
    assert.equal(p.goodDoors, 4);
    assert.equal(p.coins, 307);
    data.delete(KEY);
    assert.deepEqual(m.loadProgress(), p);
    assert.equal(m.saveStatus(), "recovered");
    assert.deepEqual(m.importProgress(m.exportProgress()), p);
    assert.throws(() => m.importProgress(JSON.stringify({ ...p, constructor: 1 })));
    assert.deepEqual(m.loadProgress(), p);
  } finally {
    Object.hasOwn = original;
  }
});

test("极大计数与金币达到安全上限后继续结算，主档、备份与导出仍有效", async (t) => {
  const { m, data } = await setup(t);
  const max = Number.MAX_SAFE_INTEGER;
  const p = m.loadProgress();
  const counters = ["trips", "precise", "perfect", "transfers", "ontime",
    "lateWaits", "perfectStarts", "eventsOk", "escorts"];
  for (const key of counters) p[key] = max;
  p.vipCards.student = max;
  p.coins = max - 1;
  m.importProgress(JSON.stringify(p));
  drive(m);
  drive(m);
  const escort = m.saveEscort("s1", 3, 20);
  assert.equal(escort.coins, 0);
  const saved = (await reload()).loadProgress();
  for (const key of counters) assert.equal(saved[key], max, key);
  assert.equal(saved.coins, max);
  assert.equal(saved.vipCards.student, max);
  assert.equal(saved.escort.s1, 3);
  assert.equal(saved.daily["2026-12-01"].score, 120);
  assert.equal(m.saveStatus(), "ok");
  for (const key of [KEY, BACKUP]) assert.deepEqual(JSON.parse(data.get(key)), saved);
  assert.deepEqual(m.importProgress(m.exportProgress()), saved);
});

test("涂装退款、闯关和两类护送均封顶，奖励只返回实际到账金额", async (t) => {
  const max = Number.MAX_SAFE_INTEGER;
  const { m } = await setup(t, { coins: max - 5, skins: ["night"] });
  const base = m.loadProgress();
  assert.equal(base.coins, max);
  for (const reward of [
    () => m.saveLevel(1, 3, 20),
    () => m.saveEscort("s1", 3, 20),
    () => m.saveEscort(null, 3, 20),
  ]) {
    m.importProgress(JSON.stringify({ ...base, coins: max - 5 }));
    const result = reward();
    assert.equal(result.coins, 5);
    assert.equal(result.p.coins, max);
    assert.equal(m.loadProgress().coins, max);
    assert.equal(m.evolve().ok, true);
    assert.equal(m.loadProgress().coins, max - 1000);
  }
});

function mockNavigator(t, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else delete globalThis.navigator;
  });
}

test("无 Web Locks 时同步返回结果或抛错，回调只执行一次", async (t) => {
  const { m } = await setup(t);
  mockNavigator(t, {});
  for (const value of [undefined, {}, { locks: {} }, { get locks() { throw new Error("受限"); } }]) {
    Object.defineProperty(globalThis, "navigator", { value });
    let calls = 0;
    assert.equal(m.withSaveLock(() => ++calls), 1);
    assert.throws(() => m.withSaveLock(() => { calls++; throw new Error("结算失败"); }), /结算失败/);
    assert.equal(calls, 2);
  }
});

test("锁请求被拒绝时不绕过锁执行结算", async (t) => {
  const { m, data } = await setup(t);
  mockNavigator(t, { locks: { request: () => Promise.reject(new Error("锁请求失败")) } });
  await assert.rejects(m.withSaveLock(() => drive(m)), /锁请求失败/);
  assert.equal(data.size, 0);
  const original = JSON.stringify({ coins: 7 });
  data.set(KEY, original);
  assert.equal(m.sessionProgress().coins, 7);
  await m.withSaveLock(() => m.saveLevel(1, 2, 20));
  assert.equal(JSON.parse(m.exportProgress()).coins, 47);
  assert.equal(data.get(KEY), original);
  assert.equal(m.saveStatus(), "unavailable");
  assert.throws(() => m.importProgress(m.exportProgress()), /无法安全写入/);
});

// Node 24.5 起提供原生 Web Locks，两个独立模块实例模拟共享存储的标签页。
const nativeLocks = { skip: !globalThis.navigator?.locks, timeout: 3000 };

test("不同标签的导入和结算等待同一把 Web Lock，按顺序读取最新进度", nativeLocks, async (t) => {
  const { m, data } = await setup(t);
  const other = await reload();
  const text = JSON.stringify({ ...m.loadProgress(), coins: 100 });
  const ready = Promise.withResolvers();
  const gate = Promise.withResolvers();
  const holder = navigator.locks.request(KEY, () => {
    ready.resolve();
    return gate.promise;
  });
  await ready.promise;
  const order = [];
  let imported, level, escort;
  try {
    imported = m.withSaveLock(() => { order.push("import"); return m.importProgress(text); });
    level = other.withSaveLock(() => { order.push("level"); return other.saveLevel(1, 2, 20); });
    escort = m.withSaveLock(() => { order.push("escort"); return m.saveEscort("s1", 3, 20); });
    assert.deepEqual(order, []);
    assert.equal(data.size, 0);
  } finally {
    gate.resolve();
    await holder;
  }
  assert.equal((await imported).coins, 100);
  assert.equal((await level).p.coins, 140);
  assert.equal((await escort).p.coins, 200);
  assert.deepEqual(order, ["import", "level", "escort"]);
  assert.equal(other.loadProgress().coins, 200);
  assert.equal(data.get(KEY), data.get(BACKUP));
});

test("锁内异常只传播一次，释放锁后下一笔结算可继续", nativeLocks, async (t) => {
  const { m } = await setup(t);
  let calls = 0;
  await assert.rejects(m.withSaveLock(() => {
    calls++;
    throw new Error("结算失败");
  }), /结算失败/);
  assert.equal(calls, 1);
  assert.equal((await m.withSaveLock(() => m.saveLevel(1, 2, 20))).coins, 40);
});
