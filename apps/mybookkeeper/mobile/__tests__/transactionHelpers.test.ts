import { CHANNEL_OPTIONS } from "../src/constants/transactionCreateOptions";
import { isBulkApprovable } from "../src/features/transactions/bulkApprovable";
import { savedVendorChoices, savedVendorLabel } from "../src/features/transactions/savedVendor";
import { blankCreateValues, choiceLabel, createAmountError, createPayload } from "../src/features/transactions/transactionCreateValues";
import { nextToReview } from "../src/features/transactions/nextToReview";
import { displayAmount, isMoneyIn, keepsSplit, rowAccessibilityLabel, rowPropertyName, shortDate, spokenAmount, spokenMoney, transactionPropertyLabel } from "../src/features/transactions/transactionDisplay";
import { amountError, categoryChoices, changedFields, selectableProperties, taxYearError, toEditValues } from "../src/features/transactions/transactionEditValues";
import { activeFilterCount, filtersFromParams, filtersToParams, periodRange, reviewLink, reviewQueueParams, toListParams, transactionsLink } from "../src/features/transactions/transactionFilters";
import { approveFailureMessage, bulkDeleteConfirmBody, createFailureMessage, bulkDeleteConfirmTitle, bulkDeleteFailureMessage, deleteFailureMessage, othersUpdatedSentence, saveFailureMessage } from "../src/features/transactions/transactionMessages";
import { NO_FILTERS, UNASSIGNED_PROPERTY } from "../src/constants/transactionFilters";
import { aProperty, aSavedVendor, aTransaction } from "../test-support/transactionsServer";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { toSelectionRef } from "@mybookkeeper/api-client/utils/transactionSelectionRef";
import type { TransactionPropertySplit } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplit";

const HALVES: TransactionPropertySplit[] = [{ property_id: "p1", amount: "50.00" }, { property_id: "p2", amount: "50.00" }];

describe("amounts", () => {
  it("signs money in and money out", () => {
    expect(displayAmount(aTransaction({ transaction_type: "income", amount: "1200.00" }))).toBe("+$1,200.00");
    expect(displayAmount(aTransaction({ amount: "84.20" }))).toBe("\u2212$84.20");
  });

  it("treats a negative expense as a refund", () => {
    const refund = aTransaction({ amount: "-20.00" });
    expect(displayAmount(refund)).toBe("+$20.00");
    expect(isMoneyIn(refund)).toBe(true);
  });

  it("shows a transfer unsigned, as neither money in nor out", () => {
    const transfer = aTransaction({ transaction_type: "transfer", category: "transfer", amount: "500.00" });
    expect(displayAmount(transfer)).toBe("$500.00");
    expect(isMoneyIn(transfer)).toBe(false);
    expect(rowAccessibilityLabel(transfer, null).startsWith("Transfer, ")).toBe(true);
  });

  it("says money in words", () => {
    expect(spokenMoney(84.2)).toBe("84 dollars and 20 cents");
    expect(spokenMoney(1)).toBe("1 dollar");
    expect(spokenMoney(1200)).toBe("1,200 dollars");
  });

  it("says negative income as minus", () => {
    expect(spokenAmount(aTransaction({ transaction_type: "income", amount: "-20.00" }))).toBe("minus 20 dollars");
    expect(spokenAmount(aTransaction({ amount: "-20.00" }))).toBe("20 dollars");
  });

  it("reads a row out in a useful order", () => {
    const row = aTransaction({ status: "needs_review" });
    expect(rowAccessibilityLabel(row, "Oak Street")).toBe(
      "Maintenance expense, Home Depot, 84 dollars and 20 cents, March 14, 2026, Oak Street, needs review",
    );
  });
});

describe("dates", () => {
  it("doesn't slip back a day in a US time zone", () => {
    expect(shortDate("2026-03-01", new Date(2026, 5, 1))).toBe("Mar 1");
  });

  it("adds the year when it isn't this year", () => {
    expect(shortDate("2025-12-31", new Date(2026, 5, 1))).toBe("Dec 31, 2025");
  });
});

