import type { PersonStatus } from "../types/person/person-status";

/** The order outreach goes in. */
export const PERSON_STATUS_ORDER: readonly PersonStatus[] = ["to_contact", "requested", "connected", "messaged", "replied", "closed"];
