export interface TransactionReviewActionProps {
  reviewable: boolean;
  reviewQueue: boolean;
  isApproving: boolean;
  isAdvancing: boolean;
  onApprove: () => void;
  onNext: () => void;
}
