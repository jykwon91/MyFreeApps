/** An access token shaped like the backend's, issued now and good for `lifetimeSeconds`. `id` tells two apart. */
export function accessTokenLasting(lifetimeSeconds: number, id: string): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const claims = { jti: id, iat: issuedAt, exp: issuedAt + lifetimeSeconds };
  return `header.${btoa(JSON.stringify(claims)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")}.signature`;
}