describe("filters", () => {
  const today = new Date(2026, 0, 15);

  it("works out last month across a new year", () => {
    expect(periodRange("lastMonth", today)).toEqual({ start_date: "2025-12-01", end_date: "2025-12-31" });
  });

  it("works out the end of a short month", () => {
    expect(periodRange("thisMonth", new Date(2026, 1, 10))).toEqual({ start_date: "2026-02-01", end_date: "2026-02-28" });
  });

  it("ignores the period when showing what's waiting for review", () => {
    expect(toListParams({ ...NO_FILTERS, view: "review", period: "lastYear" }, today)).toEqual({ to_review: true });
  });

  it("sends no-property as its own flag", () => {
    expect(toListParams({ ...NO_FILTERS, propertyId: UNASSIGNED_PROPERTY }, today)).toEqual({ unassigned: true });
    expect(toListParams({ ...NO_FILTERS, propertyId: "p1", vendor: " depot " }, today)).toEqual({ property_id: "p1", vendor: "depot" });
  });

  it("ignores made-up values in a link", () => {
    expect(filtersFromParams({ view: "nope", period: "nope", type: "nope" })).toEqual(NO_FILTERS);
  });

  it("doesn't count a period the review view ignores", () => {
    expect(activeFilterCount({ ...NO_FILTERS, view: "review", period: "lastYear" })).toBe(0);
  });

  it("builds the same list for review whether it starts in the app or a link", () => {
    expect(reviewQueueParams({ property: UNASSIGNED_PROPERTY, vendor: "acme" }, today)).toEqual(
      toListParams({ ...NO_FILTERS, view: "review", propertyId: UNASSIGNED_PROPERTY, vendor: "acme" }, today),
    );
  });

  it("carries only what's set into a review link", () => {
    expect(reviewLink("t1", { ...NO_FILTERS, view: "review", vendor: " " })).toBe("/transactions/t1?review=1");
  });

  it("lists a month from a link instead of the period", () => {
    expect(toListParams({ ...NO_FILTERS, period: "lastYear", month: "2026-02", status: "approved" }, today)).toEqual({
      start_date: "2026-02-01",
      end_date: "2026-02-28",
      status: "approved",
    });
    expect(activeFilterCount({ ...NO_FILTERS, month: "2026-02" })).toBe(1);
    expect(activeFilterCount({ ...NO_FILTERS, period: "thisYear", month: "2026-02" })).toBe(1);
  });

  it("takes a month from a link only when it's a real one", () => {
    expect(filtersFromParams({ month: "2026-03" }).month).toBe("2026-03");
    expect(filtersFromParams({ month: "2026-13" }).month).toBeNull();
    expect(filtersFromParams({ month: "March" }).month).toBeNull();
  });

  it("round-trips a month through a link", () => {
    expect(transactionsLink({ ...NO_FILTERS, month: "2026-03" })).toContain("&month=2026-03&");
    expect(filtersFromParams(filtersToParams({ ...NO_FILTERS, month: "2026-03" }))).toEqual({ ...NO_FILTERS, month: "2026-03" });
  });

  it("counts filters but not the view", () => {
    expect(activeFilterCount({ ...NO_FILTERS, view: "review", type: "income", category: "maintenance" })).toBe(2);
  });
});

describe("nextToReview", () => {
  const rows = ["a", "b", "c"].map((id) => aTransaction({ id }));

  it("goes to the next one in the order they were working through", () => {
    expect(nextToReview(rows, [rows[0]!, rows[2]!], "b")).toBe("c");
  });

  it("skips one somebody else already dealt with", () => {
    expect(nextToReview(rows, [rows[2]!], "a")).toBe("c");
  });

  it("wraps to what's left when the last one is approved", () => {
    expect(nextToReview(rows, [rows[0]!], "c")).toBe("a");
  });

  it("is done when nothing is left", () => {
    expect(nextToReview(rows, [], "c")).toBeNull();
  });

  it("never returns the one just approved, even if the refresh still has it", () => {
    expect(nextToReview(rows, [rows[1]!], "b")).toBeNull();
  });
});

