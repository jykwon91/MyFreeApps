/**
 * The route pattern of an Expo Router screen from its segments, without its groups:
 * ["(tabs)", "invite", "[token]"] is "/invite/[token]". The address isn't used: it can carry a token.
 */
export function screenOfSegments(segments: readonly string[]): string {
  const kept = segments.filter((segment) => !(segment.startsWith("(") && segment.endsWith(")")));
  return `/${kept.join("/")}`;
}
