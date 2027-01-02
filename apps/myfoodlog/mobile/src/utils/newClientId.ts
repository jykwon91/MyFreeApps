import { uuid } from "expo";

/**
 * A new row's client_id. Hermes has no `crypto.randomUUID`, and the phone binary carries no crypto module of its own, so
 * it comes from the `expo` package's own export (the native generator), which every Expo app has.
 */
export function newClientId(): string {
  return uuid.v4();
}
