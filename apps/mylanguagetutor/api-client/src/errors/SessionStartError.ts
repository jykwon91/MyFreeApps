/** A conversation couldn't be started; ``code`` is the turn failure code to show the learner. */
export class SessionStartError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(`session start failed: ${code}`);
    this.name = "SessionStartError";
    this.code = code;
  }
}
