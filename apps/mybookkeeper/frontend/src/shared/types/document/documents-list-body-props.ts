import type { ReactNode } from "react";
import type { ListLoadMode } from "@/shared/types/list-load-mode";

export interface DocumentsListBodyProps {
  mode: ListLoadMode;
  /** The rows of a new filter, search or sort are on their way; the table is already up. */
  isFiltering: boolean;
  canWrite: boolean;
  children: ReactNode;
}
