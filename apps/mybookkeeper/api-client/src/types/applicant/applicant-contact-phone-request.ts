/** Request body for PATCH /applicants/{id}/contact-phone. `null` removes the number; the server stores E.164. */
export interface ApplicantContactPhoneRequest {
  contact_phone: string | null;
}
