import { randomUUID } from "expo-crypto";

/** A new capture's client_id. Hermes has no `crypto.randomUUID`, so it comes from expo-crypto. */
export function newClientId(): string {
  return randomUUID();
}
