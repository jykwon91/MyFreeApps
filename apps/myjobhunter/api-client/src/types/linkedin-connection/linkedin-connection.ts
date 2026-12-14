/**
 * A first-degree connection from the user's imported LinkedIn export.
 * Mirrors `LinkedInConnectionResponse` in the backend. There is no email: it is never imported.
 */
export interface LinkedInConnection {
  id: string;
  first_name: string;
  last_name: string;
  profile_url: string | null;
  company: string;
  position: string;
  /** A calendar day, "YYYY-MM-DD". */
  connected_on: string | null;
  /** The saved person for this connection; null until they're tracked. */
  person_id: string | null;
}
