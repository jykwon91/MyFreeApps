import type { NewOutboxEntry } from "@myquicklist/api-client/types/outbox/new-outbox-entry";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { OutboxEntryChanges } from "@myquicklist/api-client/types/outbox/outbox-entry-changes";
import type { OutboxStore } from "@myquicklist/api-client/types/outbox/outbox-store";

/** The rows an in-memory outbox keeps: they outlive a store opened over them, like the phone's database file. */
export interface MemoryOutboxRows {
  rows: Map<string, OutboxEntry>;
  nextSeq: number;
  /** Every write, in order, so a test can see what reached the store before what. */
  writes: string[];
}

export function memoryOutboxRows(): MemoryOutboxRows {
  return { rows: new Map(), nextSeq: 1, writes: [] };
}

/** The outbox store as SQLite would behave, over `data`: what tests pass to OutboxProvider. */
export function memoryOutboxStore(data: MemoryOutboxRows = memoryOutboxRows()): OutboxStore {
  const ofAccount = (accountId: string) => [...data.rows.values()].filter((entry) => entry.account_id === accountId).sort((a, b) => a.seq - b.seq);
  return {
    list: async (accountId: string) => ofAccount(accountId).map((entry) => ({ ...entry })),
    count: async (accountId: string) => ofAccount(accountId).length,
    add: async (entry: NewOutboxEntry) => {
      data.writes.push(`add ${entry.client_id}`);
      if (data.rows.has(entry.client_id)) return;
      data.rows.set(entry.client_id, { ...entry, seq: data.nextSeq++ });
    },
    update: async (clientId: string, changes: OutboxEntryChanges) => {
      data.writes.push(`update ${clientId}`);
      const entry = data.rows.get(clientId);
      if (entry !== undefined) data.rows.set(clientId, { ...entry, ...changes });
    },
    remove: async (clientId: string) => {
      data.writes.push(`remove ${clientId}`);
      return data.rows.delete(clientId);
    },
    clearAccount: async (accountId: string) => {
      data.writes.push(`clear ${accountId}`);
      for (const entry of ofAccount(accountId)) data.rows.delete(entry.client_id);
    },
  };
}
