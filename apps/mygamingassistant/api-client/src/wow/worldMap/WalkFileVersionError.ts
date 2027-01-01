/** The file is of a layout this app doesn't know: the website has moved on, and only an updated app can read it. */
export class WalkFileVersionError extends Error {
  constructor() {
    super("walk graph: file is of a layout this app can't read");
    this.name = "WalkFileVersionError";
  }
}
