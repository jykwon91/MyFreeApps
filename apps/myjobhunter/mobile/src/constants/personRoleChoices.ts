import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { PERSON_ROLE_OPTIONS } from "@myjobhunter/api-client/constants/personRoleOptions";
import type { PersonRole } from "@myjobhunter/api-client/types/person/person-role";
import type { SheetOption } from "@platform/mobile";

/** The person sheet's choices: "Not set" (which clears it, as on the website), then every relationship. */
export const PERSON_ROLE_CHOICES: readonly SheetOption<PersonRole | "">[] = [
  { value: "", label: PERSON_MESSAGES.noRole },
  ...PERSON_ROLE_OPTIONS,
];
