import GoalPlanSection from "@/games/wow-forever/components/goalPlanner/GoalPlanSection";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

describe("the Goal planner's route section when a file failed", () => {
  it("offers the retry while nothing is under way", () => {
    const retry = vi.fn();
    render(<GoalPlanSection faction={FACTION.alliance} hasGoals state={{ status: LOAD_STATUS.error, retry, retrying: false }} />);
    expect(screen.getByText(GOAL_PLANNER_TEXT.loadError)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the retry as busy, and not tappable again, while one is under way", () => {
    render(<GoalPlanSection faction={FACTION.alliance} hasGoals state={{ status: LOAD_STATUS.error, retry: vi.fn(), retrying: true }} />);
    expect(screen.getByText(GOAL_PLANNER_TEXT.loadError)).toBeTruthy();
    const busy = screen.getByRole("button", { name: /Retrying/ }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
  });
});
