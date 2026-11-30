import { EmptyState } from "@platform/mobile";
import type { TransactionsEmptyListProps } from "../../types/TransactionsEmptyListProps";
import TransactionsSkeleton from "./TransactionsSkeleton";

export default function TransactionsEmptyList({ isLoadingFirst, hasError, isNarrowed, onRetry, onClear }: TransactionsEmptyListProps) {
  if (isLoadingFirst) return <TransactionsSkeleton />;
  if (hasError) {
    return <EmptyState action={{ label: "Try again", onPress: onRetry }} body="Want me to try again?" heading="I couldn't load your transactions." />;
  }
  if (isNarrowed) {
    return (
      <EmptyState
        action={{ label: "Clear filters", onPress: onClear }}
        body="Try a different search or clear the filters."
        heading="Nothing matches that"
      />
    );
  }
  return <EmptyState body="Nothing is waiting for your review." heading="You're all caught up" />;
}
