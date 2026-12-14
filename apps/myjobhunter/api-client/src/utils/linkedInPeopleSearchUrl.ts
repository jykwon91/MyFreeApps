const PEOPLE_SEARCH_URL = "https://www.linkedin.com/search/results/people/?keywords=";

/**
 * LinkedIn's people search for these words, or null when there are none. The app only links to it:
 * it never requests or reads linkedin.com itself.
 */
export function linkedInPeopleSearchUrl(keywords: string): string | null {
  const words = keywords.trim();
  return words ? `${PEOPLE_SEARCH_URL}${encodeURIComponent(words)}` : null;
}
