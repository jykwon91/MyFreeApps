import type { PersonRole } from "../types/person/person-role";

/** Display label per relationship. */
export const PERSON_ROLE_LABELS: Record<PersonRole, string> = {
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
  interviewer: "Interviewer",
  referrer: "Referrer",
  alumni: "Alumni",
  engineer: "Engineer",
  peer: "Peer",
  other: "Other",
};
