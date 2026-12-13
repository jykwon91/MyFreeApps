import type { PersonRole } from "./person-role";

/** What the add/edit person form holds. Blank text means "not given"; role is "" until one is picked. */
export interface PersonFormValues {
  name: string;
  title: string;
  email: string;
  linkedin_url: string;
  role: PersonRole | "";
  notes: string;
}
