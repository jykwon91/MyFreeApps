import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CALENDAR_SOURCE_PALETTES } from "@mybookkeeper/api-client/constants/calendarSourceColors";
import { CALENDAR_SOURCES } from "@mybookkeeper/api-client/types/calendar/calendar-source";
import type { CalendarEvent } from "@mybookkeeper/api-client/types/calendar/calendar-event";
import CalendarAgendaEvent from "@/app/features/calendar/CalendarAgendaEvent";
import CalendarMonthDayDialog from "@/app/features/calendar/CalendarMonthDayDialog";
import CalendarSourceSwatch from "@/app/features/calendar/CalendarSourceSwatch";

const FEATURE_DIR = resolve(__dirname, "../app/features/calendar");

function anEvent(source: string): CalendarEvent {
  return {
    id: `event-${source}`,
    listing_id: "listing-1",
    listing_name: "Master Bedroom",
    property_id: "prop-1",
    property_name: "Med Center House",
    starts_on: "2026-09-07",
    ends_on: "2026-09-10",
    source,
    source_event_id: "uid-1",
    summary: null,
    host_notes: null,
    attachment_count: 0,
    updated_at: "2026-09-01T12:00:00Z",
  };
}

function hatched(element: HTMLElement): boolean {
  return element.style.backgroundImage.includes("repeating-linear-gradient");
}

/** A colour as the browser serialises it (jsdom turns a hex into rgb(...)). */
function normalisedColor(color: string): string {
  const probe = document.createElement("span");
  probe.style.color = color;
  return probe.style.color;
}

function calendarSources(): Array<{ file: string; text: string }> {
  return readdirSync(FEATURE_DIR)
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => ({ file, text: readFileSync(resolve(FEATURE_DIR, file), "utf8") }));
}

afterEach(() => document.documentElement.classList.remove("dark"));

describe("CalendarSourceSwatch", () => {
  for (const mode of ["light", "dark"] as const) {
    it(`draws each source in the ${mode} palette and hatches manual alone`, () => {
      if (mode === "dark") document.documentElement.classList.add("dark");
      render(<>{CALENDAR_SOURCES.map((source) => <CalendarSourceSwatch key={source} source={source} />)}</>);
      const swatches = screen.getAllByTestId("calendar-source-swatch");
      expect(swatches.map((swatch) => swatch.getAttribute("data-source"))).toEqual([...CALENDAR_SOURCES]);
      swatches.forEach((swatch) => {
        const source = swatch.getAttribute("data-source")!;
        expect(swatch.style.backgroundColor).not.toBe("");
        expect(hatched(swatch)).toBe(source === "manual");
        if (mode === "dark" && source === "manual") expect(swatch.style.backgroundImage).toContain(normalisedColor(CALENDAR_SOURCE_PALETTES.dark.label));
      });
    });
  }

  it("is round for a dot and square for a key", () => {
    render(<><CalendarSourceSwatch source="airbnb" shape="round" /><CalendarSourceSwatch source="airbnb" /></>);
    const [dot, key] = screen.getAllByTestId("calendar-source-swatch");
    expect(dot!.className).toContain("rounded-full");
    expect(key!.className).toContain("rounded-sm");
  });

  it("is the dot on the agenda row and in the day dialog, hatched for manual", () => {
    render(<CalendarAgendaEvent event={anEvent("manual")} onSelect={() => undefined} />);
    expect(hatched(screen.getByTestId("calendar-source-swatch"))).toBe(true);
  });

  it("is the dot in the day dialog, hatched for manual and not for a channel", () => {
    render(<CalendarMonthDayDialog dayIso="2026-09-08" events={[anEvent("manual"), anEvent("airbnb")]} onClose={() => undefined} onEventClick={() => undefined} />);
    expect(screen.getAllByTestId("calendar-source-swatch").map(hatched)).toEqual([true, false]);
  });

  it("is the only way a calendar component paints a source, so no swatch can go without the hatch", () => {
    const painters = calendarSources()
      .filter(({ text }) => /getSourceColor|colorOf\(|CALENDAR_SOURCE_PALETTES|hatchBackgroundImage/.test(text))
      .map(({ file }) => file)
      .sort();
    expect(painters).toEqual(["CalendarEventBar.tsx", "CalendarMonthEventPill.tsx", "CalendarSourceChip.tsx", "CalendarSourceSwatch.tsx", "ReviewQueueChannelBadge.tsx", "calendar-hatch.ts"]);
  });

  it("has no hard-coded hue in any calendar component, which would drift from the palette", () => {
    const literal = /#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border|ring|fill|stroke)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
    const offenders = calendarSources().filter(({ text }) => literal.test(text)).map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("recolours a swatch when the theme class on <html> flips, without a remount", async () => {
    render(<CalendarSourceSwatch source="airbnb" />);
    const swatch = screen.getByTestId("calendar-source-swatch");
    const light = swatch.style.backgroundColor;
    expect(light).toBe(normalisedColor(CALENDAR_SOURCE_PALETTES.light.sources.airbnb!));
    act(() => document.documentElement.classList.add("dark"));
    await waitFor(() => expect(swatch.style.backgroundColor).toBe(normalisedColor(CALENDAR_SOURCE_PALETTES.dark.sources.airbnb!)));
    act(() => document.documentElement.classList.remove("dark"));
    await waitFor(() => expect(swatch.style.backgroundColor).toBe(light));
  });
});
