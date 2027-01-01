import { formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { monthName } from "../src/lib/localDate";

// Written out by hand, not worked out by the code under test. Run under UTC, America/Chicago and Asia/Kolkata too (TEST_TZ).
const LONG_NAMES_2026 = [
  "January 2026", "February 2026", "March 2026", "April 2026", "May 2026", "June 2026",
  "July 2026", "August 2026", "September 2026", "October 2026", "November 2026", "December 2026",
];
const SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

describe("month and day labels", () => {
  it.each(LONG_NAMES_2026.map((name, index) => [String(index + 1).padStart(2, "0"), name, SHORT_NAMES[index]]))(
    "names month 2026-%s the same wherever the phone is, including the months a clock change falls in",
    (number, long, short) => {
      expect(monthName(`2026-${number}`, "long")).toBe(long);
      expect(monthName(`2026-${number}`, "short")).toBe(short);
    },
  );

  it("names the months either side of a year end", () => {
    expect(monthName("2025-12", "long")).toBe("December 2025");
    expect(monthName("2026-01", "long")).toBe("January 2026");
  });

  it.each([
    ["2026-01-31", "Jan 31, 2026"],
    ["2026-02-28", "Feb 28, 2026"],
    ["2028-02-29", "Feb 29, 2028"],
    ["2026-03-01", "Mar 1, 2026"],
    ["2026-03-08", "Mar 8, 2026"],
    ["2026-03-29", "Mar 29, 2026"],
    ["2026-03-31", "Mar 31, 2026"],
    ["2026-04-30", "Apr 30, 2026"],
    ["2026-10-25", "Oct 25, 2026"],
    ["2026-10-31", "Oct 31, 2026"],
    ["2026-11-01", "Nov 1, 2026"],
    ["2026-12-31", "Dec 31, 2026"],
    ["2027-01-01", "Jan 1, 2027"],
  ])("writes the day %s as %s, never a day either side", (day, written) => {
    expect(formatAccountDate(day, "en-US")).toBe(written);
  });
});
