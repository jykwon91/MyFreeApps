import { FIELD_PRESETS } from "../constants/fieldPresets";

const OTHER_PRESETS = ["otherEmail", "otherPhone", "otherName", "otherAddress", "otherDetails"] as const;

describe("field presets", () => {
  it.each(OTHER_PRESETS)("%s asks the phone not to autofill the owner's details", (name) => {
    expect(FIELD_PRESETS[name]).toMatchObject({ autoComplete: "off", textContentType: "none" });
  });

  it("keeps the right keyboard for someone else's email and phone", () => {
    expect(FIELD_PRESETS.otherEmail).toEqual({
      keyboardType: "email-address",
      autoCapitalize: "none",
      autoCorrect: false,
      autoComplete: "off",
      textContentType: "none",
    });
    expect(FIELD_PRESETS.otherPhone).toEqual({ keyboardType: "phone-pad", autoComplete: "off", textContentType: "none" });
    expect(FIELD_PRESETS.otherName.autoCapitalize).toBe("words");
  });

  it("asks the phone to offer the owner's own email and name", () => {
    expect(FIELD_PRESETS.ownEmail).toEqual({
      keyboardType: "email-address",
      autoCapitalize: "none",
      autoCorrect: false,
      autoComplete: "email",
      textContentType: "emailAddress",
    });
    expect(FIELD_PRESETS.ownName).toEqual({ autoCapitalize: "words", autoComplete: "name", textContentType: "name" });
  });

  it("types links and codes exactly as written", () => {
    expect(FIELD_PRESETS.url).toEqual({ inputMode: "url", autoCapitalize: "none", autoCorrect: false, textContentType: "URL" });
    expect(FIELD_PRESETS.code).toMatchObject({ autoCapitalize: "none", autoCorrect: false, spellCheck: false, autoComplete: "off" });
  });

  it("brings up number pads for amounts and counts", () => {
    expect(FIELD_PRESETS.decimal.keyboardType).toBe("decimal-pad");
    expect(FIELD_PRESETS.wholeNumber.keyboardType).toBe("number-pad");
  });

  it.each([
    ["ios", "numbers-and-punctuation"],
    ["android", "numeric"],
  ] as const)("gives a signed amount a keypad with a minus key on %s", (os, keyboardType) => {
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ Platform: { OS: os, select: (choices: Record<string, string>) => choices[os] ?? choices.default } }));
      const { FIELD_PRESETS: presets } = jest.requireActual<typeof import("../constants/fieldPresets")>("../constants/fieldPresets");
      expect(presets.signedDecimal.keyboardType).toBe(keyboardType);
    });
    jest.dontMock("react-native");
  });

  it.each([
    ["ios", "numbers-and-punctuation"],
    ["android", "numeric"],
  ] as const)("gives a postal code a keypad with a hyphen key on %s, and no autofill of the owner's details", (os, keyboardType) => {
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ Platform: { OS: os, select: (choices: Record<string, string>) => choices[os] ?? choices.default } }));
      const { FIELD_PRESETS: presets } = jest.requireActual<typeof import("../constants/fieldPresets")>("../constants/fieldPresets");
      expect(presets.otherPostalCode).toEqual({ keyboardType, autoComplete: "off", textContentType: "none" });
    });
    jest.dontMock("react-native");
  });
});
