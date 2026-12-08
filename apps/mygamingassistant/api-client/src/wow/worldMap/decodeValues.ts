import { FACTION, type Faction } from "../types/worldMap";

export type Row = readonly unknown[];

class WorldMapDataError extends Error {}

export function fail(message: string): never {
  throw new WorldMapDataError(`World map data: ${message}`);
}

export function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(`${what} is not an object`);
  return value as Record<string, unknown>;
}

export function list(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) fail(`${what} is not a list`);
  return value;
}

export function num(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`${what} is not a number`);
  return value;
}

export function str(value: unknown, what: string): string {
  if (typeof value !== "string") fail(`${what} is not text`);
  return value;
}

export function faction(value: unknown, what: string): Faction {
  const found = Object.values(FACTION).find((f) => f === value);
  if (!found) fail(`${what} has an unknown faction`);
  return found;
}
