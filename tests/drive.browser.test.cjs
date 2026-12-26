// 可选的无头浏览器集成测试。使用已有 Next SWC 在内存编译，不改 _app 或声音模块。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
let chromium;
try { ({ chromium } = require("playwright")); } catch {}
const executablePath = process.env.CHROMIUM_PATH || "/usr/bin/chromium";

async function openCab() {
  const browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  try {
    await page.setContent('<!DOCTYPE html><html lang="zh-CN"><style>' + read("styles/globals.css") +
      read("styles/drive.css") + '</style><body><div id="__next"></div></body></html>');
    for (const pkg of ["react", "react-dom"]) {
      await page.addScriptTag({ content: read("node_modules/" + pkg + "/umd/" + pkg + ".production.min.js") });
    }
    const files = ["lib/vips", "lib/lines", "lib/driving", "lib/rules", "lib/stationStories",
      "lib/skins", "lib/scenery", "components/coverArt", "components/stationArt", "components/scene", "components/Drive"];
    const { transformSync } = require("next/dist/build/swc");
    const bundle = files.map(file => {
      const filename = file + ".js";
      const { code } = transformSync(read(filename), { filename, jsc: {
        parser: { syntax: "ecmascript", jsx: true }, target: "es2020",
        transform: { react: { runtime: "classic" } },
      }, module: { type: "commonjs" } });
      return 'load("' + path.basename(file) + '", function(module,exports,require){' + code + '\n});';
    }).join("\n");
    await page.addScriptTag({ content: `
      const modules = {react: React, sound: {
        say() {}, speak() {}, sfx: new Proxy({}, { get: () => () => {} }),
        setTrainAudio(speed, paused = false) { window.audio = [speed, paused]; },
      }};
      function load(id, fn) {
        const m = {exports:{}};
        fn(m, m.exports, name => modules[name.split("/").pop().replace(/\\.js$/, "")]);
        modules[id] = m.exports;
      }
      ${bundle}
      let queued, now = performance.now(), key = 0;
      window.requestAnimationFrame = cb => { queued = cb; return 1; };
      window.cancelAnimationFrame = () => { queued = null; };
      window.advance = n => ReactDOM.flushSync(() => {
        for(let i = 0; i < n && queued; i++) queued(now += 50);
      });
      window.pads = [];
      navigator.getGamepads = () => window.pads;
      window.pad = (...indices) => {
        if (!window.pads.length) window.dispatchEvent(Object.assign(new Event("gamepadconnected"), {gamepad:{index:0}}));
        window.pads = [{index: 0, mapping: "standard", buttons: Array.from({length: 17},
          (_, i) => ({pressed: indices.includes(i)})), axes:[0,0]}];
        advance(1);
      };
      const root = ReactDOM.createRoot(document.getElementById("__next"));
      window.unmount = () => root.unmount();
      window.mount = (level = 1, overrides = {}, auto = false) => {
        const line = {...modules.lines.LINES[0], level};
        const trip = modules.lines.buildTrip(line,0,1,1);
        Object.assign(trip.segs[0], {len: 650, late: false, event: null, vip: null}, overrides);
        ReactDOM.flushSync(() => root.render(React.createElement(modules.Drive.default, {
          key: ++key, line, trip, player:"测试司机", onFinish:r=>window.result=r, onQuit:()=>window.quit=true,
          onMute() {}, skin:modules.skins.SKINS[0], escort:auto?{auto:true}:null,
        })));
        advance(1);
      };
      mount();
    ` });
    assert.deepEqual(errors, []);
    return { browser, page, errors };
  } catch (e) { await browser.close(); throw e; }
}
module.exports = openCab;