describe("the edit form", () => {
  const original = aTransaction();
  const values = toEditValues(original, ".");

  it("sends nothing when nothing changed, even if the amount was retyped", () => {
    expect(changedFields({ ...values, amount: "84.2" }, original, ".")).toEqual({});
  });

  it("opens with the accounts the row has, and sends an account only when it changed", () => {
    const filed = aTransaction({ account_id: "a1" });
    const filedValues = toEditValues(filed, ".");
    expect(filedValues).toMatchObject({ accountId: "a1", transferToAccountId: null });
    expect(changedFields(filedValues, filed, ".")).toEqual({});
    expect(changedFields({ ...filedValues, accountId: "a2" }, filed, ".")).toEqual({ account_id: "a2" });
    expect(changedFields({ ...filedValues, accountId: null }, filed, ".")).toEqual({ account_id: null });
  });

  it("sends a destination picked for something that isn't a transfer as nothing", () => {
    expect(changedFields({ ...values, transferToAccountId: "a2" }, original, ".")).toEqual({});
    const transfer = aTransaction({ transaction_type: "transfer", category: "transfer", account_id: "a1", transfer_to_account_id: "a2" });
    const transferValues = toEditValues(transfer, ".");
    expect(changedFields({ ...transferValues, transferToAccountId: "a3" }, transfer, ".")).toEqual({ transfer_to_account_id: "a3" });
    expect(changedFields({ ...transferValues, type: "expense", category: "maintenance" }, transfer, ".")).toMatchObject({ transfer_to_account_id: null });
  });

  it("sends a changed amount as dollars and cents however it was typed, and a retyped one not at all", () => {
    expect(changedFields({ ...values, amount: "1.200,50" }, original, ",")).toEqual({ amount: "1200.50" });
    expect(changedFields({ ...values, amount: "$1,200" }, original, ".")).toEqual({ amount: "1200" });
    expect(changedFields({ ...values, amount: "84,2" }, original, ",")).toEqual({});
    expect(amountError({ ...values, amount: "84,25" }, original, ",")).toBeUndefined();
    expect(amountError({ ...values, amount: "1,200" }, original, ",")).toBe("Use dollars and cents, like 84,20.");
  });

  it("sends only what changed", () => {
    expect(changedFields({ ...values, category: "utilities" }, original, ".")).toEqual({ category: "utilities" });
  });

  it("clears a blank vendor, description or property", () => {
    expect(changedFields({ ...values, vendor: " ", description: "", propertyId: null }, original, ".")).toEqual({
      vendor: null,
      description: null,
      property_id: null,
    });
  });

  it("sends the tax year, saved vendor, channel, payment method and tax relevance the way the website does", () => {
    expect(
      changedFields({ ...values, taxYear: "2025", vendorId: "v1", channel: "airbnb", paymentMethod: "check", taxRelevant: true }, original, "."),
    ).toEqual({ tax_year: 2025, vendor_id: "v1", channel: "airbnb", payment_method: "check", tax_relevant: true });
  });

  it("sends null for a cleared saved vendor, channel or payment method", () => {
    const linked = aTransaction({ vendor_id: "v1", channel: "vrbo", payment_method: "cash" });
    expect(changedFields({ ...toEditValues(linked, "."), vendorId: null, channel: "", paymentMethod: "" }, linked, ".")).toEqual({
      vendor_id: null,
      channel: null,
      payment_method: null,
    });
  });

  it.each([
    ["2026", undefined],
    ["2020", undefined],
    ["2099", undefined],
    ["2019", "Use a year from 2020 to 2099."],
    ["2100", "Use a year from 2020 to 2099."],
    ["20", "Use a year from 2020 to 2099."],
    ["", "Use a year from 2020 to 2099."],
  ])("checks a tax year of %p", (taxYear, expected) => {
    expect(taxYearError({ ...values, taxYear }, original)).toBe(expected);
  });

  it("has nothing to say about a year that wasn't changed", () => {
    const old = aTransaction({ tax_year: 2020 });
    expect(taxYearError(toEditValues(old, "."), old)).toBeUndefined();
  });

  it("offers None first, then the saved vendors, and never names a link as none", () => {
    expect(savedVendorChoices([aSavedVendor()], true)).toEqual([
      { value: "none", label: "None" },
      { value: "v1", label: "Ace Plumbing" },
    ]);
    expect(savedVendorChoices([aSavedVendor()], false)).toEqual([{ value: "v1", label: "Ace Plumbing" }]);
    expect(savedVendorLabel(null, [])).toBe("None");
    expect(savedVendorLabel("v1", [aSavedVendor()])).toBe("Ace Plumbing");
    expect(savedVendorLabel("gone", [])).toBe("A saved vendor");
  });

  it("leaves an untouched refund alone but checks a changed amount", () => {
    const refund = aTransaction({ amount: "-20.00" });
    const refundValues = toEditValues(refund, ".");
    expect(amountError(refundValues, refund, ".")).toBeUndefined();
    expect(amountError({ ...refundValues, amount: "-21" }, refund, ".")).toBe("Use dollars and cents, like 84.20.");
  });

  it("opens an amount in the keypad's own mark and reads an untouched one as unchanged", () => {
    const expense = aTransaction({ amount: "84.20" });
    const refund = aTransaction({ amount: "-20.50" });
    expect(toEditValues(expense, ",").amount).toBe("84,20");
    expect(toEditValues(refund, ",").amount).toBe("-20,50");
    expect(changedFields(toEditValues(refund, ","), refund, ",")).toEqual({});
  });

  it.each([
    ["", "Enter an amount above $0."],
    ["0", "Enter an amount above $0."],
    ["1.234", "Use dollars and cents, like 84.20."],
    ["abc", "Use dollars and cents, like 84.20."],
    ["12.5", undefined],
  ])("checks an amount of %p", (amount, expected) => {
    expect(amountError({ ...values, amount }, original, ".")).toBe(expected);
  });

  it("keeps a category the list doesn't offer, so saving doesn't lose it", () => {
    expect(categoryChoices("expense", "business_income")[0]).toBe("business_income");
    expect(categoryChoices("expense", "maintenance").filter((c) => c === "maintenance")).toHaveLength(1);
  });

  it("offers a retired property only to the row that already has it", () => {
    const retired = aProperty({ id: "old", is_active: false });
    expect(selectableProperties([retired, aProperty()], null).map((p) => p.id)).toEqual(["p1"]);
    expect(selectableProperties([retired, aProperty()], "old").map((p) => p.id)).toEqual(["old", "p1"]);
  });
});

