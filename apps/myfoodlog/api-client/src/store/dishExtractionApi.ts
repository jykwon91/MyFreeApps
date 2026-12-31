import { baseApi } from "@platform/core/store/baseApi";
import type { DishExtractionRequest } from "../types/dish-extraction/dish-extraction-request";
import type { DishExtractionResponse } from "../types/dish-extraction/dish-extraction-response";

export const dishExtractionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /**
     * POST /visits/extract-dishes: the dishes in a voice transcript, as suggestions to confirm. Nothing is
     * stored by the server. It spends one of the day's extractions; a failure carries `detail.code`
     * (`extractionErrorCodeOf`), and the unit is given back when the call produced no result.
     */
    extractDishes: build.mutation<DishExtractionResponse, DishExtractionRequest>({
      query: (body) => ({ url: "/visits/extract-dishes", method: "POST", data: body }),
    }),
  }),
});

export const { useExtractDishesMutation } = dishExtractionApi;
