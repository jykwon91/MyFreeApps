import { DELETE_ACCOUNT_COPY } from "../src/constants/deleteAccount";
import { deleteAccountWarning } from "../src/utils/deleteAccountWarning";

describe("deleteAccountWarning", () => {
  it("says only what goes when no notes are waiting", () => {
    expect(deleteAccountWarning(false, 0)).toBe(DELETE_ACCOUNT_COPY.warning);
  });

  it("counts one note", () => {
    expect(deleteAccountWarning(false, 1)).toBe(`${DELETE_ACCOUNT_COPY.warning} 1 note on this phone hasn't synced and will be lost.`);
  });

  it("counts several notes", () => {
    expect(deleteAccountWarning(false, 1200)).toBe(`${DELETE_ACCOUNT_COPY.warning} 1,200 notes on this phone haven't synced and will be lost.`);
  });

  it("says the notes couldn't be checked when the phone's store won't open, whatever the count", () => {
    expect(deleteAccountWarning(true, 0)).toBe(`${DELETE_ACCOUNT_COPY.warning} Notes on this phone couldn't be checked. Any that haven't synced will be lost.`);
    expect(deleteAccountWarning(true, 3)).toContain("couldn't be checked");
  });
});
