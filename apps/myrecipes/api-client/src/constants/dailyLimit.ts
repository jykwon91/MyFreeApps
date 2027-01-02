/** The error code the server sends with the 429 for a spent day of photo imports, web searches and recipe reads. */
export const DAILY_LIMIT_ERROR_CODE = "daily_cap_reached";

/** What to tell the user once the day's limit is spent; the same on the website and the phone. */
export const DAILY_LIMIT_MESSAGE = "Today's limit is used up; it resets at midnight UTC.";
