import type { ReactNode } from "react";
import type { MobileSession } from "./MobileSession";

export interface RootProvidersProps {
  /** Left out by an app without sign-in (`mobile_sign_in: false`): it has no session to provide. */
  session?: MobileSession;
  children: ReactNode;
}
