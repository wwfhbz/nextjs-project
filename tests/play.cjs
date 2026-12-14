// Run on the static export with Playwright available. No debug hooks in the shipped app.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs");
const url = process.env.METRO_URL || "http://127.0.0.1:3102";
const report = process.env.METRO_REPORT;
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium" });
  const errors = [];
  try {
    const page = await browser.newPage({viewport:{width:1100,height:680}});
    page.setDefaultTimeout(6000);
    page.on("pageerror", e => errors.push(String(e)));
    await page.addInitScript(() => {
      // Step only the frame clock. The real game integrates each frame and renders to Canvas.
      let t = 0, id = 0;
      const queue = new Map();
      window.requestAnimationFrame = cb => { queue.set(++id,cb); return id; };
      window.cancelAnimationFrame = i => queue.delete(i);
      window.stepGame = n => {
        t = Math.max(t,performance.now());
        for(let i=0;i<n;i++){
          t += 50;
          const jobs = [...queue.values()];
          queue.clear();
          jobs.forEach(fn => fn(t));
        }
      };
      const connect = AudioNode.prototype.connect;
      window.peaks = [];
      AudioNode.prototype.connect = function(dest,...args) {
        if (dest === this.context.destination) {
          const meter = this.context.createAnalyser();
          const data = new Float32Array(meter.fftSize);
          connect.call(this,meter);
          setInterval(() => {
            meter.getFloatTimeDomainData(data);
            peaks.push(Math.max(...data.map(Math.abs)));
          },30);
        }
        return connect.call(this,dest,...args);
      };
    });
    const step = async n => {
      await page.evaluate(n=>stepGame(n),n);
      await page.waitForTimeout(25);
    };
    const snap = async name => {
      if (report) await page.screenshot({path: report + "/" + name + ".png"});
    };
    const press = key => page.keyboard.press(key);
    const click = selector => page.locator(selector).first().evaluate(el => el.click());
    const read = selector => page.locator(selector).innerText();
    const expectPage = selector => page.locator(selector).waitFor({state:"attached"});
    const save = () => page.evaluate(()=>localStorage.getItem("metro-rush-progress-v1"));
    async function drive() {
      await expectPage(".cab");
      await step(103);
      assert.match(await read(".cab-signal"), /绿灯/);
      await page.keyboard.down("w");
      await step(245);
      await snap("running");
      const remaining = async () => Number(await read(".cab-distance b"));
      const d = await remaining();
      assert.ok(d > 300);
      await press("Escape"); await step(20);
      assert.equal(await remaining(),d);
      await press("Escape");
      await page.keyboard.up("w");
      await page.keyboard.down("w");
      for (let i=0;i<16 && await remaining()>510;i++) await step(60);
      for (let i=0;i<30 && await remaining()>95;i++) await step(18);
      for (let i=0;i<24 && await remaining()>79;i++) await step(1);
      await page.keyboard.up("w");
      await page.keyboard.down("s");
      await step(72);
      await snap("approach");
      await step(141);
      await page.keyboard.up("s");
      await expectPage(".cab-doors .cab-primary:enabled");
      await press("Enter"); await step(20);
      await expectPage(".cab-result.precise");
      await snap("station");
      console.log((await read(".cab-result")).slice(0,135));
      await press("Enter");
    }
    await page.goto(url);
    await expectPage("[data-mode=daily]:enabled");
    await press("Enter"); await expectPage(".level-intro");
    await press("Enter"); await drive();
    await expectPage(".level-result");
    const progress = JSON.parse(await save());
    assert.ok(progress.levels[1] >= 2 && progress.trips === 1 && progress.coins > 0);
    const peak = await page.evaluate(()=>Math.max(...peaks));
    console.log({peak,stars:progress.levels[1],coins:progress.coins});
    assert.ok(peak > 0.002 && peak < 1);
    await click(".share-btn"); await expectPage(".poster-box img"); await press("Escape");
    await press("Escape"); await expectPage(".levels");
    await press("Escape"); await expectPage(".terminal");
    await click("[data-mode=lines]"); await click(".line-card");
    await click(".practice .go"); await drive();
    await expectPage(".debrief");
    assert.match(await read(".debrief"),/刷新个人最佳/);
    assert.deepEqual(JSON.parse(await save()),progress);
    await click(".debrief .go"); await expectPage(".cab");
    await press("Escape"); await press("ArrowRight"); await press("Enter");
    await expectPage(".setup");
    await press("Escape"); await press("Escape");
    await click('[aria-label="游戏设置"]');
    const download = page.waitForEvent("download");
    await page.getByText("导出存档",{exact:true}).evaluate(el=>el.click());
    const file = await (await download).path();
    assert.deepEqual(JSON.parse(fs.readFileSync(file)),progress);
    await page.locator("input[type=file]").setInputFiles(file);
    await page.getByText("确认替换").evaluate(el=>el.click());
    await page.getByText("已导入进度。",{exact:true}).waitFor({state:"attached"});
    await click(".pref-row button");
    await page.reload(); await expectPage('[aria-label="打开声音"]');
    await page.waitForFunction(() => document.querySelector(".depart")?.innerText.includes("第 2 关"), null, {polling:50});
    assert.match(await read(".depart"),/第 2 关/);
    // Lock access can be revoked after startup. Never replay a failed mutation.
    await page.evaluate(() => {
      const key = "metro-rush-progress-v1";
      const p = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({...p,coins: 500}));
    });
    await page.reload();
    await page.waitForFunction(() => document.querySelector(".depart")?.innerText.includes("第 2 关"), null, {polling:50});
    await page.getByText("列车车库",{exact:true}).evaluate(el=>el.click());
    await expectPage(".skin-btn.buy:enabled");
    const beforePurchase = await save();
    await page.evaluate(() => Object.defineProperty(navigator, "locks", {
      configurable:true, value:{ request: async () => { throw Error("Denied"); } }
    }) && true);
    await click(".skin-btn.buy");
    await expectPage(".save-error");
    assert.match(await read(".save-error"),/无法更新进度/);
    assert.equal(await save(),beforePurchase);
    await page.evaluate(() => delete navigator.locks);
    await click(".skin-btn.buy");
    await page.waitForFunction(() => !document.querySelector(".save-error"), null, {polling:50});
    assert.equal(JSON.parse(await save()).coins,200);
    assert.deepEqual(errors,[]);
    console.log("OK: career, precision, pause, audio, poster, practice, retry, export, import, preferences");
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
