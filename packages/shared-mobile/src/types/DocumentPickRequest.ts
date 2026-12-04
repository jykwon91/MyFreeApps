import type { DocumentPickerOptions } from "expo-document-picker";

/** What an app may ask the document picker for. Whether it copies the file isn't a choice: see openDocumentPicker. */
export type DocumentPickRequest = Omit<DocumentPickerOptions, "copyToCacheDirectory">;
