import { useEffect, useState } from "react";
import { ABORT_ERROR_NAME } from "../constants/cancelledRequests";
import type { TransparencyResult } from "../types/support/transparency-result";
import type { TransparencyState } from "../types/support/transparency-state";
import { fetchTransparency } from "../utils/support/fetchTransparency";

function isAbort(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { name?: unknown }).name === ABORT_ERROR_NAME;
}

/** The public cost-transparency figures for the current month, fetched from `${baseUrl}/transparency`. */
export function useTransparency(baseUrl = "/api"): TransparencyResult {
  const [state, setState] = useState<TransparencyState>({ baseUrl, result: { status: "loading" } });

  // Adjusting state during render rather than in an effect: a changed `baseUrl` starts over from loading,
  // so a result for an earlier URL (including one from a URL we've since returned to) is never shown.
  if (state.baseUrl !== baseUrl) setState({ baseUrl, result: { status: "loading" } });

  useEffect(() => {
    const controller = new AbortController();
    const settle = (result: TransparencyResult): void => setState({ baseUrl, result });

    fetchTransparency(baseUrl, controller.signal)
      .then((data) => settle({ status: "ok", data }))
      .catch((err: unknown) => {
        if (isAbort(err)) return;
        settle({ status: "error" });
      });

    return () => controller.abort();
  }, [baseUrl]);

  return state.baseUrl === baseUrl ? state.result : { status: "loading" };
}
