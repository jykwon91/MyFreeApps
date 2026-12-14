import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SimVersions } from '../types/planner/SimVersions';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}

function hashFiles(paths: readonly string[]): string {
  const hash = createHash('sha256');
  for (const path of [...paths].sort()) hash.update(`${path}\0`).update(readFileSync(join(ROOT, path))).update('\0');
  return hash.digest('hex');
}

export function simVersions(): SimVersions {
  const engine = filesUnder('vendor/simforever/src');
  const isData = (path: string) => path.startsWith('vendor/simforever/src/data/');
  return {
    simforeverCommit: readFileSync(join(ROOT, 'vendor/simforever/VENDORED_SHA'), 'utf8').trim(),
    packageVersion: (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version,
    itemDataHash: hashFiles(['data/clientItems.json', ...engine.filter(isData)]),
    codeHash: hashFiles([...filesUnder('src'), ...engine.filter((path) => !isData(path))]),
  };
}
