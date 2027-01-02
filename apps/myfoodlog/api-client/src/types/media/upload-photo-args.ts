/** One photo to POST to a visit: the caller builds the multipart form (the file part is the platform's to make). */
export interface UploadPhotoArgs {
  visitId: string;
  form: FormData;
}
