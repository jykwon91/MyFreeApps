import { mimeTypeFor } from "@platform/core/utils/mimeTypeFor";
import { clearingPickerInbox, type FileForUpload } from "@platform/mobile";
import * as DocumentPicker from "expo-document-picker";

/**
 * Asks for one file of the given types. Null when the person backs out. The file is the app's own
 * copy, for the caller to let go of with releasePickedFile.
 */
export async function pickDocumentFile(mimeTypes: readonly string[]): Promise<FileForUpload | null> {
  const result = await clearingPickerInbox(() => DocumentPicker.getDocumentAsync({ type: [...mimeTypes], copyToCacheDirectory: true }));
  if (result.canceled) return null;
  const [asset] = result.assets;
  // Some Android pickers report a file they can't name as octet-stream; the extension says more.
  const mimeType = asset.mimeType && asset.mimeType !== "application/octet-stream" ? asset.mimeType : mimeTypeFor(asset.name);
  return { uri: asset.uri, name: asset.name, mimeType, size: asset.size };
}
