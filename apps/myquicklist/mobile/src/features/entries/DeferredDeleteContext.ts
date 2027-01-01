import { createContext } from "react";
import type { DeferredDelete } from "../../types/DeferredDelete";

export const DeferredDeleteContext = createContext<DeferredDelete | null>(null);
