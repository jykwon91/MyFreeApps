import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { useToast } from "@platform/mobile";
import { CATEGORY_WRITE_RESULT } from "../../constants/spendingCategories";
import { useWrite } from "../../lib/useWrite";
import type { WriteFailureCopy } from "../../types/WriteFailureCopy";

/**
 * Sends one category write at a time and says how it went in a toast: `success` when it went through, otherwise
 * the server's reason for a refused name, or `copy`'s wording for the way it failed.
 */
export function useCategoryWrite(copy: WriteFailureCopy) {
  const { showToast } = useToast();
  const write = useWrite();

  /** True when the write went through. */
  async function send(action: () => Promise<unknown>, success: string): Promise<boolean> {
    let rejection: unknown = null;
    const result = await write.run(async () => {
      try {
        await action();
      } catch (caught) {
        rejection = caught;
        throw caught;
      }
    });
    if (result === CATEGORY_WRITE_RESULT.done) {
      showToast(success, "success");
      return true;
    }
    if (result !== CATEGORY_WRITE_RESULT.busy && result !== CATEGORY_WRITE_RESULT.cancelled) {
      showToast(rejectedWriteDetail(rejection, copy[result]), "error");
    }
    return false;
  }

  return { isBusy: write.isBusy, send };
}
