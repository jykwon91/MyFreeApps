import { LOADING_COPY } from "@mylanguagetutor/api-client/constants/loadingCopy";
import PageSkeleton from "@/features/onboarding/PageSkeleton";

/** Chunk-loading placeholder inside the signed-in shell. Same box and skeleton as the pages' own ProfileGate loading state, so the handoff doesn't jump. */
export default function ShellRouteFallback() {
  return (
    <div className="p-6 max-w-2xl">
      <PageSkeleton label={LOADING_COPY.scenarios} />
    </div>
  );
}
