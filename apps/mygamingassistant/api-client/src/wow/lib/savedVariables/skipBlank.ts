const SPACE = /\s/;

/**
 * Where the next thing starts at or after `at`: past blank space and `--` comments (the game numbers list entries with
 * them), walked by hand so a long run can't overflow a regex's stack. Shared by both SavedVariables readers.
 */
export function skipBlank(text: string, at: number): number {
  let pos = at;
  while (pos < text.length) {
    if (SPACE.test(text[pos])) pos += 1;
    else if (text.startsWith("--", pos)) {
      const end = text.indexOf("\n", pos);
      pos = end < 0 ? text.length : end;
    } else return pos;
  }
  return pos;
}
