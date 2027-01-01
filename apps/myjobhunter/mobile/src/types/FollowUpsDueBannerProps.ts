export interface FollowUpsDueBannerProps {
  /** How many are due; undefined until it's known. */
  count: number | undefined;
  isError: boolean;
  onRetry: () => void;
  onOpen: () => void;
}
