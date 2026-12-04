/** A part of the shared WoW code's platform the phone has no use for yet: calling it says so, loudly. */
export function notOnPhoneYet(part: string): () => never {
  return () => {
    throw new Error(`The phone's WoW platform has no ${part} yet: add it with the first page that needs it.`);
  };
}
