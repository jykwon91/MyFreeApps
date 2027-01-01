import type { PersonalFinancesQuery } from "../types/personal-finances/personal-finances-query";

/** January to December of ``year``. */
export function yearQuery(year: number): PersonalFinancesQuery {
  return { start: `${year}-01`, end: `${year}-12` };
}

/** The whole year ``query`` asks for, or null when it asks for something else. */
export function yearOf(query: PersonalFinancesQuery): number | null {
  if (query.start === null || query.end === null) return null;
  const year = Number(query.start.slice(0, 4));
  return query.start === `${year}-01` && query.end === `${year}-12` ? year : null;
}

/** The year a month range sits in, for "Show the whole year"; null when it spans years. */
export function yearAround(query: PersonalFinancesQuery): number | null {
  if (query.start === null || query.end === null) return null;
  const year = query.start.slice(0, 4);
  return query.end.startsWith(year) ? Number(year) : null;
}

/** All of the bank history: no start and no end. */
export const PERSONAL_FINANCES_ALL_TIME_QUERY: PersonalFinancesQuery = { start: null, end: null };
