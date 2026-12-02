import type { TransparencyData } from "../../types/support/transparency-data";

/**
 * Reads the public cost-transparency figures with a plain unauthenticated request rather than the
 * app's API client, so it behaves the same in every app and never sends a session token to a public endpoint.
 */
export async function fetchTransparency(baseUrl: string, signal: AbortSignal): Promise<TransparencyData> {
  const res = await fetch(`${baseUrl}/transparency`, { credentials: "omit", signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as TransparencyData;
}
