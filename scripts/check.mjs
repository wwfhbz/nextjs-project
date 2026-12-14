// Independent stages stop on the first non-transient failure. No git or publish operations.
import { spawnSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";
import { retry } from "./retry.mjs";

const executable = process.env.CHROMIUM_PATH || ["/usr/bin/chromium", chromium.executablePath()].find(existsSync);
if (!executable || !existsSync(executable)) throw Error("Set CHROMIUM_PATH or install Chromium with Playwright");
const env = { ...process.env, CHROMIUM_PATH: executable, NEXT_TELEMETRY_DISABLED:"1" };
const end = Date.now()+600000;
function stage(cmd, args, cwd=".") {
  console.log("▶",cwd,cmd,...args);
  retry(() => {
    const remaining = end-Date.now();
    if (remaining <= 0) throw Error("10 minute check budget exceeded");
    const result = spawnSync(cmd, args, { cwd, env, encoding:"utf8", timeout:Math.min(remaining,180000),maxBuffer:8*1024*1024 });
    process.stdout.write((result.stdout || "") + (result.stderr || ""));
    if (result.error) throw result.error;
    if (result.status !== 0 || /(?:ℹ|#) skipped [1-9]|# SKIP\b/i.test(result.stdout)) throw Error("Stage failed or skipped: " + args.join(" "));
  });
}

stage(process.execPath,["node_modules/next/dist/bin/next","build"]);
stage(process.execPath,["--test","tests/*.test.cjs"]);
stage(process.execPath,["--test","test/*.test.mjs"],"desktop");
stage("python3",["-B","-m","unittest","discover","-s","deploy/tests"]);
const server = spawn("python3",["-m","http.server","0","--bind","127.0.0.1","--directory",resolve("out")],
  {env:{ ...env, PYTHONUNBUFFERED:"1" },stdio:["ignore","pipe","ignore"]});
try {
  const port = await Promise.race([
    new Promise((done,fail) => {
      server.once("error",fail);
      server.once("exit",()=>fail(Error("Preview server exited early")));
      server.stdout.on("data",data => { const m = /port (\d+)/.exec(data); if(m) done(m[1]); });
    }),
    sleep(5000,null,{ref:false}).then(()=>{throw Error("Static export server not ready");}),
  ]);
  env.METRO_URL="http://127.0.0.1:"+port;
  stage(process.execPath,["tests/play.cjs"]);
} finally { server.kill(); }
console.log("All checks passed.");
