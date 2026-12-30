import {
  PERSON_EMAIL_MAX_LENGTH,
  PERSON_LINKEDIN_MAX_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_TITLE_MAX_LENGTH,
} from "../constants/personFieldLimits";
import type { CharacterCounters } from "../types/character-counters";
import type { CounterVisibility } from "../types/counter-visibility";
import type { PersonFormValues } from "../types/person/person-form-values";
import { countersFor } from "./countersFor";

export function personFormCounters(values: PersonFormValues, show: CounterVisibility = "near-limit"): CharacterCounters<keyof PersonFormValues> {
  return countersFor(values, {
    name: PERSON_NAME_MAX_LENGTH,
    title: PERSON_TITLE_MAX_LENGTH,
    email: PERSON_EMAIL_MAX_LENGTH,
    linkedin_url: PERSON_LINKEDIN_MAX_LENGTH,
    notes: PERSON_NOTES_MAX_LENGTH,
  }, show);
}
