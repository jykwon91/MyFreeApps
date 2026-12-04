/** The query with `key` set to `value`, or dropped when `value` is null or empty. */
export function withParam(params: URLSearchParams, key: string, value: string | null): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  return next;
}

/** The query with `key` set to `value`, or dropped when it already has it. */
export function withToggledParam(params: URLSearchParams, key: string, value: string): URLSearchParams {
  return withParam(params, key, params.get(key) === value ? null : value);
}

/** The query with `value` added to, or taken out of, the comma-separated list in `key`. */
export function withToggledListValue(params: URLSearchParams, key: string, value: string): URLSearchParams {
  const list = params.get(key)?.split(",").filter(Boolean) ?? [];
  const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  return withParam(params, key, next.join(","));
}
