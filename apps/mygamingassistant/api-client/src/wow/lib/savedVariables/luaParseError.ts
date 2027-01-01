/** A SavedVariables file that isn't one: the parsers throw this, so a caller tells it from a bug by type, never by message. */
export class LuaParseError extends Error {}
