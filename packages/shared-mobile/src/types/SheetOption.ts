import type { ReactNode } from "react";

export interface SheetOption<Value extends string> {
  value: Value;
  label: string;
  /** A picture before the label. It adds nothing a screen reader needs: the label says it all. */
  leading?: ReactNode;
}
