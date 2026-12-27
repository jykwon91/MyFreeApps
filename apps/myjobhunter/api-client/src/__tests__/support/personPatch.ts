import { personChangedRefusal } from "./personChangedRefusal";
import type { Person } from "../../types/person/person";

let versions = 0;

/** A new `updated_at`, later than every one before it, in the API's form (microseconds, UTC). */
export function nextPersonVersion(): string {
  versions += 1;
  return `2026-10-22T00:00:00.${String(versions).padStart(6, "0")}Z`;
}

/** What a PATCH /people body changes: the body without the version it was sent on. */
export function patchFields(body: Record<string, unknown>): Record<string, unknown> {
  const { expected_updated_at: _version, ...fields } = body;
  return fields;
}

/**
 * A PATCH /people body applied to `stored` as the API applies it: sent on another version, a 409 with the person as they
 * are (or, when it would change nothing, the person unchanged); otherwise the change, saved on a new version.
 * `saved` is null when nothing was written.
 */
export function applyPersonPatch(stored: Person, body: Record<string, unknown>): { reply: { status: number; data: unknown }; saved: Person | null } {
  const fields = patchFields(body);
  const version = body.expected_updated_at;
  if (version !== undefined && version !== stored.updated_at) {
    const unchanged = Object.entries(fields).every(([key, value]) => stored[key as keyof Person] === value);
    return { reply: unchanged ? { status: 200, data: stored } : personChangedRefusal(stored), saved: null };
  }
  const saved = { ...stored, ...fields, updated_at: nextPersonVersion() } as Person;
  return { reply: { status: 200, data: saved }, saved };
}
