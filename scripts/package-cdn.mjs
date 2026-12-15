import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const versionPattern = /^[a-f0-9]{40}$/;

export async function packageCdn(version, dist, output, previous) {
  if (!versionPattern.test(version)) throw new Error('Expected a full Git commit SHA');
  const html = await readFile(join(dist, 'index.html'), 'utf8');
  const root = `/releases/${version}/`;
  const assets = [...html.matchAll(/(?:src|href)="(\/releases\/[^"]+)"/g)].map(([, path]) => path);
  if (!assets.length || !assets.every((path) => path.startsWith(root))) {
    throw new Error(`Build the app with --base=${root} before packaging it`);
  }
  await Promise.all(assets.map((path) => readFile(join(dist, path.slice(root.length)))));
  // Require a new output directory to avoid uploading stale or accidental files.
  await mkdir(output);
  const releases = join(output, 'releases');
  await mkdir(releases);
  if (previous) {
    const archived = join(previous, 'releases');
    for (const entry of await readdir(archived, { withFileTypes: true })) {
      if (entry.isDirectory() && versionPattern.test(entry.name) && entry.name !== version) {
        await cp(join(archived, entry.name), join(releases, entry.name), { recursive: true });
      }
    }
  }
  await cp(dist, join(releases, version), { recursive: true });
  await writeFile(join(output, 'index.html'), html);
  const mutable = ['/', '/index.html', '/dday/new', '/ddays', '/ddays/*', '/version.json'];
  await writeFile(join(output, '_headers'), [
    ...mutable.map((route) => `${route}\n  Cache-Control: no-store`),
    '/releases/*\n  Cache-Control: public, max-age=31536000, immutable',
  ].join('\n\n') + '\n');
  await writeFile(join(output, 'version.json'), JSON.stringify({ version }) + '\n');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [version, dist = 'web/dist', output = '.cdn', previous] = process.argv.slice(2);
  await packageCdn(version, dist, output, previous);
}
