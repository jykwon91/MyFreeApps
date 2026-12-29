import type { BaseQueryFn } from "@reduxjs/toolkit/query";
import { isCancel } from "axios";
import type { AxiosError } from "axios";
import { CANCELED_ERROR_NAME } from "../constants/cancelledRequests";
import { RETRY_AFTER_HEADER } from "../constants/retryAfter";
import api from "../lib/api";
import type { Args } from "../types/api-args";
import type { ApiError } from "../types/api-error";
import { headerValue } from "../utils/headerValue";

export const axiosBaseQuery: BaseQueryFn<Args, unknown, ApiError> = async ({
  url,
  method = "GET",
  data,
  params,
  headers,
  timeout,
  onUploadProgress,
}, { signal }) => {
  try {
    const result = await api({ url, method, data, params, headers, timeout, onUploadProgress, signal });
    return { data: result.data };
  } catch (err) {
    // Named, so `isCancelledRequest` can tell a request that was called off from one that went unanswered.
    if (isCancel(err)) return { error: { name: CANCELED_ERROR_NAME, status: undefined, data: err.message } };
    const error = err as AxiosError;
    const retryAfter = headerValue(error.response?.headers, RETRY_AFTER_HEADER);
    return {
      error: {
        status: error.response?.status,
        data: error.response?.data ?? error.message,
        ...(retryAfter === undefined ? {} : { retryAfter }),
      },
    };
  }
};