describe("messages", () => {
  it("never passes on the server's own words", () => {
    const failure = { status: 422, data: { detail: "value_error.decimal" } };
    expect(saveFailureMessage(failure)).toBe("I couldn't save that. Want to try again?");
    expect(approveFailureMessage(failure)).toBe("I couldn't approve that one. Want to try again?");
  });

  it.each([{ data: "Network Error" }, { status: 502, data: "<html>Bad Gateway</html>" }])(
    "doesn't call a change or approval whose answer was lost a failure, and says trying again is safe (%j)",
    (error) => {
      expect(saveFailureMessage(error)).toBe("I didn't get an answer, so I'm not sure that saved. Trying again is safe.");
      expect(approveFailureMessage(error)).toBe("I didn't get an answer, so I'm not sure that was approved. Trying again is safe.");
      expect(deleteFailureMessage(error)).toBe("I didn't get an answer, so I'm not sure that was deleted. Trying again is safe.");
    },
  );

  it("keeps calling a refused delete a failure", () => {
    expect(deleteFailureMessage({ status: 409, data: { detail: "Linked" } })).toBe("I couldn't delete that. Want to try again?");
  });

  describe("adding a transaction", () => {
    const unsure = "I'm not sure that saved. Check your transactions before trying again, so you don't end up with two.";

    it.each([
      ["no answer came back", { status: undefined, data: "Network Error" }],
      ["it timed out", { status: undefined, data: "timeout of 30000ms exceeded" }],
      ["the server broke without a reason", { status: 500, data: "Internal Server Error" }],
      ["the proxy failed", { status: 502, data: "<html>Bad Gateway</html>" }],
    ])("says to check first when %s, since it may have saved", (_, error) => {
      expect(createFailureMessage(error)).toBe(unsure);
    });

    it.each([
      [422, "I couldn't add that. Want to try again?"],
      [400, "I couldn't add that. Want to try again?"],
      [403, "You have read-only access, so I can't add transactions."],
    ])("keeps the plain wording for a %s, which the server answers before saving", (status, message) => {
      expect(createFailureMessage({ status, data: { detail: "nope" } })).toBe(message);
    });

    it("keeps the plain wording for a server failure that gives its own reason", () => {
      expect(createFailureMessage({ status: 503, data: { detail: "Database unavailable" } })).toBe("I couldn't add that. Want to try again?");
    });
  });

  it("says how many others changed, only if any did", () => {
    expect(othersUpdatedSentence({ retroactive_count: 0 } as never, "Acme")).toBe("");
    expect(othersUpdatedSentence({ retroactive_count: 1 } as never, "Acme")).toBe(" I also updated 1 other Acme transaction.");
    expect(othersUpdatedSentence({ retroactive_count: 3 } as never, null)).toBe(" I also updated 3 other transactions.");
  });
});

