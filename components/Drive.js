import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LEVELS, badgeOf, transfersAt } from "../lib/lines";
import { say, sfx, speak, setTrainAudio } from "../lib/sound";
import { drawScene, STATION_AHEAD } from "./scene";
import { loadCover } from "./coverArt";
import { sceneOf, stationView, TUNNEL } from "../lib/scenery";
import { stationArt } from "../lib/stationStories";
import { VIPS, VIP_COINS } from "../lib/vips";
import { START_PASSENGERS, RULES, stopOutcome, LATE_BONUS, EVENT_BONUS, EVENT_PENALTY } from "../lib/rules";
import { BRK, controls, devices, forecast, gamepadInput, keyAction, padReader } from "../lib/driving";

const ACC = 2.4; // 加速 m/s²
const DRAG = 0.12; // 滑行时的阻力
// 乘客规则在 lib/rules.js（和排行榜服务器共用）
export { START_PASSENGERS, RULES };
const EVENT_TIME = 6; // 小事件要在几秒内处理
// 出站信号机：红灯倒计时 3–5 秒（按区间算，每日挑战大家一样），绿灯后 1.5 秒内起步 = 完美起步
export const PERFECT_START = 1.5;
export const START_COINS = 5;
const sigSeconds = (seg) => { let h = 7; for (const ch of seg.from + seg.to) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 3 + (h % 3); };
const EVENTS = {
  intercom: { btn: "广播安抚", zh: "3 号车厢有乘客按下了紧急呼叫！请司机马上广播安抚乘客。",
    say: "有乘客按了紧急呼叫！快按中间黄色的广播按钮！", ok: "广播好了，乘客安心了！", fail: "没来得及广播，乘客有点害怕……" },
  horn: { btn: "鸣笛", zh: "前方轨道旁有施工人员！请司机鸣笛提醒他们注意。",
    say: "前面有工人叔叔！快按中间黄色的鸣笛按钮！", ok: "鸣笛了，施工人员已经让开！", fail: "没有鸣笛，施工人员吓了一跳……" },
  work: { zh: "前方施工区，临时限速 40 公里/小时，请减速慢行。",
    say: "前面在施工，要慢慢开，速度不要超过四十！", ok: "施工区安全通过！", fail: "施工区超速了！" },
};
// 真实站间距动辄一两公里，区间中段自动 3 倍速快进（速度表照常显示真实车速），离站台 450 米恢复正常
const FF_SPEED = 3;
const FF_UNTIL = 450;
// 换乘挑战里的自动驾驶：整体 6 倍速，区间中段再 10 倍快进（共 60 倍），离站 250 米恢复。每站大约 3 秒
const AUTO_TIME = 6;
const AUTO_FF_SPEED = 10;
const AUTO_FF_UNTIL = 250;
// 在浏览器里用 useLayoutEffect：新画布在显示出来之前就画好，切站时不会闪一下黑屏
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const SCENE_PERIOD = 900; // 站间画面（高架桥 / 隧道）的重复周期（米）：护栏 3、反光 12、立柱 30、枕木 0.9、公里标 100 的公倍数

const CN_NUM = "零一二三四五六七八九";
const EN_NUM = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const lineNum = (name) => parseInt(name, 10);
// 换乘线路：中文 “轨道交通二号线、五号线”，英文 “Line Two and Line Five”
const cnTransfer = (list) => "轨道交通" + list.map((n) => CN_NUM[lineNum(n)] + "号线").join("、");
const enTransfer = (list) =>
  list.map((n) => "Line " + EN_NUM[lineNum(n)]).join(", ").replace(/, ([^,]*)$/, " and $1");

// 英文播报是一串片段：普通字符串用英文语音读，{ zh: 站名 } 用中文语音读（站名念中文）
const stn = (name) => ({ zh: name });
const enTransferPart = (tr) => (tr.length ? [` You can transfer to ${enTransfer(tr)}.`] : []);

// 合肥地铁式播报词
function departCall(to, terminal, tr, courtesy) {
  const last = to === terminal;
  const zh = `本次列车开往${terminal}方向，下一站${last ? "，终点站" : ""}${to}` +
    `${tr.length ? "，可换乘" + cnTransfer(tr) : ""}。请刚上车的乘客往车厢中部走，要下车的乘客请提前做好准备。` +
    (courtesy ? "各位尊敬的乘客，使用电子设备时请勿外放声音，感谢您的配合。" : "");
  const en = [
    "This train is bound for", stn(terminal),
    last ? ". The next stop is the terminal station," : ". The next stop is", stn(to), ".",
    ...enTransferPart(tr), " Please get ready for your arrival.",
  ];
  return { zh, en };
}
function arriveCall(to, terminal, tr, door, line) {
  const side = door === "左" ? "left" : "right";
  if (to === terminal) {
    return {
      zh: `终点站${to}到了，请带好随身物品，从列车前进方向${door}侧车门下车。` +
        `${tr.length ? "本站可换乘" + cnTransfer(tr) + "。" : ""}感谢您乘坐${line.suspended ? line.name : "合肥轨道交通"}。`,
      en: [
        "We are arriving at the terminal station,", stn(to),
        `. Please take all your belongings and leave from the ${side} side.`, ...enTransferPart(tr),
      ],
    };
  }
  return {
    zh: `${to}到了，请从列车前进方向${door}侧车门下车。${tr.length ? "本站可换乘" + cnTransfer(tr) + "。" : ""}`,
    en: ["We are arriving at", stn(to), `. Please leave from the ${side} side.`, ...enTransferPart(tr)],
  };
}
// 屏幕上显示的英文：站名直接写中文
const enText = (parts) =>
  (parts || []).map((x) => (typeof x === "string" ? x : " " + x.zh)).join("").trim();

function parTime(len, vm) {
  return (len / vm + vm / 4 + vm / 6.4) * 1.15 + 3;
}

