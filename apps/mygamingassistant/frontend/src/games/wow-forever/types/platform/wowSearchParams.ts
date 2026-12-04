type SetWowSearchParams = (
  update: (prev: URLSearchParams) => URLSearchParams,
  options?: { replace?: boolean },
) => void;

/** The page's query (filters, picked options) and its setter. Each update starts from the newest query. */
export type WowSearchParams = [URLSearchParams, SetWowSearchParams];
