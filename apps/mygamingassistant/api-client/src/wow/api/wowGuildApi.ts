import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { guildReadError } from "../lib/guild/guildReadError";
import type { GuildReadError } from "../types/guild/guildReadError";
import type { GuildHelpResponse } from "../types/guild/guildHelpResponse";
import type { GuildRefreshResponse } from "../types/guild/guildRefreshResponse";
import type { GuildRecipeSearch } from "../types/guild/guildRecipeSearch";
import type { GuildRecipeSearchArgs } from "../types/guild/guildRecipeSearchArgs";
import type { GuildReputations } from "../types/guild/guildReputations";
import type { GuildReputationsArgs } from "../types/guild/guildReputationsArgs";
import type { GuildResponse } from "../types/guild/guildResponse";
import type { GuildSimResponse } from "../types/guild/sim/guildSimResponse";

/** A guild read that keeps a 429's Retry-After, which the shared base query drops. */
async function getGuildData<Data>(slug: string, path: "help" | "sim" | "recipes", signal: AbortSignal, params?: Record<string, string>): Promise<{ data: Data } | { error: GuildReadError }> {
  try {
    const response = await api.get<Data>(`/wow/guilds/${encodeURIComponent(slug)}/${path}`, { params, signal });
    return { data: response.data };
  } catch (err) {
    return { error: guildReadError(err) };
  }
}

export const wowGuildApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getGuild: build.query<GuildResponse, string>({
      query: (slug) => ({ url: `/wow/guilds/${encodeURIComponent(slug)}`, method: "GET" }),
    }),
    refreshGuild: build.mutation<GuildRefreshResponse, string>({
      query: (slug) => ({ url: `/wow/guilds/${encodeURIComponent(slug)}/refresh`, method: "POST" }),
    }),
    // Not the shared base query: a 429 here must say how long to wait, and that query drops Retry-After.
    searchGuildRecipes: build.query<GuildRecipeSearch, GuildRecipeSearchArgs>({
      queryFn: ({ slug, query }, { signal }) => getGuildData<GuildRecipeSearch>(slug, "recipes", signal, { q: query }),
    }),
    getGuildReputations: build.query<GuildReputations, GuildReputationsArgs>({
      query: ({ slug, faction }) => ({
        url: `/wow/guilds/${encodeURIComponent(slug)}/reputations`,
        method: "GET",
        params: faction === null ? {} : { faction },
      }),
    }),
    // Not the shared base query either: both are rate limited per network, and a 429 must say how long to wait.
    getGuildHelp: build.query<GuildHelpResponse, string>({
      queryFn: (slug, { signal }) => getGuildData<GuildHelpResponse>(slug, "help", signal),
    }),
    getGuildSim: build.query<GuildSimResponse, string>({
      queryFn: (slug, { signal }) => getGuildData<GuildSimResponse>(slug, "sim", signal),
    }),
  }),
});

export const {
  useGetGuildQuery,
  useRefreshGuildMutation,
  useSearchGuildRecipesQuery,
  useGetGuildReputationsQuery,
  useGetGuildHelpQuery,
  useGetGuildSimQuery,
} = wowGuildApi;
