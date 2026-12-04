/** Fetched rather than imported, so no JS chunk carries the file and "Try again" works in place (a failed `import()` is never retried). */
export async function fetchJsonFile<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} request failed: HTTP ${response.status}`);
  return (await response.json()) as T;
}
