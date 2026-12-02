import { makeLineup, utilityTypeRead, zoneRead } from "@mygamingassistant/api-client/testSupport/lineupFixtures";
import { lineupPanes } from "../src/utils/lineupPanes";

const paneOf = (lineup: Parameters<typeof lineupPanes>[0], key: string) => lineupPanes(lineup).find((pane) => pane.key === key);

describe("lineupPanes", () => {
  it("lists the four beats in the order the website tells them", () => {
    expect(lineupPanes(makeLineup({ id: "l" })).map((pane) => pane.label)).toEqual(["STAND", "AIM", "THROW", "LANDING"]);
  });

  it("says a thrown utility has no clip yet", () => {
    const pane = paneOf(makeLineup({ id: "l", utility_type: utilityTypeRead("smoke") }), "throw");
    expect(pane?.clipUrl).toBeNull();
    expect(pane?.imageUrl).toBeNull();
    expect(pane?.note).toEqual({ title: "No clip yet", caption: null });
  });

  it("says a placed utility needs no throw", () => {
    const pane = paneOf(makeLineup({ id: "l", utility_type: utilityTypeRead("spycam", { placement: "placed" }) }), "throw");
    expect(pane?.note).toEqual({ title: "Placed, no throw", caption: "Mounted in place" });
  });

  it("says when stand and aim have no screenshot", () => {
    const lineup = makeLineup({ id: "l" });
    expect(paneOf(lineup, "stand")?.note?.title).toBe("No screenshot");
    expect(paneOf(lineup, "aim")?.note?.title).toBe("No screenshot");
  });

  it("plays the aim clip over its still, magnified", () => {
    const pane = paneOf(makeLineup({ id: "l", aim_screenshot_url: "https://img.example/aim.webp", aim_clip_url: "https://clips.example/aim.mp4" }), "aim");
    expect(pane).toMatchObject({ imageUrl: "https://img.example/aim.webp", clipUrl: "https://clips.example/aim.mp4", isZoomed: true });
  });

  it("puts the throw clip over the stand still, and magnifies nothing else", () => {
    const lineup = makeLineup({ id: "l", stand_screenshot_url: "https://img.example/stand.webp", clip_url: "https://clips.example/throw.mp4" });
    expect(paneOf(lineup, "throw")).toMatchObject({ imageUrl: "https://img.example/stand.webp", clipUrl: "https://clips.example/throw.mp4" });
    expect(lineupPanes(lineup).filter((pane) => pane.isZoomed).map((pane) => pane.key)).toEqual(["aim"]);
  });

  it("lands on the landing still when there is no landing clip", () => {
    const pane = paneOf(makeLineup({ id: "l", landing_screenshot_url: "https://img.example/landing.webp", aim_screenshot_url: "https://img.example/aim.webp" }), "landing");
    expect(pane).toMatchObject({ imageUrl: "https://img.example/landing.webp", clipUrl: null });
  });

  it("puts the landing clip over the aim still, and falls back to the zone's name with neither", () => {
    const withClip = paneOf(makeLineup({ id: "l", landing_clip_url: "https://clips.example/land.mp4", aim_screenshot_url: "https://img.example/aim.webp" }), "landing");
    expect(withClip).toMatchObject({ imageUrl: "https://img.example/aim.webp", clipUrl: "https://clips.example/land.mp4" });
    const bare = paneOf(makeLineup({ id: "l", target_zone: zoneRead("A Site") }), "landing");
    expect(bare?.note).toEqual({ title: "Lands in", caption: "A Site" });
    expect(paneOf(makeLineup({ id: "l" }), "landing")?.note?.caption).toBe("—");
  });
});
