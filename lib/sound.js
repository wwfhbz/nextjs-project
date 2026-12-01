// 声音：到站播报用浏览器自带的中文语音，提示音用 WebAudio 合成
let ctx = null;
let muted = false;

export function setMuted(m) {
  muted = m;
  if (m && typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

function audio() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = "sine", vol = 0.15) {
  const a = audio();
  if (!a || muted) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = a.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  unlock: () => audio(),
  chime: () => { tone(880, 0, 0.35); tone(660, 0.3, 0.5); },
  doorClose: () => { for (let i = 0; i < 4; i++) tone(1200, i * 0.18, 0.1, "square", 0.06); },
  perfect: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, "triangle", 0.18)),
  good: () => [523, 659].forEach((f, i) => tone(f, i * 0.12, 0.25, "triangle", 0.15)),
  miss: () => { tone(300, 0, 0.3, "sawtooth", 0.1); tone(200, 0.25, 0.5, "sawtooth", 0.1); },
  warn: () => tone(1500, 0, 0.12, "square", 0.05),
  tick: () => tone(880, 0, 0.09, "square", 0.05), // 发车倒计时每秒一声
  go: () => { tone(784, 0, 0.18, "triangle", 0.18); tone(1175, 0.16, 0.35, "triangle", 0.18); }, // 绿灯
  win: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.3, "triangle", 0.18)),
};

// ---------- 播报声音：普通话女声 / 四川话男声（用设备自带的语音，挑最自然的那个） ----------
export const VOICE_PROFILES = {
  mandarin: { icon: "👩", label: "普通话 · 女声", desc: "温柔清楚的普通话播报",
    sample: "小司机你好！本次列车开往九联圩方向，下一站，合肥火车站。请站稳扶好。" },
  sichuan: { icon: "👨", label: "四川话 · 男声", desc: "巴适得板的四川话播报",
    sample: "小司机你好噻！本次列车开往九联圩方向，下一站，合肥火车站。站稳扶好哈，莫着急！" },
};
const VKEY = "metro-rush-voice";
let profile = "mandarin";
try { if (typeof localStorage !== "undefined" && VOICE_PROFILES[localStorage.getItem(VKEY)]) profile = localStorage.getItem(VKEY); } catch (e) {}
export const getVoiceProfile = () => profile;
export function setVoiceProfile(p) {
  if (!VOICE_PROFILES[p]) return;
  profile = p;
  try { localStorage.setItem(VKEY, p); } catch (e) {}
}

const FEMALE = /xiaoxiao|xiaoyi|xiaochen|xiaohan|xiaomo|xiaoqiu|xiaorui|xiaoshuang|xiaoxuan|xiaoyan|xiaoyou|xiaomeng|xiaozhen|huihui|yaoyao|tingting|ting-ting|lili|lanlan|shanshan|female|女/i;
const MALE = /yunxi|yunyang|yunjian|yunfeng|yunhao|yunye|yunze|yunjie|kangkang|li-mu|limu|\bmale\b|男/i;
const NATURAL = /natural|neural|online|premium|enhanced|增强|高品质/i;
const SICHUAN = /sichuan|四川|西南/i;
const isMale = (v) => MALE.test(v.name) && !/female/i.test(v.name);
const isFemale = (v) => FEMALE.test(v.name) || (/google/i.test(v.name) && !isMale(v)); // Google 普通话是女声

