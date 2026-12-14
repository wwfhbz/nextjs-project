import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import extract from '@electron-internal/extract-zip';
import { root, runtimeZip, target } from '../runtime.mjs';
import { verify } from '../verify.mjs';

// Run the actual packaged main module with a test-only observer. No debug
// switches, test IPC or hidden test mode in the shipped program.
const { platform } = process;
assert.equal(process.arch, 'x64');
const { asar } = target(platform);
await verify(platform);
const zip = await runtimeZip(platform);
const temp = await mkdtemp(path.join(root, '.cache', 'smoke-'));
try {
  await extract(zip, { dir: temp });
  const electron = path.join(temp, platform === 'win32' ? 'electron.exe' : 'electron');
  const profile = path.join(temp, 'profile');
  for (const phase of ['write', 'read']) {
    const netlog = path.join(temp, phase + '.json');
    const result = spawnSync(electron, [
      '--log-net-log=' + netlog,
      '--user-data-dir=' + profile, path.join(root, 'test', 'observe.cjs'), asar, phase,
    ], { encoding: 'utf8', timeout: 30000, windowsHide: true });
    if (result.error) {
      console.error(result.stdout, result.stderr);
      throw result.error;
    }
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(await readFile(path.join(profile, phase + '.ok'), 'utf8'), 'closed');
    const { events } = JSON.parse(await readFile(netlog, 'utf8'));
    const remote = events.map(e => e.params?.url).filter(url => /^(https?|wss?):/i.test(url));
    assert.deepEqual([...new Set(remote)], [], 'Unexpected Chromium network requests');
    console.log(phase, 'OK, no remote requests, closed after beforeunload');
  }
} finally {
  await rm(temp, { force: true, recursive: true, maxRetries: 5 });
}
