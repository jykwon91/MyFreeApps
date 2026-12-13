/** Narrowing for values read out of a SavedVariables file. */
import type { LuaData } from "../../types/advisor/luaData";

export function asRecord(value: LuaData | undefined): Record<string, LuaData> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/** A list, also when the game wrote it with number keys. */
export function asList(value: LuaData | undefined): LuaData[] {
  if (Array.isArray(value)) return value;
  return Object.values(asRecord(value));
}
