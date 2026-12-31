import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";

/**
 * The queued rows that will go on their own: one whose parent (place, visit) was refused, or that waits on a parent that
 * is itself held back, stays queued but nothing will send it until the owner retries or deletes the visit, so it
 * isn't "syncing".
 */
export function sendableRows(rows: readonly OutboxRow[]): OutboxRow[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const held = new Set<number>();
  for (const row of [...rows].sort((a, b) => a.id - b.id)) {
    const parent = row.depends_on === null ? undefined : byId.get(row.depends_on);
    const isHeldBack = row.status !== OUTBOX_STATUS.QUEUED || (parent !== undefined && (parent.status !== OUTBOX_STATUS.QUEUED || held.has(parent.id)));
    if (isHeldBack) held.add(row.id);
  }
  return rows.filter((row) => !held.has(row.id));
}
