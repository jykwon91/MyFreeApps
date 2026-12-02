import { ToastProvider } from "@platform/mobile";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import PrivacyRoute from "../app/(app)/privacy";
import TermsRoute from "../app/(app)/terms";

async function back(): Promise<void> {
  await act(async () => {
    router.back();
  });
}

async function openFromHome(): Promise<void> {
  await renderRouter(
    {
      _layout: () => (
        <ToastProvider bottomOffset={0}>
          <Stack>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen dangerouslySingular name="privacy" />
            <Stack.Screen dangerouslySingular name="terms" />
          </Stack>
        </ToastProvider>
      ),
      "(tabs)/_layout": () => <Stack />,
      "(tabs)/index": () => <Text>home</Text>,
      privacy: PrivacyRoute,
      terms: TermsRoute,
    },
    { initialUrl: "/" },
  );
}

describe("linking between the legal documents", () => {
  it("goes back to a document that is already open underneath, never reordering the stack", async () => {
    await openFromHome();

    await act(async () => {
      router.push("/privacy");
    });
    expect(screen).toHavePathname("/privacy");

    // Privacy's link to the Terms pushes it, at the section the link names.
    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    expect(screen).toHavePathname("/terms");
    expect(screen).toHaveSearchParams({ section: "text-messages", request: expect.any(String) });

    // Terms' link back to Privacy returns to the open copy instead of moving it above Terms.
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(screen).toHavePathname("/privacy");

    // So the one Back left goes to where the reader started, not to a stale Terms.
    await back();
    expect(screen).toHavePathname("/");
  });

  it("opens the other document as a new screen when it isn't open yet, and backs out in order", async () => {
    await openFromHome();
    await act(async () => {
      router.push("/privacy");
    });
    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    await back();
    expect(screen).toHavePathname("/privacy");
    await back();
    expect(screen).toHavePathname("/");
  });

  it("goes back to Terms at the section a link names, when Terms is already open underneath", async () => {
    await openFromHome();
    await act(async () => {
      router.push("/terms");
    });
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(screen).toHavePathname("/privacy");

    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    expect(screen).toHavePathname("/terms");
    expect(screen).toHaveSearchParams({ section: "text-messages", request: expect.any(String) });

    // Terms is the one copy, over the tabs, so one Back leaves the documents.
    await back();
    expect(screen).toHavePathname("/");
  });
});
