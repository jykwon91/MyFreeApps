export interface IntegrationCancelAction {
  isBusy: boolean;
  /** Cancels that sync, or the latest running one when no id is given. Resolves true when it went through. */
  run: (syncLogId?: number) => Promise<boolean>;
}
