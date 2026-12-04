import { act } from "@testing-library/react-native";
import type * as DocumentPicker from "expo-document-picker";

/** The next pick stays open until the returned function closes it, ending as `outcome` does. */
export function pickerHeldOpen(
  picker: jest.MockedFunction<typeof DocumentPicker.getDocumentAsync>,
  outcome: () => Promise<DocumentPicker.DocumentPickerResult>,
): () => Promise<void> {
  let open: () => void = () => undefined;
  const closed = new Promise<void>((resolve) => (open = resolve));
  picker.mockImplementationOnce(async () => {
    await closed;
    return outcome();
  });
  return () =>
    act(async () => {
      open();
    });
}
