const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');
const [archive, phase] = process.argv.slice(-2);

async function check(win) {
  const wc = win.webContents;
  const run = code => wc.executeJavaScript(code, true);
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
  await run('document.querySelector(".daily-card")?.click()');
  await delay(250);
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
  win.focus();
  for (const full of [true, false]) {
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'F11' });
    await delay(400);
    assert.equal(win.isFullScreen(), full);
  }
  if (phase === 'write') await run('localStorage.setItem("metro-smoke", "saved")');
  else assert.equal(await run('localStorage.getItem("metro-smoke")'), 'saved');
  await run('window.onbeforeunload = e => { e.preventDefault(); e.returnValue = ""; }; void 0');
  let veto = false;
  wc.on('will-prevent-unload', () => { veto = true; });
  win.once('closed', () => {
    if (veto) require('node:fs').writeFileSync(path.join(app.getPath('userData'), phase + '.ok'), 'closed');
  });
  win.close();
}

app.once('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', () => check(win).catch(error => {
    console.error(error);
    app.exit(1);
  }));
});
require(path.join(archive, 'main.cjs'));
