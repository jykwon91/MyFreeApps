/**
 * GlanceBoardOperatorMenu: the ⚙ menu opens on click and closes on Escape,
 * on a press outside it, and when a menu item is chosen; a press inside it
 * leaves it open.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import GlanceBoardOperatorMenu from "@/components/lineup/GlanceBoardOperatorMenu";

function renderMenu(): void {
  render(
    <MemoryRouter>
      <div data-testid="outside" />
      <GlanceBoardOperatorMenu
        gameSlug="cs2"
        mapSlug="mirage"
        isSuperuser
        unplaceableCount={0}
        onReplaceMinimapClick={() => {}}
      />
    </MemoryRouter>,
  );
}

function openMenu(): void {
  fireEvent.click(screen.getByRole("button", { name: "Map actions" }));
}

describe("GlanceBoardOperatorMenu open/close", () => {
  it("opens on click of the ⚙ button", () => {
    renderMenu();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    openMenu();
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("closes on Escape", () => {
    renderMenu();
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("ignores other keys", () => {
    renderMenu();
    openMenu();
    fireEvent.keyDown(document, { key: "a" });
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("closes on a pointer press outside the menu", () => {
    renderMenu();
    openMenu();
    fireEvent.pointerDown(screen.getByTestId("outside"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("stays open on a pointer press inside the menu", () => {
    renderMenu();
    openMenu();
    fireEvent.pointerDown(screen.getByRole("menu"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("closes when a menu item is chosen", () => {
    renderMenu();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Replace minimap" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("stops listening once closed", () => {
    renderMenu();
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    openMenu();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
