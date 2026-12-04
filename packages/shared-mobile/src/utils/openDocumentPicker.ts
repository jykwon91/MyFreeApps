import { type DocumentPickerResult, getDocumentAsync } from "expo-document-picker";
import type { DocumentPickRequest } from "../types/DocumentPickRequest";
import { clearPickerInbox } from "./pickerCopies";

/**
 * Asks the person for documents. What's handed back are copies of the app's own, for the caller to let go
 * of with releasePickedFile; iOS's copies are gone by then, whether or not the pick worked.
 */
export async function openDocumentPicker(request: DocumentPickRequest): Promise<DocumentPickerResult> {
  try {
    // Without a copy of its own, what's handed back on iOS is the one removed below, before anyone has read it.
    return await getDocumentAsync({ ...request, copyToCacheDirectory: true });
  } finally {
    clearPickerInbox();
  }
}
