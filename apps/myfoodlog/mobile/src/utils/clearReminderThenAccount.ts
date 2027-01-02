import { errorName } from "@platform/mobile";
import { clearNudgeForSignOut } from "../services/nudge/nudgeService";

/**
 * What leaving the account does on this phone: take down the reminder, then clear the account's leftovers (`clearAccount`).
 * A reminder that can't be taken down never stops the account from going: that is the one thing the owner asked for.
 */
export async function clearReminderThenAccount(clearAccount: () => Promise<void>): Promise<void> {
  try {
    await clearNudgeForSignOut();
  } catch (error) {
    console.warn("Couldn't clear the reminder", errorName(error));
  }
  await clearAccount();
}
