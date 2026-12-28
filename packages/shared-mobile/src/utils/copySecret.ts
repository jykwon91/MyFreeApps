import { getStringAsync, setStringAsync } from "expo-clipboard";
import { Platform } from "react-native";
import { CLIPBOARD_CLEAR_MS } from "../constants/twoStep";

let pendingClear: ReturnType<typeof setTimeout> | null = null;

async function write(value: string): Promise<boolean> {
  try {
    return await setStringAsync(value, {
      ios: { localOnly: true, expiresAt: new Date(Date.now() + CLIPBOARD_CLEAR_MS) },
      android: { isSensitive: true },
    });
  } catch {
    return false;
  }
}

/**
 * iOS removes it by itself, even in the background, and reading it back would show a paste prompt.
 * Android has no expiry, so a timer tries, and leaves alone anything copied since. That timer is
 * best effort: the phone can stop it while the app is in the background.
 *
 * False when the phone wouldn't take it (`setStringAsync` resolves false or throws), so the caller can
 * say so instead of claiming a copy. Nothing is on the clipboard then, so no clear timer is armed.
 */
export async function copySecret(value: string): Promise<boolean> {
  if (!(await write(value))) return false;
  if (Platform.OS === "ios") return true;
  if (pendingClear) clearTimeout(pendingClear);
  pendingClear = setTimeout(() => {
    pendingClear = null;
    void getStringAsync()
      .then((current) => (current === value ? setStringAsync("") : undefined))
      .catch(() => undefined);
  }, CLIPBOARD_CLEAR_MS);
  return true;
}
