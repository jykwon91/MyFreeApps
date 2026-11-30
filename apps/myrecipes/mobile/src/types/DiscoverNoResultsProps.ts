export interface DiscoverNoResultsProps {
  /** The search that found nothing. */
  query: string;
  onSuggestion: (query: string) => void;
}
