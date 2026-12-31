import { uuid } from "expo-modules-core";

/**
 * A new row's client_id. Hermes has no `crypto.randomUUID`, and the phone binary carries no crypto module of its own, so
 * it comes from expo-modules-core, which every Expo app has.
 */
export function newClientId(): string {
  return uuid.v4();
}
