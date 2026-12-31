import { SEARCH_TAG } from "../constants/apiTags";
import type { Dish } from "../types/dish/dish";
import type { DishCreateRequest } from "../types/dish/dish-create-request";
import { foodLogApi } from "./foodLogApi";

export const dishesApi = foodLogApi.injectEndpoints({
  endpoints: (build) => ({
    listDishes: build.query<Dish[], string>({
      query: (visitId) => ({ url: "/dishes", method: "GET", params: { visit_id: visitId } }),
      providesTags: (_result, _error, visitId) => [{ type: "Dish", id: visitId }],
    }),
    /** POST /dishes: the same client_id answers the first dish again (200), so a retry is safe. */
    createDish: build.mutation<Dish, DishCreateRequest>({
      query: (body) => ({ url: "/dishes", method: "POST", data: body }),
      invalidatesTags: (_result, _error, { visit_id }) => [{ type: "Dish", id: visit_id }, SEARCH_TAG],
    }),
  }),
});

export const { useListDishesQuery } = dishesApi;
