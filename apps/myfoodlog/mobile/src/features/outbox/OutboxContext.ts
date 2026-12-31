import { createContext } from "react";
import type { Outbox } from "../../types/Outbox";

export const OutboxContext = createContext<Outbox | null>(null);
