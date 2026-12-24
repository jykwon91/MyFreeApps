import type { PersonOutreachProps } from "./PersonOutreachProps";

export interface PersonOutreachControlsProps extends PersonOutreachProps {
  /** Turns both buttons off without saying they are saving, for a card whose person is being removed. */
  isLocked?: boolean;
}
