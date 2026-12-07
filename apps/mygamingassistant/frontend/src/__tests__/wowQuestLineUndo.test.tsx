/** Unticking a quest step that unticks the later ones says so, and Undo puts back exactly those. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { subscribe } from "@platform/ui/lib/toast-store";
import type { ToastEvent } from "@platform/ui/types/toast-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import QuestLineCard from "@/games/wow-forever/components/dungeons/beforeYouGo/QuestLineCard";
import { QUESTS_DONE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/dungeons/questProgressConfig";
import { useQuestsDone } from "@mygamingassistant/api-client/wow/hooks/useQuestsDone";
import type { QuestLine } from "@mygamingassistant/api-client/wow/types/dungeons/questLine";
import type { QuestPickup } from "@mygamingassistant/api-client/wow/types/dungeons/questPickup";

const step = (id: number, dungeonQuest = false): QuestPickup => ({ id, title: `Quest ${id}`, level: 18, minLevel: 14, giver: null, dungeonQuest });
const LINE: QuestLine = { id: 4, titles: ["Quest 4"], classes: [], skill: null, steps: [step(1), step(2), step(3), step(4, true)] };
const NO_QUESTS: ReadonlySet<number> = new Set();

function Harness({ battleNet = NO_QUESTS }: { battleNet?: ReadonlySet<number> }) {
  const { done, setDone } = useQuestsDone();
  return (
    <MemoryRouter>
      <QuestLineCard line={LINE} zones={[]} done={done} battleNet={battleNet} setDone={setDone} />
    </MemoryRouter>
  );
}

const toasts: ToastEvent[] = [];
let stop = () => undefined as void;
const saved = (): Set<number> => new Set(JSON.parse(window.localStorage.getItem(QUESTS_DONE_STORAGE_KEY) ?? "[]"));
const box = (id: number) => screen.getByRole("checkbox", { name: new RegExp(`Quest ${id}: done`) });

beforeEach(() => {
  window.localStorage.clear();
  toasts.length = 0;
  stop = subscribe((toast) => toasts.push(toast));
});
afterEach(() => stop());

describe("quest line ticks", () => {
  it("says how many steps an untick cleared and puts them back on Undo", async () => {
    window.localStorage.setItem(QUESTS_DONE_STORAGE_KEY, JSON.stringify([1, 2, 3, 900]));
    render(<Harness />);
    fireEvent.click(box(2));
    expect(saved()).toEqual(new Set([1, 900]));
    expect(toasts.map((t) => t.message)).toEqual(["Unticked 2 quests"]);
    await act(async () => toasts[0].action?.onClick());
    expect(saved()).toEqual(new Set([1, 2, 3, 900]));
  });

  it("stays quiet when an untick clears only that step", () => {
    window.localStorage.setItem(QUESTS_DONE_STORAGE_KEY, JSON.stringify([1, 2, 3]));
    render(<Harness />);
    fireEvent.click(box(3));
    expect(saved()).toEqual(new Set([1, 2]));
    expect(toasts).toEqual([]);
  });

  it("counts only the ticks that visibly go: steps Battle.net did stay ticked", () => {
    window.localStorage.setItem(QUESTS_DONE_STORAGE_KEY, JSON.stringify([1, 2, 3, 4]));
    render(<Harness battleNet={new Set([3, 4])} />);
    fireEvent.click(box(2));
    expect(toasts).toEqual([]);
  });

  it("ticks the steps before the one you tick", () => {
    render(<Harness />);
    fireEvent.click(box(3));
    expect(saved()).toEqual(new Set([1, 2, 3]));
    expect(toasts).toEqual([]);
  });

  it("leaves a step Battle.net has done alone", () => {
    render(<Harness battleNet={new Set([2])} />);
    fireEvent.click(box(2));
    expect(saved()).toEqual(new Set());
  });
});
