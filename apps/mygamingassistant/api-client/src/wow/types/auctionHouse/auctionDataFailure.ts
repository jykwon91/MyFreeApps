/** A filter's data that could not load: what to say, and how to try again. */
export interface AuctionDataFailure {
  message: string;
  retry: () => void;
  retrying: boolean;
}
