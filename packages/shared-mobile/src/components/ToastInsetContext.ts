import { createContext } from "react";

/** Sets how far above its usual place the toast sits, for a screen with a bar pinned at the bottom (useToastBottomInset). */
export const ToastInsetContext = createContext<((points: number) => void) | null>(null);
