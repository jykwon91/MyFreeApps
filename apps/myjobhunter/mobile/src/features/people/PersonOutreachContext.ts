import { createContext, useContext } from "react";
import type { PersonOutreachActions } from "../../types/PersonOutreachActions";

export const PersonOutreachContext = createContext<PersonOutreachActions | null>(null);

/** The outreach actions of the enclosing PersonOutreachHost. */
export function usePersonOutreachActions(): PersonOutreachActions {
  const actions = useContext(PersonOutreachContext);
  if (actions === null) throw new Error("Person outreach controls need a PersonOutreachHost around them.");
  return actions;
}
