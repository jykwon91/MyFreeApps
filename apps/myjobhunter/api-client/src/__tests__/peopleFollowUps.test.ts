import { describe, expect, it } from "vitest";
import { FOLLOW_UP_MESSAGES } from "../constants/followUpMessages";
import type { Person } from "../types/person/person";
import { defaultPeopleFilter } from "../utils/defaultPeopleFilter";
import { emptyPeopleFilterMessage } from "../utils/emptyPeopleFilterMessage";
import { filterPeople } from "../utils/filterPeople";
import { formatCalendarDate } from "../utils/formatCalendarDate";
import { formatPersonStatus } from "../utils/formatPersonStatus";
import { peopleFilterOptions } from "../utils/peopleFilterOptions";
import { personStatusTone } from "../utils/personStatusTone";
import { statusChangedMessage } from "../utils/statusChangedMessage";

function person(id: string, status: string, day: string | null = null, due = false): Person {
  return { id, status, next_follow_up_on: day, follow_up_due: due } as Person;
}

const ids = (people: Person[]) => people.map(({ id }) => id);

describe("People filters", () => {
  const people = [
    person("unscheduled", "requested"),
    person("later", "requested", "2026-12-30"),
    person("due", "messaged", "2026-12-14", true),
    person("overdue", "requested", "2026-12-01", true),
  ];

  it("shows who is due, or one status, earliest day first", () => {
    expect(ids(filterPeople(people, "due"))).toEqual(["overdue", "due"]);
    expect(ids(filterPeople(people, "requested"))).toEqual(["overdue", "later", "unscheduled"]);
  });

  it("opens on Due when anyone is, else the first status with someone", () => {
    expect(defaultPeopleFilter(people)).toBe("due");
    expect(defaultPeopleFilter([person("a", "closed"), person("b", "connected")])).toBe("connected");
    expect(defaultPeopleFilter([])).toBe("to_contact");
  });

  it("counts each filter", () => {
    const labels = peopleFilterOptions(people).map(({ label }) => label);
    expect(labels).toEqual([
      "Due (2)",
      "To contact (0)",
      "Requested (3)",
      "Connected (0)",
      "Messaged (1)",
      "Replied (0)",
      "Closed (0)",
    ]);
  });

  it("says why a filter is empty", () => {
    expect(emptyPeopleFilterMessage("due")).toBe(FOLLOW_UP_MESSAGES.nothingDue);
    expect(emptyPeopleFilterMessage("replied")).toBe("No one is marked replied.");
  });
});

describe("outreach copy", () => {
  it("keeps a calendar day on its own day", () => {
    expect(formatCalendarDate("2026-12-21")).toBe(
      new Date(2026, 11, 21).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }),
    );
  });

  it("names the status and the follow-up day", () => {
    expect(statusChangedMessage({ status: "requested", next_follow_up_on: "2026-12-21" })).toContain(
      `Marked requested. Follow up ${formatCalendarDate("2026-12-21")}`,
    );
    expect(statusChangedMessage({ status: "closed", next_follow_up_on: null })).toBe("Marked closed.");
  });

  it("reads a status added after this client was built", () => {
    expect(formatPersonStatus("ghosted")).toBe("Ghosted");
    expect(personStatusTone("ghosted")).toBe("neutral");
  });

  it("counts follow-ups", () => {
    expect(FOLLOW_UP_MESSAGES.dueCount(1)).toBe("1 follow-up due today");
    expect(FOLLOW_UP_MESSAGES.dueCount(3)).toBe("3 follow-ups due today");
  });
});
