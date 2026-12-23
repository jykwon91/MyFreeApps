/**
 * Reads a SavedVariables file (`NAME = value` lines the game writes) as data. It only reads literals:
 * nothing in the file is ever run. Pure; throws `Error` on anything that isn't such a file.
 */
import type { LuaData } from "../../types/advisor/luaData";

const SPACE = /\s/;
const NAME = /[A-Za-z_]\w*/y;
const NUMBER = /-?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|inf)/y;
const ESCAPE = /\\(\d{1,3}|[\s\S])/g;
const ESCAPES: Readonly<Record<string, string>> = { n: "\n", t: "\t", r: "\r" };
const WORDS: Readonly<Record<string, boolean | null>> = { true: true, false: false, nil: null };
const BACKSLASH = 92;
const QUOTE = 34;
const MAX_DEPTH = 64;

export function parseSavedVariables(text: string): Record<string, LuaData> {
  let at = 0;

  const match = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found) at = pattern.lastIndex;
    return found;
  };
  // Blank space and `--` comments (the game numbers list entries with them), walked by hand so a long run can't overflow a regex's stack.
  const skip = (): void => {
    while (at < text.length) {
      if (SPACE.test(text[at])) at += 1;
      else if (text.startsWith("--", at)) {
        const end = text.indexOf("\n", at);
        at = end < 0 ? text.length : end;
      } else return;
    }
  };
  const fail = (): never => {
    throw new Error(`Not a SavedVariables file (at character ${at})`);
  };
  // A string's raw text and where it ends, scanned by hand: a regex over a long string, or one of escapes, can overflow the engine's stack.
  const quoted = (): string | null => {
    if (text[at] !== '"') return null;
    for (let i = at + 1; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code === BACKSLASH) i += 1;
      else if (code === QUOTE) {
        const raw = text.slice(at + 1, i);
        at = i + 1;
        return raw;
      }
    }
    return null;
  };
  const take = (char: string): boolean => {
    skip();
    if (text[at] !== char) return false;
    at += 1;
    return true;
  };

  const value = (depth: number): LuaData => {
    skip();
    if (text[at] === "{") return table(depth + 1);
    const string = quoted();
    if (string !== null) {
      return string.replace(ESCAPE, (_, c: string) => (/^\d/.test(c) ? String.fromCharCode(Number(c)) : (ESCAPES[c] ?? c)));
    }
    const number = match(NUMBER);
    if (number) return number[0].endsWith("inf") ? (number[0].startsWith("-") ? -Infinity : Infinity) : Number(number[0]);
    const word = match(NAME)?.[0];
    if (word !== undefined && word in WORDS) return WORDS[word];
    return fail();
  };

  const table = (depth: number): LuaData => {
    if (depth > MAX_DEPTH || !take("{")) return fail();
    const list: LuaData[] = [];
    const keyed: [string, LuaData][] = [];
    while (!take("}")) {
      if (take("[")) {
        const key = value(depth);
        if (!take("]") || !take("=")) fail();
        keyed.push([String(key), value(depth)]);
      } else {
        const start = at;
        const name = match(NAME)?.[0];
        if (name !== undefined && take("=")) keyed.push([name, value(depth)]);
        else {
          at = start;
          list.push(value(depth));
        }
      }
      if (!take(",") && !take(";")) {
        if (!take("}")) fail();
        break;
      }
    }
    if (keyed.length === 0) return list;
    return Object.fromEntries([...list.map((entry, i): [string, LuaData] => [String(i + 1), entry]), ...keyed]);
  };

  const out: [string, LuaData][] = [];
  skip();
  while (at < text.length) {
    const name = match(NAME)?.[0];
    if (name === undefined || !take("=")) return fail();
    out.push([name, value(0)]);
    skip();
  }
  return Object.fromEntries(out);
}
