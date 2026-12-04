/** The part of expo-document-picker's answer a faked pick gives. */
export interface FakePickResult {
  canceled: false;
  assets: { uri: string; name: string; size: number; lastModified: number }[];
}
