const { readFile } = require('node:fs/promises');
const path = require('node:path');

const HOME = 'metro://game/';
const types = new Map(Object.entries({
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json',
  webmanifest: 'application/manifest+json', woff: 'font/woff', woff2: 'font/woff2',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  svg: 'image/svg+xml', ico: 'image/x-icon', gif: 'image/gif',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
}));

// Use the same allowlist when staging files and serving the read-only ASAR.
// Never pass a URL (including encoded separators or NTFS streams) to the OS.
function contentType(file) {
  if (!file || file.split('/').some(part =>
    !/^[\p{L}\p{N}_@-][\p{L}\p{N}_.@-]*$/u.test(part) || part.endsWith('.') ||
    /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part))) return;
  if (/^api(\/|$)/i.test(file)) return;
  return types.get(path.posix.extname(file).slice(1).toLowerCase());
}

function asset(url, method) {
  if (method !== 'GET' || !url.startsWith(HOME)) return;
  try {
    const raw = url.slice(HOME.length).split(/[?#]/, 1)[0];
    if (/%2f/i.test(raw)) return;
    const file = decodeURIComponent(raw) || 'index.html';
    const type = contentType(file);
    if (type) return { file, type };
  } catch { /* malformed escape */ }
}

const csp = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "font-src 'self'", "img-src 'self' data: blob:", "media-src 'self' blob: data:",
  "connect-src 'self'", "manifest-src 'self'", "frame-ancestors 'none'",
  "form-action 'none'", "base-uri 'none'", "object-src 'none'",
].join('; ');

async function serve({ url, method }) {
  const entry = asset(url, method);
  if (entry) {
    try {
      const bytes = await readFile(path.join(__dirname, 'site', entry.file));
      return new Response(bytes, { headers: {
        'Content-Type': entry.type, 'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'no-store',
      } });
    } catch { /* do not disclose filesystem details */ }
  }
  return new Response(null, { status: 404 });
}

module.exports = { HOME, contentType, asset, serve, csp };
