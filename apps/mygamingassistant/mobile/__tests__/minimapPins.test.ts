import { BOTH_ENDS, NEIGHBOUR, PLACED_LINEUPS, STAND_ONLY, TARGET_ONLY } from "../test-support/minimapFixtures";
import { buildPins, clusterKind, clusterLineups, clusterPins } from "../src/utils/minimapPins";

const keys = (pins: { key: string }[]) => pins.map((pin) => pin.key);

describe("the pins of some lineups", () => {
  it("are where each stands in stand mode, and where each lands in target mode", () => {
    expect(keys(buildPins(PLACED_LINEUPS, "stand"))).toEqual([`${BOTH_ENDS.id}:stand`, `${STAND_ONLY.id}:stand`]);
    expect(keys(buildPins(PLACED_LINEUPS, "target"))).toEqual([`${BOTH_ENDS.id}:target`, `${TARGET_ONLY.id}:target`]);
  });

  it("are both ends in both mode, and a lineup with no spot for an end has no pin there", () => {
    const pins = buildPins(PLACED_LINEUPS, "both");
    expect(keys(pins)).toEqual([`${BOTH_ENDS.id}:stand`, `${BOTH_ENDS.id}:target`, `${TARGET_ONLY.id}:target`, `${STAND_ONLY.id}:stand`]);
    expect(pins[0]).toMatchObject({ kind: "stand", x: 0.2, y: 0.8, lineupId: BOTH_ENDS.id });
    expect(pins[1]).toMatchObject({ kind: "target", x: 0.7, y: 0.2 });
  });

  it("are marked a guess when nobody placed them, so they show as the middle of a zone", () => {
    const pins = buildPins(PLACED_LINEUPS, "both");
    expect(pins.find((pin) => pin.key === `${BOTH_ENDS.id}:stand`)?.isGuess).toBe(false);
    expect(pins.find((pin) => pin.key === `${STAND_ONLY.id}:stand`)?.isGuess).toBe(true);
  });

  it("are named as the list names the lineup, with what tells it from the others", () => {
    expect(buildPins([BOTH_ENDS], "stand")[0]).toMatchObject({ title: "A Site from Ramp", detail: "Smoke" });
    expect(buildPins([{ ...BOTH_ENDS, title: "Pop it early" }], "stand")[0].detail).toBe("Smoke · Pop it early");
  });
});

describe("clustering pins", () => {
  const pins = buildPins([BOTH_ENDS, NEIGHBOUR], "stand");

  it("joins pins closer than the gap into one at their average", () => {
    const clusters = clusterPins(pins, 0.05);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].pins).toHaveLength(2);
    expect(clusters[0]).toMatchObject({ x: 0.2, y: 0.8 });
  });

  it("keeps pins at least the gap apart as they are", () => {
    expect(clusterPins(buildPins(PLACED_LINEUPS, "stand"), 0.05)).toHaveLength(2);
  });

  it("averages as pins join", () => {
    const [first, second] = buildPins([BOTH_ENDS, { ...BOTH_ENDS, id: "other", effective_stand_x: 0.22, effective_stand_y: 0.8 }], "stand");
    const [cluster] = clusterPins([first, second], 0.05);
    expect(cluster.x).toBeCloseTo(0.21);
  });

  it("lists a lineup once when its stand and target pins share a badge", () => {
    const both = buildPins([{ ...BOTH_ENDS, effective_target_x: 0.2, effective_target_y: 0.8 }], "both");
    const [cluster] = clusterPins(both, 0.05);
    expect(cluster.pins).toHaveLength(2);
    expect(clusterLineups(cluster.pins)).toHaveLength(1);
  });

  it("is one colour only when its pins are at the same end", () => {
    expect(clusterKind(buildPins([BOTH_ENDS], "stand"))).toBe("stand");
    expect(clusterKind(buildPins([BOTH_ENDS], "target"))).toBe("target");
    expect(clusterKind(buildPins([BOTH_ENDS], "both"))).toBeNull();
  });
});