// 驾驶画面：负责一位小司机的一整趟行程
// startPax / startCombo：接着上一段的乘客和连击
// escort（换乘挑战）：{ auto: 自动驾驶这一站, nextLabel: 结算按钮上的字, badge: 乘客和目的地 }
export default function Drive({ line, trip, player, onFinish, onQuit, backPing = 0, muted, onMute, skin, startPax = START_PASSENGERS, startCombo = 0, escort = null, practice = false }) {
  const auto = !!(escort && escort.auto);
  const lv = LEVELS[line.level];
  const vm = lv.vmax / 3.6;
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const input = useRef(null);
  if (!input.current) input.current = controls();
  const pad = useRef(null);
  if (!pad.current) pad.current = padReader();
  const [usingPad, setUsingPad] = useState(false);
  const pauseButtons = useRef([]);
  const [choice, setChoice] = useState(0);
  const lastPing = useRef(backPing);
  const resumed = useRef(false);
  const armed = useRef(null);
  const g = useRef(null);
  const results = useRef([]);
  const [segIdx, setSegIdx] = useState(0);
  const [phase, setPhase] = useState("ready");
  const [card, setCard] = useState(null);
  // 退出确认：点“返回”或手机返回手势时先暂停、问一下，不会一碰就退出
  const [askQuit, setAskQuit] = useState(false);
  const paused = useRef(false);
  const unfocused = useRef(false);
  function pause(value) {
    if (value === paused.current || (!value && document.hidden)) return;
    paused.current = value;
    releaseAll();
    if (value) setTrainAudio(0, true);
    else {
      setTrainAudio(0, false);
      unfocused.current = false;
      resumed.current = true;
    }
    setChoice(0);
    setAskQuit(value);
  }
  // 整趟车要用到的沿线风景提前下载好，换区间时不用等
  useEffect(() => {
    loadCover([...new Set(trip.segs.flatMap((g) => {
      const v = sceneOf(line, g.from, g.to);
      return [v.tunnel ? TUNNEL : v.art, stationView(line, g.from), stationView(line, g.to)];
    }))]);
  }, [trip, line]);
  useEffect(() => {
    if (lastPing.current !== backPing) pause(!paused.current);
    lastPing.current = backPing;
  }, [backPing]);
  useIsoLayoutEffect(() => {
    if (askQuit) pauseButtons.current[choice]?.focus({ preventScroll: true });
  }, [askQuit, choice]);
  const [hud, setHud] = useState({ kmh: 0, dist: 0 });
  const [banner, setBanner] = useState({ zh: "", en: null });
  const [doorMsg, setDoorMsg] = useState("");
  const [canClose, setCanClose] = useState(false);
  const [lateRun, setLateRun] = useState(false);
  const [evt, setEvt] = useState(null); // 正在进行、需要按按钮的小事件
  const lastR = results.current[results.current.length - 1];
  const onboard = lastR ? lastR.onboard : startPax;
  const combo = lastR ? lastR.combo : startCombo;
  const preciseTol = lv.tol * 0.4; // 精准停车范围（米）

  const seg = trip.segs[segIdx];

  function announce({ zh, en }, opts) {
    setBanner({ zh, en: enText(en) });
    speak(zh, en, opts);
  }
  // 松开所有按键：换按钮、停站、换区间、切到后台时调用，防止“刹车卡住”
  function releaseAll() {
    input.current.clear();
    pad.current.reset();
    armed.current = null;
  }
  // 语音提示：同一区间里每种提示只说一次
  function voice(key, text, opts) {
    const s = g.current;
    if (!s || s.said.has(key)) return;
    s.said.add(key);
    say(text, opts);
  }

  // 每到一个新区间：重置列车，播报下一站
  useIsoLayoutEffect(() => {
    g.current = {
      phase: "ready", x: 0, v: 0, t: 0, dwell: 0, over: 0, door: 0,
      warnAt: 0, hudAt: 0, load: onboard, boarded: false, called: false, ff: false, boardAnim: 0,
      pending: null, late: null, lateWill: false,
      ev: null, evStarted: false, evResult: null, work: null, alert: null, said: new Set(), clock: 0, maxV: 0,
      // 出站信号：sigLeft 红灯还剩几秒（自动驾驶不等）；greenAt 变绿的时刻；jumped 红灯时按了加速；start 起步结果
      sigLeft: auto ? 0 : sigSeconds(seg), greenAt: 0, jumped: false, start: auto ? null : "ok",
    };
    setHud({ kmh: 0, dist: seg.len, sig: Math.ceil(g.current.sigLeft) });
    setEvt(null);
    setPhase("ready");
    setCard(null);
    setDoorMsg("");
    setCanClose(false);
    setLateRun(false);
    releaseAll();
    // 自动驾驶：不响铃，只简短报一下下一站（小朋友听站名就知道开到哪了）
    if (auto) {
      announce({ zh: `下一站，${seg.to}`, en: null });
      return;
    }
    sfx.doorClose();
    // 语音顺序：先告诉小朋友怎么做（等红灯），绿灯亮了再说“出发”和报站
    say(segIdx === 0 && !escort ? "前面的信号灯是红灯，先等一等！看上面的数字倒数，变成绿灯再按住绿色的加速按钮出发。" : "红灯，等一等，绿灯亮了再出发！", { interrupt: true });
    g.current.said.add("go");
    // 有特殊乘客：先说他的要求
    if (seg.vip) say(VIPS[seg.vip].say);
    setBanner({ zh: `出站信号红灯，请等待发车。下一站 ${seg.to}`, en: null });
  }, [segIdx]);

  // 绿灯：提示出发，再播报下一站
  function green() {
    const s = g.current;
    s.greenAt = s.clock;
    sfx.go();
    say(s.jumped ? "绿灯了，现在可以走啦！" : "绿灯！按住加速，出发！", { interrupt: true });
    announce(departCall(seg.to, trip.terminal, transfersAt(seg.to, line.id), segIdx % 2 === 1), { queue: true });
  }

  // 第 1 步：列车停稳（或冲过站）——先算停车准度
  function arrive(missed) {
    const s = g.current;
    const err = s.x - seg.len;
    const abs = Math.abs(err);
    let precision = 0, stars = 0, title = "冲过站啦！";
    if (!missed) {
      precision = abs <= 0.5 ? 100 : Math.max(10, Math.round(100 * (1 - (abs - 0.5) / (lv.tol - 0.5))));
      stars = precision >= 90 ? 3 : precision >= 60 ? 2 : 1;
      title = abs <= 0.5 ? "完美停车！" : stars === 3 ? "超级准！" : stars === 2 ? "很不错！" : "停偏了一点";
    }
    const late = s.t - parTime(seg.len, vm);
    const bonus = missed ? 0 : Math.round(Math.max(0, Math.min(20, 20 - late * 2)));
    const penalty = Math.min(30, Math.floor(s.over * 4));
    const total = missed ? 0 : Math.max(0, precision + bonus - penalty);
    const kind = missed ? "missed" : abs <= preciseTol ? "precise" : "rough";
    if (s.ev && !s.evResult) s.evResult = "fail";
    s.pending = {
      station: seg.to, err, precision, bonus, penalty, total, stars, title, missed, time: s.t, kind,
      wrongDoor: false, lateBonus: false, event: s.evResult, eventType: seg.event && seg.event.type,
      maxKmh: Math.round(s.maxV * 3.6), vip: seg.vip || null, lateHad: !!seg.late && !missed, line: line.id,
      start: s.start,
    };
    if (missed) {
      sfx.miss();
      announce({ zh: `哎呀，列车冲过了${seg.to}站！下次记得早一点刹车哦。`, en: null });
      finalize();
      return;
    }
    if (auto) { releaseAll(); openDoors(); return; }
    sfx.chime();
    if (!s.called) announce(arriveCall(seg.to, trip.terminal, transfersAt(seg.to, line.id), seg.door, line));
    releaseAll();
    openDoors();
  }

  // 第 2 步：停稳后车门自动打开，乘客上下车
  function openDoors() {
    const s = g.current;
    s.phase = "open";
    s.boarded = true;
    s.lateWill = seg.late;
    setPhase("open");
    setDoorMsg("车门打开了，乘客正在上下车…");
    if (!auto) say("停稳啦！车门打开了，乘客正在上下车。", { interrupt: true });
  }

  // 区间小事件：按按钮处理
  function handleEvent() {
    const s = g.current;
    if (paused.current || !s.ev || s.evResult) return;
    s.evResult = "ok";
    s.ev = null;
    setEvt(null);
    sfx.good();
    if (seg.event.type === "horn") sfx.warn();
    s.alert = { text: EVENTS[seg.event.type].ok, kind: "ok", until: s.clock + 2500 };
    say(EVENTS[seg.event.type].ok, { interrupt: true });
  }

  // 第 3 步：关门——乘客上完再关；有人跑过来可以等一等
  function closeDoor() {
    const s = g.current;
    if (paused.current || s.phase !== "open" || s.boardAnim < 1) return;
    if (s.late && !s.late.inside) {
      s.pending.lateBonus = false;
      setDoorMsg("哎呀，那位乘客没赶上……");
      say("哎呀，那位乘客没赶上。", { interrupt: true });
      s.late = null;
    } else {
      s.pending.lateBonus = !!(s.late && s.late.inside);
    }
    if (!auto) sfx.doorClose();
    releaseAll();
    s.phase = "closing";
    setPhase("closing");
    setCanClose(false);
    setLateRun(false);
  }

  // 第 4 步：结算这一站
  function finalize() {
    releaseAll();
    const s = g.current;
    const p = s.pending;
    const before = onboard;
    // 自动驾驶的站：乘客和连击都不变（不是小司机自己开的）
    const out = auto ? { alight: 0, board: 0, onboard: before, combo, mult: 1 } : stopOutcome(before, combo, p);
    // 特殊乘客：做到了送感谢卡和金币（不影响乘客人数，所以不影响排行榜）
    const vipOk = !!(p.vip && VIPS[p.vip].check({ ...p, bonus: p.bonus }));
    const r = { ...p, before, ...out, vipOk, coins: practice ? 0 : out.board + (vipOk ? VIP_COINS : 0) + (p.start === "perfect" ? START_COINS : 0) };
    s.load = r.onboard;
    results.current.push(r);
    s.phase = "done";
    setPhase("done");
    setCard(r);
    // 自动驾驶的站不出结算卡，直接交给换乘挑战
    if (auto) { onFinish(results.current); return; }
    if (!p.missed) s.rewardAt = s.clock + 200;
    // 读出这一站的结果
    const parts = [p.missed ? "冲过站啦" : p.title.replace(/！/g, ""), `上来${out.board}位乘客`];
    if (out.mult > 1) parts.push(`连击${out.combo}`);
    if (p.start === "perfect") parts.push("完美起步");
    if (p.vip) parts.push(vipOk ? VIPS[p.vip].thanks.replace(/^[^：]*：/, `${VIPS[p.vip].name.replace(/（.*）/, "")}说，`) : `没做到${VIPS[p.vip].name.replace(/（.*）/, "")}的要求，下次加油`);
    parts.push(escort ? "按绿色按钮继续" : segIdx === trip.segs.length - 1 ? "按绿色按钮看成绩" : "按绿色按钮发车");
    say(parts.join("，") + "。");
  }

  function next() {
    if (paused.current || g.current.phase !== "done") return;
    if (segIdx === trip.segs.length - 1) onFinish(results.current);
    else setSegIdx(segIdx + 1);
  }
  const act = useRef({});
  function confirm() {
    if (paused.current) {
      if (choice === 1) onQuit();
      else pause(false);
    } else if (!auto) {
      if (g.current.ev) handleEvent();
      else if (g.current.phase === "open") closeDoor();
      else next();
    }
  }
  act.current = { arrive, closeDoor, finalize, handleEvent, green, confirm, onMute, pause };

  // 所有输入均通过同一个暂停开关。按住的键在恢复后必须重新按下。
  useEffect(() => {
    function keyboard(e) {
      const action = keyAction(e);
      const id = "key:" + (e.code || e.key.toLowerCase());
      if (e.type === "keyup") { input.current.set(id, null); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (paused.current && e.key === "Tab") {
        e.preventDefault();
        const items = pauseButtons.current;
        const i = items.indexOf(document.activeElement);
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
        return;
      }
      if (paused.current && e.target.tagName === "SUMMARY" && (e.key === "Enter" || e.key === " ")) return;
      if (!action) return;
      e.preventDefault();
      if (e.repeat) return;
      setUsingPad(false);
      if (action === "pause") act.current.pause(!paused.current);
      else if (action === "mute") act.current.onMute();
      else if (action === "confirm") act.current.confirm();
      else if (paused.current) {
        if (e.key.startsWith("Arrow")) setChoice(["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : 0);
      } else if (action === "event") act.current.handleEvent();
      else if (!auto && ["ready", "run"].includes(g.current.phase)) {
        sfx.unlock();
        input.current.set(id, action);
      }
    }
    const blur = () => {
      unfocused.current = true;
      act.current.pause(true);
    };
    const focus = () => { unfocused.current = false; };
    const visibility = () => { if (document.hidden) blur(); else if (document.hasFocus()) focus(); };
    window.addEventListener("keydown", keyboard);
    window.addEventListener("keyup", keyboard);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", blur);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("keyup", keyboard);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", blur);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [auto]);

  const activePad = useRef(null);
  const menuHeld = useRef(new Set());
  function pollPad() {
    const pads = devices();
    if (menuHeld.current.size) {
      for (const index of menuHeld.current) {
        if (!pads[index] || pads[index].connected === false) menuHeld.current.delete(index);
      }
    }
    let state = null;
    for (const device of pads) {
      if (!device || (activePad.current !== null && device.index !== activePad.current)) continue;
      state = gamepadInput(device);
      // 本手柄的菜单组合键完全松开后再接管，不阻塞其他手柄。
      if (state && activePad.current === null && g.current.phase === "ready") {
        if (state.confirm) menuHeld.current.add(device.index);
        if (menuHeld.current.has(device.index)) {
          if (!state.confirm && !state.acc && !state.brk) menuHeld.current.delete(device.index);
          else {
            state = null;
            continue;
          }
        }
      }
      if (state && Object.values(state).some(Boolean)) {
        if (activePad.current === null) activePad.current = device.index;
        break;
      }
    }
    if (!state) {
      if (activePad.current !== null) {
        activePad.current = null;
        setUsingPad(false);
        act.current.pause(true);
      }
      pad.current.sample({});
      return;
    }
    const p = pad.current.sample(state);
    if (unfocused.current && paused.current) return;
    if (Object.values(p).some(Boolean)) setUsingPad(true);
    if (p.pause) { act.current.pause(!paused.current); return; }
    if (p.mute) act.current.onMute();
    if (paused.current) {
      if (p.cancel) act.current.pause(false);
      else if (p.confirm) act.current.confirm();
      else if (p.prev || p.next) setChoice(p.next ? 1 : 0);
      return;
    }
    if (auto) return;
    if (p.confirm) act.current.confirm();
    else if (p.event) act.current.handleEvent();
    if (["ready", "run"].includes(g.current.phase)) {
      input.current.set("pad", p.brk ? "brk" : p.acc ? "acc" : null);
    }
  }

  // 主循环：物理 + 画面
  useIsoLayoutEffect(() => {
    const canvas = canvasRef.current;
    const c = canvas.getContext("2d");
    let W = 0, H = 0, raf = 0, prev = performance.now();

    const draw = () => {
      const s = g.current;
      if (!s || !W || !H) return;
      const view = s.dispX !== undefined && s.dispX !== s.x ? { ...s, x: s.dispX } : s;
      drawScene(c, W, H, view, { seg, line, terminal: trip.terminal, doorsOpen: s.door, skin, mirror: trip.dir < 0 });
    };
    // 调整画布大小会把画布清空：只在尺寸真的变了才调整，并且马上重画，不留一帧黑屏（闪屏）
    const resize = () => {
      if (!wrapRef.current) return; // 已经切到下一站（组件卸载）时，迟到的尺寸回调直接忽略
      const r = wrapRef.current.getBoundingClientRect();
      // 高密度手机及 4K 屏限制物理像素数，保持 CSS 坐标和判定完全一致。
      const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4e6 / Math.max(1, r.width * r.height)));
      const w = Math.round(r.width * d), h = Math.round(r.height * d);
      if (w === canvas.width && h === canvas.height && W) return;
      W = r.width; H = r.height;
      canvas.width = w; canvas.height = h;
      c.setTransform(d, 0, 0, d, 0, 0);
      draw();
    };
    resize();
    window.addEventListener("resize", resize);
    // 结果面板出现/收起时画面高度会变，跟着重新调整画布
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(wrapRef.current);

    const step = (dt, now) => {
      const s = g.current;
      const frameDt = dt;
      if (auto) dt *= AUTO_TIME;
      const inp = input.current.read();
      if (s.rewardAt && now >= s.rewardAt) {
        s.rewardAt = null;
        if (s.pending.stars === 3) sfx.perfect();
        else sfx.good();
      }
      // 自动驾驶：一直加速，到刚好能停准的距离就刹车
      if (auto && (s.phase === "ready" || s.phase === "run")) {
        const remain = seg.len - s.x, stopD = (s.v * s.v) / (2 * BRK);
        const brake = remain - stopD < 1.2;
        inp.acc = now > 400 && !brake;
        inp.brk = brake && s.v > 0;
      }
      if (auto && s.phase === "open" && s.canClose) act.current.closeDoor();
      // 出站信号倒计时：红灯时不能走（按了加速列车也不动，算抢跑）
      if (s.phase === "ready" && s.sigLeft > 0) {
        const before = Math.ceil(s.sigLeft);
        s.sigLeft -= dt;
        if (s.sigLeft <= 0) { s.sigLeft = 0; act.current.green(); }
        else if (Math.ceil(s.sigLeft) < before) sfx.tick();
        if (inp.acc && !s.jumped) {
          s.jumped = true;
          s.start = "jump";
          sfx.warn();
          s.alert = { text: "红灯抢跑 · 本站无起步奖励", kind: "bad", until: now + 2500 };
          say("红灯不能走！松开加速，等绿灯亮了再出发！", { interrupt: true });
        }
      }
      if (s.phase === "ready" && s.sigLeft <= 0 && inp.acc && !inp.brk) {
        // 起步：绿灯后 1.5 秒内、没抢跑 = 完美起步
        if (!s.jumped && !auto && (now - s.greenAt) / 1000 <= PERFECT_START) {
          s.start = "perfect";
          s.alert = { text: practice ? "完美起步" : `完美起步 · 金币 +${START_COINS}`, kind: "ok", until: now + 2200 };
          sfx.good();
        }
        s.phase = "run";
        setPhase("run");
      }
      if (!auto && s.phase === "ready" && s.sigLeft <= 0 && now - s.greenAt > 7000) voice("nudge", "按住右边绿色的加速按钮，列车就出发啦！");
      // 第一站快到时，教一下怎么看对准条
      if (lv.hint && !escort && s.phase === "run" && segIdx === 0 && seg.len - s.x < 60) voice("aim", "看仪表上的长条，白色车标停在绿色里面，就是停准啦！");
      if (s.phase === "run" || s.phase === "missed") {
        const realDt = dt;
        const lim0 = seg.limit;
        const zone = s.work;
        // 区间小事件：开到事件位置就触发
        if (s.phase === "run" && seg.event && !s.evStarted && s.x >= seg.event.at) {
          s.evStarted = true;
          const E = EVENTS[seg.event.type];
          setBanner({ zh: E.zh, en: null });
          sfx.warn();
          say(E.say, { interrupt: true });
          if (seg.event.type === "work") {
            s.work = seg.event.zone;
            s.evResult = "ok";
          } else {
            s.ev = { type: seg.event.type, left: EVENT_TIME };
            setEvt({ type: seg.event.type });
          }
        }
        if (s.ev) {
          s.ev.left -= realDt;
          if (s.ev.left <= 0) {
            s.evResult = "fail";
            s.ev = null;
            setEvt(null);
            sfx.miss();
            s.alert = { text: EVENTS[seg.event.type].fail, kind: "bad", until: now + 2500 };
            say(EVENTS[seg.event.type].fail, { interrupt: true });
          }
        }
        // 快进：限速区、施工区、小事件附近都不快进
        // 出站前不快进：让小朋友看清列车驶出车站
        s.ff = s.phase === "run" && seg.len - s.x > (auto ? AUTO_FF_UNTIL : FF_UNTIL) && s.x > STATION_AHEAD + 10 &&
          !(lim0 && s.x > lim0.from - 250 && s.x < lim0.to) &&
          !s.ev &&
          !(zone && s.x > zone.from - 250 && s.x < zone.to) &&
          !(seg.event && !s.evStarted && seg.event.at - s.x < 250);
        if (s.ff) dt *= auto ? AUTO_FF_SPEED : FF_SPEED;
        let a = 0;
        if (s.phase === "missed" || inp.brk) a = -BRK;
        else if (inp.acc) a = ACC * (1 - Math.pow(s.v / vm, 3) * 0.7);
        else a = -DRAG;
        s.v = Math.max(0, Math.min(vm, s.v + a * dt));
        if (s.phase === "run") s.maxV = Math.max(s.maxV, s.v);
        s.x += s.v * dt;
        // 画面用的位置：自动驾驶快进时桥上的景物只按慢一点的速度滚动，不然护栏、立柱会疯狂闪烁。
        // lag = 画面落后真实位置多少米。桥上的东西每 900 米完全重复一次，
        // 所以 lag 每满 900 米可以悄悄减掉，画面一点也不跳；快进结束后再慢慢追上，到站前追平。
        if (auto) {
          s.lag = s.lag || 0;
          if (s.ff) s.lag = Math.max(0, s.lag + s.v * dt - s.v * frameDt * 1.5) % SCENE_PERIOD;
          else if (s.lag > 0) {
            s.lag = Math.max(0, s.lag - Math.max(s.lag * frameDt * 1.5, s.v * frameDt * 2));
            s.lag = Math.min(s.lag, Math.max(0, (seg.len - s.x - 60) * 3));
          }
          s.dispX = s.x - Math.max(0, s.lag);
        } else s.dispX = s.x;
        if (s.phase === "run") s.t += dt;
        const remain = seg.len - s.x;
        // 施工区限速 40
        if (s.work && s.phase === "run" && s.x > s.work.from && s.x < s.work.to && s.v * 3.6 > s.work.kmh + 2) {
          if (s.evResult === "ok") {
            s.evResult = "fail";
            s.alert = { text: EVENTS.work.fail, kind: "bad", until: now + 2500 };
            say("太快啦！施工区要慢一点！", { interrupt: true });
          }
          s.over += dt;
          if (now > s.warnAt) { sfx.warn(); s.warnAt = now + 400; }
        }

        if (s.phase === "run") {
          // 限速区
          const lim = seg.limit;
          if (lim && s.x > lim.from && s.x < lim.to && s.v * 3.6 > lim.kmh + 2) {
            s.over += dt;
            if (!auto) voice("over", "超速啦！看到限速牌要慢一点！", { interrupt: true });
            if (now > s.warnAt) { sfx.warn(); s.warnAt = now + 400; }
          }
          // 列车进站时就播报到站（站台长约 120 米）
          if (!s.called && remain < 150) {
            s.called = true;
            if (auto) {
              const tr = transfersAt(seg.to, line.id);
              announce({ zh: `${seg.to}到了${tr.length ? "，可换乘" + cnTransfer(tr) : ""}`, en: null });
            }
            else announce(arriveCall(seg.to, trip.terminal, transfersAt(seg.to, line.id), seg.door, line));
          }
          if (remain < -lv.tol) { s.phase = "missed"; setPhase("missed"); }
          else if (s.v === 0) {
            if (Math.abs(remain) <= lv.tol) {
              s.dwell += dt;
              if (s.dwell > 0.7) act.current.arrive(false);
            } else {
              s.dwell = 0;
              if (lv.hint && remain > 25) voice("short", "还没到站呢，再往前开一点！");
            }
          } else s.dwell = 0;
        } else if (s.v === 0) act.current.arrive(true);
      }
      // 开关门动画、乘客上车、最后一刻跑来的乘客
      if (s.phase === "open") {
        s.door = Math.min(1, s.door + dt * 1.5);
        if (s.door > 0.6) s.boardAnim = Math.min(1, s.boardAnim + dt * 0.7);
        if (s.boardAnim >= 1 && s.lateWill && !s.late) {
          s.late = { t: 0, inside: false };
          setLateRun(true);
          setDoorMsg("有位乘客正往这边跑！要不要等等他？");
          say("有乘客跑过来了！先别关门，等一等他！", { interrupt: true });
        }
        if (s.late) {
          s.late.t += dt * 0.45;
          if (s.late.t >= 1 && !s.late.inside) {
            s.late.inside = true;
            setLateRun(false);
            setDoorMsg(`等到了！又上来 ${LATE_BONUS} 位乘客，可以关门啦`);
            say("他上车啦！现在可以按关门了。");
          }
        }
        if (s.boardAnim >= 1 && !s.canClose) {
          s.canClose = true;
          setCanClose(true);
          if (!s.lateWill && !auto) say("乘客上完啦，按关门按钮。");
        }
      } else if (s.phase === "closing") {
        s.door = Math.max(0, s.door - dt * 1.4);
        if (s.late && s.late.inside) s.late.t += dt * 0.45;
        if (s.door === 0) act.current.finalize();
      }

      const mode = s.phase === "missed" || inp.brk ? "制动" : inp.acc && s.phase === "run" ? "牵引" : s.v ? "惰行" : "静止";
      if (now >= s.hudAt || s.mode !== mode || s.lastPhase !== s.phase || s.lastSig !== Math.ceil(s.sigLeft)) {
        s.lastSig = Math.ceil(s.sigLeft);
        s.hudAt = now + 60;
        s.mode = mode;
        s.lastPhase = s.phase;
        const dist = seg.len - s.x;
        const lim = s.work && s.x < s.work.to ? s.work : seg.limit;
        const limit = lim && s.x > lim.from - 160 && s.x < lim.to ? lim.kmh : null;
        setHud({
          kmh: Math.round(s.v * 3.6), dist, mode, ff: s.ff, sig: Math.ceil(s.sigLeft),
          prediction: forecast(s.v, dist, lv.tol, lv.hint && !auto && s.phase === "run", inp.brk),
          limit, over: !!limit && s.x > lim.from && s.v * 3.6 > limit + 2,
          limitIn: limit ? Math.max(0, Math.ceil(lim.from - s.x)) : null,
          alert: s.alert && now < s.alert.until ? s.alert : null,
          evLeft: s.ev?.left, board: s.boardAnim, door: s.door, late: s.late?.t,
          dwell: s.dwell, jumped: s.jumped, work: s.work && s.x < s.work.to,
        });
      }
    };

    const frame = (now) => {
      pollPad();
      const elapsed = resumed.current ? 0 : Math.max(0, now - prev);
      const dt = Math.min(0.05, elapsed / 1000);
      resumed.current = false;
      prev = now;
      const s = g.current;
      if (s && !paused.current) {
        // 奖励按未暂停的真实时间计算，只有物理步长需要上限。
        s.clock += elapsed;
        if (s.phase !== "done" || s.rewardAt) {
          step(dt, s.clock);
          setTrainAudio(s.v * 3.6, false);
          draw();
        }
      } else setTrainAudio(0, true);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      // 父组件可能已开始播报本局成绩，卸载时仅释放牵引声。
      setTrainAudio(0);
      window.removeEventListener("resize", resize);
      if (ro) ro.disconnect();
    };
  }, [segIdx]);

  // 点按钮：只有在这个按钮上“按下并松开”才算。
  // 防止按住刹车停车时，刹车按钮被换成别的按钮，手指一松就误点了。
  const tap = (id, fn) => ({
    onPointerDown: () => { armed.current = id; },
    onClick: (e) => {
      const ok = e.detail === 0 || armed.current === id; // detail 为 0 是键盘触发
      armed.current = null;
      if (ok && !paused.current) fn();
    },
  });

  // 按住按钮：捕获这根手指，手指滑出按钮或在别处松开也能收到“松开”
  const releasePointer = (e) => input.current.set("pointer:" + e.pointerId, null);
  const hold = (key) => ({
    onPointerDown: (e) => {
      if (paused.current || e.button !== 0) return;
      e.preventDefault();
      sfx.unlock();
      setUsingPad(false);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      input.current.set("pointer:" + e.pointerId, key);
    },
    onPointerUp: releasePointer, onLostPointerCapture: releasePointer, onPointerCancel: releasePointer,
    onContextMenu: (e) => e.preventDefault(),
  });

  const last = segIdx === trip.segs.length - 1;
  const waiting = phase === "ready" && hud.sig > 0;
  const doors = phase === "open" || phase === "closing";
  const closing = phase === "closing";
  const missed = phase === "missed";
  const pred = hud.prediction;
  const progress = clamp(1 - hud.dist / seg.len);
  const near = Math.abs(hud.dist) < 60;
  const hint = missed ? "越站制动" : auto ? "自动驾驶"
    : waiting ? "红灯 " + hud.sig + " 秒" : phase === "ready" ? "绿灯出发"
    : hud.over ? "区间超速" : hud.dwell ? "停车确认"
    : hud.limit && lv.hint ? (hud.limitIn > 0 && hud.kmh > hud.limit ? "准备降速" : "限速区间")
    : pred?.cue || "高手模式";
  const tone = missed || waiting || hud.over ? "danger" : pred?.tone || "go";
  const distanceText = Math.abs(hud.dist).toFixed(near ? 1 : 0);
  const feedback = hud.alert && !doors && !missed && !card && !evt ? hud.alert : null;
  const confirmKey = usingPad ? "A" : "Enter";
  const story = card && !card.missed && stationArt(card.station).story;
  const boarding = closing ? hud.door : lateRun ? hud.late : hud.board;
  return (
    <div className="drive cab" style={{ "--line": line.color }}>
      <header className="cab-head">
        <span className="cab-line">{badgeOf(line)}</span>
        <div className="cab-direction"><small>{line.name} · {lv.label}</small><strong>开往 {trip.terminal}</strong></div>
        <div className="cab-route">
          <span>{seg.from}</span>
          <div className="cab-track">
            <i style={{ width: pct(progress) }} />
            <b style={{ left: pct(progress) }} />
          </div>
          <small>{doors || (card && !card.missed) ? "本站" : "下一站"}</small>
          <strong>{seg.to}</strong>
          <em>{segIdx + 1} / {trip.segs.length}</em>
        </div>
        <div className="cab-load"><Icon name="people" /><b>{onboard}</b><small>人</small></div>
        <button className="cab-icon" aria-label={muted ? "打开声音" : "关闭声音"} title="声音 M" onClick={onMute}>
          <Icon name={muted ? "mute" : "sound"} />
        </button>
        <button className="cab-icon" aria-label="暂停" title="暂停 Esc / Start" onClick={() => pause(true)}>
          <Icon name="pause" />
        </button>
      </header>

      <div className="scene cab-window" ref={wrapRef}>
        <canvas ref={canvasRef} aria-label={seg.from + " 至 " + seg.to + " 行车画面"} />
        {!card && <div className="cab-tags">
          {practice && <span>单站特训</span>}
          {escort && <span>{escort.badge}</span>}
          {hud.work && <span>前方施工 · 限速 40 km/h</span>}
          {seg.vip && <span title={VIPS[seg.vip].name}>乘客心愿 · {VIPS[seg.vip].need}</span>}
          {combo > 0 && <span>连击 ×{combo}</span>}
          {hud.ff && phase === "run" && <span>快进 ×{auto ? AUTO_FF_SPEED : FF_SPEED}</span>}
        </div>}
        {feedback && <div role="status" className={"cab-feedback " + feedback.kind}>{feedback.text}</div>}
        {evt && !card && !doors && (
          <button className="cab-event" {...tap("event", handleEvent)}>
            <Icon name="sound" />
            <span>{evt.type === "horn" ? "前方有人" : "乘客呼叫"} · {EVENTS[evt.type].btn}</span>
            <kbd>{usingPad ? "X / A" : "B / H"}</kbd>
            <strong>{Math.ceil(hud.evLeft || EVENT_TIME)} s</strong>
            <i style={{ width: pct((hud.evLeft ?? EVENT_TIME) / EVENT_TIME) }} />
          </button>
        )}
        {story && <aside className="cab-story"><b>{card.station}</b>　{story}</aside>}
      </div>

      {!card && <div className="cab-pis" title={[banner.zh, banner.en].filter(Boolean).join(" ")}>
        <Icon name="sound" />
        <div><span>{banner.zh}</span>{banner.en && <small lang="en">{banner.en}</small>}</div>
        <b>{player}</b>
      </div>}

      {card ? (
        <div className={"cab-result " + card.kind}>
          <div>
            <small>{card.station} · {card.kind === "precise" ? "精准停车" : card.missed ? "越站" : "停靠完成"}</small>
            <h2>{card.title} <span>{"★".repeat(card.stars)}{"☆".repeat(3 - card.stars)}</span></h2>
            <span>{offsetLabel(card.err)}　{card.maxKmh} km/h　{card.time.toFixed(1)} s</span>
          </div>
          <div className="cab-breakdown">
            <strong>上车 +{card.board}　下车 −{card.alight}　车上 {card.before} → {card.onboard} 人</strong>
            <div>停车 +{card.precision}　准点 +{card.bonus}　超速 −{card.penalty}　{practice ? "特训不计金币" : "预计共 " + card.coins + " 金币"}</div>
            <div className="cab-extras">
              {card.start === "perfect" && <span>完美起步{!practice && " · 含 " + START_COINS + " 金币"}</span>}
              {card.start === "jump" && <span>红灯抢跑</span>}
              {card.mult > 1 && <span>连击 {card.combo} · 上车 ×{card.mult}</span>}
              {card.lateBonus && <span>等到乘客 +{LATE_BONUS}</span>}
              {card.event && <span>{card.event === "ok" ? "事件完成 +" + EVENT_BONUS : "事件失败 −" + EVENT_PENALTY}</span>}
              {card.vip && <span>{card.vipOk ? VIPS[card.vip].thanks + " 感谢卡 +1 · 含 " + VIP_COINS + " 金币" : "心愿未达成 · " + VIPS[card.vip].need}</span>}
            </div>
          </div>
          <div className="cab-score"><small>驾驶分</small><b>{card.total}</b></div>
          <button className="cab-primary" {...tap("next", next)}>
            {escort ? escort.nextLabel : last ? "看成绩" : "下一站发车"} <kbd>{confirmKey}</kbd>
          </button>
        </div>
      ) : doors ? (
        <div className="cab-doors">
          <Icon name="doors" />
          <div>
            <strong>{seg.door}侧车门 · {closing ? "正在关门" : doorMsg}</strong>
            <div className="cab-track"><i style={{ width: pct(boarding || 0) }} /></div>
          </div>
          {!auto && <button className="cab-primary" disabled={!canClose || closing} {...tap("close", closeDoor)}>
            {closing ? "关门中" : !canClose ? "上下车中" : lateRun ? "不等了，关门" : "关门"} <kbd>{confirmKey}</kbd>
          </button>}
        </div>
      ) : (
        <div className={"cab-desk" + (auto ? " cab-auto" : "")}>
          {!auto && <button className="cab-lever cab-brake" disabled={missed} aria-pressed={hud.mode === "制动"} {...hold("brk")}>
            <Icon name="brake" /><b>刹车</b><small>按住减速</small><kbd>{usingPad ? "LT" : "S / 空格"}</kbd>
          </button>}
          <div className={"cab-display " + tone}>
            <Speedometer kmh={hud.kmh} max={lv.vmax} over={hud.over} limit={hud.limit} />
            <div className="cab-info">
              <div className="cab-readout">
                <div className="cab-signal"><b><i />{hint}</b><small>{hud.mode || "静止"}　{seg.door}侧开门</small></div>
                {hud.limit && <div className="cab-restrict">
                  <b>{hud.limit}</b><small>{hud.limitIn ? hud.limitIn + " m 后" : "限速中"}</small>
                </div>}
                <div className="cab-distance"><small>{hud.dist < 0 ? "越过" : "剩余"}</small><b>{distanceText}</b> m</div>
              </div>
              <div className={"cab-ruler" + (near ? " near" : "")}>
                {near && lv.hint && !auto && <>
                  <i className="cab-zone" style={{ width: pct(lv.tol / 60) }} />
                  <i className="cab-precise" style={{ width: pct(preciseTol / 60) }} />
                  <i className="cab-mark" />
                </>}
                {near && (!lv.hint || auto) && <i className="cab-mark" />}
                {!near && <i className="cab-progress" style={{ width: pct(progress) }} />}
                {pred && hud.kmh > 0 && (!near || Math.abs(pred.offset) <= 60) &&
                  <i className="cab-forecast" style={{ left: pct(near ? 0.5 + pred.offset / 120 : 1 + pred.offset / seg.len) }} />}
                <i className="cab-position" style={{ left: pct(near ? 0.5 - hud.dist / 120 : progress) }} />
              </div>
              <div className="cab-instruction">
                {auto ? "自动驾驶 · 中间站自动停靠" : missed ? "已越过停车区，正在紧急制动"
                  : waiting ? "等待绿灯 · 提前加速会失去起步奖励"
                  : phase === "ready" ? (hud.jumped ? "信号开放 · 按住加速出发" : "按住加速 · 绿灯 1.5 秒内起步有奖励")
                  : pred && hud.kmh > 0 ? <><span>◇ 现在刹车约 {pred.distance.toFixed(1)} m 停稳</span><b>{offsetLabel(pred.offset)}</b></>
                  : pred ? (near ? "白线为车位 · 绿色为精准停车区" : "按住加速继续前进")
                  : "手动驾驶 · 无制动辅助提示"}
              </div>
            </div>
          </div>
          {!auto && <button className={"cab-lever cab-power" + (waiting ? " waiting" : "")} disabled={missed} aria-pressed={hud.mode === "牵引"} {...hold("acc")}>
            <Icon name="power" /><b>{waiting ? "等绿灯" : "加速"}</b><small>{waiting ? "红灯勿按" : "按住前进"}</small><kbd>{usingPad ? "RT" : "W / ↑"}</kbd>
          </button>}
        </div>
      )}
      {askQuit && (
        <div className="cab-overlay" role="dialog" aria-modal="true" aria-label="驾驶暂停">
          <div className="cab-dialog">
            <small>{line.name}　{seg.from} → {seg.to}</small>
            <h2>驾驶已暂停</h2>
            <div className="cab-help">
              <span>加速</span><b>W / ↑</b><b>RT / 左摇杆上</b>
              <span>刹车</span><b>S / ↓ / 空格</b><b>LT / 左摇杆下</b>
              <span>广播 / 鸣笛</span><b>B / H</b><b>X / A</b>
              <span>关门 / 继续</span><b>Enter</b><b>A</b>
              <span>暂停 / 恢复</span><b>Esc</b><b>Start</b>
            </div>
            {lv.hint && !auto && <p>白线是车位，菱形是现在按住刹车的预计停车点。进站后让白线停在绿色区内。</p>}
            <div className="cab-options">
              {["继续行程", "退出重选"].map((label, i) => (
                <button key={label} ref={el => { pauseButtons.current[i] = el; }} className={i === choice ? "cab-primary" : ""}
                  onFocus={() => setChoice(i)} onClick={() => i ? onQuit() : pause(false)}>{label}</button>
              ))}
            </div>
            <details className="cab-itinerary">
              <summary ref={el => { pauseButtons.current[2] = el; }}>沿途车站与广播 · {segIdx + 1} / {trip.segs.length}</summary>
              <p>{trip.names?.join(" → ")}</p>
              <p>{banner.zh}</p>
              {banner.en && <p lang="en">{banner.en}</p>}
            </details>
          </div>
        </div>
      )}
    </div>
  );
}

const clamp = n => Math.max(0, Math.min(1, n));
const pct = n => clamp(n) * 100 + "%";
const offsetLabel = n => Math.abs(n) < 0.05 ? "对准停车标" : (n < 0 ? "提前 " : "越过 ") + Math.abs(n).toFixed(1) + " m";

function Speedometer({ kmh, max, limit, over }) {
  return (
    <div className={"cab-speed" + (over ? " over" : "")}>
      <svg viewBox="0 0 120 110" aria-hidden="true">
        {Array.from({ length: 41 }, (_, i) => {
          const v = max * i / 40;
          const color = limit && v > limit ? "#ff966c" : v <= kmh ? "currentColor" : "#466179";
          return <path key={i} transform={"rotate(" + (-130 + i * 6.5) + " 60 60)"}
            d={i % 5 ? "M60 5v6" : "M60 4v12"} stroke={color} strokeWidth={i % 5 ? 2.5 : 3.5} />;
        })}
        <path d="M56 18h8l-4 7Z" fill="white" transform={"rotate(" + (-130 + kmh * 260 / max) + " 60 60)"} />
        <text x="24" y="107">0</text><text x="94" y="107">{max}</text>
      </svg>
      <strong>{kmh}</strong><small>km/h</small>
    </div>
  );
}

const icons = {
  people: "M15 21v-2a6 6 0 0 0-12 0v2 M9 3a4 4 0 1 0 .01 0 M16 4a3.5 3.5 0 0 1 0 7 M17 14q5 1 5 7",
  pause: "M6 4h3v16H6z M15 4h3v16h-3z",
  sound: "M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14",
  mute: "M3 9h4l5-5v16l-5-5H3z M16 9l6 6 M16 15l6-6",
  brake: "M7 2q-10 10 0 20 M17 2q10 10 0 20 M12 5a7 7 0 1 0 .01 0 M9 12h6",
  power: "M4 13l8-8 8 8 M4 20l8-8 8 8",
  doors: "M3 3h18v18H3z M12 3v18 M7 9v5 M17 9v5",
};
function Icon({ name }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" aria-hidden="true"><path d={icons[name]} /></svg>;
}
