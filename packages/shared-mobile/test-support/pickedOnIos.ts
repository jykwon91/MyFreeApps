import { applicationId } from "./fakeApplication";
import { File } from "./fakeFileSystem";
import type { FakePickResult } from "./types/FakePickResult";

/** Where iOS leaves its own copy of a picked document: tmp, two folders up from Library/Caches. */
export const PICKER_INBOX = `cache:/../../tmp/${applicationId}-Inbox`;

/**
 * What picking documents on iOS leaves on the phone: iOS's copy in its inbox, and Expo's copy of that
 * in the cache, which is the one handed to the app. For a mocked getDocumentAsync.
 */
export function pickedOnIos(...names: string[]): () => Promise<FakePickResult> {
  return async () => ({
    canceled: false,
    assets: names.map((name) => {
      new File(PICKER_INBOX, name).writeSync(name);
      const copy = new File("cache:/DocumentPicker", name);
      copy.writeSync(name);
      return { uri: copy.uri, name, size: name.length, lastModified: 0 };
    }),
  });
}
