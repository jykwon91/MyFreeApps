import { LoadingButton } from "@platform/mobile";

interface LoadMoreButtonProps {
  label: string;
  loadingLabel: string;
  isLoading: boolean;
  onPress: () => void;
}

/** The end of a list that has more: pages arrive when asked for, so a second tap never repeats or skips one. */
export default function LoadMoreButton({ label, loadingLabel, isLoading, onPress }: LoadMoreButtonProps) {
  return (
    <LoadingButton isLoading={isLoading} loadingText={loadingLabel} onPress={onPress} variant="secondary">
      {label}
    </LoadingButton>
  );
}
