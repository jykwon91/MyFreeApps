/** The website couldn't be reached, took too long, or is failing on its own side: nothing wrong with any file. */
export class WalkNetworkError extends Error {
  constructor(cause: unknown) {
    super("walk graph: the website didn't answer", { cause });
    this.name = "WalkNetworkError";
  }
}
