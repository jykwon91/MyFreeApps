/** What a turn is sent with: the token, and whose it is, read in one step. */
export interface StreamSignIn {
  token: string | null | Promise<string | null>;
  /** Undefined on a platform that can't say. */
  account: string | null | undefined;
}