describe("a custom date range", () => {
  const custom = { ...NO_FILTERS, period: "custom" as const, startDate: "2026-02-10", endDate: "2026-03-05" };

  it("asks the server for exactly those two days", () => {
    expect(toListParams(custom, new Date(2026, 5, 1))).toEqual({ start_date: "2026-02-10", end_date: "2026-03-05" });
  });

  it("goes into the address and comes back out", () => {
    const params = filtersToParams(custom);
    expect(params).toMatchObject({ period: "custom", from: "2026-02-10", to: "2026-03-05" });
    expect(filtersFromParams(params)).toEqual(custom);
    expect(transactionsLink(custom)).toContain("from=2026-02-10");
  });

  it("leaves the days out of the address for any other period", () => {
    expect(filtersToParams({ ...NO_FILTERS, period: "thisYear", startDate: "2026-02-10", endDate: "2026-03-05" })).toMatchObject({ from: "", to: "" });
  });

  it.each([
    ["a missing end", { period: "custom", from: "2026-02-10" }],
    ["a bad day", { period: "custom", from: "2026-02-31x", to: "2026-03-05" }],
    ["an end before the start", { period: "custom", from: "2026-03-05", to: "2026-02-10" }],
    ["days without the period", { from: "2026-02-10", to: "2026-03-05" }],
  ])("falls back to all time for %s", (_name, params) => {
    expect(filtersFromParams(params)).toMatchObject({ period: "all", startDate: null, endDate: null });
  });

  it("counts as one filter, and a month link still wins", () => {
    expect(activeFilterCount(custom)).toBe(1);
    expect(toListParams({ ...custom, month: "2026-04" }, new Date(2026, 5, 1))).toEqual({ start_date: "2026-04-01", end_date: "2026-04-30" });
  });

  it("is ignored while looking at what's waiting for review", () => {
    expect(toListParams({ ...custom, view: "review" }, new Date(2026, 5, 1))).toEqual({ to_review: true });
  });
});

describe("adding by hand", () => {
  it("opens on today as an expense", () => {
    expect(blankCreateValues(new Date(2026, 6, 4))).toMatchObject({ date: "2026-07-04", type: "expense", category: "maintenance", propertyId: null, taxRelevant: false });
  });

  it("sends what the website sends", () => {
    const values = { ...blankCreateValues(new Date(2026, 6, 4)), amount: " 12.50 ", vendor: " Acme ", channel: "airbnb" };
    expect(createPayload(values, ".")).toEqual({
      transaction_date: "2026-07-04",
      tax_year: 2026,
      vendor: "Acme",
      description: null,
      amount: "12.50",
      transaction_type: "expense",
      category: "maintenance",
      property_id: null,
      account_id: null,
      transfer_to_account_id: null,
      tax_relevant: false,
      channel: "airbnb",
      payment_method: null,
      is_manual: true,
      transaction_scope: "rental",
      spending_category_id: null,
    });
  });

  it("sends a transfer's destination only for a transfer", () => {
    const base = { ...blankCreateValues(new Date(2026, 6, 4)), amount: "5", accountId: "a1", transferToAccountId: "a2" };
    expect(createPayload({ ...base, type: "transfer", category: "transfer" }, ".")).toMatchObject({ account_id: "a1", transfer_to_account_id: "a2" });
    expect(createPayload({ ...base, type: "expense" }, ".")).toMatchObject({ account_id: "a1", transfer_to_account_id: null });
  });

  it("wants an amount above zero in dollars and cents", () => {
    const blank = blankCreateValues(new Date());
    expect(createAmountError(blank, ".")).toBe("Enter an amount above $0.");
    expect(createAmountError({ ...blank, amount: "1.234" }, ".")).toBe("Use dollars and cents, like 84.20.");
    expect(createAmountError({ ...blank, amount: "84.20" }, ".")).toBeUndefined();
  });

  it("names the choice, and None for nothing", () => {
    expect(choiceLabel(CHANNEL_OPTIONS, "booking.com")).toBe("Booking.Com");
    expect(choiceLabel(CHANNEL_OPTIONS, "")).toBe("None");
  });
});

