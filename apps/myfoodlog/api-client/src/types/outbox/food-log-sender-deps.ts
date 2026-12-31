import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";

/** What the senders need from the app: its store's dispatch, the clock, and the platform's way to make a photo's form. */
export interface FoodLogSenderDeps {
  dispatch: ThunkDispatch<unknown, unknown, UnknownAction>;
  now: () => number;
  /**
   * The multipart body of POST /visits/{id}/media for the photo at `fileUri`, sent under `clientId`; null when the
   * file is gone, which no retry brings back, so its row is refused for good.
   */
  photoForm: (clientId: string, fileUri: string, takenAt: string | null) => FormData | null;
}
