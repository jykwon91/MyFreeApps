/** A new recipe is private unless the "Share publicly" switch is turned on before it is created. */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RecipeEditorForm from "@/features/recipes/RecipeEditorForm";

const { createRecipe, unwrap } = vi.hoisted(() => {
  const unwrap = vi.fn();
  return { unwrap, createRecipe: vi.fn(() => ({ unwrap })) };
});

vi.mock("@myrecipes/api-client/store/recipesApi", () => ({
  useCreateRecipeMutation: () => [createRecipe, { isLoading: false }],
  useCreateVersionMutation: () => [vi.fn(), { isLoading: false }],
}));

async function fillAndCreate(shareFirst: boolean) {
  const router = createMemoryRouter([{ path: "/", element: <RecipeEditorForm mode="create" /> }]);
  render(<RouterProvider router={router} />);
  await userEvent.type(screen.getByLabelText(/^Title/), "Tomato soup");
  await userEvent.type(screen.getByLabelText("Ingredient name"), "tomatoes");
  await userEvent.type(screen.getByLabelText("Step 1"), "Simmer.");
  if (shareFirst) await userEvent.click(screen.getByRole("switch", { name: "Share publicly" }));
  await userEvent.click(screen.getByRole("button", { name: "Create recipe" }));
  await waitFor(() => expect(createRecipe).toHaveBeenCalledTimes(1));
}

beforeEach(() => {
  vi.clearAllMocks();
  unwrap.mockResolvedValue({ id: "r-new" });
});

describe("RecipeEditorForm (create), the share switch", () => {
  it("starts off, saying only the user can see the recipe", () => {
    const router = createMemoryRouter([{ path: "/", element: <RecipeEditorForm mode="create" /> }]);
    render(<RouterProvider router={router} />);
    expect(screen.getByRole("switch", { name: "Share publicly" })).not.toBeChecked();
    expect(screen.getByText("Only you can see this recipe.")).toBeInTheDocument();
  });

  it("creates a private recipe when left alone", async () => {
    await fillAndCreate(false);
    expect(createRecipe).toHaveBeenCalledWith(expect.objectContaining({ visibility: "private" }));
  });

  it("creates a public recipe when switched on", async () => {
    await fillAndCreate(true);
    expect(createRecipe).toHaveBeenCalledWith(expect.objectContaining({ visibility: "public" }));
  });
});
