/** Why a drain was asked for, when that changes what it sends. */
export interface DrainOptions {
  /** The network just came back: the oldest note goes now, not when its backoff ends. */
  isReconnect?: boolean;
}
