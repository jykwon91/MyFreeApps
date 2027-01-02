import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import type { ReactNode } from "react";
import { openOutboxDb } from "./outboxDb";
import { OutboxContext } from "./OutboxContext";
import { useOutboxState } from "./useOutboxState";

interface OutboxProviderProps {
  children: ReactNode;
  /** Where the visits wait: SQLite on the phone; tests pass an in-memory store. Opened once. */
  openStore?: () => Promise<OutboxStore>;
}

/** One outbox for every signed-in screen: visits saved on the phone, sent from here when there's signal. */
export default function OutboxProvider({ children, openStore = openOutboxDb }: OutboxProviderProps) {
  return <OutboxContext.Provider value={useOutboxState(openStore)}>{children}</OutboxContext.Provider>;
}
