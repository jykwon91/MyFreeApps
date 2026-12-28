import { baseApi } from "@platform/core/store/baseApi";
import type { QuickList } from "../types/quick-list/quick-list";

const apiWithTags = baseApi.enhanceEndpoints({ addTagTypes: ["QuickList"] });

export const listsApi = apiWithTags.injectEndpoints({
  endpoints: (build) => ({
    /** GET /lists: every list with its open count. The first call seeds Unsorted and the starter lists. */
    getLists: build.query<QuickList[], void>({
      query: () => ({ url: "/lists", method: "GET" }),
      providesTags: [{ type: "QuickList", id: "LIST" }],
    }),
  }),
});

export const { useGetListsQuery } = listsApi;
