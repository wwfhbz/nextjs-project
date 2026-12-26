// Exercise the actual MP3 decoders, loop sources and output bus on the exported site.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium" });
  try {
    const page = await browser.newPage({ viewport: {width: 390, height: 844} });
    const errors = [], media = [];
    page.setDefaultTimeout(8000);
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => { if (r.url().includes("/music/")) media.push(r.url().split("/").pop()); });
    await page.addInitScript(() => {
      const native = AudioBufferSourceNode.prototype.start;
      const playing = window.playing = [];
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop && this.buffer?.duration > 30) {
          const item = { duration: this.buffer.duration, start: args[1], end: this.loopEnd, active: true };
          playing.push(item);
          this.addEventListener("ended", () => { item.active = false; });
        }
        return native.apply(this, args);
      };
      const connect = AudioNode.prototype.connect;
      const meters = [];
      AudioNode.prototype.connect = function (dest, ...args) {
        if (dest === this.context.destination) {
          const meter = this.context.createAnalyser();
          connect.call(this, meter);
          meters.push(meter);
        }
        return connect.call(this, dest, ...args);
      };
      window.level = () => Math.max(0,...meters.map(meter => {
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return Math.max(...samples.map(Math.abs));
      }));
    });
    await page.goto(process.env.METRO_URL || "http://127.0.0.1:3102");
    const active = () => page.evaluate(() => playing.filter(s => s.active));
    const waitTrack = async length => {
      await page.waitForFunction(length => {
        const tracks = playing.filter(s => s.active);
        return tracks.length === 1 && Math.abs(tracks[0].duration - length) < 0.08;
      }, length);
      const [track] = await active();
      assert.ok(Math.abs(track.end - length) < 0.08);
    };
    const waitQuiet = async () => {
      await page.waitForFunction(() => !playing.some(s => s.active) && level() < .0001);
    };
    const settings = () => page.locator('[aria-label="游戏设置"]').click();
    await page.locator("[data-mode=daily]:enabled").waitFor();
    assert.deepEqual(media, []);
    await settings();
    await waitTrack(60);
    await page.waitForTimeout(800);
    const levels = await page.evaluate(() => level());
    assert.ok(levels > 0.002 && levels < 0.5);
    const music = page.getByRole("slider",{ name:"背景音乐" });
    assert.equal(await music.inputValue(),"55");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.METRO_REPORT) await page.screenshot({path:process.env.METRO_REPORT + "/music.png"});
    const picker = page.locator(".track-picker button");
    await picker.nth(1).click();
    await waitTrack(68.571);
    await music.fill("0");
    await waitQuiet();
    await music.fill("42");
    await waitTrack(68.571);
    assert.ok((await active())[0].start > 0);
    await page.locator(".pref-row button").first().click();
    await waitQuiet();
    await page.reload();
    await page.locator('[aria-label="打开声音"]').waitFor();
    await settings();
    assert.equal(await music.inputValue(),"42");
    assert.deepEqual(await active(),[]);
    await page.locator(".pref-row button").first().click();
    await waitTrack(60);
    await page.keyboard.press("Escape");
    await page.locator(".depart").click();
    await page.locator(".start-btn").click();
    await page.locator(".cab").waitFor();
    await waitTrack(68.571);
    await page.keyboard.press("Escape");
    await waitQuiet();
    await page.keyboard.press("Escape");
    await waitTrack(68.571);
    assert.ok((await active())[0].start > 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(media, ["sunset.mp3","across-town.mp3","sunset.mp3","across-town.mp3"]);
    // Upgrade a silent legacy profile and simulate a temporary CDN outage.
    await page.evaluate(() => {
      localStorage.setItem("metro-rush-settings-v1",JSON.stringify({effects:0,train:0,voice:0,mute:false}));
    });
    await page.goto(process.env.METRO_URL || "http://127.0.0.1:3102");
    await page.locator("[data-mode=daily]:enabled").waitFor();
    await settings();
    assert.equal(await music.inputValue(),"0");
    assert.equal(media.length,4);
    await page.route("**/music/sunset.mp3", route => route.abort(),{times:1});
    await music.fill("55");
    await page.getByText(/暂时无法播放/).waitFor();
    await picker.nth(0).click();
    await waitTrack(60);
    assert.equal(await page.getByText(/暂时无法播放/).count(),0);
    assert.deepEqual(errors,[]);
    console.log("OK: no autoplay, menu/drive MP3, level",levels,"volume, reload, mute, pause, resume and track switching");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
