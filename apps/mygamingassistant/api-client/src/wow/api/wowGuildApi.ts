import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { guildRecipeSearchError } from "../lib/guild/guildRecipeSearchError";
import type { GuildRecipeSearchError } from "../types/guild/guildRecipeSearchError";
import type { GuildHelpResponse } from "../types/guild/guildHelpResponse";
import type { GuildRefreshResponse } from "../types/guild/guildRefreshResponse";
import type { GuildRecipeSearch } from "../types/guild/guildRecipeSearch";
import type { GuildRecipeSearchArgs } from "../types/guild/guildRecipeSearchArgs";
import type { GuildReputations } from "../types/guild/guildReputations";
import type { GuildReputationsArgs } from "../types/guild/guildReputationsArgs";
import type { GuildResponse } from "../types/guild/guildResponse";
import type { GuildSimResponse } from "../types/guild/sim/guildSimResponse";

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
      queryFn: async ({ slug, query }, { signal }) => {
        try {
          const response = await api.get<GuildRecipeSearch>(`/wow/guilds/${encodeURIComponent(slug)}/recipes`, { params: { q: query }, signal });
          return { data: response.data };
        } catch (err) {
          const error: GuildRecipeSearchError = guildRecipeSearchError(err);
          return { error };
        }
      },
    }),
    getGuildReputations: build.query<GuildReputations, GuildReputationsArgs>({
      query: ({ slug, faction }) => ({
        url: `/wow/guilds/${encodeURIComponent(slug)}/reputations`,
        method: "GET",
        params: faction === null ? {} : { faction },
      }),
    }),
    getGuildHelp: build.query<GuildHelpResponse, string>({
      query: (slug) => ({ url: `/wow/guilds/${encodeURIComponent(slug)}/help`, method: "GET" }),
    }),
    getGuildSim: build.query<GuildSimResponse, string>({
      query: (slug) => ({ url: `/wow/guilds/${encodeURIComponent(slug)}/sim`, method: "GET" }),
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
