import type { ApiError } from "@platform/core/types/api-error";

/** A failed recipe search: the shared error, plus how long to wait when the server said (a 429's Retry-After). */
export type GuildRecipeSearchError = ApiError & { retryAfterSeconds?: number | null };
