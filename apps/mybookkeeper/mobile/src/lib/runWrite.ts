import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import type { ToastContextValue } from "@platform/mobile";
import { WRITE_RESULT } from "../constants/writeResults";
import type { RunWriteOptions } from "../types/RunWriteOptions";
import type { WriteFailureCopy } from "../types/WriteFailureCopy";
import type { useWrite } from "./useWrite";

/**
 * Runs one server write and tells the person how it went in a toast. A second tap while it's in flight, or a cache
 * reset calling it off, says nothing. Resolves true when the write went through.
 */
export async function runWrite(
  write: ReturnType<typeof useWrite>,
  showToast: ToastContextValue["showToast"],
  copy: WriteFailureCopy,
  action: () => Promise<unknown>,
  { success, showServerReason = false }: RunWriteOptions = {},
): Promise<boolean> {
  let rejection: unknown = null;
  const result = await write.run(async () => {
    try {
      await action();
    } catch (caught) {
      rejection = caught;
      throw caught;
    }
  });
  if (result === WRITE_RESULT.busy || result === WRITE_RESULT.cancelled) return false;
  if (result === WRITE_RESULT.done) {
    if (success) showToast(success());
    return true;
  }
  showToast(showServerReason ? rejectedWriteDetail(rejection, copy[result]) : copy[result], "error");
  return false;
}
