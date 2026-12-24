import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking, Pressable, Text } from "react-native";
import ToastProvider from "../components/ToastProvider";
import { LINK_MESSAGES } from "../constants/links";
import { useOpenLink } from "../hooks/useOpenLink";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const openURL = jest.spyOn(Linking, "openURL");
let result: boolean | undefined;

function OpenIt({ reportFailure }: { reportFailure?: boolean }) {
  const openLink = useOpenLink();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void openLink("https://example.com/page", reportFailure).then((opened) => {
          result = opened;
        });
      }}
    >
      <Text>Open</Text>
    </Pressable>
  );
}

async function pressOpen(reportFailure?: boolean) {
  await render(
    <ToastProvider bottomOffset={0}>
      <OpenIt reportFailure={reportFailure} />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Open" }));
}

describe("useOpenLink", () => {
  beforeEach(() => {
    openURL.mockReset();
    result = undefined;
  });

  it("opens the link and says it did", async () => {
    openURL.mockResolvedValue(undefined);
    await pressOpen();
    expect(openURL).toHaveBeenCalledWith("https://example.com/page");
    expect(result).toBe(true);
    expect(screen.queryByText(LINK_MESSAGES.couldntOpen)).toBeNull();
  });

  it("says with a toast when the phone can't open it", async () => {
    openURL.mockRejectedValue(new Error("no app"));
    await pressOpen();
    expect(await screen.findByText(LINK_MESSAGES.couldntOpen)).toBeTruthy();
    expect(result).toBe(false);
  });

  it("leaves the saying to the caller when asked, and still reports that it didn't open", async () => {
    openURL.mockRejectedValue(new Error("no app"));
    await pressOpen(false);
    await screen.findByRole("button", { name: "Open" });
    expect(result).toBe(false);
    expect(screen.queryByText(LINK_MESSAGES.couldntOpen)).toBeNull();
  });
});