if (require.main === module) test("驾驶台多尺寸、暂停、手柄、事件、关门与换乘自动驾驶", {
  skip: !chromium || !fs.existsSync(executablePath) ? "需要 Playwright 和 Chromium" : false,
}, async t => {
  const { browser, page, errors } = await openCab();
  t.after(() => browser.close());
  const run = n => page.evaluate(n => advance(n), n);
  const audio = () => page.evaluate(() => window.audio);
  const dialog = () => page.locator('[role="dialog"]').count();
  const press = (...buttons) => page.evaluate(buttons => pad(...buttons), buttons);
  for (const [width, height] of [[1366, 768], [844, 390], [568, 320], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const bounds = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      return [rect("canvas").height / innerHeight, rect(".cab-power").right <= innerWidth,
        rect(".cab-desk").bottom <= innerHeight + 1];
    });
    assert.ok(bounds[0] > .46 && bounds[1] && bounds[2], width + " " + bounds);
  }
  await page.evaluate(() => mount(1,{event:{type:"horn",at:8}}));
  await run(103);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await dialog(), 1);
  assert.deepEqual(await audio(), [0, true]);
  await run(90);
  await page.keyboard.press("Escape");
  await page.keyboard.down("w");
  await run(60);
  assert.ok((await audio())[0] > 20);
  await page.keyboard.up("w");
  await page.keyboard.down("Space");
  await run(4);
  assert.ok((await audio())[0] < 25);
  await page.keyboard.up("Space");
  assert.equal(await page.locator(".cab-event").count(), 1);
  await press(9);
  await press(9);
  assert.equal(await dialog(), 1);
  await run(135);
  assert.equal(await page.locator(".cab-event").count(), 1);
  await press();
  await press(9);
  assert.equal(await dialog(), 0);
  await press(2);
  assert.equal(await page.locator(".cab-event").count(), 0);
  await press(7);
  await run(5);
  assert.equal(await page.locator(".cab-event").count(), 0);
  assert.ok((await audio())[0] > 23);
  await press(6);
  await run(5);
  assert.ok((await audio())[0] < 23);
  await press();
  await page.keyboard.down("s");
  const before = (await audio())[0];
  await run(3);
  assert.ok((await audio())[0] < before);
  await page.keyboard.up("s");
  await press(7);
  await press(7, 9);
  await press(7);
  await press(7, 9);
  await press(7);
  assert.equal(await page.locator(".cab-power").getAttribute("aria-pressed"), "false");
  await press();
  await page.evaluate(() => { pads = []; advance(1); });
  assert.equal(await dialog(), 1);
  await page.keyboard.press("Escape");
  await page.evaluate(() => mount(3, {len: 15}));
  await run(105);
  await press(7);
  await run(52);
  assert.equal(await page.locator(".cab-forecast").count(), 0);
  await press(6);
  await run(110);
  await press();
  await press(0);
  await run(18);
  assert.equal(await page.locator(".cab-result").count(), 1);
  await press();
  await press(0);
  assert.equal(await page.evaluate(() => window.result[0].kind), "precise");
  assert.equal(await page.evaluate(() => window.result[0].start), "perfect");
  await page.evaluate(() => { pad(0,7); mount(); pad(7); advance(4); });
  assert.doesNotMatch(await page.locator(".cab").innerText(), /红灯抢跑/);
  await press();
  await press(7);
  await run(3);
  assert.match(await page.locator(".cab-feedback").textContent(), /抢跑/);
  await page.evaluate(() => { pad(); mount(); });
  await page.locator(".cab-power").dispatchEvent("pointerdown", { pointerId: 12, button: 0 });
  await run(2);
  assert.match(await page.locator(".cab-feedback").textContent(), /抢跑/);
  await page.locator(".cab-power").dispatchEvent("pointercancel", { pointerId: 12 });
  await run(101);
  assert.equal((await audio())[0], 0);
  await page.evaluate(() => mount(2, {len: 18, event: {type: "intercom", at: 2}}));
  await page.keyboard.down("w");
  await run(315);
  await page.keyboard.up("w");
  assert.equal(await page.locator(".cab-result.missed").count(), 1);
  await page.keyboard.press("Enter");
  const missed = await page.evaluate(() => window.result[0]);
  assert.equal(missed.start, "jump");
  assert.equal(missed.event, "fail");
  assert.equal(missed.total, 0);
  await page.evaluate(() => { window.result=null; mount(1, {}, true); });
  await run(200);
  assert.equal(await page.evaluate(() => window.result[0].onboard), 100);
  await page.evaluate(() => { mount(); advance(103); });
  await page.keyboard.down("s");
  await page.keyboard.down("w");
  await run(42);
  assert.equal((await audio())[0], 0);
  await page.keyboard.up("s");
  await run(5);
  assert.equal(await page.locator(".cab-feedback").count(), 0);
  await page.keyboard.up("w");
  await page.evaluate(() => unmount());
  assert.deepEqual(await audio(), [0, false]);
  assert.deepEqual(errors, []);
});
