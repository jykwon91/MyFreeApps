import { PHOTO_UPLOAD_TIMEOUT_MS } from "../constants/timeouts";
import type { Media } from "../types/media/media";
import type { UploadPhotoArgs } from "../types/media/upload-photo-args";
import { foodLogApi } from "./foodLogApi";

export const mediaApi = foodLogApi.injectEndpoints({
  endpoints: (build) => ({
    /** The visit's photos with signed URLs for both sizes, valid for 15 minutes (see `expires_at`). */
    listVisitMedia: build.query<Media[], string>({
      query: (visitId) => ({ url: `/visits/${visitId}/media`, method: "GET" }),
      providesTags: (_result, _error, visitId) => [{ type: "Media", id: visitId }],
    }),
    /** POST /visits/{id}/media: multipart `file` and `client_id`; the same client_id answers the first photo again (200). */
    uploadVisitPhoto: build.mutation<Media, UploadPhotoArgs>({
      query: ({ visitId, form }) => ({ url: `/visits/${visitId}/media`, method: "POST", data: form, timeout: PHOTO_UPLOAD_TIMEOUT_MS }),
      invalidatesTags: (_result, _error, { visitId }) => [{ type: "Media", id: visitId }],
    }),
  }),
});

export const { useListVisitMediaQuery } = mediaApi;
