/** The person's relationship to the user. Mirrors `ContactRole.ALL` in apps/myjobhunter/backend/app/core/enums.py. */
export type PersonRole =
  | "recruiter"
  | "hiring_manager"
  | "interviewer"
  | "referrer"
  | "alumni"
  | "engineer"
  | "peer"
  | "other";
