import { errorName, useToast } from "@platform/mobile";
import { useEffect, useState } from "react";
import { NUDGE_COPY } from "../constants/nudge";
import { isNudgeEnabled } from "../lib/nudgeStore";
import { changeNudgeEnabled } from "../services/nudge/nudgeService";

/** Whether reminders are on, and changing it: saved on the phone at once, and it says so. Null until it has been read. */
export function useNudgeSetting(): { isOn: boolean | null; isSaving: boolean; change: (isOn: boolean) => Promise<void> } {
  const { showToast } = useToast();
  const [isOn, setIsOn] = useState<boolean | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    isNudgeEnabled()
      .then(setIsOn)
      .catch((error: unknown) => {
        console.warn("Couldn't read the reminder setting", errorName(error));
        setIsOn(true);
      });
  }, []);

  async function change(next: boolean): Promise<void> {
    const previous = isOn;
    setIsOn(next);
    setIsSaving(true);
    try {
      await changeNudgeEnabled(next);
      showToast(next ? NUDGE_COPY.settingOn : NUDGE_COPY.settingOff, "success");
    } catch {
      setIsOn(previous);
      showToast(NUDGE_COPY.settingFailed, "error");
    } finally {
      setIsSaving(false);
    }
  }

  return { isOn, isSaving, change };
}
