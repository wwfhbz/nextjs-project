import { test } from 'node:test';
import assert from 'node:assert/strict';
import assets from '../app/assets.cjs';

const { HOME, asset, serve, csp } = assets;
const get = suffix => asset(HOME + suffix, 'GET');

test('stable origin and absolute paths used by Next', () => {
  assert.equal(HOME, 'metro://game/');
  assert.equal(get('?route=1#home').file, 'index.html');
  assert.equal(get('_next/static/chunks/pages/_app-87fe.js?v=1').type, 'text/javascript; charset=utf-8');
  assert.equal(get('_next/static/media/font.woff2').type, 'font/woff2');
  assert.equal(get('%E7%AB%99.mp3').file, '站.mp3');
});

test('other origins, remote transports and unsupported methods fail closed', () => {
  for (const url of ['file:///index.html', 'https://game/', 'http://localhost/', 'ws://game/',
    'metro://game.example/', 'metro://game:80/', 'metro://user@game/', 'metro://game@other/']) {
    assert.equal(asset(url, 'GET'), undefined, url);
  }
  for (const method of ['POST', 'PUT', 'HEAD', 'DELETE', 'OPTIONS']) {
    assert.equal(asset(HOME, method), undefined);
  }
});

test('reject traversal, Windows path tricks, private files and API endpoints', () => {
  for (const file of ['../x.js', '.env', 'api/daily/today.json', '%61pi/user.json', 'API/data.js',
    '/index.html', 'C:/evil.js', 'a:b.js', 'bad%00.js', '%5c%5cserver%5cx.js', '%2fetc/index.html',
    'CON.js', 'Nul.png', 'lpt1.js', 'aux.foo.js', 'a./x.js', '%2e%2e/main.js',
    '%252e%252e/x.js', 'a/%2Fmain.js', '%zz.js', 'assets.cjs', 'index.js.map', 'test.exe']) {
    assert.equal(get(file), undefined, file);
  }
});

test('missing or rejected resources return no path details', async () => {
  for (const url of [HOME + 'missing.js', 'https://game/']) {
    const response = await serve({ url, method: 'GET' });
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '');
  }
});

test('CSP excludes remote URLs, script eval, inline scripts and framing', () => {
  const rules = csp.split('; ');
  for (const rule of ["default-src 'none'", "connect-src 'self'", "script-src 'self'",
    "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'"]) assert(rules.includes(rule));
  assert.doesNotMatch(csp, /https?:|wss?:|\*|unsafe-eval/);
});
