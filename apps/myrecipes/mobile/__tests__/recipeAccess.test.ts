import { recipeAccess } from "../src/utils/recipeAccess";

describe("recipeAccess", () => {
  it("is loading until the recipe has loaded", () => {
    expect(recipeAccess(undefined)).toBe("loading");
  });

  it("is own only when the recipe says it is the user's own", () => {
    expect(recipeAccess({ is_owner: true })).toBe("own");
  });

  it("is not found for someone else's recipe", () => {
    expect(recipeAccess({ is_owner: false })).toBe("not_found");
  });

  it("is not found when the recipe doesn't say", () => {
    expect(recipeAccess({} as { is_owner: boolean })).toBe("not_found");
  });
});
