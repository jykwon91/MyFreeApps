import type { ReactNode } from "react";

export interface PersonOutreachHostProps {
  /** The company whose list the cards come from, or undefined on the full People list. */
  companyId?: string;
  children: ReactNode;
}
