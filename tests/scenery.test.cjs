const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const load = (f) => import(pathToFileURL(path.join(root, f)));

test("每条线路都有自己的主景，也都有外景和隧道，来回方向一致", async () => {
  const { ALL_LINES } = await load("lib/lines.js");
  const { sceneOf, stationView, LIGHT } = await load("lib/scenery.js");
  const source = fs.readFileSync(path.join(root, "components/coverArt.js"), "utf8");
  const first = new Set();
  for (const line of ALL_LINES) {
    const st = line.stations;
    const scenes = st.slice(1).map((to, i) => sceneOf(line, st[i], to));
    st.slice(1).forEach((to, i) => assert.deepEqual(sceneOf(line, to, st[i]), scenes[i]));
    assert.equal(scenes[0].tunnel, false);
    first.add(scenes[0].art);
    if (line.suspended) assert.ok(scenes.every((s) => !s.tunnel)); // 空中单轨线全程室外
    else assert.ok(scenes.some((s) => s.tunnel) && scenes.filter((s) => !s.tunnel).length > scenes.length / 2);
    for (const art of [...scenes.map((s) => s.art), ...st.map((n) => stationView(line, n))]) {
      assert.ok(LIGHT[art], art);
      const file = new RegExp(`\\b${art}: "(/art/[^"]+)"`).exec(source);
      assert.ok(file && fs.existsSync(path.join(root, "public", file[1])), art);
    }
  }
  assert.equal(first.size, ALL_LINES.length);
});

test("空中单轨线：每站有自己的画和故事，不混进合肥线网和每日挑战，进度能存能读", async () => {
  const { LINES, SKY_LINE, transfersAt } = await load("lib/lines.js");
  const { ALL_ART } = await load("lib/stationStories.js");
  const { SKINS, SKY_TRAIN } = await load("lib/skins.js");
  const { dailyPlan, ACHIEVEMENTS } = await load("lib/progress.js");
  assert.ok(!LINES.includes(SKY_LINE) && !SKINS.includes(SKY_TRAIN));
  assert.equal(SKY_LINE.dist.length, SKY_LINE.stations.length - 1);
  const kinds = SKY_LINE.stations.map((n) => { assert.ok(ALL_ART[n].story, n); assert.deepEqual(transfersAt(n, SKY_LINE.id), []); return ALL_ART[n].kind; });
  assert.equal(new Set(kinds).size, kinds.length);
  const hefei = new Set(LINES.flatMap((l) => l.stations));
  assert.ok(SKY_LINE.stations.every((n) => !hefei.has(n)));
  for (let i = 0; i < 400; i++) assert.notEqual(dailyPlan(`2026-x-${i}`).line, SKY_LINE);
  assert.ok(ACHIEVEMENTS.some((a) => a.id === "linesky"));
});
