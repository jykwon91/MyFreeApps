import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const APP_ROOT = join(__dirname, "../..");
const SCANNED = ["mobile/src", "api-client/src/utils", "api-client/src/hooks"];

// The server's money fields that phone forms open as text.
const MONEY_FIELDS = "amount|amount_override|purchase_price|land_value|hourly_rate|monthly_rate|weekly_rate|nightly_rate|price|value_numeric|balance";
const EMPTY_FALLBACK = `(?:\\s*\\?\\?\\s*(?:""|''))?`;
// A file that builds a form's starting values, where `amount: transaction.amount` is a prefill and not a request body.
const FORM_VALUES_FILE = /(?:Values|Form)\.tsx?$/;

interface Bypass {
  name: string;
  pattern: RegExp;
  onlyFiles?: RegExp;
}

/**
 * A money field must open in the keypad's own decimal mark: a "." prefill on a comma keypad turns the next
 * typed digit into thousands ("250.50" then "5" reads as 250505). Prefills go through decimalTextForKeypad,
 * centsToMoneyText or centsToFixedMoneyText. These are the ways a prefill is known to skip them. It is a
 * source scan, so a money field this list does not name can still slip through: the device and keypad tests
 * of each form are what prove one.
 */
const BYPASSES: Bypass[] = [
  { name: "String(cents / 100)", pattern: /String\([^;\n]*\/\s*100\b/ },
  { name: "(cents / 100).toFixed(n)", pattern: /\/\s*100\s*\)\s*\.toFixed\(/ },
  { name: "${cents / 100}", pattern: /`\$\{[^}`]*\/\s*100\s*\}`/ },
  { name: "cents * 0.01", pattern: /\*\s*0\.01\b/ },
  { name: "a server decimal as useState input text", pattern: new RegExp(`useState(?:<[^>]*>)?\\(\\s*(?:\\(\\)\\s*=>\\s*)?[\\w?.]*\\.(?:${MONEY_FIELDS})${EMPTY_FALLBACK}\\s*\\)`) },
  { name: "a server decimal as a form's starting value", pattern: new RegExp(`^\\s*\\w+:\\s*[\\w?.]+\\.(?:${MONEY_FIELDS})${EMPTY_FALLBACK},?\\s*$`, "m"), onlyFiles: FORM_VALUES_FILE },
  { name: "a number prop as input text", pattern: /useState\(String\(value\)\)/ },
  { name: "a pulled placeholder value as input text", pattern: /edits\[field\.placeholder\.key\] \?\? field\.value \?\? ""/ },
];

// Each kept on purpose. The first three are not bugs today; the last two are open issues (known limitations).
const REVIEWED: Record<string, string> = {
  "api-client/src/utils/centsToFixedMoneyText.ts": "the formatter itself: it applies the keypad's mark right after",
  "api-client/src/utils/centsToBalanceText.ts": "website text only, no phone screen opens it; a phone screen must take a keypad mark first",
  "api-client/src/utils/holdingForm.ts": "website text only, no phone screen opens it; a phone screen must take a keypad mark first",
  "mobile/src/features/analytics/RentalRoiTargetInput.tsx": "open issue (known limitation): the target return is a percentage opened with a '.'; on a comma keypad a typed '7,5' is read as not a number and silently replaced by the default instead of being kept or refused",
  "api-client/src/utils/leaseFormValues.ts": "open issue (known limitation): a number placeholder pulled from the server ('300.00') opens as sent, so a digit typed after it on a comma keypad can be misread; the new-lease form reaches it, text placeholders are unaffected",
};

function bypassesIn(file: string, text: string): string[] {
  return BYPASSES.filter(({ pattern, onlyFiles }) => (!onlyFiles || onlyFiles.test(file)) && pattern.test(text)).map(({ name }) => name);
}

function sourceFiles(): string[] {
  return SCANNED.flatMap((dir) =>
    (readdirSync(join(APP_ROOT, dir), { recursive: true }) as string[])
      .map((file) => file.split("\\").join("/"))
      .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\./.test(file))
      .map((file) => `${dir}/${file}`),
  );
}

function filesBypassing(): string[] {
  return sourceFiles().filter((file) => bypassesIn(file, readFileSync(join(APP_ROOT, file), "utf8")).length > 0);
}

describe("money prefills", () => {
  it("open in the keypad's own decimal mark, but for the reviewed few", () => {
    expect(filesBypassing().filter((file) => !(file in REVIEWED))).toEqual([]);
  });

  it("has no reviewed place left that no longer bypasses it", () => {
    const files = new Set(filesBypassing());
    expect(Object.keys(REVIEWED).filter((file) => !files.has(file))).toEqual([]);
  });

  // The prefills this scan exists for, as they were on main before they were fixed.
  it.each([
    ["mobile/src/features/transactions/transactionEditValues.ts", "    amount: transaction.amount,\n    type: transaction.transaction_type,"],
    ["api-client/src/utils/rentReminderForm.ts", '    amountOverride: plan?.amount_override ?? "",'],
    ["api-client/src/utils/propertySplit.ts", "export function centsToAmount(cents: number): string {\n  return (cents / 100).toFixed(2);\n}"],
    ["mobile/src/features/rent/RentScheduleSheet.tsx", '  const [amount, setAmount] = useState(existing?.amount ?? "");'],
    ["mobile/src/features/x/Sheet.tsx", "  const [price, setPrice] = useState<string>(() => item?.price ?? '');"],
    ["mobile/src/features/x/Text.ts", "const text = String(Number(cents) / 100);"],
    ["mobile/src/features/x/Text.ts", "const text = `${cents / 100}`;"],
    ["mobile/src/features/x/Text.ts", "const text = cents * 0.01;"],
  ])("catches %s", (file, text) => {
    expect(bypassesIn(file, text)).not.toEqual([]);
  });

  it("lets a request body through, and a prefill that goes through the formatter", () => {
    expect(bypassesIn("mobile/src/features/rent/useSendRentReminder.ts", "        amount: preview.amount,")).toEqual([]);
    expect(bypassesIn("mobile/src/features/transactions/transactionEditValues.ts", "    amount: decimalTextForKeypad(transaction.amount, decimalSeparator),")).toEqual([]);
  });
});
