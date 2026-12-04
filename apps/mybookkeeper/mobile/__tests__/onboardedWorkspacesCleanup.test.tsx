import { onAccountLeft } from "@platform/mobile";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { File, Paths } from "expo-file-system";
import { render } from "@testing-library/react-native";
import RootLayout from "../app/_layout";
import { ONBOARDED_WORKSPACES_FILE } from "../src/constants/onboarding";

jest.mock("@platform/mobile", () => ({
  ...jest.requireActual("@platform/mobile"),
  onAccountLeft: jest.fn(),
}));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/features/account/RootStack", () => ({ __esModule: true, default: () => null }));

const accountLeft = jest.mocked(onAccountLeft).mock.calls[0]![1];

describe("the workspaces remembered as set up on this phone", () => {
  it("are forgotten when the account leaves the phone", async () => {
    resetFakeFiles([]);
    await render(<RootLayout />);
    new File(Paths.document, ONBOARDED_WORKSPACES_FILE).writeSync(JSON.stringify({ owner: "me@example.com", workspaceIds: ["w1"] }));
    accountLeft();
    expect(new File(Paths.document, ONBOARDED_WORKSPACES_FILE).exists).toBe(false);
  });
});
