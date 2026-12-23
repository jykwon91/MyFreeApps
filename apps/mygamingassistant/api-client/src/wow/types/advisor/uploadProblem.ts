/** Why a picked file can't be used, in words the person can act on. Never carries the file's contents beyond the character names it lists. */
export class UploadProblem extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadProblem";
  }
}
