/** Whether a link that opened the app is `prefix` itself, with nothing after it but a query, a hash or a slash. */
export function isReturnPath(path: string, prefixes: readonly string[]): boolean {
  const rest = prefixes.find((prefix) => path.startsWith(prefix));
  if (rest === undefined) return false;
  const next = path.charAt(rest.length);
  return next === "" || next === "?" || next === "/" || next === "#";
}
