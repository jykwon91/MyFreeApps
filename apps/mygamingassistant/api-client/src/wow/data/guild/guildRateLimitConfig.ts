/** The guild's rate limit, shared by every guild read that can be held back (recipe search, Help each other). */

/** The server's limit on look-ups per network (``GUILD_RATE_LIMIT`` per ``GUILD_RATE_WINDOW_SECONDS``): the wait when a 429 names none. */
export const GUILD_RATE_WINDOW_SECONDS = 60;
/** The longest a read is held back, whatever the server says. */
export const GUILD_RATE_MAX_WAIT_SECONDS = 600;
export const GUILD_RATE_LIMITED_STATUS = 429;
/** How often the wait after a 429 counts down. */
export const GUILD_RATE_WAIT_TICK_MS = 1_000;
