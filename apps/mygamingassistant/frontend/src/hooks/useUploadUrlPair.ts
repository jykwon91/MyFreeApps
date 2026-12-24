import { useCallback, useRef, useState } from "react";
import type { UploadUrlPair } from "@/types/lineup/uploadUrlPair";

/**
 * Lazily fetches the stand + aim presigned URL pair once per lineup draft.
 *
 * Concurrent callers (both screenshots chosen before the first request settles)
 * share one in-flight request. A failed request is not cached, so a retry
 * fetches again.
 */
export function useUploadUrlPair(fetchPair: () => Promise<UploadUrlPair>) {
  const [lineupId, setLineupId] = useState<string | null>(null);
  const pairRef = useRef<UploadUrlPair | null>(null);
  const pendingRef = useRef<Promise<UploadUrlPair> | null>(null);

  const ensureUploadUrls = useCallback((): Promise<UploadUrlPair> => {
    if (pairRef.current) return Promise.resolve(pairRef.current);
    if (pendingRef.current) return pendingRef.current;
    const request: Promise<UploadUrlPair> = fetchPair().then(
      (pair) => {
        pairRef.current = pair;
        pendingRef.current = null;
        setLineupId(pair.lineup_id);
        return pair;
      },
      (err) => {
        pendingRef.current = null;
        throw err;
      },
    );
    pendingRef.current = request;
    return request;
  }, [fetchPair]);

  return { ensureUploadUrls, lineupId };
}
