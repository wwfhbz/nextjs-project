import Head from "next/head";
import { Icon, Settings, Terminal, useSettings } from "../components/Terminal";
import { useMenuControls } from "../components/menuControls";
import { Practice, Debrief } from "../components/Practice";
import { practiceTrip, recordPractice } from "../lib/practice";
import { sessionProgress, saveStatus } from "../lib/progress";
import { useEffect, useMemo, useRef, useState } from "react";
import Drive, { RULES, START_PASSENGERS } from "../components/Drive";
import { ALL_LINES, LINES, LEVELS, SKY_LINE, badgeOf, buildTrip } from "../lib/lines";
import { canSpeak, say, setMuted, setVolumes, setMusicScene, sfx } from "../lib/sound";
import { withSaveLock, ACHIEVEMENTS, clearLinePos, dailyPlan, equipSkin, evolve, loadProgress, nextLeg, recordTrip, saveEscort, saveLevel, saveLinePos, todayKey, totalStars } from "../lib/progress";
import { SKINS, SKY_TRAIN, skinById } from "../lib/skins";
import { COMBO, EVENT_BONUS, EVENT_PENALTY, LATE_BONUS, simulate } from "../lib/rules";
import { drawTrainPreview } from "../components/scene";
import { makePoster } from "../lib/poster";
import { CHAPTERS, LEVEL_LIST, STAR_COINS, evalLevel, levelPlan, rankByStars } from "../lib/levels";
import { DIFFICULTY, STORY_MISSIONS, bestChoice, bestRoute, choicesAt, costToGo, isTransfer, judgeChoice, judgeOff, judgeStay, missionLevel, nextHint, randomMission, routeSteps, sayPlan, terminalOf } from "../lib/escort";
import { VIPS, VIP_ORDER } from "../lib/vips";
import NetMap from "../components/NetMap";
import { apiEnabled, fetchDaily, submitDaily } from "../lib/api";

const LENGTHS = [
  { stops: 3, label: "短途 3 站" },
  { stops: 5, label: "标准 5 站" },
  { stops: 8, label: "长途 8 站" },
];
const KEY = "metro-rush-board-v2";

function loadBoard() {
  try {
    const board = JSON.parse(localStorage.getItem(KEY));
    if (!board || Array.isArray(board) || typeof board !== "object") return {};
    return Object.fromEntries(Object.entries(board).filter(([,list]) => Array.isArray(list)).map(([k,list]) =>
      [k,list.filter(r => typeof r?.name === "string" && Number.isFinite(r.passengers) && Number.isFinite(r.score)).slice(0,10)]));
  } catch { return {}; }
}
function saveScore(id, entry) {
  const b = loadBoard();
  b[id] = [...(b[id] || []), entry]
    .sort((x, y) => y.passengers - x.passengers || y.score - x.score)
    .slice(0, 10);
  try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {}
  return b;
}
// 首页“读给我听”：给还不认字的小朋友
const HOW_TO = "怎么开地铁？先看前面的信号灯，红灯倒数时要等一等，不能按加速。变成绿灯以后，马上按住右边的加速按钮，列车就出发。快到站的时候，按住左边的刹车按钮，" +
  "让车头的绿色小箭头对准红色的停车牌。停稳以后车门会自动打开，" +
  "乘客上完了再按关门按钮。如果有乘客跑过来，先等一等他。路上听到提示，就按中间黄色的按钮。" +
  "停得越准，上车的乘客越多，车上乘客最多的小司机获胜！";

// 称号：和“每站都精准停车”的满分人数比
function rankTitle(rs) {
  const top = simulate(rs.map(() => ({ kind: "precise" })));
  const ratio = (pax(rs) - START_PASSENGERS) / (top - START_PASSENGERS);
  if (ratio >= 0.9) return "👑 王牌司机";
  if (ratio >= 0.6) return "🥇 金牌司机";
  if (ratio >= 0.3) return "🚇 正式司机";
  return "🌱 实习司机";
}
const sum = (rs) => rs.reduce((s, r) => s + r.total, 0);
const pax = (rs) => rs[rs.length - 1].onboard;
// 先比车上人数，人数一样再比驾驶分
const beats = (a, b) => pax(a) - pax(b) || sum(a) - sum(b);

