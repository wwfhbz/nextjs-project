import { createMusic } from "./music.js";

// 所有 Web Audio 声音共用一个上下文。语音由系统独立混音。
let ctx, effectsBus, noise, jointBuffer, train;
let score, scene = null;
let musicError = null, speechEpoch = 0;
const musicListeners = new Set();
export function watchMusicError(handler) {
  musicListeners.add(handler);
  handler(musicError);
  return () => musicListeners.delete(handler);
}
function reportMusicError(key) {
  musicError = key;
  for (const handler of musicListeners) handler(key);
}
let muted = false, watching = false, resuming = false;
let speed = 0, paused = false;
const volumes = { effects: 1, train: 1, voice: 1, music: 0.55 };
const cues = new Set();
const hidden = () => typeof document !== "undefined" && document.hidden;
const silent = () => muted || hidden();

function mixMusic(retry = false) {
  if (!ctx || ctx.state === "closed") return;
  const running = ctx.state === "running" && scene && !silent() && !(scene === "drive" && paused);
  const trim = scene === "drive" ? (speed >= 35 ? 0.225 : 0.15) : 0.34;
  if (running && volumes.music && !score) score = createMusic(ctx, reportMusicError);
  score?.apply(scene, running ? volumes.music * trim : 0, retry);
}

export function setMusicScene(next, retry = false) {
  scene = next;
  mixMusic(retry);
}

function watchVisibility() {
  if (watching || typeof document === "undefined") return;
  watching = true;
  document.addEventListener("visibilitychange", () => {
    if (hidden()) {
      stopCues();
      cancelVoice();
    }
    updateTrain();
    mixMusic();
  });
}

export function setMuted(value) {
  const wasMuted = muted;
  muted = !!value;
  if (muted) {
    stopCues();
    cancelVoice();
  }
  if (wasMuted && !muted) audio(true);
  updateTrain();
  mixMusic();
}

export function setVolumes(values = {}) {
  for (const key of Object.keys(volumes)) {
    const value = values[key];
    if (Number.isFinite(value)) volumes[key] = Math.min(1, Math.max(0, value));
  }
  if (effectsBus) smooth(effectsBus.gain, volumes.effects);
  if (!volumes.effects) stopCues();
  if (!volumes.voice) cancelVoice();
  updateTrain();
  mixMusic();
}

function audio(gesture = false) {
  if (typeof window === "undefined" || silent()) return null;
  watchVisibility();
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx || ctx.state === "closed") {
      ctx = new AC();
      effectsBus = gain(ctx.destination, volumes.effects);
      train = noise = jointBuffer = null;
      score = null;
      ctx.addEventListener?.("statechange", () => mixMusic());
      mixMusic();
      cues.clear();
    }
    if (ctx.state !== "running" && (!resuming || gesture)) {
      resuming = true;
      Promise.resolve(ctx.resume()).then(() => mixMusic()).catch(() => {}).finally(() => { resuming = false; });
    }
    return ctx;
  } catch {
    resuming = false;
    return null;
  }
}

function gain(output, level) {
  const node = ctx.createGain();
  node.gain.value = level;
  node.connect(output);
  return node;
}

function smooth(param, value, time = 0.025) {
  param.setTargetAtTime(value, ctx.currentTime, time);
}

// 每组声源有单独的淡出通道，取消时也能清掉尚未起音的音符。
function group(output) {
  const bus = gain(output, 0);
  const sources = new Set();
  const sound = {
    bus,
    play(source, start, end) {
      sources.add(source);
      source.onended = () => {
        source.disconnect();
        sources.delete(source);
        if (!sources.size) {
          bus.disconnect();
          cues.delete(sound);
        }
      };
      source.start(start);
      if (end !== undefined) source.stop(end);
    },
    fade() {
      // 被浏览器挂起时音频时钟不走，直接断开，避免解锁后重放。
      const running = ctx.state === "running";
      if (running) smooth(bus.gain, 0, 0.008);
      else bus.disconnect();
      for (const source of sources) source.stop(ctx.currentTime + (running ? 0.08 : 0));
      cues.delete(sound);
    },
  };
  return sound;
}

