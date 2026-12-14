import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { getCurrentFuseWire, FuseState } from '@electron/fuses';
import { getRawHeader, extractFile, listPackage, statFile } from '@electron/asar';
import { target, version, root } from './runtime.mjs';
import assets from './app/assets.cjs';

const digest = data => createHash('sha256').update(data).digest('hex');

export async function verify(platform) {
  const { dir, exe, asar, fuses } = target(platform);
  assert.equal((await readFile(join(dir, 'version'), 'utf8')).trim(), version);
  const wire = await getCurrentFuseWire(exe);
  for (const [key, value] of Object.entries(fuses)) {
    const expected = key === 'version' ? value : value ? FuseState.ENABLE : FuseState.DISABLE;
    assert.equal(wire[key], expected, 'Unexpected Electron fuse ' + key);
  }
  const hash = digest(getRawHeader(asar).headerString);
  if (platform === 'win32') {
    const pe = await readFile(exe);
    assert.equal(pe.readUInt16LE(pe.readUInt32LE(0x3c) + 4), 0x8664);
    const integrity = JSON.stringify([{ file: 'resources\\app.asar', alg: 'SHA256', value: hash }]);
    assert(pe.includes(integrity), 'Missing Windows ASAR integrity resource');
  }
  const files = new Set();
  for (const item of listPackage(asar)) {
    const nativePath = item.slice(1);
    const file = nativePath.replaceAll('\\', '/');
    const info = statFile(asar, nativePath, false);
    assert(!info.link && !info.unpacked, file);
    if (info.files) continue;
    assert(['main.cjs', 'assets.cjs', 'package.json'].includes(file) ||
      (file.startsWith('site/') && assets.contentType(file.slice(5))), file);
    assert.equal(digest(extractFile(asar, nativePath, false)), info.integrity.hash, file);
    files.add(file);
  }
  for (const file of ['main.cjs', 'assets.cjs']) {
    assert.deepEqual(extractFile(asar, file), await readFile(join(root, 'app', file)));
  }
  assert.equal(JSON.parse(extractFile(asar, 'package.json')).main, 'main.cjs');
  assert.deepEqual(extractFile(asar, join('site', 'icon-512.png')), await readFile(join(root, '../public/icon-512.png')));
  const html = extractFile(asar, join('site', 'index.html')).toString();
  assert(html.includes('__NEXT_DATA__') && html.includes('/_next/static/'), 'Expected Next static export');
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (url === '/' || url.startsWith('#') || url.startsWith('data:')) continue;
    const entry = assets.asset(new URL(url, assets.HOME).href, 'GET');
    assert(entry && files.has('site/' + entry.file), 'Missing or remote asset: ' + url);
  }
  console.log('OK', dir, version, files.size, 'files, ASAR header SHA-256', hash);
}

if (resolve(process.argv[1]) === import.meta.filename) await verify(process.argv[2] || 'win32');
