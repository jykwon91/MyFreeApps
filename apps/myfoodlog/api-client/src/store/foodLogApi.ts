import { baseApi } from "@platform/core/store/baseApi";

/** The one RTK Query API every food-log endpoint is injected into, so a write can invalidate a read of another file. */
export const foodLogApi = baseApi.enhanceEndpoints({ addTagTypes: ["Place", "Visit", "Dish", "Media", "Search"] });
