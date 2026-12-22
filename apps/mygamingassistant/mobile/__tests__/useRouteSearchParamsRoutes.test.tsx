import type { WowSearchParams } from "@mygamingassistant/api-client/wow/types/platform/wowSearchParams";
import { act, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { useEffect } from "react";
import { Text } from "react-native";
import { useRouteSearchParams } from "../src/lib/wowPlatform/useRouteSearchParams";

/** The setter of the screen under test, so a test can write from it later, whichever screen is on top by then. */
const held: { setParams?: WowSearchParams[1] } = {};

function Writer({ writeAtMount = "" }: { writeAtMount?: string }) {
  const [params, setParams] = useRouteSearchParams();
  useEffect(() => {
    held.setParams = setParams;
  }, [setParams]);
  // The same shape as a screen that fills in a default in an effect, such as the guild's tab.
  useMountWrite(writeAtMount, params, setParams);
  return <Text testID="query">{params.toString()}</Text>;
}

function useMountWrite(key: string, params: URLSearchParams, setParams: WowSearchParams[1]) {
  useEffect(() => {
    if (key && !params.has(key)) setParams((current) => new URLSearchParams([...current.entries(), [key, "1"]]), { replace: true });
  }, [key, params, setParams]);
}

const routes = {
  index: () => <Text>start</Text>,
  writer: () => <Writer writeAtMount="tab" />,
  other: () => <Text testID="other">other</Text>,
};

const writeLater = (key: string) => act(async () => held.setParams?.((current) => new URLSearchParams([...current.entries(), [key, "2"]]), { replace: true }));

describe("useRouteSearchParams on a real navigator", () => {
  it("writes at mount: a default an effect fills in lands on its own screen", async () => {
    await renderRouter(routes, { initialUrl: "/writer?q=a" });
    expect(await screen.findByTestId("query")).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: "a", tab: "1" });
  });

  it("replaces the entry: a write adds nothing to Back", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await act(async () => router.push("/writer?q=a"));
    await screen.findByTestId("query");
    expect(screen).toHaveSearchParams({ q: "a", tab: "1" });
    await writeLater("x");
    expect(screen).toHaveSearchParams({ q: "a", tab: "1", x: "2" });
    await act(async () => router.back());
    expect(screen).toHavePathname("/");
  });

  it("lands a write that comes after the user left on the screen that made it, not on the screen that is focused", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await act(async () => router.push("/writer?q=a"));
    await screen.findByTestId("query");
    await act(async () => router.push("/other?keep=me"));
    expect(await screen.findByTestId("other")).toBeTruthy();
    await writeLater("late");
    expect(screen).toHavePathname("/other");
    expect(screen).toHaveSearchParams({ keep: "me" });
    await act(async () => router.back());
    expect(screen).toHavePathname("/writer");
    expect(screen).toHaveSearchParams({ q: "a", tab: "1", late: "2" });
  });
});