function stopCues() {
  for (const cue of cues) cue.fade();
}

// 复用一段宽带噪声。循环接缝和轮对脉冲都在缓冲区内做淡入淡出。
function trackNoise() {
  if (noise) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.min(1, i / 128, (data.length - 1 - i) / 128);
  }
  return noise;
}

function filteredNoise(sound, type, frequency, level) {
  const source = ctx.createBufferSource();
  source.buffer = trackNoise();
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = 0.7;
  source.connect(filter);
  filter.connect(gain(sound.bus, level));
  sound.play(source, ctx.currentTime);
  return { source, filter };
}

function motor(sound, level, frequency) {
  const source = ctx.createOscillator();
  source.frequency.value = frequency;
  source.connect(gain(sound.bus, level));
  sound.play(source, ctx.currentTime);
  return source.frequency;
}

// 每 25 米一对低沉的轮轨声，轮轴间距约 2.5 米。
function wheelJoints() {
  if (jointBuffer) return jointBuffer;
  jointBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = jointBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const x = t < 0.1 ? t : t - 0.1;
    data[i] = Math.sin(2 * Math.PI * 115 * x) * Math.exp(-95 * x) * (t < 0.1 ? 0.06 : 0.04);
  }
  return jointBuffer;
}

function startTrain(low, high) {
  const sound = group(ctx.destination);
  const rumble = filteredNoise(sound, "lowpass", 160, 0.42);
  const air = filteredNoise(sound, "bandpass", 850, 0.065);
  const joints = ctx.createBufferSource();
  joints.buffer = wheelJoints();
  joints.loop = true;
  joints.connect(sound.bus);
  sound.play(joints, ctx.currentTime);
  return { ...sound, rumble, air, joints, fundamental: motor(sound, 0.027, low), whine: motor(sound, 0.009, high) };
}

function updateTrain() {
  if (!speed || paused || silent() || !volumes.train) {
    train?.fade();
    train = null;
    return;
  }
  const v = Math.min(speed, 160);
  const low = 42 + v * 2.1, high = 170 + v * 5.6;
  if (!train) {
    if (!audio()) return;
    train = startTrain(low, high);
  }
  const load = Math.sqrt(Math.min(v / 90, 1));
  smooth(train.bus.gain, load * volumes.train, 0.065);
  smooth(train.fundamental, low);
  smooth(train.whine, high);
  smooth(train.rumble.filter.frequency, 105 + v * 1.65);
  smooth(train.air.filter.frequency, 480 + v * 9);
  smooth(train.air.source.playbackRate, 0.82 + v * 0.004);
  smooth(train.joints.playbackRate, v / 90);
}

export function setTrainAudio(speedKmh, isPaused = false) {
  const next = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;
  if (paused === isPaused && speed === next) return;
  if (isPaused && !paused) {
    stopCues();
    cancelVoice();
  }
  const change = paused !== isPaused || (speed >= 35) !== (next >= 35);
  paused = isPaused;
  speed = next;
  updateTrain();
  if (change) mixMusic();
}

// 小音量、短起音、指数衰减。限制同时播放的提示组数，给广播留出空间。
function cue(notes, gap, duration, level, type = "sine", airDelay = null) {
  if (!volumes.effects || !audio()) return;
  if (cues.size >= 4) cues.values().next().value.fade();
  const sound = group(effectsBus);
  cues.add(sound);
  smooth(sound.bus.gain, 1, 0.003);
  // 停稳时的排气和关门后的气阀回落。
  if (airDelay !== null) {
    const start = ctx.currentTime + airDelay;
    const valve = ctx.createBufferSource();
    valve.buffer = trackNoise();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1900, start);
    filter.frequency.exponentialRampToValueAtTime(560, start + 0.35);
    const envelope = gain(sound.bus, 0);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(0.09, start + 0.035);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
    valve.connect(filter);
    filter.connect(envelope);
    sound.play(valve, start, start + 0.44);
  }
  notes.forEach((freq, i) => {
    const start = ctx.currentTime + gap * i;
    const source = ctx.createOscillator();
    source.type = type;
    source.frequency.value = freq;
    const envelope = gain(sound.bus, 0);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    envelope.gain.linearRampToValueAtTime(0, start + duration + 0.01);
    source.connect(envelope);
    sound.play(source, start, start + duration + 0.02);
  });
}

