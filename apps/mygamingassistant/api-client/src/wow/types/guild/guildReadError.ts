import type { ApiError } from "@platform/core/types/api-error";

/** A failed guild read (recipe search, Help each other): the shared error, plus how long to wait when the server said (a 429's Retry-After). */
export type GuildReadError = ApiError & { retryAfterSeconds?: number | null };