export default function Home() {
  const [screen, setScreen] = useState("home");
  const [line, setLine] = useState(null);
  const [pk, setPk] = useState(false);
  const [stops, setStops] = useState(3);
  const [names, setNames] = useState(["小司机", "小司机2号"]);
  const [trip, setTrip] = useState(null);
  const [turn, setTurn] = useState(0);
  const [all, setAll] = useState([]);
  const [board, setBoard] = useState({});
  const [prefs, change] = useSettings();
  const { mute } = prefs;
  const toggle = () => change({ mute: !mute });
  const [practice, setPractice] = useState(false);
  const [record, setRecord] = useState(null);
  const [daily, setDaily] = useState(null); // 今日挑战计划，普通模式为 null
  const [progress, setProgress] = useState(null);
  const [fresh, setFresh] = useState([]); // 本局新解锁的成就
  const [poster, setPoster] = useState(null);
  const [posterBusy, setPosterBusy] = useState(false);
  const [today, setToday] = useState(null);
  const [globalTop, setGlobalTop] = useState(null); // 今日挑战全网排行
  const [myRanks, setMyRanks] = useState({}); // { 玩家序号: { rank, total } }
  // 闯关 / 换乘挑战：{ kind: "level" | "escort", level, legResults, outcome }
  const [mission, setMission] = useState(null);
  const [runId, setRunId] = useState(0);
  // 换乘挑战进行中的状态（见下面“换乘挑战”）
  const [esc, setEsc] = useState(null);
  const [guideStep, setGuideStep] = useState(-1); // 路线讲解念到第几步

  useEffect(() => {
    setBoard(loadBoard());
    async function reload() {
      try { await withSaveLock(() => setProgress(loadProgress())); }
      catch { setProgress(sessionProgress()); }
    }
    reload();
    const refresh = e => {
      if (e.key === "metro-rush-progress-v1") reload();
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  useMenuControls(screen, poster);
  useEffect(() => {
    if (screen !== "home") return;
    const refresh = () => {
      const key = todayKey();
      setToday(old => old?.key === key ? old : dailyPlan(key));
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [screen]);
  useEffect(() => {
    if (!today) return;
    let current = true;
    setGlobalTop(null);
    fetchDaily(today.key, 10).then(board => { if (current) setGlobalTop(board); });
    return () => { current = false; };
  }, [today]);
  useEffect(() => { setMuted(mute); setVolumes(prefs); }, [prefs]);
  useEffect(() => {
    if (screen !== "settings") setMusicScene(screen === "play" ? "drive" : "menu");
  }, [screen]);
  useEffect(() => {
    // Mobile browsers require a gesture to start or resume the shared audio context.
    const unlock = event => { if (!event.repeat) sfx.unlock(); };
    const events = ["click", "keydown", "pointerup"];
    for (const event of events) window.addEventListener(event, unlock, true);
    return () => {
      for (const event of events) window.removeEventListener(event, unlock, true);
      setMusicScene(null);
    };
  }, []);

  // ---- 返回上一页 ----
  // 每一页的“上一页”。手机的返回手势/返回键、页面左上角的“← 返回”都走这里，
  // 不会一不小心把网页关掉。
  const quitTarget = () => (mission ? (mission.level ? "levels" : mission.kind === "escort" ? "escortList" : "home") : "setup");
  function parentOf(sc) {
    switch (sc) {
      case "home": return null;
      case "setup": return daily ? "home" : "lines";
      case "practiceDone": return "setup";
      case "levelIntro": return "levels";
      case "escortIntro": case "escortChoose": case "escortStop": case "escortDone":
        return esc && esc.level ? "levels" : "escortList";
      case "play": case "result": return quitTarget();
      default: return "home"; // setup、levels、escortList、garage、album、handover
    }
  }
  function backLabel(sc, to) {
    if (sc === "setup" && !daily) return "换条线路";
    if (sc === "escortChoose" || sc === "escortStop") return "放弃任务";
    return { home: "回到首页", setup: "重新选车", levels: "关卡地图", escortList: "任务列表" }[to] || "返回";
  }
  const [backPing, setBackPing] = useState(0);
  const nav = useRef({});
  nav.current = { screen, runId, parent: parentOf(screen) };
  // 离开首页时，在浏览器历史里垫一层：按返回只会回到上一页，不会离开游戏
  useEffect(() => {
    if (screen !== "home" && !(window.history.state && window.history.state.metroGuard)) {
      window.history.pushState({ ...(window.history.state || {}), metroGuard: 1 }, "");
    }
  }, [screen]);
  useEffect(() => {
    const onPop = () => {
      const { screen: sc, parent } = nav.current;
      if (sc === "home") return;
      if (sc === "play") {
        // 开车时：先暂停、问一下要不要退出
        window.history.pushState({ ...(window.history.state || {}), metroGuard: 1 }, "");
        setBackPing((n) => n + 1);
        return;
      }
      setScreen(parent || "home");
    };
    // 开车途中刷新/关网页，浏览器会先问一下
    const onLeave = (e) => { if (nav.current.screen === "play") { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("popstate", onPop);
    window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener("beforeunload", onLeave); };
  }, []);
  // 切页面后回到最上面，左上角的返回按钮一眼就能看到
  useEffect(() => { document.querySelectorAll(".page").forEach((el) => { el.scrollTop = 0; }); }, [screen]);

  const boardId = daily ? `daily-${daily.key}` : line ? `${line.id}-${stops}` : "";
  const players = pk ? names : names.slice(0, 1);

  // 开始跑一趟（自由模式、每日挑战、关卡、换乘两段都走这里）
  function beginRun(nextLine, nextTrip) {
    if (nextLine) setLine(nextLine);
    if (nextTrip) setTrip(nextTrip);
    setFresh([]);
    setMyRanks({});
    setAll([]);
    setTurn(0);
    setRunId((n) => n + 1);
    setScreen("play");
  }

  function train(t) {
    sfx.unlock();
    setPk(false);
    setMission(null);
    setPractice(true);
    beginRun(line, t);
  }

  function start() {
    setRunId(n => n + 1);
    setPractice(false);
    sfx.unlock();
    setMission(null);
    if (daily) {
      setTrip(buildTrip(daily.line, daily.startIndex, daily.dir, daily.stops));
    } else {
      const n = line.stations.length;
      // 测试用：?route=线路.方向.起点 指定区间，例如 ?route=4.-1.5
      const pin = typeof location !== "undefined" && new URLSearchParams(location.search).get("route");
      const m = pin && /^(\w+)\.(-?1)\.(\d+)$/.exec(pin);
      if (m && m[1] === String(line.id) && +m[3] < n - stops) {
        const dir = +m[2], first = +m[3];
        setTrip(buildTrip(line, dir > 0 ? first : first + stops, dir, stops));
      } else {
        // 自由模式：接着上次停下的站、同一个方向往下开；开到终点站就掉头往回开
        const leg = nextLeg(line, progress?.linePos[line.id], stops);
        setTrip(buildTrip(line, leg.startIndex, leg.dir, leg.stops));
      }
    }
    setFresh([]);
    setMyRanks({});
    setAll([]);
    setTurn(0);
    setScreen("play");
  }

  const saving = useRef(false);
  const [saveError, setSaveError] = useState("");
  useEffect(() => { setSaveError(""); }, [screen]);
  async function updateFromMenu(action) {
    try {
      await withSaveLock(() => {
        if (nav.current.screen !== screen) return;
        setSaveError("");
        action();
      });
    } catch {
      if (nav.current.screen === screen) setSaveError("无法更新进度，请检查本机存储后重试。");
    }
  }
  async function finish(results) {
    if (saving.current) return;
    saving.current = true;
    const current = nav.current;
    try {
      await withSaveLock(() => {
        if (nav.current.screen !== "play" || current.runId !== nav.current.runId) return;
        setSaveError("");
        settle(results);
      });
    } catch {
      setSaveError("结算未完成，请检查本机存储后重试。");
    } finally { saving.current = false; }
  }
  function settle(results) {
    if (practice) {
      setRecord({ ...recordPractice(trip, results[0]), result: results[0] });
      setScreen("practiceDone");
      return;
    }
    if (mission && mission.kind === "escort") return escArrive(results);
    if (mission) return finishMission(results);
    const list = [...all, results];
    setAll(list);
    if (!daily && trip && trip.endIndex != null) saveLinePos(line.id, trip.endIndex, trip.dir); // 下一趟从这里接着开
    const got = recordTrip(line, trip, results, daily && daily.key, players[turn] || "小司机");
    if (got.length) setFresh((f) => [...f, ...got]);
    setProgress(loadProgress());
    if (daily) {
      const who = turn;
      submitDaily(daily.key, { name: players[who] || "小司机", results, player: who }).then((r) => {
        if (r) setMyRanks((m) => ({ ...m, [who]: r }));
        fetchDaily(daily.key, 10).then(setGlobalTop);
      });
    }
    setBoard(saveScore(boardId, {
      name: players[turn] || "小司机", passengers: pax(results), score: sum(results),
      date: new Date().toLocaleDateString(),
    }));
    if (turn + 1 < players.length) {
      setScreen("handover");
      say(`${players[turn] || "小司机"}跑完啦，车上有${pax(results)}位乘客。请把手机交给${players[turn + 1]}。`, { interrupt: true });
    } else {
      sfx.win();
      setScreen("result");
      if (list.length === 2) {
        const d = beats(list[0], list[1]);
        say(d === 0 ? "平局！两位都很棒！" : `${d > 0 ? players[0] : players[1]}获胜啦！`, { interrupt: true });
      } else {
        say(`跑完啦！车上一共有${pax(results)}位乘客，真棒！`, { interrupt: true });
      }
    }
  }

  const top = (board[boardId] || []).slice(0, 5);

  // ---------- 闯关 ----------
  function openLevel(level) {
    setPractice(false);
    sfx.unlock();
    setPk(false);
    setDaily(null);
    if (level.escort) {
      startEscort(STORY_MISSIONS.find((m) => m.id === level.escort), level);
      return;
    }
    const plan = levelPlan(level);
    setLine(plan.line);
    setTrip(plan.trip);
    setMission({ kind: "level", level, leg: 0, legResults: [] });
    setScreen("levelIntro");
    say(`第${level.id}关，${level.title}。一颗星：${level.goals[0].text}。两颗星：${level.goals[1].text}。三颗星：${level.goals[2].text}。`, { interrupt: true });
  }
  function finishMission(results) {
    const got = recordTrip(line, trip, results, null, players[0] || "小司机");
    if (got.length) setFresh((f) => [...f, ...got]);
    const rs = [...mission.legResults, ...results];
    setAll([rs]);
    const ev = evalLevel(mission.level, rs);
    const saved = saveLevel(mission.level.id, ev.stars, STAR_COINS);
    if (saved.fresh.length) setFresh((f) => [...f, ...saved.fresh]);
    const outcome = { ...ev, gainedCoins: saved.coins };
    say(ev.stars ? `过关啦！你拿到了${ev.stars}颗星！` : "差一点点，再试一次吧！", { interrupt: true });
    ev.stars ? sfx.win() : sfx.miss();
    setMission({ ...mission, outcome, legResults: rs });
    setProgress(loadProgress());
    setScreen("result");
  }

  // ---------- 换乘挑战：护送乘客去目的地 ----------
  // esc = { m 任务, D 难度, at 现在在哪站, ride 正在坐的车 {line, dir} | null, fresh 刚上车,
  //         wrong 这一步走错了（下一站乘客会发现）, mistakes 走错次数, help 走错两次后乘客直接说路线,
  //         results 每一站的结果, auto 这一站是不是自动驾驶, msg 乘客说的话, level 闯关关卡,
  //         hints 听了几次提示, hintNow 这一步刚听过提示（按钮发光） }
  // 玩法：出发前听一遍路线讲解（一步一步高亮），路上凭记忆选；忘了可以点“听提示”
  const destination = esc?.m.to;
  const escC = useMemo(() => destination ? costToGo(destination) : null, [destination]);
  const escRun = !!(esc && mission && mission.kind === "escort");
  // 路上默认不给提示（凭记忆）；走错两次、或者刚听了提示，才显示路线、按钮发光
  const escHint = esc ? (esc.help || esc.hintNow ? "full" : "none") : null;
  const lineOf = (id) => LINES.find((l) => l.id === id);
  const escSay = (text) => say(text, { interrupt: true });

  function startEscort(m, level = null) {
    setPractice(false);
    sfx.unlock();
    setPk(false);
    setDaily(null);
    setFresh([]);
    setMission({ kind: "escort", level, legResults: [] });
    const D = level ? missionLevel(m) : m.level || missionLevel(m);
    setEsc({ m, D, at: m.from, ride: null, fresh: false, wrong: null, mistakes: 0, help: false, hints: 0, hintNow: false, results: [], auto: false, msg: m.story, level });
    setScreen("escortIntro");
    playGuide(m, `${m.name}说：${m.story}我在${m.from}，要去${m.to}。小司机，请你送我过去！`);
  }
  // 路线讲解：一步一句地念，念到哪一步就把哪一步点亮
  const guideTimer = useRef(0);
  useEffect(() => {
    if (screen === "escortIntro") return () => clearTimeout(guideTimer.current);
  }, [screen]);
  function playGuide(m, intro = "") {
    const steps = routeSteps(m.from, m.to);
    clearTimeout(guideTimer.current);
    if (!canSpeak()) { setGuideStep(steps.length); return; }
    setGuideStep(-1);
    say(`${intro}请听好路线，记在脑子里哦！`, { interrupt: true });
    steps.forEach((st, i) => say(st.speech, { onStart: () => setGuideStep(i) }));
    say("记住了吗？记住了就出发吧！", { onStart: () => setGuideStep(steps.length) });
    // 有的浏览器不报告“开始说话”，过一会儿还没动静就把字全显示出来
    guideTimer.current = setTimeout(() => setGuideStep(steps.length), 9000);
  }
  // 忘了路线：只告诉眼下这一步（简单难度不扣星）
  function escAskHint(ride) {
    const t = nextHint(escC, esc.at, esc.m.to, ride);
    sfx.good();
    setEsc({ ...esc, hints: esc.hints + 1, hintNow: true, msg: `💡 ${t}` });
    escSay(t);
  }
  function escChoose(next, msg) {
    setEsc({ ...next, hintNow: false, msg: msg || (next.at === next.m.from && !next.results.length ? `${next.m.name}：${next.m.story}` : "") });
    setScreen("escortChoose");
    const help = next.help ? "" : next.at === next.m.from && !next.results.length ? "还记得第一步吗？" : "还记得路线吗？";
    escSay(`${msg ? msg : ""}现在在${next.at}。要坐几号线，往哪个方向呢？${help}`);
  }
  // 坐上 (line, dir)，开往下一站：关键站自己开，中间站自动驾驶
  function escDrive(e) {
    const L = lineOf(e.ride.line);
    const i = L.stations.indexOf(e.at);
    const to = L.stations[i + e.ride.dir];
    // 自己开：每次上车后的第一站、到目的地那一站；其余（包括中途的换乘站）自动驾驶
    const manual = e.fresh || to === e.m.to;
    const trip = buildTrip(L, i, e.ride.dir, 1);
    trip.segs = trip.segs.map((sg) => ({ ...sg, vip: null, event: null, late: false, limit: manual ? sg.limit : null }));
    setEsc({ ...e, auto: !manual });
    beginRun(L, trip);
  }
  function pickRide(ch) {
    const j = judgeChoice(escC, esc.at, ch.line, ch.dir);
    sfx.good();
    escDrive({ ...esc, ride: { line: ch.line, dir: ch.dir }, fresh: true, wrong: j.ok ? null : j.why, msg: "" });
  }
  // 走错了：乘客发现，下车往回坐；第二次开始乘客直接把路线说出来
  function escMistake(e, text) {
    const mistakes = e.mistakes + 1;
    const help = mistakes >= 2;
    sfx.miss();
    const plan = help ? `我来告诉你吧：${sayPlan(e.at, e.m.to)}` : "";
    return { e: { ...e, mistakes, help, ride: null, wrong: null }, msg: `${e.m.name}说：${text}${plan}` };
  }
  const WRONG = {
    dir: "哎呀，好像坐反方向了！我们下车，到对面坐回去吧。",
    line: "咦，这条线离目的地越来越远啦！我们下车重新选吧。",
    transfer: "糟糕，刚才那站应该下车换乘的！我们下车，坐回去吧。",
  };
  function escArrive(results) {
    const r = { ...results[results.length - 1], auto: esc.auto };
    const e = { ...esc, at: r.station, results: [...esc.results, r], fresh: false };
    if (e.at === e.m.to) return escFinish(e);
    if (e.wrong) {
      const x = escMistake(e, WRONG[e.wrong]);
      return escChoose(x.e, x.msg);
    }
    const L = lineOf(e.ride.line);
    if (!L.stations[L.stations.indexOf(e.at) + e.ride.dir]) {
      return escChoose({ ...e, ride: null }, `终点站${e.at}到了，大家都要下车。`);
    }
    if (isTransfer(e.at)) {
      setEsc({ ...e, msg: "", hintNow: false });
      setScreen("escortStop");
      escSay(`${e.at}到了，这里可以换乘。继续坐，还是下车换乘？`);
      return;
    }
    escDrive(e);
  }
  function stopContinue() {
    const j = judgeStay(escC, esc.at, esc.ride.line, esc.ride.dir);
    escDrive({ ...esc, wrong: j.ok ? null : j.why });
  }
  function stopAlight() {
    const j = judgeOff(escC, esc.at, esc.ride.line, esc.ride.dir);
    if (!j.ok) {
      // 这站不用换乘：乘客拦住司机，继续坐（也算走错一次）
      const x = escMistake(esc, "嗯？这站不用换乘哦，我们继续坐吧。");
      setEsc({ ...x.e, ride: esc.ride, msg: x.msg });
      escSay(x.msg);
      return;
    }
    escChoose({ ...esc, ride: null, wrong: null }, "好，下车换乘！");
  }
  function escFinish(e) {
    const rs = e.results;
    // 听提示：简单难度不扣星，其他难度算没凭记忆走对
    const paid = DIFFICULTY[e.D].freeHint ? 0 : e.hints;
    const x = { delivered: true, mistakes: e.mistakes + paid };
    const goals = [
      { text: "把乘客送到目的地", ok: true },
      { text: DIFFICULTY[e.D].freeHint ? "凭记忆走对，一次没坐错" : "凭记忆走对（不坐错、不听提示）", ok: x.mistakes === 0 },
      { text: "自己开的站都精准停车", ok: rs.filter((r) => !r.auto).every((r) => r.kind === "precise") },
    ];
    let stars = goals.filter((g) => g.ok).length, coins = 0;
    if (e.level) {
      const ev = evalLevel(e.level, rs, x);
      stars = ev.stars;
      const sv = saveLevel(e.level.id, stars, STAR_COINS);
      coins += sv.coins;
      if (sv.fresh.length) setFresh((f) => [...f, ...sv.fresh]);
    }
    const story = STORY_MISSIONS.some((m) => m.id === e.m.id) ? e.m.id : null;
    const se = saveEscort(story, stars, e.level ? 0 : STAR_COINS);
    coins += se.coins;
    if (se.fresh.length) setFresh((f) => [...f, ...se.fresh]);
    setProgress(loadProgress());
    setEsc({ ...e, done: { stars, goals, coins, newCard: se.newCard } });
    setScreen("escortDone");
    sfx.win();
    escSay(`${e.m.to}到啦！${e.m.name}说：谢谢小司机！你拿到了${stars}颗星！`);
  }
  function escDriveProps() {
    const to = trip && trip.segs[0].to;
    return {
      auto: esc.auto,
      badge: `${esc.m.who} ${esc.m.name} → ${esc.m.to}`,
      nextLabel: to === esc.m.to ? "送到啦 🎉" : isTransfer(to) ? "到站了 ▶" : "继续 ▶",
    };
  }
  function escNext() {
    const e = esc;
    if (e.level) {
      const nl = LEVEL_LIST.find((l) => l.id === e.level.id + 1);
      return nl ? openLevel(nl) : setScreen("levels");
    }
    const k = STORY_MISSIONS.findIndex((m) => m.id === e.m.id);
    if (k >= 0 && k + 1 < STORY_MISSIONS.length) return startEscort(STORY_MISSIONS[k + 1]);
    startEscort(randomMission(e.D));
  }
  const nextLevel = mission && mission.level && LEVEL_LIST.find((l) => l.id === mission.level.id + 1);
  const starsTotal = totalStars(progress);
  const rank = rankByStars(starsTotal);
  const unlocked = (lv) => lv.id === 1 || ((progress && progress.levels[lv.id - 1]) || 0) > 0;

  function openDaily() {
    sfx.unlock();
    setDaily(today);
    setLine(today.line);
    setStops(today.stops);
    setScreen("setup");
  }
  function openLine(l) {
    setStops(3);
    sfx.unlock();
    setDaily(null);
    setLine(l);
    setScreen("setup");
  }
  async function share(p) {
    setPosterBusy(true);
    try {
      const rs = all[p];
      setPoster(await makePoster({
        line, trip, name: players[p] || "小司机", results: rs, title: rankTitle(rs),
        dailyKey: daily && daily.key, rank: myRanks[p],
      }));
    } finally {
      setPosterBusy(false);
    }
  }
  const target = LEVEL_LIST.find(l => !progress?.levels[l.id]) || LEVEL_LIST.find(l => progress.levels[l.id] < 3) || LEVEL_LIST[0];
  const visitedCount = progress ? Object.values(progress.visited).reduce((n, v) => n + v.length, 0) : 0;
  const totalStations = ALL_LINES.reduce((n, l) => n + l.stations.length, 0);

  return (
    <div className={"app" + (prefs.calm ? " calm" : "") + (screen !== "home" && screen !== "play" ? " with-back" : "")}>
      <Head>
        <title>地铁冲冲冲！ · Metro Rush</title>
        <link rel="preload" as="image" href="/last-light.webp" />
        <link rel="prefetch" as="image" href="/art/dusk.webp" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      {/* 左上角固定的大“返回”按钮：每一页都在同一个位置，不用往下翻找 */}
      {screen !== "home" && screen !== "play" && (
        <button className="back-fab" onClick={() => setScreen(parentOf(screen) || "home")}>
          <span className="back-arrow">←</span>{backLabel(screen, parentOf(screen))}
        </button>
      )}

      {screen !== "play" && screen !== "home" && <button className="mute" onClick={toggle} aria-label={mute ? "打开声音" : "关闭声音"}><Icon name={mute ? "muted" : "sound"} /></button>}
      {screen === "home" && (
        <Terminal go={setScreen} play={openLevel} target={target} progress={progress} stars={starsTotal}
          rank={rank} daily={today} openDaily={openDaily} mute={mute} toggle={toggle}
          stations={visitedCount + " / " + totalStations} />
      )}
      {screen === "settings" && <Settings prefs={prefs} change={change} restored={setProgress}/>}
      {screen === "practiceDone" && record && <Debrief trip={trip} record={record} result={record.result}
        retry={() => train(trip)} next={() => train(practiceTrip(line, trip.endIndex, trip.dir))}
        leave={() => setScreen("setup")} />}
      {screen === "lines" && (
        <div className="page line-select">
          <h1 className="logo small"><Icon name="map" />自由驾驶</h1>
          <p className="sub">沿途接客、双人比拼，或挑一段线路练习停车。每条线都能从上次停下的车站继续。</p>
          <div className="lines">
            {ALL_LINES.map((l) => {
              const km = l.dist.reduce((x, y) => x + y, 0) / 1000;
              return (
                <button key={l.id} className={"line-card" + (l.suspended ? " sky" : "")} style={{ "--line": l.color }}
                  onClick={() => openLine(l)}>
                  <span className="lc-num">{badgeOf(l)}</span>
                  <span className="lc-body">
                    <b>{l.name}</b>
                    <span className="lc-ends">{l.stations[0]} ⇄ {l.stations[l.stations.length - 1]}</span>
                    <span className="lc-meta">
                      <em className={"lv lv" + l.level}>{LEVELS[l.level].stars} {LEVELS[l.level].label}</em>
                      {l.stations.length} 站 · {km.toFixed(1)} 公里
                    </span>
                    {l.suspended && <><span className="lc-tag">特别线路 · 悬挂式单轨列车专跑</span><SkinPreview skin={SKY_TRAIN} /></>}
                  </span>
                  <span className="lc-go">▶</span>
                </button>
              );
            })}
          </div>

          <button className="big alt wide" onClick={() => setScreen("how")}>查看驾驶指南</button>
        </div>
      )}
      {screen === "how" && (
        <div className="page manual">
          <h1 className="logo small"><Icon name="help" />驾驶指南</h1>
          <div className="panel bindings">
            <b>操作</b><b>键盘</b><b>标准手柄</b>
            <span>加速 / 制动</span><span>W / S 或 ↑ / ↓</span><span>RT / LT</span>
            <span>响应事件</span><span>B 或 H</span><span>X 或 Y</span>
            <span>确认 / 关门</span><span>Enter</span><span>A</span>
            <span>暂停 / 返回</span><span>Esc</span><span>Start / B</span>
            <span>菜单选择</span><span>方向键</span><span>十字键</span>
          </div>
          <p className="note">可触摸或按住屏幕上的踏板。空格也可刹车。桌面版按 F11 切换全屏。</p>
          <h2 className="step-title">
            <span className="step-no">1</span>怎么开地铁？
            <button className="read-btn" onClick={() => { sfx.unlock(); say(HOW_TO, { interrupt: true }); }}>🔊 读给我听</button>
          </h2>
          <div className="how-cards">
            <div className="how-card"><span className="hc-icon sig">🚦</span><b>等绿灯出发</b><span>红灯倒数时别按；绿灯一亮马上走 = 完美起步 🪙+5</span></div>
            <div className="how-card"><span className="hc-icon go">🚀</span><b>按住加速</b><span>列车出发，松开会慢慢滑行</span></div>
            <div className="how-card"><span className="hc-icon brake">✋</span><b>按住刹车</b><span>快到站时减速，看信号灯提示</span></div>
            <div className="how-card"><span className="hc-icon stop">停</span><b>对准停车牌</b><span>绿色箭头 ▼ 对准红色“停”牌</span></div>
            <div className="how-card"><span className="hc-icon door">🚪</span><b>乘客上完再关门</b><span>停稳后车门自动打开；有人跑过来就等一等他</span></div>
            <div className="how-card"><span className="hc-icon limit">50</span><b>看到限速牌</b><span>要减到牌子上的速度以下</span></div>
          </div>

          <h2 className="step-title"><span className="step-no">2</span>接乘客，比人数</h2>
          <div className="rule-cards">
            <div className="rule precise"><b>🎯 精准停车</b><span>上车 {RULES.precise.board} 人</span><span>下车 {RULES.precise.alight} 人</span></div>
            <div className="rule rough"><b>😅 没停准</b><span>上车 {RULES.rough.board} 人</span><span>下车 {RULES.rough.alight} 人</span></div>
            <div className="rule missed"><b>😡 冲过站</b><span>没人上车</span><span>下车 {RULES.missed.alight} 人</span></div>
          </div>
          <div className="rule-cards extra">
            <div className="rule combo"><b>🔥 连击</b><span>连续精准停车，上车人数</span><span>×{COMBO[2]} → ×{COMBO[3]} → ×{COMBO[4]}</span></div>
            <div className="rule late"><b>🏃 等等迟到乘客</b><span>有人跑来时先别关门</span><span>多上 {LATE_BONUS} 人</span></div>
          </div>
          <div className="rule-cards extra">
            <div className="rule event"><b>📢 🔔 小事件</b><span>乘客紧急呼叫、前方施工人员</span><span>6 秒内按按钮：+{EVENT_BONUS}，没按 −{EVENT_PENALTY}</span></div>
            <div className="rule work"><b>🚧 施工区</b><span>临时限速 40</span><span>不超速 +{EVENT_BONUS}，超速 −{EVENT_PENALTY}</span></div>
          </div>
          <p className="note center-note">出发时车上有 {START_PASSENGERS} 人，每上来一位乘客赚 1 枚 🪙 金币。跑完全程，<b>车上乘客最多</b>的司机获胜！</p>
        </div>
      )}

      {screen === "setup" && line && (
        <div className="page setup" style={{ "--line": line.color }}>
          <div className="setup-head">
            <span className="lc-num xl">{badgeOf(line)}</span>
            <div>
              <h1>{line.name}</h1>
              <p>{line.stations[0]} ⇄ {line.stations[line.stations.length - 1]}</p>
              <p className="lv-line">
                <em className={"lv lv" + line.level}>{LEVELS[line.level].stars} {LEVELS[line.level].label}</em>
                停车误差 ±{LEVELS[line.level].tol} 米
                {LEVELS[line.level].limit ? " · 有限速区" : ""}{LEVELS[line.level].hint ? " · 有信号灯提示" : " · 没有信号灯提示"}
              </p>
            </div>
          </div>

          {!daily && line.suspended && (
            <div className="panel sky-intro">
              <SkinPreview skin={SKY_TRAIN} />
              <p className="note">这条线只开<b>悬挂式单轨列车</b>：轨道在头顶，车厢挂在下面跑。车站都是武汉、千叶、湘南和德国真有的单轨车站；把它们连成一条线，是我们想象出来的环球旅行。</p>
            </div>
          )}
          <div className="panel">
            <h3>驾驶模式</h3>
            <div className="choice">
              <button className={!pk ? "on" : ""} onClick={() => setPk(false)}><span>🧑‍✈️</span>一个人挑战</button>
              <button className={pk ? "on" : ""} onClick={() => setPk(true)}><span>⚔️</span>两个人比赛</button>
            </div>
            {!daily && progress && (() => {
              const pos = progress.linePos && progress.linePos[line.id];
              const leg = nextLeg(line, pos, stops);
              const end = line.stations[leg.dir > 0 ? line.stations.length - 1 : 0];
              return (
                <div className="daily-note continue-note">
                  🚇 {pos ? "接着上次开：" : "从起点站出发："}从 <b>{line.stations[leg.startIndex]}</b> 出发，开往 <b>{end}</b> 方向，
                  {leg.stops < stops ? `离终点站只剩 ${leg.stops} 站` : `开 ${leg.stops} 站`}
                  {leg.turned && <span>上次已经开到终点站，这次掉头往回开。</span>}
                  {pos && <button className="reset-pos" onClick={() => updateFromMenu(() => setProgress(clearLinePos(line.id)))}>从头开始</button>}
                </div>
              );
            })()}
            {daily ? (
              <div className="daily-note">
                📅 今日挑战（{daily.key}）：
                <b>{buildTrip(daily.line, daily.startIndex, daily.dir, daily.stops).names.join(" → ")}</b>
                <span>今天所有人开的都是这一段，看谁接的乘客最多！</span>
              </div>
            ) : (
              <>
                <h3>开几站？</h3>
                <div className="choice">
                  {LENGTHS.map((o) => (
                    <button key={o.stops} className={stops === o.stops ? "on" : ""} onClick={() => setStops(o.stops)}>
                      <span>{o.stops === 3 ? "🚶" : o.stops === 5 ? "🚲" : "🚀"}</span>{o.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            <h3>司机叫什么名字？</h3>
            <div className="names">
              {players.map((n, i) => (
                <label key={i} className="name-field">
                  <span>{pk ? `司机 ${i + 1}` : "司机"}</span>
                  <input id={`driver-${i}`} value={n} maxLength={8} placeholder={`司机 ${i + 1}`}
                    onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />
                </label>
              ))}
            </div>
            {daily && apiEnabled() && <p className="note">🌏 今日挑战的成绩会上全城排行榜，名字请用昵称，不要写真实姓名哦。</p>}
            {pk && <p className="note">两位司机轮流开同一段路，最后车上乘客多的获胜！</p>}
            <button className="big go wide start-btn" onClick={start}>出发 →</button>
          </div>

          {!daily && <Practice line={line} start={train} />}
          {daily && progress?.daily[daily.key] && <p className="note">今日最佳　{progress.daily[daily.key].passengers} 位乘客</p>}
          {daily && globalTop && <GlobalBoard data={globalTop} />}
          <div className="panel">
            <h3>🏆 {daily ? `今日挑战 ${daily.key}` : `${line.name} · ${stops} 站`} 本机排行榜</h3>
            {top.length === 0 ? <p className="note">还没有成绩，快来当第一名！</p> : (
              <ol className="board">
                {top.map((e, i) => <li key={i}><span className="medal">{["🥇", "🥈", "🥉"][i] || i + 1}</span><span>{e.name}</span><b>{e.passengers} 人</b></li>)}
              </ol>
            )}
          </div>
        </div>
      )}

      {saveError && <div className="save-error" role="alert">{saveError}</div>}
      {screen === "home" && progress && saveStatus() === "unavailable" &&
        <div className="save-error" role="alert">无法保证本机保存。离开前请从设置导出进度。</div>}
      {screen === "play" && (
        <Drive key={`${runId}-${turn}`} line={line} trip={trip} player={players[turn] || "小司机"}
          onFinish={finish} onQuit={() => setScreen(quitTarget())} backPing={backPing}
          muted={mute} onMute={toggle} skin={skinById(progress && progress.skin)} practice={practice}
          startPax={escRun && esc.results.length ? pax(esc.results) : START_PASSENGERS}
          startCombo={escRun && esc.results.length ? (esc.results[esc.results.length - 1].combo || 0) : 0}
          escort={escRun ? escDriveProps() : null} />
      )}

      {screen === "handover" && (
        <div className="page center handover">
          <div className="big-emoji">🔁</div>
          <h1 className="logo small">{players[turn]} 跑完啦！车上有 {pax(all[turn])} 位乘客</h1>
          <p className="sub">把设备交给下一位司机：<b>{players[turn + 1]}</b></p>
          <button className="big go wide" onClick={() => { setTurn(turn + 1); setScreen("play"); }}>我准备好了！🚀</button>
        </div>
      )}

      {screen === "result" && (
        <div className="page result">
          <h1 className="logo small">{mission && mission.level ? `第 ${mission.level.id} 关 · ${mission.level.title}` : "🏁 行程结束"}</h1>
          {mission && mission.outcome && (
            <div className="level-result">
              <div className="big-stars">
                {[0, 1, 2].map((i) => <span key={i} className={i < mission.outcome.stars ? "on" : ""} style={{ animationDelay: `${i * 0.35}s` }}>★</span>)}
              </div>
              <ul className="goal-list">
                {mission.level.goals.map((g, i) => (
                  <li key={i} className={mission.outcome.got[i] ? "ok" : ""}>{mission.outcome.got[i] ? "✅" : "⬜"} {"⭐".repeat(i + 1)} {g.text}</li>
                ))}
              </ul>
              {mission.outcome.gainedCoins > 0 && <p className="note">新拿到的星星奖励：🪙 +{mission.outcome.gainedCoins}</p>}
            </div>
          )}
          {pk && (() => {
            const d = beats(all[0], all[1]);
            return <p className="winner">{d === 0 ? "🤝 平局！两位都很棒" : `🎉 ${d > 0 ? players[0] : players[1]} 获胜！`}</p>;
          })()}
          {fresh.length > 0 && (
            <div className="new-badges">
              <b>🎉 解锁新成就！</b>
              <div className="badge-row">
                {fresh.map((a) => <Badge key={a.id} a={a} on />)}
              </div>
            </div>
          )}
          <div className="results">
            {all.map((rs, p) => (
              <div className="panel" key={p}>
                <h3>{players[p]} <span className="title">{rankTitle(rs)}</span></h3>
                <div className="totalscore">{pax(rs)}<small> 位乘客</small></div>
                <p className="note">
                  驾驶分 {sum(rs)} · 精准停车 {rs.filter((r) => r.kind === "precise").length}/{rs.length} 站
                  · 最高连击 {Math.max(0, ...rs.map((r) => r.combo || 0))} · 🪙 赚了 <b>{rs.reduce((n, r) => n + (r.credited ?? r.coins ?? 0), 0)}</b> 金币
                </p>
                {daily && myRanks[p] && (
                  <p className="global-rank">🌏 全城第 <b>{myRanks[p].rank}</b> 名（今天共 {myRanks[p].total} 位司机）</p>
                )}
                <button className="big share-btn" disabled={posterBusy} onClick={() => share(p)}>📸 生成分享海报</button>
                <table className="detail">
                  <tbody>
                    {rs.map((r, i) => (
                      <tr key={i}>
                        <td>{r.station}</td>
                        <td>{r.missed ? "冲过站" : `偏差 ${Math.abs(r.err).toFixed(1)} 米`}</td>
                        <td>⬆️{r.board}{r.mult > 1 ? "🔥" : ""} ⬇️{r.alight}{r.lateBonus ? " 🏃" : ""}{r.event === "ok" ? " ✅" : r.event === "fail" ? " ⚠️" : ""}</td>
                        <td><b>{r.onboard}</b> 人</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          {daily && globalTop && <GlobalBoard data={globalTop} />}
          {!mission && (
            <div className="panel">
              <h3>🏆 {daily ? `今日挑战 ${daily.key}` : `${line.name} · ${stops} 站`} 本机排行榜</h3>
              <ol className="board">
                {top.map((e, i) => <li key={i}><span className="medal">{["🥇", "🥈", "🥉"][i] || i + 1}</span><span>{e.name}</span><b>{e.passengers} 人</b></li>)}
              </ol>
            </div>
          )}
          {mission && mission.kind === "level" ? (
            <div className="row">
              {nextLevel && mission.outcome && mission.outcome.stars > 0 && <button className="big go" onClick={() => openLevel(nextLevel)}>下一关 ▶</button>}
              <button className="big alt" onClick={() => openLevel(mission.level)}>再试一次 🔁</button>
              <button className="big alt" onClick={() => setScreen("levels")}>关卡地图 🗺️</button>
            </div>
          ) : (
            <div className="row">
              <button className="big go" onClick={start}>再来一次 🔁</button>
              <button className="big alt" onClick={() => setScreen("home")}>回到首页 🏠</button>
            </div>
          )}
        </div>
      )}

      {screen === "levels" && progress && (
        <div className="page levels">
          <h1 className="logo small"><Icon name="flag" />闯关模式</h1>
          <div className="rank-bar">
            <span className="rank-badge">{rank.icon} {rank.name}</span>
            <span>⭐ {starsTotal} / 72</span>
            {rank.next && <span className="rank-next">再拿 {rank.next - starsTotal} 颗星升级</span>}
          </div>
          {CHAPTERS.map((ch) => {
            const col = LINES.find((l) => l.id === ch.line).color;
            const lvls = LEVEL_LIST.filter((l) => l.ch === ch.id);
            return (
              <div className="chapter" key={ch.id} style={{ "--line": col }}>
                <h2 className="chapter-title"><span className="chapter-no">第 {ch.id} 章</span>{ch.name}<small>{ch.desc}</small></h2>
                <div className="level-path">
                  {lvls.map((lv, i) => {
                    const st = progress.levels[lv.id] || 0;
                    const open = unlocked(lv);
                    return (
                      <button key={lv.id} className={"level-node" + (open ? "" : " locked") + (st === 3 ? " full" : "")}
                        style={{ "--i": i }} disabled={!open} onClick={() => openLevel(lv)}>
                        <span className="ln-num">{open ? lv.id : "🔒"}</span>
                        <span className="ln-title">{lv.title}</span>
                        <span className="ln-stars">{[0, 1, 2].map((k) => <i key={k} className={k < st ? "on" : ""}>★</i>)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {screen === "levelIntro" && mission && mission.level && trip && (
        <div className="page center level-intro" style={{ "--line": line.color }}>
          <span className="chapter-no">第 {mission.level.ch} 章 · 第 {mission.level.id} 关</span>
          <h1 className="logo small">{mission.level.title}</h1>
          <p className="sub"><span className="lc-num sm">{badgeOf(line)}</span> {trip.names.join(" → ")}</p>
          {trip.segs[0].vip && (
            <div className="vip-intro"><span>{VIPS[trip.segs[0].vip].icon}</span>{VIPS[trip.segs[0].vip].name}：{VIPS[trip.segs[0].vip].need}</div>
          )}
          <ul className="goal-list big">
            {mission.level.goals.map((g, i) => <li key={i}>{"⭐".repeat(i + 1)} {g.text}</li>)}
          </ul>
          {mission.level.id === 1 && <p className="note">等绿灯亮起，按住 W 或 ↑ 加速。接近车站时按 S 或 ↓ 刹车，停稳后按 Enter 关门。</p>}
          <button className="big go wide start-btn" onClick={() => beginRun()}>进入驾驶台 →</button>
        </div>
      )}

      {screen === "escortList" && progress && (
        <div className="page escort-list">
          <h1 className="logo small"><Icon name="swap" />换乘挑战</h1>
          <p className="sub">乘客要去一个地方，你来当司机送他过去！出发前先听一遍路线，记在脑子里，再凭记忆选坐几号线、往哪个方向、在哪一站换乘。
            <button className="read-btn" onClick={() => escSay("乘客要去一个地方，你来当司机送他过去！出发前先听一遍路线，记在脑子里。路上凭记忆选坐几号线、往哪个方向、在哪一站换乘。忘了也没关系，可以点听提示。每次上车后的第一站和目的地自己开，中间的站会自动驾驶。")}>🔊</button>
          </p>
          <h2 className="step-title">📖 故事任务 <small>{(progress.escortCards || []).length} / 12 张目的地卡片</small></h2>
          <div className="esc-grid">
            {STORY_MISSIONS.map((m, i) => {
              const st = (progress.escort || {})[m.id] || 0;
              const D = DIFFICULTY[missionLevel(m)];
              return (
                <button key={m.id} className={"esc-card" + (st ? " done" : "")} onClick={() => startEscort(m)}>
                  <span className="esc-no">{i + 1}</span>
                  <span className="esc-who">{m.who}</span>
                  <b>{m.name}</b>
                  <span className="esc-route">{m.from} → {m.to}</span>
                  <span className="esc-lv">{D.stars} {D.label}</span>
                  <span className="ln-stars">{[0, 1, 2].map((k) => <i key={k} className={k < st ? "on" : ""}>★</i>)}</span>
                </button>
              );
            })}
          </div>
          <h2 className="step-title">🎲 随机任务 <small>每次都是新的乘客和目的地</small></h2>
          <div className="choice esc-random">
            {Object.entries(DIFFICULTY).map(([k, D]) => (
              <button key={k} onClick={() => startEscort(randomMission(k))}>
                <span>{D.stars}</span>{D.label}
                <small>{D.desc}</small>
              </button>
            ))}
          </div>
          {(progress.escortCards || []).length > 0 && (
            <div className="panel">
              <h3>🎴 我的目的地卡片</h3>
              <div className="dest-cards">
                {STORY_MISSIONS.filter((m) => progress.escortCards.includes(m.id)).map((m) => <span key={m.id} className="dest-card">{m.card}</span>)}
              </div>
            </div>
          )}
        </div>
      )}

      {screen === "escortIntro" && esc && (
        <div className="page center escort-intro">
          <div className="pass-card">
            <span className="pass-who">{esc.m.who}</span>
            <div>
              <b>{esc.m.name}</b>
              <p>“{esc.m.story}”</p>
            </div>
          </div>
          <p className="esc-task">
            从 <b className="pin start">起 {esc.m.from}</b> 送到 <b className="pin end">终 {esc.m.to}</b>
            <em className="esc-lv">{DIFFICULTY[esc.D].stars} {DIFFICULTY[esc.D].label}</em>
          </p>
          {(() => {
            const steps = routeSteps(esc.m.from, esc.m.to);
            return (
              <div className="guide">
                <h3 className="guide-title">🗣️ 听好路线，记在脑子里！
                  <button className="read-btn" onClick={() => playGuide(esc.m)}>🔊 再听一遍</button>
                </h3>
                <ol className="guide-steps">
                  {steps.map((st, i) => (
                    <li key={i} style={{ "--line": lineOf(st.line).color }}
                      className={i === guideStep ? "on" : i < guideStep ? "seen" : guideStep < 0 ? "wait" : "seen"}>
                      <span className="gs-no">{i + 1}</span>
                      <span className="gs-icon">{st.icon}</span>
                      <span className="gs-text">{st.text.map((t, k) => (typeof t === "string" ? t : <b key={k}>{t.b}</b>))}</span>
                    </li>
                  ))}
                </ol>
                <p className="note center-note">🧠 出发后不再显示路线，要靠自己记住哦！忘了可以点“💡 听提示”{DIFFICULTY[esc.D].freeHint ? "（简单难度不扣星）" : "（会少一颗星）"}</p>
              </div>
            );
          })()}
          <NetMap from={esc.m.from} to={esc.m.to} here={esc.m.from} route={bestRoute(esc.m.from, esc.m.to)} />
          <ul className="goal-list">
            <li>⭐ 把乘客送到目的地</li>
            <li>⭐⭐ {DIFFICULTY[esc.D].freeHint ? "凭记忆走对，一次没坐错" : "凭记忆走对（不坐错、不听提示）"}</li>
            <li>⭐⭐⭐ 自己开的站都精准停车</li>
          </ul>
          <button className="big go wide start-btn" onClick={() => escChoose(esc)}>记住了，出发！🚇</button>
        </div>
      )}

      {screen === "escortChoose" && esc && (() => {
        const best = bestChoice(escC, esc.at);
        return (
          <div className="page escort-choose">
            <div className="esc-head">
              <span className="pass-who sm">{esc.m.who}</span>
              <span>{esc.m.name} 要去 <b>{esc.m.to}</b>{esc.mistakes ? ` · 走错 ${esc.mistakes} 次` : ""}</span>
            </div>
            {esc.msg && <p className="esc-say">💬 {esc.msg}</p>}
            <h1 className="logo small">📍 现在在 {esc.at}</h1>
            <NetMap from={esc.m.from} to={esc.m.to} here={esc.at} route={escHint !== "none" ? bestRoute(esc.at, esc.m.to) : null} />
            <h3 className="center">要坐哪条线、往哪个方向？
              <button className="read-btn" onClick={() => escSay(`现在在${esc.at}，要去${esc.m.to}。要坐几号线，往哪个方向呢？`)}>🔊</button>
            </h3>
            {escHint !== "full" && <button className="hint-btn" onClick={() => escAskHint(null)}>💡 忘了？听提示{DIFFICULTY[esc.D].freeHint ? "" : "（少一颗星）"}</button>}
            <div className="ride-opts">
              {choicesAt(esc.at).map((ch) => {
                const L = lineOf(ch.line);
                const nx = L.stations[L.stations.indexOf(esc.at) + ch.dir];
                const hot = escHint === "full" && best && best.line === ch.line && best.dir === ch.dir;
                return (
                  <button key={ch.line + "" + ch.dir} className={"ride-btn" + (hot ? " hot" : "")} style={{ "--line": L.color }} onClick={() => pickRide(ch)}>
                    <span className="lc-num sm">{ch.line}</span>
                    <span className="ride-body"><b>开往 {ch.terminal}</b><small>下一站 {nx}</small></span>
                    {hot && <span className="ride-tip">👉 推荐</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {screen === "escortStop" && esc && esc.ride && (() => {
        const stayOk = judgeStay(escC, esc.at, esc.ride.line, esc.ride.dir).ok;
        const L = lineOf(esc.ride.line);
        return (
          <div className="page center escort-stop">
            <div className="esc-head">
              <span className="pass-who sm">{esc.m.who}</span>
              <span>{esc.m.name} 要去 <b>{esc.m.to}</b></span>
            </div>
            <h1 className="logo small">🔀 {esc.at} 到了</h1>
            <p className="sub">这一站可以换乘：{choicesAt(esc.at).filter((c) => c.line !== esc.ride.line).map((c) => c.line).filter((v, i, a) => a.indexOf(v) === i).map((id) => `${id}号线`).join("、")}</p>
            {esc.msg && <p className="esc-say">💬 {esc.msg}</p>}
            <NetMap from={esc.m.from} to={esc.m.to} here={esc.at} route={escHint !== "none" ? bestRoute(esc.at, esc.m.to) : null} />
            {escHint !== "full" && <button className="hint-btn" onClick={() => escAskHint(esc.ride)}>💡 忘了？听提示{DIFFICULTY[esc.D].freeHint ? "" : "（少一颗星）"}</button>}
            <div className="row stop-opts">
              <button className={"big go" + (escHint === "full" && stayOk ? " hot" : "")} style={{ "--line": L.color }} onClick={stopContinue}>
                🚇 继续坐 {esc.ride.line} 号线<small>开往 {terminalOf(esc.ride.line, esc.ride.dir)}</small>
              </button>
              <button className={"big alt" + (escHint === "full" && !stayOk ? " hot" : "")} onClick={stopAlight}>
                🚶 下车换乘<small>换别的线</small>
              </button>
            </div>
          </div>
        );
      })()}

      {screen === "escortDone" && esc && esc.done && (
        <div className="page center escort-done">
          <div className="big-emoji">{esc.m.who}🎉</div>
          <h1 className="logo small">送到 {esc.m.to} 啦！</h1>
          <p className="esc-say">💬 {esc.m.name}：谢谢小司机！</p>
          <div className="big-stars">
            {[0, 1, 2].map((i) => <span key={i} className={i < esc.done.stars ? "on" : ""} style={{ animationDelay: `${i * 0.35}s` }}>★</span>)}
          </div>
          <ul className="goal-list">
            {esc.done.goals.map((g, i) => <li key={i} className={g.ok ? "ok" : ""}>{g.ok ? "✅" : "⬜"} {"⭐".repeat(i + 1)} {g.text}</li>)}
          </ul>
          <p className="note center-note">
            坐了 {esc.results.length} 站 · 自己开 {esc.results.filter((r) => !r.auto).length} 站 · 走错 {esc.mistakes} 次{esc.hints ? ` · 听提示 ${esc.hints} 次` : ""}
            {esc.done.coins > 0 && <> · 🪙 +{esc.done.coins}</>}
          </p>
          {esc.m.card && (
            <div className={"dest-card big" + (esc.done.newCard ? " new" : "")}>{esc.done.newCard ? "🎴 新卡片！" : "🎴"} {esc.m.card}</div>
          )}
          {fresh.length > 0 && (
            <div className="new-badges">
              <b>🎉 解锁新成就！</b>
              <div className="badge-row">{fresh.map((a) => <Badge key={a.id} a={a} on />)}</div>
            </div>
          )}
          <div className="row">
            <button className="big go" onClick={escNext}>{esc.level ? "下一关 ▶" : "下一个任务 ▶"}</button>
            <button className="big alt" onClick={() => (esc.level ? openLevel(esc.level) : startEscort(esc.m))}>再送一次 🔁</button>
            <button className="big alt" onClick={() => setScreen(esc.level ? "levels" : "escortList")}>{esc.level ? "关卡地图 🗺️" : "任务列表 📖"}</button>
          </div>
        </div>
      )}

      {screen === "garage" && progress && (() => {
        const next = SKINS[progress.evo + 1];
        return (
          <div className="page garage">
            <h1 className="logo small"><Icon name="train" />列车进化</h1>
            <p className="sub">每上来一位乘客赚 1 枚金币。攒够金币，列车就能进化成更厉害的下一代！</p>
            <div className="coin-bank">🪙 <b>{progress.coins}</b> 枚金币</div>
            <div className="evo-path">
              {SKINS.map((sk, i) => {
                const got = i <= progress.evo;
                const using = progress.skin === sk.id;
                const isNext = i === progress.evo + 1;
                return (
                  <div key={sk.id} className={"evo-card" + (got ? " got" : " locked") + (using ? " using" : "") + (isNext ? " next" : "")}>
                    <span className="evo-stage">第 {sk.stage} 代</span>
                    <SkinPreview skin={sk} dim={!got && !isNext} />
                    <b>{got || isNext ? sk.name : "？？？"}</b>
                    <span className="skin-desc">{got || isNext ? sk.desc : `再进化 ${i - progress.evo} 次就能见到它`}</span>
                    {using ? <button className="skin-btn using" disabled>✔ 正在开</button>
                      : got ? <button className="skin-btn" onClick={() => updateFromMenu(() => setProgress(equipSkin(sk.id)))}>开这辆</button>
                      : isNext ? (
                        <button className="skin-btn buy" disabled={progress.coins < sk.price}
                          onClick={() => updateFromMenu(() => {
                            if (loadProgress().evo !== i - 1) return;
                            const r = evolve();
                            if (r.ok) {
                              setProgress(r.p); sfx.win();
                              say(`进化成功！现在开的是${sk.name}！`, { interrupt: true });
                              if (r.fresh.length) setFresh(r.fresh);
                            }
                          })}>
                          🧬 进化 🪙 {sk.price}{progress.coins < sk.price ? `（还差 ${sk.price - progress.coins}）` : ""}
                        </button>
                      ) : <button className="skin-btn" disabled>🔒 先进化上一代</button>}
                    {i < SKINS.length - 1 && <span className="evo-arrow" aria-hidden="true">➜</span>}
                  </div>
                );
              })}
            </div>
            {!next && <p className="note center-note">🌌 你已经开上了最厉害的星际地铁！</p>}
          </div>
        );
      })()}

      {screen === "album" && progress && (
        <div className="page album">
          <h1 className="logo small"><Icon name="book" />集站手册</h1>
          <p className="sub">开过并停靠的车站会被点亮。集齐一条线，就能得到这条线的徽章！</p>
          <div className="panel">
            <h3>🏅 成就（{progress.unlocked.length} / {ACHIEVEMENTS.length}）</h3>
            <div className="badge-grid">
              {ACHIEVEMENTS.map((a) => <Badge key={a.id} a={a} on={progress.unlocked.includes(a.id)} />)}
            </div>
          </div>
          <div className="panel">
            <h3>💌 乘客图鉴（{Object.keys(progress.vipCards || {}).length} / {VIP_ORDER.length}）</h3>
            <div className="vip-grid">
              {VIP_ORDER.map((id) => {
                const n = (progress.vipCards || {})[id] || 0;
                return (
                  <div key={id} className={"vip-card" + (n ? " on" : "")}>
                    <span className="vip-big">{n ? VIPS[id].icon : "❔"}</span>
                    <b>{n ? VIPS[id].name : "还没遇到"}</b>
                    <small>{n ? `要求：${VIPS[id].need}` : "帮助特殊乘客就能收到感谢卡"}</small>
                    {n > 0 && <span className="vip-count">感谢卡 ×{n}</span>}
                  </div>
                );
              })}
            </div>
          </div>
          {ALL_LINES.map((l) => {
            const got = new Set(progress.visited[l.id] || []);
            return (
              <div className="panel" key={l.id} style={{ "--line": l.color }}>
                <h3 className="album-h">
                  <span className="lc-num sm">{badgeOf(l)}</span>{l.name}
                  <span className="album-count">{got.size} / {l.stations.length}</span>
                </h3>
                <div className="album-bar"><i style={{ width: `${(got.size / l.stations.length) * 100}%` }} /></div>
                <div className="chips">
                  {l.stations.map((st) => <span key={st} className={"chip" + (got.has(st) ? " on" : "")}>{st}</span>)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {poster && (
        <div className="poster-mask" onClick={() => setPoster(null)}>
          <div className="poster-box" onClick={(e) => e.stopPropagation()}>
            <p className="poster-tip">📱 手机上<b>长按图片</b>保存，发到微信群或朋友圈</p>
            <img src={poster} alt="地铁冲冲冲成绩海报" />
            <div className="row">
              <a className="big go" href={poster} download="地铁冲冲冲-成绩海报.png">保存图片</a>
              <button className="big alt" onClick={() => setPoster(null)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Badge({ a, on }) {
  return (
    <div className={"badge-item" + (on ? " on" : "")} title={a.desc}>
      <span className="badge-icon" style={a.color && on ? { background: a.color, color: "#fff" } : null}>{on ? a.icon : "🔒"}</span>
      <b>{a.name}</b>
      <small>{a.desc}</small>
    </div>
  );
}

function GlobalBoard({ data }) {
  return (
    <div className="panel global-board">
      <h3>🌏 今日全城排行榜 <small>共 {data.total} 位司机</small></h3>
      {data.top.length === 0 ? <p className="note">今天还没有人上榜，快来当第一名！</p> : (
        <ol className="board">
          {data.top.map((e) => (
            <li key={e.rank}>
              <span className="medal">{["🥇", "🥈", "🥉"][e.rank - 1] || e.rank}</span>
              <span>{e.name}</span>
              <b>{e.passengers} 人</b>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function SkinPreview({ skin, dim }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const d = window.devicePixelRatio || 1;
    const w = cv.clientWidth || 260, h = cv.clientHeight || 110;
    cv.width = w * d; cv.height = h * d;
    const c = cv.getContext("2d");
    c.setTransform(d, 0, 0, d, 0, 0);
    drawTrainPreview(c, w, h, skin, skin === SKY_TRAIN ? SKY_LINE : LINES[0]);
  }, [skin]);
  return <canvas ref={ref} className={"skin-preview" + (dim ? " dim" : "")} />;
}
