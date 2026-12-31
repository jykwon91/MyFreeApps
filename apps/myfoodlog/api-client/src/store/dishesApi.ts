import { SEARCH_TAG } from "../constants/apiTags";
import type { Dish } from "../types/dish/dish";
import type { DishCreateRequest } from "../types/dish/dish-create-request";
import { foodLogApi } from "./foodLogApi";

export const dishesApi = foodLogApi.injectEndpoints({
  endpoints: (build) => ({
    /** POST /dishes: the same client_id answers the first dish again (200), so a retry is safe. */
    createDish: build.mutation<Dish, DishCreateRequest>({
      query: (body) => ({ url: "/dishes", method: "POST", data: body }),
      invalidatesTags: [SEARCH_TAG],
    }),
  }),
});

export const { useCreateDishMutation } = dishesApi;
