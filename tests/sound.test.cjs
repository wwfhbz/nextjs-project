const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const code = readFileSync(require.resolve("../lib/sound.js"), "utf8");
let version = 0;
const load = () => import("data:text/javascript;base64," + Buffer.from(code).toString("base64") + "#" + version++);

function setup(t) {
  const sources = [], spoken = [], listeners = [], buffers = [];
  const param = () => ({
    setTargetAtTime(value, time, tau) {
      assert.ok(Number.isFinite(value) && tau > 0);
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
