import type { RefObject } from "react";
import { FORM_MESSAGES } from "../constants/forms";
import { askChoice } from "@platform/mobile";

/** A second tap before the question appears would otherwise ask twice. */
export function askOnce(
  asking: RefObject<boolean>,
  title: string,
  body: string,
  confirm: { text: string; style?: "destructive"; onPress: () => void },
): void {
  if (asking.current) return;
  asking.current = true;
  const release = () => {
    asking.current = false;
  };
  askChoice(
    title,
    body,
    [
      { text: FORM_MESSAGES.cancel, style: "cancel", onPress: release },
      {
        ...confirm,
        onPress: () => {
          release();
          confirm.onPress();
        },
      },
    ],
  );
}
