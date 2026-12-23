/** What the Advisor's file reading reports. A report carries only one of these, never anything from a file or its name. */
export const ADVISOR_FILE_ERROR_CODES = {
  pickerFailed: "wow_advisor_picker_failed",
  unreadable: "wow_advisor_file_unreadable",
  unexpected: "wow_advisor_file_failed",
} as const;

export const ADVISOR_FILE_ERROR_DESCRIPTIONS = {
  pickerFailed: "Couldn't open the file picker for the Advisor",
  unreadable: "Couldn't read a file picked for the Advisor",
  unexpected: "Reading a file picked for the Advisor failed",
} as const;

/** Any file: iOS and Android have no type for .lua, so the picker can't be narrowed. The name and the text are checked after. */
export const ADVISOR_PICKER_TYPES = ["*/*"];
