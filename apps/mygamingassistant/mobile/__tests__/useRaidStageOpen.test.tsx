import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";
import { act, renderHook } from "@testing-library/react-native";
import type { ComponentRef, ReactNode } from "react";
import { createElement } from "react";
import type { View } from "react-native";
import { ScrollBackContext } from "../src/features/wow/shared/ScrollBackContext";
import { useRaidStageOpen } from "../src/hooks/useRaidStageOpen";

const stage = (id: string, done: number, total: number): RaidPrepStage => ({ id, title: id, done, total });
const STAGES = [stage("entry", 1, 1), stage("gear", 0, 4), stage("duties", 0, 2)];
const box = (name: string) => ({ name }) as unknown as ComponentRef<typeof View>;

async function setup(stages: readonly RaidPrepStage[], isSettled: boolean) {
  const scrollBack = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => createElement(ScrollBackContext.Provider, { value: scrollBack }, children);
  const hook = await renderHook(({ list, settled }: { list: readonly RaidPrepStage[]; settled: boolean }) => useRaidStageOpen(list, settled), { wrapper, initialProps: { list: stages, settled: isSettled } });
  return { scrollBack, ...hook };
}

describe("useRaidStageOpen", () => {
  it("opens the next stage to do, and brings nothing to the top when it does", async () => {
    const { result, scrollBack } = await setup(STAGES, true);
    expect(result.current.open).toBe("gear");
    expect(scrollBack).not.toHaveBeenCalled();
  });

  it("opens nothing when everything is done, and nothing until the counts it works from have settled", async () => {
    expect((await setup([stage("entry", 1, 1), stage("gear", 4, 4)], true)).result.current.open).toBeNull();
    const waiting = await setup([stage("entry", 1, 1), stage("gear", 0, 0), stage("duties", 0, 2)], false);
    expect(waiting.result.current.open).toBeNull();
    await waiting.rerender({ list: STAGES, settled: true });
    expect(waiting.result.current.open).toBe("gear");
  });

  it("keeps the first choice when the counts change under it, and a tick that finishes the open stage leaves it open", async () => {
    const { result, rerender } = await setup(STAGES, true);
    await rerender({ list: [stage("entry", 1, 1), stage("gear", 4, 4), stage("duties", 0, 2)], settled: true });
    expect(result.current.open).toBe("gear");
  });

  it("opens one stage at a time, shuts the others, and brings the opened header to the top; closing does not scroll", async () => {
    const { result, scrollBack } = await setup(STAGES, true);
    await act(async () => result.current.boxRef("duties")(box("duties")));
    await act(async () => result.current.setOpen("duties", true));
    expect(result.current.open).toBe("duties");
    expect(scrollBack).toHaveBeenCalledTimes(1);
    expect(scrollBack).toHaveBeenLastCalledWith(box("duties"));
    await act(async () => result.current.setOpen("duties", false));
    expect(result.current.open).toBeNull();
    expect(scrollBack).toHaveBeenCalledTimes(1);
  });

  it("does not scroll to a stage whose box has been let go", async () => {
    const { result, scrollBack } = await setup(STAGES, true);
    await act(async () => result.current.boxRef("duties")(box("duties")));
    await act(async () => result.current.boxRef("duties")(null));
    await act(async () => result.current.setOpen("duties", true));
    expect(result.current.open).toBe("duties");
    expect(scrollBack).not.toHaveBeenCalled();
  });

  it("brings a stage to the top again when it is asked for while it is already open", async () => {
    const { result, scrollBack } = await setup(STAGES, true);
    await act(async () => result.current.boxRef("gear")(box("gear")));
    await act(async () => result.current.setOpen("gear", true));
    expect(result.current.open).toBe("gear");
    expect(scrollBack).toHaveBeenCalledTimes(1);
    await act(async () => result.current.setOpen("gear", true));
    expect(scrollBack).toHaveBeenCalledTimes(2);
    expect(scrollBack).toHaveBeenLastCalledWith(box("gear"));
  });
});
