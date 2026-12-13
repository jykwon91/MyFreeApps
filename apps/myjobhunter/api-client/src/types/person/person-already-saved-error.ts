/** The 409 from POST or PATCH /people when the LinkedIn profile is already saved. */
export interface PersonAlreadySavedError {
  status: 409;
  data: { detail: { code: "PERSON_ALREADY_SAVED"; message: string; existing_id: string } };
}
