/** A value read out of a SavedVariables file. A table with only positional entries is an array. */
export type LuaData = string | number | boolean | null | LuaData[] | { [key: string]: LuaData };
