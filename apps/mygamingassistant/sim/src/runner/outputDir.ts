import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = fileURLToPath(new URL('../../../../../', import.meta.url));

/** The results hold guild members' names and gear, and this repository is public. */
export function outputDir(path: string): string {
  const dir = resolve(path);
  const inside = relative(REPOSITORY, dir);
  if (!inside.startsWith('..') && !isAbsolute(inside)) {
    throw new Error(`--out ${dir} is inside the repository; results hold guild data, so put them elsewhere`);
  }
  return dir;
}