// 给每个中文声音打分，挑最合适的
function zhScore(v, want) {
  const lang = (v.lang || "").replace("_", "-");
  const sc = SICHUAN.test(lang) || SICHUAN.test(v.name);
  if (!/^zh|^cmn/i.test(lang)) return -1;
  let n = 0;
  if (/^(zh-CN|cmn-Hans|zh-Hans|zh)$/i.test(lang) || sc) n += 10; // 大陆普通话优先，不要台湾、香港口音
  if (/TW|HK|Hant|yue/i.test(lang)) n -= 6;
  if (NATURAL.test(v.name)) n += 4;
  if (want === "sichuan") {
    if (sc) n += 100;
    n += isMale(v) ? 8 : isFemale(v) ? -4 : 0;
  } else {
    if (sc) n -= 50;
    n += isFemale(v) ? 8 : isMale(v) ? -6 : 0;
  }
  if (v.localService === false) n += 1; // 在线声音通常更自然
  return n;
}
function pickVoice(lang) {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const vs = window.speechSynthesis.getVoices();
  if (lang === "en") {
    const en = vs.filter((x) => /^en[-_]/i.test(x.lang));
    const score = (v) => (/en[-_]US/i.test(v.lang) ? 3 : 0) + (NATURAL.test(v.name) ? 4 : 0) +
      (profile === "sichuan" ? (/\bmale|guy|davis|tony|jason|christopher|eric|andrew|brian|daniel|alex|fred/i.test(v.name) && !/female/i.test(v.name) ? 5 : 0)
        : (/female|aria|jenny|ava|emma|samantha|zira|michelle|karen|serena|allison/i.test(v.name) ? 5 : 0));
    return en.sort((a, b) => score(b) - score(a))[0] || null;
  }
  const zh = vs.map((v) => [zhScore(v, profile), v]).filter(([n]) => n >= 0).sort((a, b) => b[0] - a[0]);
  return zh.length ? zh[0][1] : null;
}
// 设置页显示：现在用的是哪个声音，是不是真的四川话 / 女声
export function voiceInfo() {
  const v = pickVoice("zh");
  if (!v) return { name: null, exact: false };
  const exact = profile === "sichuan" ? SICHUAN.test(v.lang) || SICHUAN.test(v.name) : isFemale(v) || !isMale(v);
  return { name: v.name, exact, male: isMale(v) };
}
// 语气：女声柔和一点；四川话男声低沉一点。没有男声时把女声压低一些来“装”男声
function tune(u, lang, kind) {
  const v = lang === "en" ? pickVoice("en") : pickVoice("zh");
  if (v) u.voice = v;
  if (lang === "en") { u.rate = 0.92; u.pitch = profile === "sichuan" ? 0.9 : 1.05; return; }
  if (profile === "sichuan") {
    const fake = v && !isMale(v) && !(SICHUAN.test(v.lang) || SICHUAN.test(v.name));
    u.rate = kind === "say" ? 1 : 0.95;
    u.pitch = fake ? 0.7 : kind === "say" ? 1 : 0.92;
  } else {
    u.rate = kind === "say" ? 1 : 0.95;
    u.pitch = kind === "say" ? 1.12 : 1.02;
  }
}
// 四川话版：小朋友提示换成四川话的说法（广播词保持正式）
const SC_WORDS = [
  [/真棒/g, "巴适得板"], [/太棒了/g, "安逸惨了"], [/很不错/g, "不摆了"], [/加油/g, "雄起"],
  [/什么/g, "啥子"], [/怎么样/g, "咋样"], [/怎么/g, "咋个"], [/谢谢/g, "多谢"], [/好的/g, "要得"],
  [/先别/g, "先莫"], [/别磨蹭/g, "莫磨蹭"], [/不要/g, "莫要"], [/不能走/g, "走不得"],
  [/小朋友/g, "小娃儿"], [/一点点/g, "一丢丢"], [/一点/g, "一哈儿"], [/等一等/g, "等一哈儿"],
  [/啦！/g, "咯！"], [/啦，/g, "咯，"], [/啦。/g, "咯。"], [/吧！/g, "噻！"], [/吧。/g, "噻。"],
];
export function dialect(text) {
  if (profile !== "sichuan" || !text) return text;
  return SC_WORDS.reduce((t, [a, b]) => t.replace(a, b), text);
}

// 播报：先中文，再英文。en 是片段数组：字符串用英文语音读，{ zh: 站名 } 用中文语音读
// queue = true：排在正在说的话后面（比如先说完“怎么玩”再报站），不打断
export function speak(zh, en, { queue: keep = false } = {}) {
  if (muted || typeof window === "undefined" || !window.speechSynthesis) return;
  const s = window.speechSynthesis;
  if (!keep) s.cancel();
  const queue = [[zh, "zh"]];
  (en || []).forEach((x) => {
    if (typeof x === "string") {
      const t = x.replace(/^[\s.,]+/, "").trim();
      if (/[a-z]/i.test(t)) queue.push([t, "en"]);
    } else queue.push([x.zh, "zh"]);
  });
  queue.forEach(([text, lang]) => {
    if (!text) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "en" ? "en-US" : "zh-CN";
    tune(u, lang, "announce");
    s.speak(u);
  });
}

// 给不认字的小朋友的语音提示：句子短、语气活泼（四川话版换成四川话的说法）。
// 默认排在正在播的广播后面；interrupt = true 时打断当前语音马上说（比如有乘客跑过来）。
export function say(text, { interrupt = false } = {}) {
  if (muted || typeof window === "undefined" || !window.speechSynthesis || !text) return;
  const s = window.speechSynthesis;
  if (interrupt) s.cancel();
  const u = new SpeechSynthesisUtterance(dialect(text));
  u.lang = "zh-CN";
  tune(u, "zh", "say");
  s.speak(u);
}
// 设置页试听
export function preview(p) {
  const old = profile;
  profile = p;
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(VOICE_PROFILES[p].sample);
    u.lang = "zh-CN";
    tune(u, "zh", "announce");
    if (!muted) window.speechSynthesis.speak(u);
  }
  profile = old;
}
// 声音列表是异步加载的：加载好后通知（设置页刷新“正在用”）
export function onVoicesReady(fn) {
  if (typeof window === "undefined" || !window.speechSynthesis) return () => {};
  const s = window.speechSynthesis;
  const h = () => fn();
  s.addEventListener ? s.addEventListener("voiceschanged", h) : (s.onvoiceschanged = h);
  fn();
  return () => s.removeEventListener && s.removeEventListener("voiceschanged", h);
}
