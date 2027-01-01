import { fireEvent, render, screen } from "@testing-library/react-native";
import DisplayNameForm from "../components/DisplayNameForm";
import ToastProvider from "../components/ToastProvider";
import type { DisplayNameSource } from "../types/DisplayNameSource";

const SOURCE: DisplayNameSource = {
  account: { accountId: "a-1", name: "Ada" },
  hasFailed: false,
  reload: jest.fn().mockResolvedValue(undefined),
  save: jest.fn().mockResolvedValue(undefined),
  maxLength: 100,
};

const counterText = () => screen.getByTestId("character-counter", { includeHiddenElements: true }).props.children;

describe("DisplayNameForm", () => {
  it("shows how much of the limit the name uses from the start, and as it changes", async () => {
    await render(
      <ToastProvider bottomOffset={0}>
        <DisplayNameForm initialName="Ada" source={SOURCE} />
      </ToastProvider>,
    );
    expect(counterText()).toBe("3 / 100");

    await fireEvent.changeText(screen.getByLabelText("Display name"), "  Ada Lovelace ");
    expect(counterText()).toBe("12 / 100");
  });
});
