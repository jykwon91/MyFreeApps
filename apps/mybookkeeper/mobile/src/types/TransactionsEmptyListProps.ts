export interface TransactionsEmptyListProps {
  /** Nothing loaded yet and a fetch is in flight. */
  isLoadingFirst: boolean;
  hasError: boolean;
  isNarrowed: boolean;
  onRetry: () => void;
  onClear: () => void;
}