describe("bulk approve", () => {
  it("follows the website: waiting for review, and a property", () => {
    const ref = (overrides: Partial<Transaction>) => toSelectionRef(aTransaction(overrides));
    expect(isBulkApprovable(ref({ status: "pending" }))).toBe(true);
    expect(isBulkApprovable(ref({ status: "unverified" }))).toBe(true);
    expect(isBulkApprovable(ref({ status: "pending", property_id: null }))).toBe(false);
    expect(isBulkApprovable(ref({ status: "approved" }))).toBe(false);
    expect(isBulkApprovable(ref({ status: "duplicate" }))).toBe(false);
  });

  it("never asks personal spending for a property, but still asks rental and business", () => {
    const ref = (overrides: Partial<Transaction>) => toSelectionRef(aTransaction({ status: "pending", property_id: null, ...overrides }));
    expect(isBulkApprovable(ref({ transaction_scope: "personal" }))).toBe(true);
    expect(isBulkApprovable(ref({ transaction_scope: "rental" }))).toBe(false);
    expect(isBulkApprovable(ref({ transaction_scope: "business" }))).toBe(false);
    expect(isBulkApprovable(ref({ transaction_scope: "personal", status: "approved" }))).toBe(false);
  });

  it("counts a split across properties as having a property", () => {
    const split = aTransaction({ status: "pending", property_id: null, property_splits: HALVES });
    expect(isBulkApprovable(toSelectionRef(split))).toBe(true);
  });
});

describe("split across properties", () => {
  const properties = [aProperty({ id: "p1", name: "6732 Peerless" }), aProperty({ id: "p2", name: "6734 Peerless" })];
  const split = aTransaction({ property_id: null, property_splits: HALVES });

  it("reads Split N ways on a row, and the property's name otherwise", () => {
    const nameOf = (id: string) => properties.find((property) => property.id === id)?.name ?? null;
    expect(rowPropertyName(split, nameOf)).toBe("Split 2 ways");
    expect(rowPropertyName(aTransaction({ property_id: "p2" }), nameOf)).toBe("6734 Peerless");
    expect(rowPropertyName(aTransaction({ property_id: null }), nameOf)).toBeNull();
  });

  it("lists each share on the detail", () => {
    expect(transactionPropertyLabel(split, properties)).toBe("Split 2 ways: 6732 Peerless $50.00, 6734 Peerless $50.00");
    expect(transactionPropertyLabel(aTransaction({ property_id: "p1" }), properties)).toBe("6732 Peerless");
  });

  it("stays split while editing until a property is picked", () => {
    expect(keepsSplit(split, null)).toBe(true);
    expect(keepsSplit(split, "p1")).toBe(false);
    expect(keepsSplit(aTransaction({ property_id: null }), null)).toBe(false);
  });

  it("words the delete question and its failures", () => {
    expect(bulkDeleteConfirmTitle(1)).toBe("Delete 1 transaction?");
    expect(bulkDeleteConfirmTitle(12)).toBe("Delete 12 transactions?");
    expect(bulkDeleteConfirmBody(1)).toBe("It'll be removed from your books. This can't be undone.");
    expect(bulkDeleteConfirmBody(2)).toBe("They'll be removed from your books. This can't be undone.");
    expect(bulkDeleteFailureMessage(undefined)).toBe("I didn't get an answer, so I'm not sure those were deleted. Trying again is safe.");
    expect(bulkDeleteFailureMessage({ status: 403 })).toContain("read-only");
    expect(bulkDeleteFailureMessage({ status: 500, data: { detail: "boom" } })).toBe("I couldn't delete those. Want to try again?");
  });

});

describe("transfers", () => {
  it("offers only the transfer category for a transfer", () => {
    expect(categoryChoices("transfer", "transfer")).toEqual(["transfer"]);
  });

  it("reads a transfer type filter back from the link", () => {
    expect(filtersFromParams({ type: "transfer" }).type).toBe("transfer");
    expect(filtersFromParams({ type: "bogus" }).type).toBeNull();
  });
});
