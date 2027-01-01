import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CALENDAR_SOURCE_PALETTES } from "@mybookkeeper/api-client/constants/calendarSourceColors";
import { CALENDAR_SOURCES } from "@mybookkeeper/api-client/types/calendar/calendar-source";
import type { CalendarEvent } from "@mybookkeeper/api-client/types/calendar/calendar-event";
import CalendarEventBar from "@/app/features/calendar/CalendarEventBar";
import CalendarMonthEventPill from "@/app/features/calendar/CalendarMonthEventPill";
import CalendarSourceChip from "@/app/features/calendar/CalendarSourceChip";

function anEvent(source: string): CalendarEvent {
  return {
    id: `event-${source}`, listing_id: "listing-1", listing_name: "Master Bedroom", property_id: "prop-1", property_name: "Med Center House",
    starts_on: "2026-09-07", ends_on: "2026-09-08", source, source_event_id: "uid-1", summary: source === "lease" ? "Jordan Lee" : null,
    host_notes: null, attachment_count: 0, updated_at: "2026-09-01T12:00:00Z",
  };
}

function normalisedColor(color: string): string {
  const probe = document.createElement("span");
  probe.style.color = color;
  return probe.style.color;
}

afterEach(() => document.documentElement.classList.remove("dark"));

describe("CalendarSourceChip", () => {
  it("carries both the initial and the full text, each on the source's fill", () => {
    render(<CalendarSourceChip source="airbnb" text="Airbnb" />);
    const initial = screen.getByTestId("calendar-source-initial");
    const text = screen.getByTestId("calendar-source-text");
    expect(initial).toHaveTextContent("A");
    expect(text).toHaveTextContent("Airbnb");
    for (const part of [initial, text]) expect(part.style.backgroundColor).toBe(normalisedColor(CALENDAR_SOURCE_PALETTES.light.sources.airbnb!));
  });

  it("shows the initial only where the container is under 40px, and the text only from 40px", () => {
    render(<CalendarSourceChip source="vrbo" text="VRBO" />);
    expect(screen.getByTestId("calendar-source-initial").className).toContain("@min-[40px]:hidden");
    const text = screen.getByTestId("calendar-source-text").className;
    expect(text).toContain("hidden");
    expect(text).toContain("@min-[40px]:block");
  });

  it("keeps the initial out of the accessibility tree, since the button names the source in full", () => {
    render(<CalendarSourceChip source="airbnb" text="Airbnb" />);
    expect(screen.getByTestId("calendar-source-initial")).toHaveAttribute("aria-hidden", "true");
  });

  it("is a size container on a timeline bar and a month pill, so the chip can measure it", () => {
    render(
      <>
        <CalendarEventBar event={anEvent("airbnb")} startCol={0} span={1} onClick={() => undefined} />
        <CalendarMonthEventPill segment={{ event: anEvent("airbnb"), startCol: 0, span: 1, continuesBefore: false, continuesAfter: false, lane: 0 }} onClick={() => undefined} />
      </>,
    );
    expect(screen.getByTestId("calendar-event-bar").className).toContain("@container");
    expect(screen.getByTestId("calendar-month-event-pill").className).toContain("@container");
  });

  it("stands for a tenancy with T though its text is the tenant's name", () => {
    render(<CalendarEventBar event={anEvent("lease")} startCol={0} span={1} onClick={() => undefined} />);
    expect(screen.getByTestId("calendar-source-initial")).toHaveTextContent("T");
    expect(screen.getByTestId("calendar-source-text")).toHaveTextContent("Jordan Lee");
    expect(screen.getByTestId("calendar-event-bar")).toHaveAttribute("aria-label", expect.stringContaining("Jordan Lee tenancy"));
  });

  it("gives every known source a different initial in a bar", () => {
    render(<>{CALENDAR_SOURCES.map((source) => <CalendarEventBar key={source} event={anEvent(source)} startCol={0} span={1} onClick={() => undefined} />)}</>);
    const initials = screen.getAllByTestId("calendar-source-initial").map((node) => node.textContent);
    expect(new Set(initials).size).toBe(CALENDAR_SOURCES.length);
  });
});
