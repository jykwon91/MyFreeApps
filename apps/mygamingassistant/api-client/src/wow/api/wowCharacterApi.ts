import { baseApi } from "@platform/core/store/baseApi";
import { CHARACTER_API_PATH } from "../data/character/characterConfig";
import type { CharacterQuestsInProgress } from "../types/character/characterQuestsInProgress";
import type { CharacterCompletedQuests } from "../types/character/characterCompletedQuests";
import type { CharacterResponse } from "../types/character/characterResponse";

export const wowCharacterApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCharacter: build.query<CharacterResponse, string>({
      query: (slug) => ({ url: `${CHARACTER_API_PATH}/${encodeURIComponent(slug)}`, method: "GET" }),
    }),
    getCompletedQuests: build.query<CharacterCompletedQuests, string>({
      query: (slug) => ({ url: `${CHARACTER_API_PATH}/${encodeURIComponent(slug)}/quests/completed`, method: "GET" }),
    }),
    getQuestsInProgress: build.query<CharacterQuestsInProgress, string>({
      query: (slug) => ({ url: `${CHARACTER_API_PATH}/${encodeURIComponent(slug)}/quests/in-progress`, method: "GET" }),
    }),
  }),
});

export const { useGetCharacterQuery, useLazyGetCharacterQuery, useGetCompletedQuestsQuery, useGetQuestsInProgressQuery } = wowCharacterApi;
