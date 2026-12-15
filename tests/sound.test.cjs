const test = require("node:test");
const assert = require("node:assert/strict");
let version = 0;
const load = () => import("../lib/sound.js?test=" + version++);

function setup(t) {
  const sources = [], spoken = [], listeners = [], buffers = [];
  const param = () => ({
    changes: [],
    cancelScheduledValues(time) { this.changes = this.changes.filter(c => c.time < time); },
    setTargetAtTime(value, time, tau) {
      assert.ok(Number.isFinite(value) && tau > 0);
      this.changes.push({value,time});
      this.target = value;
    },
    setValueAtTime(value) { this.value = value; },
    linearRampToValueAtTime(value) { this.value = value; },
    exponentialRampToValueAtTime(value) { assert.ok(value > 0); },
  });
  const node = () => ({
    connect(output) { this.output = output; },
    disconnect() { this.output = null; },
  });
  function source(attrs) {
    const result = {
      ...attrs,
      ...node(),
      start(time) { this.startTime = time; },
      stop(time) { this.stopTime = time; },
    };
    sources.push(result);
    return result;
  }
  class Context {
    currentTime = 2;
    sampleRate = 44100;
    state = "running";
    destination = node();
    createGain() { return { ...node(), gain: param() }; }
    createOscillator() { return source({ frequency: param() }); }
    createBufferSource() { return source({ playbackRate: param() }); }
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param() }; }
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      buffers.push(data);
      return { getChannelData: () => data };
    }
  }
  global.window = {
    AudioContext: Context,
    speechSynthesis: {
      cancel() { spoken.length = 0; },
      speak(u) { spoken.push(u); },
      getVoices() { return [{ lang: "zh_CN" }, { lang: "en-US" }]; },
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
  };
  global.document = {
    hidden: false,
    addEventListener(event, fn) {
      assert.equal(event, "visibilitychange");
      listeners.push(fn);
    },
  };
  t.after(() => { delete global.window; delete global.document; });
  return { sources, spoken, listeners, buffers };
}

const flush = () => new Promise(resolve => setImmediate(resolve));
function simulateFiles(t) {
  const env = setup(t);
  const saved = global.fetch;
  const requests = [];
  global.fetch = async path => {
    requests.push(path);
    return { ok:true, arrayBuffer:async () => new ArrayBuffer(32) };
  };
  t.after(() => {global.fetch = saved;});
  return {...env, requests};
}

test("交替切歌只解码一次，暂停清理淡出曲目，迟到的请求不能恢复音乐", async t => {
  const {sources,requests} = simulateFiles(t);
  const m = await load();
  const context = m.sfx.unlock();
  const pending = [];
  context.decodeAudioData = () => new Promise(resolve=>pending.push(resolve));
  for(let i=0;i<10;i++) m.setMusicScene(i%2 ? "drive" : "menu");
  await flush();
  assert.equal(requests.length,2);
  assert.equal(pending.length,2);
  pending[1]({duration:69});
  await flush();
  pending[0]({duration:60});
  await flush();
  assert.equal(sources.length,1);
  assert.ok(sources[0].loopEnd>68);
  m.setMusicScene("menu");
  await flush();
  pending[2]({duration:60});
  await flush();
  assert.equal(sources.length,2);
  const fading = sources[0].output;
  m.setMuted(true);
  assert.equal(fading.output,null);
  assert.ok(sources[1].stopTime <= context.currentTime + .08);
  m.setMuted(false);
  m.setMusicScene("drive");
  await flush();
  m.setTrainAudio(0,true);
  pending[3]({duration:69});
  await flush();
  assert.equal(sources.length,2);
});

test("解码挂起时可手动重试，旧解码迟到不会重复播放", async t => {
  const { sources } = simulateFiles(t);
  const m = await load();
  const ctx = m.sfx.unlock();
  const errors = [];
  const unwatch = m.watchMusicError(track => errors.push(track));
  t.after(unwatch);
  let complete;
  ctx.decodeAudioData = () => new Promise(resolve => { complete = resolve; });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  m.setMusicScene("menu");
  await flush();
  t.mock.timers.tick(10001);
  await flush();
  assert.equal(errors.at(-1),"menu");
  ctx.decodeAudioData = async () => ({duration:60});
  m.setMusicScene("menu",true);
  await flush();
  complete({duration:60});
  await flush();
  assert.equal(errors.at(-1),null);
  assert.equal(sources.length,1);
});

test("未取得播放权限时不下载音乐，下一次手势可重新申请，长语音和后台可恢复", async t => {
  const {sources,spoken,requests,listeners} = simulateFiles(t);
  const m = await load();
  const context = m.sfx.unlock();
  context.state = "suspended";
  context.resume = () => new Promise(()=>{});
  context.decodeAudioData = async () => ({duration:60});
  m.setMusicScene("menu");
  m.sfx.unlock();
  await flush();
  assert.equal(requests.length,0);
  context.resume = async () => {context.state = "running";};
  m.sfx.unlock();
  await flush();
  assert.equal(requests.length,1);
  const bus = sources[0].output.output.gain;
  m.say("长播报".repeat(55));
  spoken[0].onstart();
  assert.ok(bus.changes.at(-1).time > context.currentTime + 40);
  m.setVolumes({voice:0});
  assert.deepEqual(bus.changes.at(-1),{value:1,time:context.currentTime});
  document.hidden = true;
  listeners[0]();
  assert.ok(sources[0].stopTime);
  document.hidden = false;
  listeners[0]();
  await flush();
  assert.equal(sources.length,2);
  assert.equal(requests.length,1);
});

