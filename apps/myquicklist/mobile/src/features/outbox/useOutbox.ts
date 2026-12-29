import { useContext } from "react";
import type { Outbox } from "../../types/Outbox";
import { OutboxContext } from "./OutboxContext";

/** The phone's outbox. Only under OutboxProvider (the signed-in layout). */
export function useOutbox(): Outbox {
  const outbox = useContext(OutboxContext);
  if (outbox === null) throw new Error("useOutbox needs an OutboxProvider above it");
  return outbox;
}
