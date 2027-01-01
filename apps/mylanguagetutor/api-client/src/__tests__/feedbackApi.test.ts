import { configureStore } from "@reduxjs/toolkit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { feedbackApi } from "../store/feedbackApi";
import { tutorBaseApi } from "../store/tutorBaseApi";

const request = vi.hoisted(() => vi.fn());

vi.mock("@platform/core/store/baseQuery", () => ({
  axiosBaseQuery: async (args: unknown) => {
    request(args);
    return { data: undefined };
  },
}));

describe("reportCorrection", () => {
  beforeEach(() => request.mockReset());

  it("posts the turn id and the correction's index, and nothing else", async () => {
    const store = configureStore({
      reducer: { [tutorBaseApi.reducerPath]: tutorBaseApi.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(tutorBaseApi.middleware),
    });
    await store.dispatch(feedbackApi.endpoints.reportCorrection.initiate({ turn_id: "t1", correction_index: 1 })).unwrap();
    expect(request).toHaveBeenCalledWith({
      url: "/feedback/corrections",
      method: "POST",
      data: { turn_id: "t1", correction_index: 1 },
    });
  });
});
