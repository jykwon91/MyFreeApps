import * as Clipboard from "expo-clipboard";
import { useToast } from "./useToast";

/** Puts text on the clipboard and says so, or says it couldn't. For text anyone may read; a secret goes through `copySecret`. */
export function useCopyText(): (text: string, copiedMessage: string, failedMessage: string) => Promise<void> {
  const { showToast } = useToast();
  return async (text, copiedMessage, failedMessage) => {
    try {
      await Clipboard.setStringAsync(text);
      showToast(copiedMessage);
    } catch {
      showToast(failedMessage, "error");
    }
  };
}
