import type { SheetHeaderAction } from "./SheetHeaderAction";

export interface SheetHeaderProps {
  title: string;
  /** Text buttons after the title, left to right. */
  actions: readonly SheetHeaderAction[];
}
