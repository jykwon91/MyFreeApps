import { AlertBox, LoadingButton } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";

interface ListsLoadErrorProps {
  isRetrying: boolean;
  onRetry: () => void;
}

/** The lists didn't load at all: say so and offer to try again. */
export default function ListsLoadError({ isRetrying, onRetry }: ListsLoadErrorProps) {
  return (
    <AlertBox variant="error" className="space-y-2">
      <p>{LISTS_COPY.loadFailed}</p>
      <LoadingButton variant="secondary" isLoading={isRetrying} onClick={onRetry} className="min-h-[44px]">
        {LISTS_COPY.tryAgain}
      </LoadingButton>
    </AlertBox>
  );
}
