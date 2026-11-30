import { useToast } from "@platform/mobile";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import type { WriteFailureCopy } from "../../types/WriteFailureCopy";

/** One category write at a time, told in a toast: `success` when it went through, otherwise the server's reason for a refused name or `copy`'s wording. */
export function useCategoryWrite(copy: WriteFailureCopy) {
  const { showToast } = useToast();
  const write = useWrite();

  /** True when the write went through. */
  function send(action: () => Promise<unknown>, success: string): Promise<boolean> {
    return runWrite(write, showToast, copy, action, { success: () => success, showServerReason: true });
  }

  return { isBusy: write.isBusy, send };
}
