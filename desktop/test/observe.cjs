const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');
const [archive, phase] = process.argv.slice(-2);
// A virtual X server often has no working accelerated graphics backend.
// Keep software rendering opt-in and confined to the test harness.
if (process.env.METRO_TEST_SOFTWARE === '1') app.disableHardwareAcceleration();

async function check(win) {
  const wc = win.webContents;
  const run = async code => {
    const timeout = setTimeout(() => {
      console.error(phase, "Timeout", code.slice(0, 80), wc.isLoading(), wc.getURL());
      app.exit(1);
    }, 7000);
    try { return await wc.executeJavaScript(code, true); }
    finally { clearTimeout(timeout); }
  };
  console.log(phase, 'loaded');
  wc.on('render-process-gone', (_event, details) => console.error(phase, details.reason));
  wc.on('console-message', (_event, detail) => {
    if (detail.level === 'error') console.error(detail.message.slice(0, 180));
  });
  for (let i = 0; i < 50; i++) {
    if (await run('!!window.next?.router && [...document.fonts].some(f => f.status === "loaded")')) break;
    await delay(100);
  }
  await delay(250);
  assert.equal(wc.getURL(), 'metro://game/');
  assert.equal(await run('isSecureContext && typeof require === "undefined" && typeof process === "undefined"'), true);
  assert.equal(await run('!!window.next?.router && document.querySelectorAll("button").length > 0'), true);
  assert.equal(await run('document.styleSheets.length > 0 && [...document.fonts].some(font => font.status === "loaded")'), true);
  assert.equal(await run('fetch("/icon-512.png").then(r => r.headers.get("content-type"))'), 'image/png');
  const savePath = path.join(app.getPath('userData'), 'progress.json');
  const fs = require('node:fs');
  await run('document.querySelector(\'button[aria-label="游戏设置"]\').click()');
  await delay(200);
  if (phase === 'write') {
    const download = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('No local JSON download')), 5000);
      wc.session.once('will-download', (event, item) => {
        if (event.defaultPrevented) return reject(Error('JSON rejected by download policy'));
        item.setSavePath(savePath);
        item.once('done', (_e,state) => { clearTimeout(timeout); resolve(state); });
      });
    });
    await run('[...document.querySelectorAll("button")].find(el => el.textContent === "导出存档").click()');
    assert.equal(await download, 'completed');
    const save = JSON.parse(fs.readFileSync(savePath, 'utf8'));
    assert.equal(save.trips, 0);
    save.coins = 42;
    await run(`(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(JSON.stringify(save))}], "qa.json", {type:"application/json"}));
      const input = document.querySelector("input[type=file]");
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", {bubbles:true}));
    })()`);
    await delay(200);
    await run('[...document.querySelectorAll("button")].find(el => el.textContent === "确认替换").click()');
    await delay(200);
  }
  assert.equal(await run('JSON.parse(localStorage.getItem("metro-rush-progress-v1")).coins'), 42);
  await run('document.querySelector(".back-fab").click()');
  await delay(250);
  await run('document.querySelector("[data-mode=daily]").click()');
  await delay(250);
  assert.equal(await run('!!document.querySelector(".setup .daily-note")'), true);
  await run('document.querySelector(".start-btn").click()');
  await delay(400);
  assert.equal(await run('document.querySelector(".cab canvas")?.width > 0'), true);
  console.log(phase, 'driving');
  assert.deepEqual(await run(`performance.getEntriesByType('resource').map(e => e.name)
    .filter(url => /^(https?|wss?):|^metro:\\/\\/game\\/api\\//i.test(url))`), []);
  assert.equal(await run('fetch("/api/daily/test").then(r => r.ok, () => false)'), false);
  assert.equal(await run(`new Promise(resolve => {
    addEventListener("securitypolicyviolation", e => resolve(e.effectiveDirective), { once: true });
    fetch("https://127.0.0.1:65431/").catch(() => {});
    setTimeout(() => resolve("missing"), 1000);
  })`), 'connect-src');
  assert.equal(await run('window.open("metro://game/") === null'), true);
  await run('location.href = "metro://game/404.html"');
  await delay(150);
  assert.equal(wc.getURL(), 'metro://game/');
  assert.equal(BrowserWindow.getAllWindows().length, 1);
  console.log(phase, 'offline');
  win.focus();
  for (const full of [true, false]) {
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
    await delay(400);
    assert.equal(win.isFullScreen(), full);
  }
  console.log(phase, 'fullscreen');
  if (phase === 'write') await run('localStorage.setItem("metro-smoke", "saved")');
  else assert.equal(await run('localStorage.getItem("metro-smoke")'), 'saved');
  await run('window.onbeforeunload = e => { e.preventDefault(); e.returnValue = ""; }; void 0');
  let veto = false;
  wc.on('will-prevent-unload', () => { veto = true; });
  win.once('closed', () => {
    if (veto) require('node:fs').writeFileSync(path.join(app.getPath('userData'), phase + '.ok'), 'closed');
  });
  console.log(phase, 'closing');
  win.close();
}

app.once('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', () => check(win).catch(error => {
    console.error(error);
    app.exit(1);
  }));
});
require(path.join(archive, 'main.cjs'));
