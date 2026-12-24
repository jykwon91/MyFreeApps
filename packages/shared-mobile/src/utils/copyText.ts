import * as Clipboard from "expo-clipboard";

/** Puts text on the clipboard. False when the phone wouldn't take it, so the caller can say so instead of claiming a copy. For text anyone may read; a secret goes through `copySecret`. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
