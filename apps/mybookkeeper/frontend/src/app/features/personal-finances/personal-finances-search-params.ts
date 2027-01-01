import { isMonthText } from "@mybookkeeper/api-client/utils/monthText";
import type { PersonalFinancesQuery } from "@mybookkeeper/api-client/types/personal-finances/personal-finances-query";

/** ``?start=&end=`` read back; anything that isn't a "YYYY-MM" is left out. */
export function personalFinancesQueryFrom(params: URLSearchParams): PersonalFinancesQuery {
  const start = params.get("start");
  const end = params.get("end");
  return { start: isMonthText(start) ? start : null, end: isMonthText(end) ? end : null };
}

/** The query as URL params, leaving out what isn't set so the plain page URL stays plain. */
export function personalFinancesSearchParams(query: PersonalFinancesQuery): Record<string, string> {
  const params: Record<string, string> = {};
  if (query.start !== null) params.start = query.start;
  if (query.end !== null) params.end = query.end;
  return params;
}
