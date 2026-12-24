import { GOAL_PLANNER_MESSAGES } from "../src/constants/wowGoalPlanner";

describe("what a link's unreadable parts are called", () => {
  it.each([
    [1, 0, "This link had 1 profession goal the planner couldn't read, so it was left out."],
    [0, 1, "This link had 1 recipe the planner couldn't read, so it was left out."],
    [2, 0, "This link had 2 profession goals the planner couldn't read, so they were left out."],
    [1, 1, "This link had 1 profession goal and 1 recipe the planner couldn't read, so they were left out."],
    [3, 2, "This link had 3 profession goals and 2 recipes the planner couldn't read, so they were left out."],
  ])("%i profession goals and %i recipes", (professions, recipes, text) => {
    expect(GOAL_PLANNER_MESSAGES.linkIgnored(professions, recipes)).toBe(text);
  });

  it.each([
    [1, "1 recipe you picked isn't in the recipe list, so it was left out."],
    [4, "4 recipes you picked aren't in the recipe list, so they were left out."],
  ])("%i recipes the recipe list lacks", (count, text) => {
    expect(GOAL_PLANNER_MESSAGES.recipesNotListed(count)).toBe(text);
  });

  it("counts a search's matches and a shopping list's materials", () => {
    expect(GOAL_PLANNER_MESSAGES.recipeMatches(1)).toBe("1 recipe matches");
    expect(GOAL_PLANNER_MESSAGES.recipeMatches(8)).toBe("8 recipes match");
    expect(GOAL_PLANNER_MESSAGES.shoppingCount(1)).toBe("1 material");
    expect(GOAL_PLANNER_MESSAGES.shoppingCount(13)).toBe("13 materials");
  });
});
