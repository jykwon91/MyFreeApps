/** The human check didn't produce a token in time, or its widget failed: the question is not sent. */
export class HumanCheckError extends Error {
  constructor() {
    super("The human check did not finish");
    this.name = "HumanCheckError";
  }
}
