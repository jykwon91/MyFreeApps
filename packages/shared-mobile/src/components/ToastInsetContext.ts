import { createContext } from "react";
import type { ToastInsets } from "../types/ToastInsets";

/** Screens' pinned bars, which lift the toast above them (useToastBottomInset). */
export const ToastInsetContext = createContext<ToastInsets | null>(null);
