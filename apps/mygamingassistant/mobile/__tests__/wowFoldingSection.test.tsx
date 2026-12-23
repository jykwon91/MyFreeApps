import { act, fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { createRef, useState, type ComponentRef } from "react";
import { Text, type View } from "react-native";
import RootLayout from "../app/_layout";
import FoldingSection from "../src/features/wow/shared/FoldingSection";
import "../src/lib/store";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const BODY = "Section body";
const ACTION = "Bosses, 8 of them";
const TOGGLE = { name: ACTION };

function open(page: () => React.JSX.Element) {
  return renderRouter({ _layout: RootLayout, index: page }, { initialUrl: "/" });
}

const section = (extra: object) => (
  <FoldingSection actionLabel={ACTION} summary="8 of them" testID="fold" title="Bosses" {...extra}>
    <Text>{BODY}</Text>
  </FoldingSection>
);

describe("FoldingSection that keeps its own state", () => {
  it("starts shut, and makes its contents only once it is opened", async () => {
    await open(() => section({}));
    expect((await screen.findByRole("button", TOGGLE)).props.accessibilityState.expanded).toBe(false);
    expect(screen.queryByText(BODY)).toBeNull();
    await fireEvent.press(screen.getByRole("button", TOGGLE));
    expect(await screen.findByText(BODY)).toBeTruthy();
    expect(screen.getByRole("button", TOGGLE).props.accessibilityState.expanded).toBe(true);
    await fireEvent.press(screen.getByRole("button", TOGGLE));
    expect(screen.queryByText(BODY)).toBeNull();
  });

  it("starts open when asked to", async () => {
    await open(() => section({ defaultOpen: true }));
    expect(await screen.findByText(BODY)).toBeTruthy();
  });
});

describe("FoldingSection that the screen controls", () => {
  function Controlled({ onToggle }: { onToggle: (isOpen: boolean) => void }) {
    const [isOpen, setIsOpen] = useState(false);
    return (
      <>
        {section({ isOpen, onToggle: (next: boolean) => { onToggle(next); setIsOpen(next); } })}
        <Text onPress={() => setIsOpen(true)}>Open from outside</Text>
      </>
    );
  }

  it("asks for the state the tap wants and follows the screen, in both directions", async () => {
    const onToggle = jest.fn();
    await open(() => <Controlled onToggle={onToggle} />);
    await fireEvent.press(await screen.findByRole("button", TOGGLE));
    expect(onToggle).toHaveBeenLastCalledWith(true);
    expect(await screen.findByText(BODY)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", TOGGLE));
    expect(onToggle).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText(BODY)).toBeNull();
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it("opens when the screen says so, without a tap", async () => {
    await open(() => <Controlled onToggle={jest.fn()} />);
    await fireEvent.press(await screen.findByText("Open from outside"));
    expect(await screen.findByText(BODY)).toBeTruthy();
    expect(screen.getByRole("button", TOGGLE).props.accessibilityState.expanded).toBe(true);
  });

  it("stays as the screen left it when a tap is not acted on", async () => {
    const onToggle = jest.fn();
    await open(() => section({ isOpen: false, onToggle }));
    await fireEvent.press(await screen.findByRole("button", TOGGLE));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(screen.queryByText(BODY)).toBeNull();
    expect(screen.getByRole("button", TOGGLE).props.accessibilityState.expanded).toBe(false);
  });

  it("hands the box to the screen, to scroll it to the top", async () => {
    const containerRef = createRef<ComponentRef<typeof View>>();
    await open(() => section({ defaultOpen: true, containerRef }));
    await screen.findByText(BODY);
    await act(async () => {});
    expect(containerRef.current).not.toBeNull();
  });
});
