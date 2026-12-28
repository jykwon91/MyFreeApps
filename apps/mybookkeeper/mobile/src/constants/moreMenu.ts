import { type MoreMenuGroup, SUPPORT_MENU_ITEM } from "@platform/mobile";
import type { MoreDestination } from "../types/MoreDestination";
import { PRIVACY_ROUTE, TERMS_ROUTE } from "./legal";

export const MORE_MENU: readonly MoreMenuGroup<MoreDestination>[] = [
  {
    title: "Rentals",
    items: [
      { label: "Calendar", screen: "/calendar", keywords: ["bookings", "airbnb", "availability", "schedule", "stays"] },
      { label: "Listings", screen: "/listings", keywords: ["rooms", "vacancy", "rental ads", "photos", "airbnb", "furnished finder"] },
      { label: "Properties", screen: "/properties", keywords: ["houses", "buildings", "addresses", "units"] },
      { label: "Welcome Manuals", screen: "/welcome-manuals", keywords: ["guide", "guest", "house rules", "wifi", "check in"] },
      { label: "Reply Templates", screen: "/reply-templates", keywords: ["messages", "canned", "responses", "inquiry replies"] },
    ],
  },
  {
    title: "Leasing",
    items: [
      { label: "Leases", screen: "/leases", keywords: ["rent", "agreements", "tenancy", "contracts", "signed", "renewal"] },
      { label: "Lease Templates", screen: "/lease-templates", keywords: ["contracts", "agreements", "placeholders", "rent"] },
      { label: "Payment Review", screen: "/payment-review", keywords: ["attribution", "rent payments", "venmo", "zelle", "who paid", "rent"] },
      { label: "Rent Receipts", screen: "/receipts", keywords: ["pending receipts", "payments", "tenant paid", "proof of payment"] },
    ],
  },
  {
    title: "Money tools",
    items: [
      { label: "Property P&L", screen: "/property-pnl", keywords: ["profit", "loss", "income statement", "earnings", "pnl"] },
      { label: "Reconciliation", screen: "/reconciliation", keywords: ["bank statement", "match", "balance", "reconcile"] },
      { label: "Vendors", screen: "/vendors", keywords: ["contractors", "suppliers", "plumber", "payees", "1099"] },
      { label: "Vendor rules", screen: "/vendor-rules", keywords: ["classification", "auto categorize", "categorization", "payee rules"] },
      { label: "Spending categories", screen: "/spending-categories", keywords: ["personal spending", "labels", "budget", "categorize", "home improvement", "archive"] },
      { label: "Money analysis", screen: "/analytics/money", keywords: ["spending", "trends", "charts", "compare", "income", "expenses"] },
      { label: "Rental ROI", screen: "/analytics/rental-roi", keywords: ["return", "investment", "cash on cash", "cap rate", "break even", "purchase price", "roi"] },
      { label: "Utility costs", screen: "/analytics", keywords: ["electric", "gas", "water", "internet", "bills", "analytics"] },
      { label: "Insurance", screen: "/insurance", keywords: ["policies", "premium", "coverage", "renewal"] },
      { label: "Financial Accounts", screen: "/financial-accounts", keywords: ["bank", "checking", "savings", "credit card", "loan", "balance", "balances", "plaid", "what i owe"] },
      { label: "Net Worth", screen: "/net-worth", keywords: ["assets", "liabilities", "what i own", "what i owe", "wealth", "equity", "property value", "balance"] },
      { label: "Cash Flow", screen: "/cash-flow", keywords: ["money in", "money out", "income", "spending", "net", "monthly"] },
      { label: "Personal Finances", screen: "/personal-finances", keywords: ["income", "expenses", "salary", "spending", "one-offs", "left over", "net", "where it went"] },
      { label: "Monthly Expenses", screen: "/monthly-expenses", keywords: ["average month", "spending", "where it goes", "categories", "payees", "budget"] },
      { label: "Budget", screen: "/budget", keywords: ["monthly budget", "spending limit", "over budget", "left to spend", "categories", "set aside"] },
      { label: "Savings", screen: "/savings", keywords: ["ideas", "save money", "research", "credit card offers", "bank bonus", "cheaper", "subscriptions", "cut costs"] },
      { label: "Investments", screen: "/investments", keywords: ["holdings", "stocks", "etf", "brokerage", "retirement", "hsa", "shares", "portfolio", "gain", "loss", "cost basis"] },
      { label: "Mortgages", screen: "/mortgages", keywords: ["loans", "interest", "escrow", "refinance", "payments"] },
      { label: "Utility Plans", screen: "/utility-plans", keywords: ["electric", "gas", "water", "internet", "contracts", "rates"] },
    ],
  },
  {
    title: "Tax",
    items: [
      { label: "Tax Report", screen: "/tax", keywords: ["schedule e", "taxes", "deductions", "income report", "irs"] },
      { label: "Tax Documents", screen: "/tax/documents", keywords: ["1099", "w-2", "1098", "k-1", "forms", "irs", "schedule e"] },
      { label: "Tax Returns", screen: "/tax-returns", keywords: ["1040", "filing", "federal", "state", "schedule e", "irs"] },
      { label: "Tax Review", screen: "/tax/review", keywords: ["check", "forms", "1099", "schedule e", "irs", "accuracy"] },
    ],
  },
  {
    title: "Privacy",
    items: [
      { label: "Claude and my documents", screen: "/ai-permission", keywords: ["ai", "permission", "privacy", "reading", "consent"] },
      { label: "Privacy policy", screen: PRIVACY_ROUTE, keywords: ["terms", "data", "legal"] },
      { label: "Terms of service", screen: TERMS_ROUTE, keywords: ["legal", "agreement", "conditions", "tos"] },
    ],
  },
  {
    title: "Account",
    items: [
      { label: "Integrations", screen: "/integrations", keywords: ["gmail", "email", "connect", "sync", "accounts"] },
      { label: "Members", screen: "/members", access: "admin", keywords: ["team", "invite", "users", "roles", "access", "co-owner"] },
      { label: "Security", screen: "/security", keywords: ["two-factor", "2fa", "totp", "password", "recovery codes", "sign in", "passkey", "export", "data", "download", "name"] },
      { ...SUPPORT_MENU_ITEM, keywords: ["donate", "tip", "contribute", "sponsor", "help"] },
    ],
  },
];
