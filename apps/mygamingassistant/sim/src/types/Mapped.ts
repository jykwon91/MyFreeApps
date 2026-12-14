/** A part of a member mapped to the engine's terms. `value` is only complete when `reasons` is empty. */
export interface Mapped<T> {
  readonly value: T;
  readonly reasons: readonly string[];
}
