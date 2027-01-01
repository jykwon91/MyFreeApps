import type { SharedInboxOwner } from "../types/SharedInboxOwner";

export function serializeSharedInboxOwner(owner: SharedInboxOwner): string {
  return JSON.stringify(owner);
}

/** The owner-id file's content, or null when it is empty, cut short (a write isn't atomic) or not what the app wrote. */
export function parseSharedInboxOwner(raw: string | null): SharedInboxOwner | null {
  if (raw === null || raw.trim() === "") return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { ownerId, account } = value as Record<string, unknown>;
    if (typeof ownerId !== "string" || ownerId === "" || typeof account !== "string" || account === "") return null;
    return { ownerId, account };
  } catch {
    return null;
  }
}
