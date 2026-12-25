import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";

const APP_ROOT = join(__dirname, "../..");
const SCANNED = ["mobile/src", "api-client/src/utils"];

/**
 * A money field must open in the keypad's own decimal mark: a "." prefill on a comma keypad turns the next
 * typed digit into thousands ("250.50" then "5" reads as 250505). Prefills go through decimalTextForKeypad,
 * centsToMoneyText or centsToFixedMoneyText. These are the ways a prefill skips them.
 */
const BYPASSES: { name: string; pattern: RegExp }[] = [
  { name: "String(cents / 100)", pattern: /String\([^()]*\/ ?100\)/ },
  { name: "(cents / 100).toFixed(n)", pattern: /\([^()]*\/ ?100\)\.toFixed\(/ },
  { name: "a server decimal as input text", pattern: /useState\([\w?.]*\.(?:amount|amount_override|purchase_price|land_value|hourly_rate|monthly_rate|weekly_rate|nightly_rate)(?:\s*\?\?\s*"")?\)/ },
  { name: "a number prop as input text", pattern: /useState\(String\(value\)\)/ },
  { name: "a pulled placeholder value as input text", pattern: /edits\[field\.placeholder\.key\] \?\? field\.value \?\? ""/ },
];

// Each kept on purpose, with the reason it is safe today and what a phone screen must do first.
const REVIEWED: Record<string, string> = {
  "api-client/src/utils/centsToFixedMoneyText.ts": "the formatter itself: it applies the keypad's mark right after",
  "api-client/src/utils/centsToBalanceText.ts": "website text only, no phone screen opens it; a phone screen must take a keypad mark first",
  "api-client/src/utils/holdingForm.ts": "website text only, no phone screen opens it; a phone screen must take a keypad mark first",
  "mobile/src/features/analytics/RentalRoiTargetInput.tsx": "a percentage, not money: Number('7,5') is NaN, which silently gives the default, so it opens with a '.' on purpose",
  "api-client/src/utils/leaseFormValues.ts": "open issue: a number placeholder pulled from the server ('300.00') opens as sent, so a digit typed after it on a comma keypad can be misread; text placeholders are unaffected and the values go back to the lease verbatim",
};

function sourceFiles(): string[] {
  return SCANNED.flatMap((dir) =>
    (readdirSync(join(APP_ROOT, dir), { recursive: true }) as string[])
      .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\./.test(file))
      .map((file) => join(dir, file)),
  );
}

function filesBypassing(): string[] {
  return sourceFiles().filter((file) => {
    const text = readFileSync(join(APP_ROOT, relative(".", file)), "utf8");
    return BYPASSES.some(({ pattern }) => pattern.test(text));
  });
}

describe("money prefills", () => {
  it("open in the keypad's own decimal mark, but for the reviewed few", () => {
    expect(filesBypassing().filter((file) => !(file in REVIEWED))).toEqual([]);
  });

  it("has no reviewed place left that no longer bypasses it", () => {
    const files = new Set(filesBypassing());
    expect(Object.keys(REVIEWED).filter((file) => !files.has(file))).toEqual([]);
  });
});
