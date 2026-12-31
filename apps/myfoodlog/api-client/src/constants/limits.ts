/** The server's limits (app.core.food_log_constants), so a form refuses what the API would. */
export const PLACE_NAME_MAX_LENGTH = 200;
export const PLACE_ADDRESS_MAX_LENGTH = 400;
export const PLACE_CUISINE_MAX_LENGTH = 120;
export const VISIT_NOTES_MAX_LENGTH = 4_000;
export const DISH_NAME_MAX_LENGTH = 200;
export const SEARCH_QUERY_MAX_LENGTH = 200;
/** GET /places/search refuses a shorter query. */
export const PLACE_SEARCH_MIN_LENGTH = 2;

/** What one visit holds from the phone: more is a long meal, or a mistake. */
export const MAX_DISHES_PER_VISIT = 30;
export const MAX_PHOTOS_PER_VISIT = 10;

/**
 * A place typed in by the owner is stored where the phone stood. Rounded to this many decimals (about 110 m)
 * on the phone, before the row waits in the outbox, so the exact position is never kept.
 */
export const MANUAL_PLACE_COORDINATE_DECIMALS = 3;

/** The longest transcript POST /visits/extract-dishes takes: a voice memo's words, which also fit a visit's notes. */
export const TRANSCRIPT_MAX_LENGTH = VISIT_NOTES_MAX_LENGTH;
