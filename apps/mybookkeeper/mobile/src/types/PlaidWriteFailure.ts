/** Why a bank connection's Sync now or Disconnect didn't go through; `isGone` when the connection no longer exists, so the list should reload. */
export interface PlaidWriteFailure {
  message: string;
  isGone: boolean;
}
