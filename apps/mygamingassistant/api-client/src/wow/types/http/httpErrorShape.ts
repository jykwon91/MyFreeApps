/** What a failed HTTP request says about itself, whatever the endpoint. */
export interface HttpErrorShape {
  status: number | undefined;
  detail: string | null;
  retryAfter: string | null;
}
