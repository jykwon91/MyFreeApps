/** A new capture's client_id: the browser's own random UUID. */
export function newClientId(): string {
  return crypto.randomUUID();
}
