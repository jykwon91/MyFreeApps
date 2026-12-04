import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import type { wowPricesApi } from "../../api/wowPricesApi";

/** The app store's dispatch, as the shared code uses it: RTK Query's thunks read their own slice of whatever state it holds. */
export type WowDispatch = ThunkDispatch<Parameters<ReturnType<typeof wowPricesApi.endpoints.getWowPrices.select>>[0], unknown, UnknownAction>;
