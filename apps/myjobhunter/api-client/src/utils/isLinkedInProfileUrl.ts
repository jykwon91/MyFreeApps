/**
 * `linkedin.com/in/<slug>`, with or without `www.` or a country subdomain, a trailing slash or
 * language code, a query or a fragment. `URL` isn't used: React Native's is incomplete.
 */
const PROFILE_URL =
  /^https?:\/\/(?:(?:www|[a-z]{2})\.)?linkedin\.com\/+in\/+(?:[\p{L}\p{M}\p{N}_-]|%[0-9a-f]{2})+(?:\/+[a-z]{2})?\/*(?:[?#].*)?$/iu;

/**
 * Whether the backend will take this as a profile link (`parse_linkedin_profile`), so the form can
 * say so before sending. The server has the last word: it also checks the decoded slug.
 */
export function isLinkedInProfileUrl(url: string): boolean {
  return PROFILE_URL.test(url);
}
