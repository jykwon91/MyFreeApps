type SetWowSearchParams = (
  update: (prev: URLSearchParams) => URLSearchParams,
  options?: { replace?: boolean },
) => void;

/**
 * The page's query (filters, picked options) and its setter. Each update starts from the newest query,
 * and `update` is called exactly once, before the setter returns (some save to storage inside it).
 */
export type WowSearchParams = [URLSearchParams, SetWowSearchParams];
