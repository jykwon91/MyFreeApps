/** Request body for PATCH /applicants/{id}/alternate-contact-email. `null` removes the address. */
export interface ApplicantAlternateEmailRequest {
  alternate_contact_email: string | null;
}
