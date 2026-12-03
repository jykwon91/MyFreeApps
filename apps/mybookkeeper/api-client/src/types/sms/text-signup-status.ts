/**
 * What a tenant's Rent reminders card says about texts. Mirrors the backend's `TextSignupStatus`
 * (`app/core/text_signup_status.py`): the newest answer about the tenant, through their own sign-up link
 * or for the number on their record.
 */
export type TextSignupStatus = "signed_up" | "declined" | "not_yet";
