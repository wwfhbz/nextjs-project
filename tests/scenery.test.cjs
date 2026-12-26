const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const load = (f) => import(pathToFileURL(path.join(root, f)));

test("每条线路都有自己的主景，也都有外景和隧道，来回方向一致", async () => {
  const { LINES } = await load("lib/lines.js");
  const { sceneOf, stationView, LIGHT } = await load("lib/scenery.js");
  const source = fs.readFileSync(path.join(root, "components/coverArt.js"), "utf8");
  const first = new Set();
  for (const line of LINES) {
    const st = line.stations;
    const scenes = st.slice(1).map((to, i) => sceneOf(line, st[i], to));
    st.slice(1).forEach((to, i) => assert.deepEqual(sceneOf(line, to, st[i]), scenes[i]));
    assert.equal(scenes[0].tunnel, false);
    first.add(scenes[0].art);
    assert.ok(scenes.some((s) => s.tunnel) && scenes.filter((s) => !s.tunnel).length > scenes.length / 2);
    for (const art of [...scenes.map((s) => s.art), ...st.map((n) => stationView(line, n))]) {
      assert.ok(LIGHT[art], art);
      const file = new RegExp(`\\b${art}: "(/art/[^"]+)"`).exec(source);
      assert.ok(file && fs.existsSync(path.join(root, "public", file[1])), art);
    }
  }
  assert.equal(first.size, LINES.length);
});
