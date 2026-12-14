import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import http from 'node:http';
import { FuseVersion, FuseV1Options as F } from '@electron/fuses';
import checksums from 'electron/checksums.json' with { type: 'json' };
import pkg from './package.json' with { type: 'json' };

export const version = pkg.devDependencies.electron;
export const name = 'MetroRush';
export const root = import.meta.dirname;
export function target(platform) {
  if (!['linux', 'win32'].includes(platform)) throw Error('Expected win32 or linux');
  const dir = path.join(root, 'dist', name + '-' + platform + '-x64');
  return {
    dir, exe: path.join(dir, name + (platform === 'win32' ? '.exe' : '')),
    asar: path.join(dir, 'resources', 'app.asar'),
    fuses: {
      version: FuseVersion.V1,
      [F.RunAsNode]: false,
      [F.EnableNodeOptionsEnvironmentVariable]: false,
      [F.EnableNodeCliInspectArguments]: false,
      [F.GrantFileProtocolExtraPrivileges]: false,
      [F.OnlyLoadAppFromAsar]: true,
      [F.EnableEmbeddedAsarIntegrityValidation]: platform === 'win32',
    },
  };
}

// Check even an existing offline cache against the npm lockfile-pinned release.
export async function runtimeZip(platform) {
  const file = 'electron-v' + version + '-' + platform + '-x64.zip';
  const dir = path.join(root, '.cache', 'zips');
  await mkdir(dir, { recursive: true });
  const zip = path.join(dir, file);
  async function validate(filename) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(filename)) hash.update(chunk);
    if (hash.digest('hex') !== checksums[file]) throw Error('SHA-256 mismatch: ' + filename);
  }
  try {
    await validate(zip);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    http.setGlobalProxyFromEnv?.();
    const response = await fetch('https://github.com/electron/electron/releases/download/v' + version + '/' + file);
    if (!response.ok) throw Error(file + ': HTTP ' + response.status);
    const temp = zip + '.' + process.pid + '.part';
    await pipeline(response.body, createWriteStream(temp));
    await validate(temp);
    await rename(temp, zip);
  }
  return zip;
}