test("SSR、无语音引擎和受限 WebView 可继续游戏", async t => {
  const m = await load();
  assert.equal(m.canSpeak(), false);
  m.sfx.select();
  m.setTrainAudio(25);
  setup(t);
  delete window.SpeechSynthesisUtterance;
  assert.equal(m.canSpeak(), false);
  m.say("提示");
  delete window.speechSynthesis;
  delete window.AudioContext;
  m.setTrainAudio(50);
  m.sfx.chime();
  m.speak("报站");
  m.setMuted(true);
});

test("连续调速复用节点，停车、暂停、静音和后台淡出，恢复时重用采样", async t => {
  const { sources, listeners, buffers } = setup(t);
  const m = await load();
  m.setTrainAudio(10);
  const motor = sources.find(s => s.frequency);
  const initial = motor.frequency.target;
  const count = sources.length;
  for (let i = 0; i < 3000; i++) m.setTrainAudio(10 + i / 50);
  assert.equal(sources.length, count);
  assert.ok(motor.frequency.target > initial);
  const bus = motor.output.output;
  m.setVolumes({ train: 0.4 });
  assert.ok(bus.gain.target > 0 && bus.gain.target <= 0.4);
  m.setTrainAudio(70, true);
  assert.equal(bus.gain.target, 0);
  for (const s of sources) {
    assert.ok(s.stopTime > 2 && s.stopTime < 2.2);
    s.onended();
    assert.equal(s.output, null);
  }
  assert.equal(bus.output, null);
  m.setTrainAudio(70);
  assert.equal(sources.length, count * 2);
  document.hidden = true;
  listeners[0]();
  m.setTrainAudio(80);
  m.sfx.good();
  assert.equal(sources.length, count * 2);
  assert.ok(sources.every(s => s.stopTime));
  document.hidden = false;
  listeners[0]();
  assert.equal(sources.length, count * 3);
  m.setMuted(true);
  m.setTrainAudio(75);
  assert.ok(sources.every(s => s.stopTime));
  m.setMuted(false);
  m.setTrainAudio(0);
  assert.equal(sources.length, count * 4);
  assert.ok(sources.every(s => s.stopTime));
  assert.equal(listeners.length, 1);
  assert.equal(buffers.length, 2);
});

test("所有提示音都有包络和终点，独立音量、连点限制和取消生效", async t => {
  const { sources } = setup(t);
  const m = await load();
  m.setVolumes({ effects: -1, train: 0 });
  m.sfx.select();
  m.setTrainAudio(55);
  assert.equal(sources.length, 0);
  m.setVolumes({ effects: 0.35 });
  for (const name of ["select", "chime", "doorClose", "perfect", "good", "miss", "warn", "tick", "go", "win"]) {
    m.sfx[name]();
    const s = sources.at(-1);
    assert.ok(s.stopTime > s.startTime);
    assert.equal(s.output.gain.value, 0);
    assert.equal(s.output.output.output.gain.value, 0.35);
  }
  assert.equal(sources[0].stopTime, 2.08);
  m.setVolumes({ effects: 0 });
  assert.ok(sources.every(s => s.stopTime === 2.08));
});

test("双语报站、提示回调、排队、打断及语音音量", async t => {
  const { spoken, listeners } = setup(t);
  const m = await load();
  m.setVolumes({ voice: 0.6 });
  let called = false;
  m.say("路线", { onStart: () => { called = true; } });
  spoken[0].onstart();
  assert.ok(called);
  m.speak("下一站", [" , Next stop", { zh: "东门" }, "."], { queue: true });
  assert.deepEqual(spoken.map(u => u.text), ["路线", "下一站", "Next stop", "东门"]);
  assert.equal(spoken[2].voice.lang, "en-US");
  assert.ok(spoken.every(u => u.volume === 0.6));
  m.say("注意", { interrupt: true });
  assert.equal(spoken.length, 1);
  m.setVolumes({ voice: 0 });
  assert.equal(m.canSpeak(), false);
  assert.equal(spoken.length, 0);
  m.setVolumes({ voice: 3 });
  delete window.speechSynthesis.getVoices;
  m.say("默认声音");
  assert.equal(spoken[0].volume, 1);
  document.hidden = true;
  listeners[0]();
  assert.equal(spoken.length, 0);
  assert.equal(m.canSpeak(), false);
});

test("音频上下文受限时拒绝恢复也不抛错，静音断开待播提示", async t => {
  const { sources } = setup(t);
  const m = await load();
  const ctx = m.sfx.unlock();
  ctx.state = "suspended";
  ctx.resume = () => Promise.reject(new Error("gesture required"));
  m.sfx.win();
  m.setMuted(true);
  assert.ok(sources.every(s => s.stopTime === ctx.currentTime && !s.output.output.output));
  await new Promise(resolve => setImmediate(resolve));
});
