import { baseApi } from "@platform/core/store/baseApi";
import type { CharacterCompletedQuests } from "../types/character/characterCompletedQuests";
import type { CharacterResponse } from "../types/character/characterResponse";

export const wowCharacterApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCharacter: build.query<CharacterResponse, string>({
      query: (slug) => ({ url: `/wow/characters/${encodeURIComponent(slug)}`, method: "GET" }),
    }),
    getCompletedQuests: build.query<CharacterCompletedQuests, string>({
      query: (slug) => ({ url: `/wow/characters/${encodeURIComponent(slug)}/quests/completed`, method: "GET" }),
    }),
  }),
});

export const { useGetCharacterQuery, useGetCompletedQuestsQuery } = wowCharacterApi;
