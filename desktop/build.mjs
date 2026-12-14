import path from 'node:path';
import { access, copyFile, lstat, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { packager } from '@electron/packager';
import { flipFuses } from '@electron/fuses';
import pngToIco from 'png-to-ico';
import pkg from './package.json' with { type: 'json' };
import assets from './app/assets.cjs';
import { runtimeZip, root, target, name, version } from './runtime.mjs';
import { verify } from './verify.mjs';

const platform = process.argv[2];
const { exe, dir, fuses } = target(platform);
const source = path.resolve(process.env.METRO_OUT || '../out');
const icon = path.join(root, '../public/icon-512.png');
const stage = await mkdtemp(path.join(root, '.stage-'));
const app = path.join(stage, 'app');
const site = path.join(app, 'site');

async function copySite(folder) {
  if (!(await lstat(folder)).isDirectory()) throw Error('Expected static directory: ' + folder);
  for (const item of await readdir(folder, { withFileTypes: true })) {
    const file = path.join(folder, item.name);
    if (item.isDirectory()) {
      await copySite(file);
      continue;
    }
    if (!item.isFile()) throw Error('Refusing link or device: ' + file);
    const relative = path.relative(source, file);
    if (!assets.contentType(relative.split(path.sep).join('/'))) throw Error('Unsupported asset: ' + file);
    const dest = path.join(site, relative);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(file, dest);
  }
}

try {
  await access(path.join(source, 'index.html'));
  await mkdir(app);
  await copySite(source);
  await copyFile(icon, path.join(site, 'icon-512.png'));
  for (const file of ['main.cjs', 'assets.cjs']) {
    await copyFile(path.join(root, 'app', file), path.join(app, file));
  }
  await writeFile(path.join(app, 'package.json'), JSON.stringify({
    name: 'metro-rush', productName: name, version: pkg.version, main: 'main.cjs',
  }));
  const ico = path.join(stage, 'game.ico');
  if (platform === 'win32') await writeFile(ico, await pngToIco(icon));
  await packager({
    dir: app, name, platform, arch: 'x64', out: path.dirname(dir), tmpdir: stage,
    overwrite: true, asar: true, prune: false, electronVersion: version,
    electronZipDir: path.dirname(await runtimeZip(platform)),
    icon: platform === 'win32' ? ico : undefined,
    win32metadata: { FileDescription: pkg.description, ProductName: '地铁冲冲冲' },
  });
  await flipFuses(exe, fuses);
  const notices = path.join(dir, 'licenses');
  await mkdir(notices);
  for (const file of ['@fontsource/zcool-kuaile/LICENSE', 'next/license.md', 'react/LICENSE',
    'react-dom/LICENSE', 'qrcode/license']) {
    const license = path.resolve(source, '../node_modules', file);
    try {
      await copyFile(license, path.join(notices, file.replaceAll('/', '-') + '.txt'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      console.warn('Missing frontend license:', license);
    }
  }
  await verify(platform);
} finally {
  await rm(stage, { recursive: true, force: true });
}
