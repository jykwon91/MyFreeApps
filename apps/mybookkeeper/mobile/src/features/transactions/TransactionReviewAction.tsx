import { LoadingButton } from "@platform/mobile";
import type { TransactionReviewActionProps } from "../../types/TransactionReviewActionProps";

/** The detail screen's main action beside Edit: Approve a row waiting for review, or move on to the next one in the queue. */
export default function TransactionReviewAction({ reviewable, reviewQueue, isApproving, isAdvancing, onApprove, onNext }: TransactionReviewActionProps) {
  if (reviewable) {
    return (
      <LoadingButton isLoading={isApproving} loadingText="Approving…" onPress={onApprove} style={{ flex: 2 }}>
        Approve
      </LoadingButton>
    );
  }
  if (!reviewQueue) return null;
  return (
    <LoadingButton isLoading={isAdvancing} loadingText="Finding the next one…" onPress={onNext} style={{ flex: 2 }}>
      Next to review
    </LoadingButton>
  );
}
