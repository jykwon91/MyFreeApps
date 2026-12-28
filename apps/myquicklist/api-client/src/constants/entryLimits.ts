/** The longest note the server takes (app.core.quick_list_constants.ENTRY_TEXT_MAX_LENGTH). */
export const ENTRY_TEXT_MAX_LENGTH = 10_000;

/** How many notes "Just captured" shows. */
export const RECENT_ENTRIES_LIMIT = 10;

/** Notes per GET /entries page on the Lists screen. The server caps a page at 200. */
export const ENTRIES_PAGE_SIZE = 50;

/** The first page has no cursor: it starts at the newest capture. */
export const FIRST_ENTRIES_CURSOR = null;

/** "N characters left." shows once this few are left. */
export const NEAR_LIMIT_REMAINING = 500;