export const sfx = {
  unlock: () => audio(true),
  select: () => cue([587, 880], 0.032, 0.09, 0.06),
  chime: () => cue([880, 659, 587], 0.2, 0.62, 0.085, "sine", 0),
  doorClose: () => cue([988, 988, 988, 370], 0.19, 0.18, 0.074, "triangle", 0.53),
  perfect: () => cue([587, 740, 880, 1175], 0.085, 0.39, 0.09),
  good: () => cue([587, 740], 0.095, 0.32, 0.085),
  miss: () => cue([370, 294, 220], 0.125, 0.36, 0.09, "triangle"),
  warn: () => {
    cue([740, 622], 0.086, 0.16, 0.095, "triangle");
    if (volumes.effects && !silent()) score?.duck(0.5);
  },
  tick: () => cue([784], 0, 0.115, 0.07, "triangle"),
  go: () => cue([440, 659, 880], 0.093, 0.35, 0.09, "triangle"),
  win: () => cue([587, 740, 880, 1109, 988, 1175], 0.13, 0.49, 0.09),
};

function speech() {
  try {
    if (typeof window !== "undefined") return window.speechSynthesis;
  } catch {
    // 部分 WebView 禁止访问系统语音。
  }
}

function cancelVoice() {
  speechEpoch++;
  score?.endSpeech();
  try { speech()?.cancel?.(); } catch { /* 系统引擎已退出 */ }
}

export function canSpeak() {
  return !silent() && volumes.voice > 0 && typeof speech()?.speak === "function" &&
    typeof window.SpeechSynthesisUtterance === "function";
}

function utter(text, lang, guide = false, onStart = null) {
  if (!text) return;
  watchVisibility();
  const engine = speech();
  try {
    const u = new window.SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = guide ? 1.05 : lang === "en-US" ? 0.95 : 1;
    u.pitch = guide ? 1.15 : 1;
    u.volume = volumes.voice;
    const epoch = speechEpoch;
    u.onstart = () => {
      if (epoch !== speechEpoch) return;
      if (!silent() && volumes.voice) {
        score?.startSpeech(u, Math.min(90, 2 + text.length / (lang === "en-US" ? 8 : 3)));
      }
      onStart?.();
    };
    u.onend = u.onerror = () => score?.endSpeech(u);
    try {
      const voices = engine.getVoices();
      const voice = voices.find(v => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase())
        || voices.find(v => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
      if (voice) u.voice = voice;
    } catch { /* 音色尚未加载，使用系统默认值 */ }
    engine.speak(u);
  } catch {
    // API 存在但没有可工作的语音服务，继续显示文字。
    onStart?.();
  }
}

// 先中文，再英文。英文片段中的 { zh: 站名 } 仍用中文读。
export function speak(zh, en, { queue: keep = false } = {}) {
  if (!canSpeak()) return;
  if (!keep) cancelVoice();
  utter(zh, "zh-CN");
  for (const part of en || []) {
    if (typeof part === "string") {
      const text = part.replace(/^[\s.,]+/, "").trim();
      if (/[a-z]/i.test(text)) utter(text, "en-US");
    } else utter(part.zh, "zh-CN");
  }
}

export function say(text, { interrupt = false, onStart = null } = {}) {
  if (!text || !canSpeak()) return;
  if (interrupt) cancelVoice();
  utter(text, "zh-CN", true, onStart);
}
