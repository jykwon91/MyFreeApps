/** The host (and port) a URL points at: where the app is really talking to. */
export function apiHost(url: string): string {
  return new URL(url).host;
}
