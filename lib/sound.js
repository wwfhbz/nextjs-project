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

function voiceFor(lang) {
  const vs = window.speechSynthesis.getVoices();
  if (lang === "en") {
    return vs.find((x) => /en[-_]US/i.test(x.lang)) || vs.find((x) => /^en/i.test(x.lang));
  }
  return vs.find((x) => /zh[-_]CN/i.test(x.lang)) || vs.find((x) => /^zh/i.test(x.lang));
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
    u.rate = lang === "en" ? 0.95 : 1;
    u.pitch = 1.05;
    const v = voiceFor(lang);
    if (v) u.voice = v;
    s.speak(u);
  });
}

// 给不认字的小朋友的语音提示：语气更活泼、句子短。
// 默认排在正在播的广播后面；interrupt = true 时打断当前语音马上说（比如有乘客跑过来）。
export function say(text, { interrupt = false, onStart = null } = {}) {
  if (muted || typeof window === "undefined" || !window.speechSynthesis || !text) return;
  const s = window.speechSynthesis;
  if (interrupt) s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.rate = 1.05;
  u.pitch = 1.25;
  if (onStart) u.onstart = onStart;
  const v = voiceFor("zh");
  if (v) u.voice = v;
  s.speak(u);
}
// 现在能不能说话（静音或浏览器不支持时，画面直接把字全显示出来）
export function canSpeak() {
  return !muted && typeof window !== "undefined" && !!window.speechSynthesis;
}
