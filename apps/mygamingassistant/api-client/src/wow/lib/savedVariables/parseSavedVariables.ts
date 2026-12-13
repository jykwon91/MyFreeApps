/**
 * Reads a SavedVariables file (`NAME = value` lines the game writes) as data. It only reads literals:
 * nothing in the file is ever run. Pure; throws `Error` on anything that isn't such a file.
 */
import type { LuaData } from "../../types/advisor/luaData";

// Blank space and `--` comments (the game numbers list entries with them).
const SKIP = /(?:\s|--[^\n]*)*/y;
const NAME = /[A-Za-z_]\w*/y;
const NUMBER = /-?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|inf)/y;
const STRING = /"((?:[^"\\]|\\[\s\S])*)"/y;
const ESCAPE = /\\(\d{1,3}|[\s\S])/g;
const ESCAPES: Readonly<Record<string, string>> = { n: "\n", t: "\t", r: "\r" };
const WORDS: Readonly<Record<string, boolean | null>> = { true: true, false: false, nil: null };
const MAX_DEPTH = 64;

export function parseSavedVariables(text: string): Record<string, LuaData> {
  let at = 0;

  const match = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found) at = pattern.lastIndex;
    return found;
  };
  const fail = (): never => {
    throw new Error(`Not a SavedVariables file (at character ${at})`);
  };
  const take = (char: string): boolean => {
    match(SKIP);
    if (text[at] !== char) return false;
    at += 1;
    return true;
  };

  const value = (depth: number): LuaData => {
    match(SKIP);
    if (text[at] === "{") return table(depth + 1);
    const string = match(STRING);
    if (string) {
      return string[1].replace(ESCAPE, (_, c: string) => (/^\d/.test(c) ? String.fromCharCode(Number(c)) : (ESCAPES[c] ?? c)));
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
  match(SKIP);
  while (at < text.length) {
    const name = match(NAME)?.[0];
    if (name === undefined || !take("=")) return fail();
    out.push([name, value(0)]);
    match(SKIP);
  }
  return Object.fromEntries(out);
}
