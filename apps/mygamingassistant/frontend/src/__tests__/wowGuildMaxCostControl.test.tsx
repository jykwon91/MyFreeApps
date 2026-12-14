/** The Help each other "Max cost" control: gold input, clear, and what it says while prices load, fail or hide options. */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import GuildMaxCostControl from "@/games/wow-forever/components/guild/GuildMaxCostControl";
import { GUILD_HELP_TEXT, MAX_COST_GOLD } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import type { HelpPriceState } from "@mygamingassistant/api-client/wow/types/guild/helpPriceState";

function setup(value: number | null, priceState: HelpPriceState = "ready", hiddenUnknownPrice = 0) {
  const onChange = vi.fn();
  const onRetryPrices = vi.fn().mockResolvedValue(undefined);
  render(
    <GuildMaxCostControl value={value} onChange={onChange} priceState={priceState} hiddenUnknownPrice={hiddenUnknownPrice} onRetryPrices={onRetryPrices} />,
  );
  return Object.assign(onChange, { onRetryPrices });
}

describe("GuildMaxCostControl", () => {
  it("is a gold number input with a hint and no clear button until a limit is set", () => {
    setup(null);
    const input = screen.getByTestId("help-max-cost-input");
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("min", "0");
    expect(input).toHaveAttribute("inputmode", "numeric");
    expect(input).toHaveValue(null);
    expect(screen.getByLabelText(GUILD_HELP_TEXT.maxCostLabel)).toBe(input);
    expect(screen.getByText(GUILD_HELP_TEXT.maxCostHint)).toBeInTheDocument();
    // The live region stays empty until there is something to announce, so typing doesn't re-announce the hint.
    expect(screen.getByTestId("help-max-cost-note")).toBeEmptyDOMElement();
    expect(screen.queryByTestId("help-max-cost-clear")).toBeNull();
  });

  it("reports whole gold, 0 as a real limit, and empty as no limit", () => {
    const onChange = setup(null);
    const input = screen.getByTestId("help-max-cost-input");
    fireEvent.change(input, { target: { value: "120" } });
    expect(onChange).toHaveBeenLastCalledWith(120);
    fireEvent.change(input, { target: { value: "0" } });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.change(input, { target: { value: "2.9" } });
    expect(onChange).toHaveBeenLastCalledWith(2);
    fireEvent.change(input, { target: { value: "12345678" } });
    expect(onChange).toHaveBeenLastCalledWith(MAX_COST_GOLD);
    expect(input).toHaveAttribute("max", String(MAX_COST_GOLD));
    fireEvent.change(input, { target: { value: "-4" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("Clear removes the limit", () => {
    const onChange = setup(50);
    expect(screen.getByTestId("help-max-cost-input")).toHaveValue(50);
    expect(screen.getByRole("button", { name: GUILD_HELP_TEXT.maxCostClearLabel })).toBe(screen.getByTestId("help-max-cost-clear"));
    fireEvent.click(screen.getByTestId("help-max-cost-clear"));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("says prices are loading, or unavailable, instead of looking applied", () => {
    setup(50, "loading");
    expect(screen.getByTestId("help-max-cost-note")).toHaveTextContent(GUILD_HELP_TEXT.maxCostPricesLoading);
  });

  it("says prices are unavailable when they failed to load", () => {
    setup(50, "unavailable");
    expect(screen.getByTestId("help-max-cost-note")).toHaveTextContent(GUILD_HELP_TEXT.maxCostPricesUnavailable);
  });

  it("offers a Retry for prices that failed, busy until the read settles", async () => {
    const onChange = setup(50, "unavailable");
    const retry = screen.getByTestId("help-max-cost-retry");
    fireEvent.click(retry);
    expect(onChange.onRetryPrices).toHaveBeenCalledTimes(1);
    expect(retry).toBeDisabled();
    await screen.findByText(GUILD_HELP_TEXT.maxCostRetry);
  });

  it("tells how many options were hidden for an unknown price", () => {
    setup(50, "ready", 2);
    expect(screen.getByTestId("help-max-cost-note")).toHaveTextContent("2 options were hidden");
  });
});
