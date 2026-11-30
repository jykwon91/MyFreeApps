export interface IntegrationAction {
  isBusy: boolean;
  /** Resolves true when the action went through. */
  run: () => Promise<boolean>;
}
