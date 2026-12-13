/**
 * Longest values `/people` accepts (apps/myjobhunter/backend/app/core/person_limits.py).
 * The email column is String(320), but `EmailStr` refuses anything over 254.
 */
export const PERSON_NAME_MAX_LENGTH = 200;
export const PERSON_TITLE_MAX_LENGTH = 200;
export const PERSON_EMAIL_MAX_LENGTH = 254;
export const PERSON_LINKEDIN_MAX_LENGTH = 2048;
export const PERSON_NOTES_MAX_LENGTH = 5000;
