// @platform/mobile/documentPicker — asking the person for a document.
//
// Kept out of the main entry because it needs expo-document-picker, which looks up its native module as soon as
// it's imported: in the main entry, every app would have to ship it or die at launch. It's an optional peer, so an
// app that imports this entry lists expo-document-picker in its own dependencies and rebuilds its development
// build (test_conformance_phone_apps.py checks both sides). Letting go of picked files needs no picker, so
// releasePickedFile and clearPickerCopies are in the main entry.

export { openDocumentPicker } from "./src/utils/openDocumentPicker";

export type { DocumentPickRequest } from "./src/types/DocumentPickRequest";
