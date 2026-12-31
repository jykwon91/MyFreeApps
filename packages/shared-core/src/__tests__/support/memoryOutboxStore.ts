import type { NewOutboxRow } from "../../types/outbox/new-outbox-row";
import type { OutboxRow } from "../../types/outbox/outbox-row";
import type { OutboxRowChanges } from "../../types/outbox/outbox-row-changes";
import type { OutboxStore } from "../../types/outbox/outbox-store";

/** The rows an in-memory outbox keeps: they outlive a store opened over them, like the phone's database file. */
export interface MemoryOutboxRows {
  rows: Map<string, OutboxRow>;
  nextId: number;
  /** Every write, in order, so a test can see what reached the store before what. */
  writes: string[];
}

export function memoryOutboxRows(): MemoryOutboxRows {
  return { rows: new Map(), nextId: 1, writes: [] };
}

/** The outbox store as SQLite would behave, over `data`: what tests pass to the drainer or to OutboxProvider. */
export function memoryOutboxStore(data: MemoryOutboxRows = memoryOutboxRows()): OutboxStore {
  const ofAccount = (accountId: string) => [...data.rows.values()].filter((row) => row.account_id === accountId).sort((a, b) => a.id - b.id);
  return {
    list: async (accountId: string) => ofAccount(accountId).map((row) => ({ ...row })),
    count: async (accountId: string) => ofAccount(accountId).length,
    add: async (row: NewOutboxRow) => {
      data.writes.push(`add ${row.client_id}`);
      const existing = data.rows.get(row.client_id);
      if (existing !== undefined) return existing.id;
      const id = data.nextId++;
      data.rows.set(row.client_id, { ...row, id, created_at: new Date(0).toISOString() });
      return id;
    },
    update: async (clientId: string, changes: OutboxRowChanges) => {
      data.writes.push(`update ${clientId}`);
      const row = data.rows.get(clientId);
      if (row !== undefined) data.rows.set(clientId, { ...row, ...changes });
    },
    remove: async (clientId: string) => {
      data.writes.push(`remove ${clientId}`);
      return data.rows.delete(clientId);
    },
    clearAccount: async (accountId: string) => {
      data.writes.push(`clear ${accountId}`);
      for (const row of ofAccount(accountId)) data.rows.delete(row.client_id);
    },
    fileUris: async () => [...data.rows.values()].flatMap((row) => (row.file_uri === null ? [] : [row.file_uri])),
  };
}
