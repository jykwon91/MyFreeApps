/** Why a picked file can't be used, in words the person can act on. Never carries the file's contents beyond the character names it lists. */
export class UploadProblem extends Error {
  /** What to do about it, for a screen with room to say so; the website's message stays as it was. */
  readonly nextStep: string | null;

  constructor(message: string, nextStep: string | null = null) {
    super(message);
    this.nextStep = nextStep;
    this.name = "UploadProblem";
  }
}
