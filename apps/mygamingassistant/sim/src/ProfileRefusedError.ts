/** A profile the engine would have simulated with something missing from it. */
export class ProfileRefusedError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Profile refused:\n${issues.join('\n')}`);
    this.name = 'ProfileRefusedError';
    this.issues = issues;
  }
}
