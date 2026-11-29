export interface ClientErrorGateOptions {
  /** Reports sent at most, for the life of the gate. */
  max: number;
  windowMs?: number;
  /** Recent errors remembered at most. */
  keysMax?: number;
}
