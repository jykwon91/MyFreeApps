# Tech Debt

> Last scanned: 2026-05-29
> Issues: 0 critical, 2 high, 3 medium (0 deferred + 3 active), 1 low
> 2026-05-11 (PR 6 of React 19 migration): 1 HIGH resolved (Button/LoadingButton local copies → `@platform/ui`).
> 2026-05-11 (StatusBadge PR): 1 HIGH resolved (Status-colored Badge → `@platform/ui` StatusBadge).
> 2026-05-11 (shared-confirm-dialog PR): 1 HIGH resolved (Confirm-delete dialog wrapper extracted to `@platform/ui`).
>
> **Monorepo refactor audit (2026-05-08, post-resume-refinement work):** ~12 additional findings across three axes — backend reusability, frontend reusability, and long-files. Tracked under "## Monorepo refactor audit (2026-05-08)" below. These are extraction / split candidates, not regression bugs. Sister findings live in `apps/myjobhunter/TECH_DEBT.md`.

## Monorepo refactor audit (2026-05-08)

Output of two parallel scans (backend + frontend) for code that should live in `packages/shared-*` but doesn't, plus an audit of files exceeding 500 LOC. Both apps' findings recorded; this file owns MBK-side entries.

### Backend reusability

#### ~~CRITICAL — Test fixtures duplicated between MBK + MJH~~ RESOLVED

**Resolved:** PR #491 (2026-05-08). Canonical user/org factories extracted to `packages/shared-backend/platform_shared/testing/factories.py`. Per-app conftests register them with one import.

---

#### ~~HIGH — Soft-delete pattern reimplemented in 10+ MBK repos~~ RESOLVED

**Resolved:** PR #494 (2026-05-08, REDO of #490 after #488's transaction_repo split closed the original). Extracted `soft_delete(db, instance, *, deleted_at_field="deleted_at") -> bool` to `packages/shared-backend/platform_shared/repositories/soft_delete.py` with structural `SupportsAddAndFlush` Protocol typing + 9 unit tests locking the idempotency contract (True on first call, False if already deleted; caller owns commit). Refactored 5 ORM-flip call sites: MBK `documents/document_repo.py`, `transactions/transaction_bulk_repo.py` (post-#488 location), `calendar/review_queue_repo.py`; MJH `application/application_repository.py`, `documents/document_repo.py`. Co-located extra-field assignments (`status="duplicate"`, `status="deleted"`) preserved at call sites. The 7 MBK SQL-UPDATE repos (applicant, inquiry, insurance_policy, lease_template, signed_lease, listing, vendor) intentionally untouched — atomic `UPDATE WHERE deleted_at IS NULL` is a different correct shape.

---

#### ~~HIGH — `StorageNotConfiguredError` defined identically across 5 files~~ RESOLVED

**Resolved:** PR #496 (2026-05-08). Audit overstated the count — only 1 active duplicate remained (in `app/services/leases/_lease_helpers.py`, where it had migrated during the PR #487 signed_lease split). The other 4 sites the audit referenced had already been converted to re-exports in earlier work. The remaining duplicate is now a re-export from `platform_shared.core.storage`. All 5 import paths verified to resolve to the same class object via `is` identity. 133 targeted tests passed.

---

#### HIGH — MBK has local copies of code already in `platform_shared` (partially resolved)

**Partially resolved:** PR #497 (2026-05-08).
- ✅ `app/services/system/auth_event_service.py` — was a single-line passthrough stub. Deleted; 5 consumers now import from `platform_shared.services.auth_event_service` directly.
- ✅ `app/services/system/admin_user_service_factory.py` — was a 3-line DI wiring singleton. Deleted; the singleton instantiation moved into `app/services/system/admin_service.py` (the primary consumer); 3 consumers updated.
- ✅ `app/services/user/totp_service.py` — the database half moved to `platform_shared.services.totp_account_service`. The file now only binds MyBookkeeper's issuer and per-user encryption.

158 targeted tests passed (100 in totp/auth_event/admin_user, 58 in auth smoke). No mocks needed updating.

---

#### ~~MEDIUM — Pagination response envelopes hardcoded in 8+ MBK schemas~~ RESOLVED

**Resolved:** PR #492 (2026-05-08). Added `ListResponse[ItemT]` Pydantic v2 generic to `packages/shared-backend/platform_shared/schemas/pagination.py` (with `from_attributes=True` and 7 unit tests). Refactored 8 MBK list schemas to one-line subclasses: `ApplicantListResponse`, `TenantListResponse`, `InquiryListResponse`, `VendorListResponse`, `InsurancePolicyListResponse`, `SignedLeaseListResponse`, `LeaseTemplateListResponse`, `ListingListResponse`. Class names preserved so OpenAPI / RTK Query consumers needed zero changes. Two intentionally skipped because they don't match the canonical shape: `PendingReceiptListResponse` (extra `pending_count` aggregate) and `DemoUserListResponse` (`users` not `items`, no `has_more`). MJH adoption tracked separately in MJH's TECH_DEBT.md.

---

#### ~~MEDIUM — `StatusResponse` / `CountResponse` / `SuccessResponse` defined only in MBK~~ RESOLVED

**Resolved:** Pre-2026-05-08 platform_shared work landed `StatusResponse`, `CountResponse`, and `SuccessResponse` in `packages/shared-backend/platform_shared/schemas/common.py`. MBK's `app/schemas/common.py` is now a re-export shim. MJH adoption is deferred and intentionally not blocking — MJH currently has only one `dict`-typed route (`GET /documents`) which is its own shape, not a generic Status/Count/Success case. Future MJH endpoints should import the shared types directly when they need that shape.

---

#### ~~MEDIUM — Email template rendering duplicated with per-app branding~~ RESOLVED

**Resolved:** PR refactor/shared-email-templates (2026-05-08). Extracted `build_verification_html` + `build_password_reset_html` to `packages/shared-backend/platform_shared/services/email_templates/` with a frozen `Branding` dataclass (app_name, accent_color, tagline, header_prefix_html, footer_suffix). Per-app `MBK_BRANDING` / `MJH_BRANDING` constants live in each app's `app/core/branding.py`. MBK's `verification_email.py` + `password_reset_email.py` and MJH's `verification_email.py` are now thin senders that delegate HTML to the shared builder; the `_build_verification_html` / `_build_reset_html` symbols are preserved as one-line wrappers so existing tests import unchanged. 18 new shared-package tests cover URL escaping, branding injection, and the no-prefix/no-suffix path; existing MBK email tests (28) and MJH email tests (6 — minus a pre-existing-on-main `register_triggers_verification_email` failure unrelated to this PR) continue to pass.

---

#### ~~MEDIUM — DB session + `unit_of_work` pattern duplicated~~ RESOLVED

**Resolved:** PR refactor/mbk-db-session-shared (2026-05-09). MJH already used the shared factory cleanly; only MBK had a divergent 41-line local copy. MBK's `app/db/session.py` is now an 11-line thin wrapper that calls `create_session_factory(settings.database_url)` and re-binds the four members (`engine`, `AsyncSessionLocal`, `get_db`, `unit_of_work`) at module level — all 97 importers (`from app.db.session import ...`) keep working unchanged. The shared factory's typing was strengthened: `get_db` is now `Callable[[], AsyncIterator[AsyncSession]]` and `unit_of_work` is `Callable[[], AbstractAsyncContextManager[AsyncSession]]` instead of bare `object`. The org-isolation-hooks concern in the original entry was speculative — grep confirms zero `event.listen` listeners in either app's `db/` directory today; when they land, extend the factory with an optional hook surface rather than fork. 6 new contract tests in `packages/shared-backend/tests/test_session_factory.py` lock the shape so future per-app thin wrappers can rely on it.

---

#### LOW — Request context (`org_id`, `user_id` tracking) only in MBK

**Effort:** S
**Location:** `app/core/context.py::RequestContext`.
**Problem:** MJH has user-only context today. When MJH adds multi-tenancy (Phase 4+), the pattern will be needed.
**Recommendation:** Defer until MJH spec needs orgs. Track in this entry.

---

### Frontend reusability (MBK-side)

> ~~**Blocked-on-react-19.**~~ **UNBLOCKED 2026-05-11 (PR 6 of React 19 migration).** MBK is now on React 19 (PR #581) and consumes `@platform/ui` (this PR). The "two-React-copies runtime crash" referenced in `project_mbk_platform_ui_migration_blocked` (auto-memory) is no longer reachable — the workspace `overrides` block + Vite `dedupe` enforce a single React instance. The "(blocked-on-react-19)" suffix on the entries below is now stale; they are unblocked and ready for extraction.

#### ~~HIGH — MBK has local copies of Button + LoadingButton already in `@platform/ui`~~ RESOLVED

**Resolved:** PR 6 of React 19 migration (2026-05-11). Deleted `apps/mybookkeeper/frontend/src/shared/components/ui/Button.tsx` + `LoadingButton.tsx` (byte-equivalent to shared). Rewrote 107 import sites to `import { Button, LoadingButton } from "@platform/ui"`. Added `@platform/ui` workspace dep + Vite alias + tsconfig path + Tailwind content glob. Bonus parity fix: rewrote 19 files in `packages/shared-frontend/src/` from `@/shared/*` paths to relative imports so the shared package no longer depends on consumer alias setup — this was a latent bug that would have broken any new app whose tsconfig doesn't reserve `@/shared/*` for the shared package. `npm ls react` confirms single `react@19.2.6` resolution; build clean; manual `vite preview` smoke clean. Closes the original goal of the React 19 migration sequence (PRs 1-5 were prep).

---

#### ~~HIGH — Status-colored Badge component~~ RESOLVED

**Resolved:** PR feat(shared-frontend): extract StatusBadge to @platform/ui (2026-05-11). Extracted `StatusBadge` component with semantic `tone: "neutral" | "info" | "success" | "warning" | "danger"` prop to `packages/shared-frontend/src/components/ui/StatusBadge.tsx`, re-exported from `@platform/ui` index. Rewrote MBK consumers: `SignedLeaseStatusBadge`, `TenantStatusBadge`, `ListingStatusBadge`, `documents/StatusBadge` (formerly using raw `Badge`). Rewrote MJH consumers: `InviteStatusBadge`, `DocumentKindBadge`. `TransactionStatusBadge` kept using `Badge` directly (uses orange/purple tones not in the semantic 5-tone model). `ChannelImportStatusBadge` and `InquirySpamBadge` kept as per-feature implementations (custom shapes). 15 unit tests for `StatusBadge` in `packages/shared-frontend/src/__tests__/StatusBadge.test.tsx`.

---

#### ~~HIGH — Confirm-delete dialog wrapper~~ RESOLVED

**Resolved:** shared-confirm-dialog PR (2026-05-11). Enhanced `packages/shared-frontend/src/components/ui/ConfirmDialog.tsx`: added `variant="destructive"` alias for `"danger"`, Promise-aware `onConfirm` with internal loading state (plus legacy `isLoading` prop for externally-controlled state), exported `ConfirmDialogProps`, `description` now accepts `ReactNode`. Deleted `apps/mybookkeeper/frontend/src/shared/components/ui/ConfirmDialog.tsx` and rewrote all 16 MBK consumer import sites to `import { ConfirmDialog } from "@platform/ui"`. Converted `InsurancePolicyDetailBody.tsx` inline confirm div to shared `ConfirmDialog`. Rewrote `DeleteDemoConfirmDialog.tsx` (MJH) from raw Radix to shared component. 17 new unit tests in `packages/shared-frontend/src/__tests__/ConfirmDialog.test.tsx`.

---

### Long files (>500 LOC) — production code

#### ~~HIGH — `app/services/leases/signed_lease_service.py` (1,647 LOC)~~ RESOLVED

**Resolved:** PR #487 (pre-this-session). File now 109 LOC after split into `lease_apply_service.py`, `lease_pdf_service.py`, `lease_email_service.py`, `lease_lifecycle_service.py`, `lease_attachment_service.py`, `lease_import_service.py`, `lease_prefill_service.py`, etc.

---

#### ~~HIGH — `app/api/test_utils.py` (1,069 LOC)~~ RESOLVED

**Resolved:** PR #485 (pre-this-session). Moved to `app/test_helpers/` package; mounted conditionally in `main.py` behind the `MYBOOKKEEPER_ENABLE_TEST_HELPERS` env flag.

---

#### ~~MEDIUM — `app/repositories/transactions/transaction_repo.py` (943 LOC)~~ RESOLVED

**Resolved:** PR #488 (pre-this-session). File now 179 LOC after split into `transaction_list_repo.py`, `transaction_bulk_repo.py`, `transaction_reconciliation_repo.py`.

---

#### ~~MEDIUM — `frontend/src/app/pages/PublicInquiryForm.tsx` (934 LOC)~~ RESOLVED

**Resolved:** PR #486 (pre-this-session). File now 104 LOC after extraction of per-step components.

---

#### ~~MEDIUM — `app/services/leases/lease_template_service.py` (926 LOC)~~ RESOLVED

**Resolved:** PR #493 (2026-05-08). Split into three modules following the precedent set by PR #487 (signed_lease_service split):
- `lease_template_service.py` — Template CRUD (830 LOC; couldn't hit the 300 LOC target without breaking responsibility cohesion — `generate_defaults`, `generate_defaults_multi`, `upload_template`, and `replace_template_files` are genuinely large single-responsibility functions). Re-exports `suggest_ai_placeholders`, `load_template_source_texts`, and `TemplateNotFoundError` for back-compat.
- `lease_template_placeholder_service.py` (138 LOC) — AI placeholder extraction. Owns `TemplateNotFoundError` and the public `extract_text_from_upload` helper (the natural shared seam — both CRUD and render need it without circular import).
- `lease_template_render_service.py` (45 LOC) — Render + auto-prepend large_dog_disclosure.

Circular-import avoided by moving `TemplateNotFoundError` and `extract_text_from_upload` into the placeholder module. Zero consumer changes required (all back-compat re-exports). 25/25 lease template tests passed.

---

#### MEDIUM — `app/services/tax/tax_advisor_service.py` (590 LOC) and `services/leases/receipt_service.py` (584 LOC)

**Effort:** S each
**Recommendation:** Borderline — split if a clear seam exists. Watch for further growth.

---

## High

### [Frontend tests] 9 pre-existing unit test failures on main (rediscovered 2026-05-11)

**Effort:** M (per-file investigation; ~30 min each)
**Location:**
- `apps/mybookkeeper/frontend/src/__tests__/Documents.test.tsx` — "renders document file names from API data", "still renders the document table for viewer"
- `apps/mybookkeeper/api-client/src/__tests__/formatHourlyRate.test.ts` — "rounds to two decimal places", "returns em-dash for non-numeric strings"
- `apps/mybookkeeper/frontend/src/__tests__/LeaseTemplateUploadDialog.test.tsx` — "shows AI suggesting loader after successful upload, then calls onCreated with suggestions"
- `apps/mybookkeeper/frontend/src/__tests__/PromoteFromInquiryPanel.test.tsx` — "pre-fills name, employer, and contract dates from the inquiry", "shows an orange warning hint next to fields the inquiry didn't supply", "blocks submission and shows an inline error when end date is before start"
- `apps/mybookkeeper/frontend/src/__tests__/PublicInquiryForm.test.tsx` — "renders the friendly tell-more error from the backend"
**Problem:** `npm test` exits non-zero on `origin/main` with 9 failing tests / 1734 passing. Surfaced during the React 19 migration (PR 1) validation pass. The 2026-05-08 cleanup entry above marked the prior batch RESOLVED in PRs #463–#468; new failures have crept in since (the test for `PublicInquiryForm — country / region` that previously failed actually got fixed by React 19's stricter timing, so React 19 is net-positive here). No CI workflow currently runs `npm test`, so the failures haven't been blocking merges.
**Recommendation:** Apply the same pattern as PRs #463–#468 — one PR per test file, fix the test root cause (stale mocks, data-testid drift, multi-element matches), keep the production code unchanged unless a test reveals a real regression. Add `npm test` to `ci-mybookkeeper.yml` as a gating job once green, otherwise the same regression class will reappear in 3-6 months.

---

### [Frontend lint] 4 pre-existing lint errors on main (rediscovered 2026-05-11)

**Effort:** S (each)
**Location:**
- `apps/mybookkeeper/frontend/src/__tests__/LeaseNew.test.tsx:90` — `'TEMPLATE_DETAIL' is assigned a value but never used` (`@typescript-eslint/no-unused-vars`)
- `apps/mybookkeeper/frontend/src/app/pages/LeaseDetail.tsx:83` — `Cannot call impure function during render` (`react-hooks/static-components` from eslint-plugin-react-hooks@7)
- `apps/mybookkeeper/frontend/src/app/pages/LeaseNew.tsx:62` — `Calling setState synchronously within an effect` (`react-hooks/set-state-in-effect`)
- `apps/mybookkeeper/frontend/src/shared/auth/StepUpModal.tsx:34` — same `react-hooks/set-state-in-effect`
**Problem:** `npm run lint` exits non-zero on `origin/main` with 4 errors / 8 warnings. No CI workflow currently runs `npm run lint`, so the violations haven't been blocking merges. The 2026-05-04 entry above marked the prior `set-state-in-effect` audit RESOLVED — these are NEW occurrences introduced by 2026-05-09/10 work on the leases / step-up-auth features.
**Recommendation:** Quick per-file fixes (LeaseNew test: prefix with `_TEMPLATE_DETAIL` or delete; the two set-state-in-effect cases: move state reset into the event handler that triggers the dialog instead of the effect; the impure-during-render in LeaseDetail: extract the impure call into `useEffect`). Add `npm run lint` to `ci-mybookkeeper.yml` to prevent regression — same recommendation as for `npm test`.

---

### ~~[Frontend tests] AttachmentViewer.test.tsx pre-existing failure on main~~ RESOLVED
**Resolved:** PR fix/mbk-attachment-viewer-test-pre-existing (2026-05-08) — the original recommendation (wrap in `findByTestId`) doesn't work because `PdfBody` fetches the URL into a blob and feeds the iframe a blob: URL; the fetch never resolves cleanly in jsdom (Response/Blob support is partial; mocking `URL.createObjectURL` triggers `SecurityError: localStorage is not available for opaque origins`). Pivoted: the test now asserts the synchronously-rendered "Open in new tab" link (the user's escape hatch) and the initial loading skeleton, plus negative checks that other-mode bodies don't render. The full fetch → blob → iframe chain is exercised by manual smoke.

---

### ~~[E2E] Lease import E2E test skips actual file upload (requires MinIO)~~ RESOLVED
**Resolved:** PR fix/mbk-lease-import-e2e-tighten (2026-05-08) — local-first approach, no CI E2E job. The test now probes `/admin/storage-health` at the start of the third test and `test.skip()`s cleanly with a remediation message ("start MinIO via `docker compose -f infra/docker-compose.yml up -d minio`") when storage is unreachable. When MinIO IS up, the test asserts the full happy path strictly: navigation to `/leases/{uuid}` + the imported-kind badge on the detail page. No more "either nav or error toast" permissiveness. Documented in `apps/mybookkeeper/frontend/e2e/README.md` (new file) — full E2E suite is local-only by design (CI cost vs solo-dev value didn't justify a docker-stack CI job; the layout-config CI job still catches Caddy / iframe / layout regressions).

---

### ~~[Frontend tests] Pre-existing frontend unit test failures (partial cleanup 2026-05-08)~~ RESOLVED
**Resolved:** All 6 remaining files fixed in 2026-05-08 across PRs #463 (PendingInvites), #464 (InviteAccept rewrite), #465 (VendorDetail), #466 (Transactions), #467 (TaxDocuments), #468 (PublicInquiryForm). Verified locally: `npm test -- src/__tests__/{InviteAccept,PendingInvites,PublicInquiryForm,TaxDocuments,Transactions,VendorDetail}.test.tsx` → 70 tests passed. Each PR was per-file per the recommendation. Root causes mostly fell into 3 buckets: (1) stale RTK Query / hook mocks failing at module load, (2) UI copy / data-testid drift after component refactors (lease-length → move-out-date+occupants, "/ hour" → "/hr", etc.), (3) multi-element matches where a fixture name appeared in both desktop table and mobile card view.

---

### ~~[Frontend lint] 20+ files use setState synchronously inside useEffect (react-hooks/set-state-in-effect)~~ RESOLVED
**Resolved:** PR fix/mbk-eslint-setstate-in-effect (2026-05-04) — no `react-hooks/set-state-in-effect` violations found in codebase; violations had been resolved organically through normal development. Remaining lint errors (unused imports in 5 files) fixed as part of this PR. `npm run lint` now exits 0.

---

### ~~[Contract dates] Partial-update cannot explicitly null a date field~~ RESOLVED
**Resolved:** PR fix/mbk-contract-dates-nullable-patch (2026-05-08) — route now inspects `payload.model_fields_set` and passes per-field `*_sent` booleans to the service. Three caller intents are now distinguishable: omit → preserve, send date → set, send `null` → clear. New service test `test_explicit_null_clears_contract_end` covers the previously-impossible path.

---

### ~~[Auth] test_totp_enable_creates_event fails on main (pre-existing)~~ RESOLVED
**Resolved:** Confirmed passing on `origin/main` 2026-05-08 — fixed organically (likely by PR #191 TOTP SHA-256 migration completing the algorithm-column wiring the entry suspected). All 8 tests in `test_auth_events_integration.py` now pass. No code change needed; entry retired.

---

### ~~[E2E tests] "Bank Accounts section renders" fails because Plaid section no longer exists on Integrations page~~ RESOLVED
**Resolved:** PR fix/mbk-bank-accounts-e2e (2026-05-08) — Plaid UI is intentionally not rendered (see in-flight `fix/mbk-disable-plaid` branch). Removed the `test.describe("Bank accounts (Plaid)")` block from `integrations.spec.ts`. Also removed the leftover Bank Accounts skeleton section from `IntegrationsSkeleton.tsx` so the loading state matches the rendered page (Gmail-only) per the project rule about skeleton structural parity.

---

## Medium

### [Lease email] "Email to tenant" sends ALL eligible attachments — no per-attachment picker
**Effort:** M
**Location:** `apps/mybookkeeper/backend/app/services/leases/lease_email_service.py:241` (eligible filter), `apps/mybookkeeper/frontend/src/app/pages/LeaseDetail.tsx` (button)
**Problem:** The email-to-tenant flow attaches every file with kind `rendered_original` or `signed_lease` — a single email gets the whole "lease bundle". For an imported lease that just had an addendum generated (Sonu's case), the tenant gets the original lease PDF (already in their inbox from signing) AND the new addendum, creating noise. The host has no way to send only the new addendum.
**Recommendation:** Add a small attachment-picker step in the email flow: clicking "Email to tenant" opens a dialog that lists each eligible attachment with checkboxes (defaulted to all selected). Backend route accepts an optional `attachment_ids: list[uuid] | None` field — when None, current behaviour (all eligible); when provided, only those. Update `send_lease_to_tenant` to filter the eligible list by the supplied IDs.
**Why deferred:** The current "send all" behaviour is correct for the original use case (generated lease, tenant signs everything in one email). The addendum-on-imported case is a 2026-05-08 addition; manual workaround (host downloads + emails outside MBK) is a 2-minute path.

---

### ~~[Attribution] Unmatched review items have no inline tenant-assign flow on the review panel~~ RESOLVED
**Resolved:** PR feat/mbk-attribution-inline-picker (2026-05-08) — `AttributionReviewItem` now renders an inline `<select>` of `lease_signed` applicants for `unmatched` items, with a Link button that calls `useAttributeTransactionManuallyMutation`. The `attribute_manually` service was extended to also resolve any pending review-queue row for the txn in the same DB transaction (so the host doesn't have to also reject from the queue). 5-step flow collapsed to 2 steps on the review panel.

---

### ~~[Frontend tests] Debounce + async toast tests require switching between fake/real timers per test~~ RESOLVED
**Resolved:** PR fix/mbk-contract-dates-timer-tests (2026-05-08) — both toast tests now use `vi.runAllTimersAsync()` inside an `act()` block, draining fake timers + microtasks atomically. The fake/real timer toggling is gone; all 8 tests in the file run under the same timer mode set by the describe-level `beforeEach`.

---

### ~~[Architecture] Inline Plaid imports -- try/except in plaid_client.py~~ RESOLVED
**Resolved:** feature/jkwon91/mbk-remove-plaid (2026-05-11) — entire Plaid integration removed from MBK (no longer in use). `plaid_client.py`, services, repos, models, schemas, routes, and the dependency wrapper all deleted; tables dropped via an Alembic migration. The optional-import question is moot now that the integration is gone.

---

### ~~[Frontend] Bare `interface Props` across ~199 frontend component files~~ RESOLVED
**Resolved:** PR refactor/jykwon91/mbk-props-rename (2026-05-04) — all 196 files renamed; `tsc --noEmit` clean.

---

### ~~[Frontend] Stacked ternary chains in JSX rendering (per-file audit needed)~~ RESOLVED
**Resolved:** Audit (2026-05-08, Explore agent) found ONE genuine 3+-level ternary chain: `app/pages/Integrations.tsx` lines 216-282 (Gmail action button group). Fixed in PR refactor/mbk-gmail-action-mode (2026-05-08) by extracting a `GmailHeaderActions` sub-component using early returns to dispatch on `(no gmail) → Connect / (needs_reauth) → Reconnect / (active) → Sync+Disconnect group`. The confirm-sync and confirm-disconnect sub-states moved into the new component as local state. Other candidate files (LinkedLeaseDocuments, AttributionReviewPanel, CalendarEventBar, Inquiry*, ReconciliationSourcesBody, ReceivedDocumentsGrouped, FormCompletenessCard, TransactionForm) were checked — most are 2-level (acceptable per rule), one (ReconciliationSourcesBody) already uses the discriminated-union pattern.

---

### [Frontend] Explicit `=== null` / `!== null` / `=== undefined` checks (~64 files)
**Effort:** S-M
**Location:** ~64 files across `apps/mybookkeeper/frontend/src/` (per `grep -rln "=== null\|!== null\|=== undefined"`)
**Problem:** Per the new global config rule (jkwon-claude-config #92), `if (!x)` is preferred over `if (x === null)` when the type is `T | null` and `T` is always truthy. Reserve explicit comparisons for cases where falsy would over-match (distinguishing `null` from `""`, `0`, or `undefined` when those are valid values). Many of the 64 sites are legitimate; many are not.
**Recommendation:** Per-file audit — read each line, determine if the type would over-match with truthy. If yes, keep explicit. If no, switch to truthy. Group fixes by domain into ≤3 PRs.

---

## Low

### [Frontend] `Markdown.tsx` — promote to `@platform/ui` when a second app needs markdown
**Effort:** XS
**Location:** `apps/mybookkeeper/frontend/src/shared/components/ui/Markdown.tsx` (added PR #792, 2026-05-29)
**Problem:** The component is correctly app-local for now (first consumer; monorepo extract-on-second-use rule). When MJH or a future app needs markdown rendering, promote by moving the file to `packages/shared-frontend/src/components/ui/Markdown.tsx` and re-exporting from `@platform/ui`.
**Recommendation:** No action until second consumer. When promoting, remove the "app-local" comment and the promotion note, add to `@platform/ui` index, update both apps' imports.

---

## Resolved (2026-05-04 tech debt PR)

- ~~[Auth] LOGIN_BLOCKED_UNVERIFIED audit event silently lost on rollback~~ — The `is_verified` branch in both MBK and MJH `totp.py` already had `await db.commit()`. Fixed the `TOTP_VERIFY_FAILURE` branch in MBK `totp.py` which was missing a commit before its raise (MJH already had it). All early-exit audit branches now commit before raising.
- ~~[Receipts] send_receipt uses txn.applicant_id across session boundary~~ — captured as `txn_applicant_id: uuid.UUID` local variable inside the phase-1 `AsyncSessionLocal()` block; both cross-boundary references updated to use the local.
- ~~[Receipts] next_number has no unit-test coverage~~ — added `TestNextNumber` integration test class in `tests/test_receipt_sequence_repo.py` with 4 cases: first call returns 1, sequential calls increment, year rollover resets to 1, different users are isolated. Tests skip on SQLite via `@pytest.mark.skipif`; run against real Postgres with `DATABASE_URL` set.

---

## Resolved (2026-04-14 audit batch 3)

- ~~[Low] as-any casts in 2 test files~~ — replaced 6 `as any` casts with typed mock factories
- ~~[Low] demo_pdf_generator.py 1452 lines~~ — split into demo_generators/ package: base.py (323), document_pdfs.py (584), tax_forms.py (566) (PR #238)
- ~~[Low] Caddyfile hardcoded home IP~~ — replaced with `{$ADMIN_ALLOWED_IP}` env var, setup.sh prompts for IP and writes systemd override

## Resolved (2026-04-14 audit batch 2)

- ~~[High] Services import ORM models directly~~ — moved construction from 4 key services (tenant, property, transaction, tax_return) into repo `create_*` functions
- ~~[Medium] TwoFactorSetup imperative API~~ — migrated to RTK Query with totpApi slice (PR #236)
- ~~[Medium] TransactionPanel.tsx 500 lines~~ — split into TransactionPanel (250) + TransactionForm (260) + TransactionDuplicateActions (63)

## Resolved (2026-04-14 audit fix)

- ~~[Critical] Chrome Extension hardcoded prod API URL and IP~~ -- API URL now configurable via chrome.storage.sync, production IP removed from manifest.json host_permissions
- ~~[High] Admin DB endpoints no organization scoping~~ -- organization_id parameter added to all bulk operations and repo queries
- ~~[High] tax_validation_service.py 1762-line god module~~ -- split into tax_validation/ package with 6 focused rule modules (income, rental, se, deduction, investment, general)

## Resolved (2026-04-13 scan)

- ~~[Critical] Chrome Extension DEV_AUTO_LOGIN with real credentials~~ -- now set to null in sidepanel.js:73
- ~~[High] CSP blocks PostHog in production~~ -- CSP in deploy/Caddyfile:7 now includes PostHog domains

---

## Resolved (2026-04-07 scan)

- ~~Repeated info-dismissed pattern across 9 pages~~ -- all 9 pages now use useDismissable hook

---

## Resolved (2026-04-03 second audit)

- ~~[Critical] bulk_soft_delete missing SQL bind parameter~~
- ~~[High] execute_readonly_query no READ ONLY enforcement~~
- ~~[High] toggle_escrow_paid accepts body: dict~~
- ~~[High] setattr without allowlist in tax_profile_repo~~
- ~~[High] Dead admin_auth function~~
- ~~[Medium] 14 bare -> list / -> dict route handler returns~~
- ~~[Medium] 3 bare list in ORM model/schema annotations~~
- ~~[Medium] Private re-exports in tax __init__~~
- ~~[Medium] Wildcard import in organization service __init__~~
- ~~[Medium] Direct db.flush() in transaction_service~~
- ~~[Low] Untyped _parse_response parameter~~
- ~~[Low] Inline import in core/auth.py~~

---

## Resolved (2026-04-03 first audit -- PRs #180-#188)

- ~~[Critical] Sentry PII leak~~ -- send_default_pii=False
- ~~[Critical] test_utils.router always registered in prod~~ -- conditional import
- ~~[High] Missing security headers~~ -- HSTS, CSP, X-Frame-Options in Caddyfiles
- ~~[High] No password reset flow~~ -- full implementation with email + rate limiting
- ~~[High] 27 untyped dict route responses~~ -- Pydantic response models
- ~~[High] auth.spec.ts shallow tests~~ -- rewritten with real flows
- ~~[High] tax-documents.spec.ts || true assertion~~ -- fixed
- ~~[High] SQL injection pattern in CLI~~ -- frozenset constant
- ~~[Medium] 9 items~~ -- all resolved
- ~~[Low] 5 items~~ -- all resolved

---

## Resolved (2026-04-02 bulk cleanup -- PRs #155-#163)

- ~~[High] TOTP route handler manages DB sessions directly~~ -- PR #156
- ~~[High] test_filter_by_property fails~~ -- PR #162
- ~~[Medium] 14 inline helper components~~ -- PR #160
- ~~[Medium] Demo E2E tests stale~~ -- PR #163
- ~~[Low] vendorRulesApi legacy naming~~ -- PR #159
- ~~[Low] typing.Any in 4 backend files~~ -- PR #157
- ~~[Low] any types in DocumentUploadZone test~~ -- PR #155
- ~~[E2E] Admin page failures~~ -- PR #161
- ~~[E2E] Chrome extension test credentials~~ -- PR #158
- ~~[E2E] Stale API URLs~~ -- PRs #158-161

---

## Resolved (2026-03-29 tech debt sweep + prior)

- ~~[Critical] Plaid webhook no signature verification~~ -- JWKS verification
- ~~[Critical] Route handlers with raw SQL/ORM queries~~ -- extracted to services
- ~~[High] 19 services import SQLAlchemy directly~~ -- moved to repos
- ~~[High] Inconsistent session management~~ -- all write paths use unit_of_work()
- ~~[High] Dead vendor_rules files~~ -- deleted
- ~~[High] Duplicate type directories~~ -- deleted
- ~~[High] Untyped dict parameters~~ -- replaced with TypedDicts
- ~~[High] Duplicate ColumnFilter/SortIndicator~~ -- extracted
- ~~[High] ManualEntryFormValues inline~~ -- reused existing
- ~~[Medium] 7 more items~~ -- all resolved
- ~~[Low] 5 more items~~ -- all resolved

---

## Suggested Agent Update

The audit instructions should add checks for:

1. **Detached ORM object serialization:** When a service returns an ORM object from within unit_of_work(), verify that Pydantic response serialization does not trigger lazy-loaded relationships after the session closes.

2. **Unvalidated request bodies:** When a route handler accepts body: dict instead of a Pydantic BaseModel, it bypasses input validation entirely.

3. **CSP drift after feature additions:** When a new third-party service is integrated, verify the Content-Security-Policy header covers the new domains.

4. **Hardcoded credentials in non-backend code:** Scan all non-Python files for patterns that look like passwords, API keys, or tokens.

5. **Admin endpoint data isolation:** When scanning admin/superuser endpoints, verify they either scope operations to a specific organization or have explicit justification for cross-org access.

## 2026-05-30 — Payment Review (rent attribution) — captured from operator session

Context: a Zelle payment from "Tushar Kapoor" ($1,600, memo "Rent") did not link to tenant "Prince Kapoor" (a relative paying — same surname, different first name; edit distance ~6 ≫ the ≤2 fuzzy threshold). Auto-match behaving as designed, but several gaps surfaced.

- [HIGH] ~~**Auto-match silently picks the FIRST tenant on duplicate names (latent wrong-attribution).**~~ **RESOLVED 2026-05-30** — `find_best_match` now detects ties (≥2 exact matches, or ≥2 fuzzy at the same smallest distance ≤2) and returns `(None, "ambiguous")`; `maybe_attribute_payment` routes that to the review queue (logged WARNING) instead of auto-confirming. Single exact/fuzzy matches unchanged. The richer "show the tied candidates with context" UX is the [DESIGN] item below. _(Original:_ `attribution_service.py::find_best_match` returned the first applicant whose `legal_name` matched and auto-confirmed; with two same-named `lease_signed` tenants it could attribute rent to the wrong one with NO review.)_

- [HIGH] ~~**"Remember for next time" is not implemented.**~~ **RESOLVED 2026-05-30** — added the `payer_alias` table (org_id, user_id, normalized_payer_name, nullable payer_handle, applicant_id FK CASCADE, source, timestamps; unique on (org, normalized name)) + migration `payeralias260530` (also widens `chk_txn_attribution_source` to admit `auto_alias`). `maybe_attribute_payment` gained a **Pass-0** alias lookup (before name matching) that auto-attributes (`attribution_source="auto_alias"`); `confirm_review` + `attribute_manually` upsert the alias. A future "Tushar Kapoor" payment now auto-attributes to Prince. Dangling-alias (deleted tenant) falls through to name matching. Frontend type union + AttributeTenantPicker display updated for the new source.

- [MED] ~~**No empty-state hint on the unmatched-rent path.**~~ **RESOLVED 2026-05-30** — `AttributionReviewItem` now has a tenant-picker sub-state machine mirroring the property picker (loading / errored / empty / ready). The empty state shows "No tenants with a signed lease yet — add one in Applicants." + a disabled Link, plus a visible "Loading tenants…" affordance on the pre-fetch tick.

- [HIGH] ~~**Picker may not surface promoted tenants.**~~ **RE-OPENED then RESOLVED 2026-05-30 (eve).** The earlier "VERIFIED — NOT A BUG" verdict was reached from a code read of `api/applicants.py:122-132` and was WRONG — the operator's live UI showed the attribute-to-tenant picker empty for a confirmed `lease_signed` tenant (Prince Kapoor, visible on the Tenants page). **Real root cause:** BOTH tenant pickers — `AttributeTenantPicker.tsx` (transaction panel) and `AttributionReviewItem.tsx` (Payment Review queue) — called `useGetApplicantsQuery({ stage: "lease_signed", limit: 200 })`, but `GET /applicants` caps `limit` at `Query(..., le=100)` (`api/applicants.py:125`). `limit=200` → **422 Unprocessable Entity** → RTK `data` undefined → `items` empty → the txn-panel picker rendered "No lease-signed tenants to link to" and the review-queue picker its error/empty state, **for every user regardless of stage**. (The "verified not a bug" check never exercised `limit=200`.) **Fix:** both pickers switched to `useGetTenantsQuery({ limit: 100 })` — the dedicated `/applicants/tenants` endpoint, same source as the Tenants page, within the cap. Regression tests added (`AttributeTenantPicker.test.tsx` pins the within-cap tenants query + renders options; `AttributionReviewItem.test.tsx` updated). The working callers (`LeaseImportDialog` `limit:100`, `ApplicantPicker` default) were always under the cap, which is why this stayed hidden.

- [DESIGN] ~~**Same-name disambiguation on the PAYER side (two different people, same name).**~~ **RESOLVED 2026-05-30 (PR3)** — the `payer_alias` unique key widened from `(org, normalized_payer_name)` to `(org, normalized_payer_name, payer_handle, applicant_id)` (migration `payerhandle260530`; `payer_handle` backfilled NULL→'' + NOT NULL so the key behaves identically on SQLite/Postgres). A name may now map to >1 tenant: extraction captures a stable sender handle (Zelle email/phone, Venmo @user, Cash App $tag — `base_prompt.py`) into the new nullable `transactions.payer_handle`, and `attribution_matcher.resolve_alias` resolves Pass-0 by handle-exact first, then name-level — a name confirmed to two tenants with no distinguishing handle returns `"ambiguous"` → review (no silent wrong-attribution), exactly the guard `find_best_match` applies to same-named tenants. `confirm_review`/`attribute_manually` seed the alias handle from the txn. `payer_handle` masked in `MBK_SENSITIVE_FIELDS`; not surfaced in the API read schema. _(The manual-link picker still shows only names; richer per-candidate context — address / lease term / contact last-4 — when ≥2 tenants tie remains a UX nicety, separate from this correctness fix.)_

Suggested grouping: ~~PR1 = empty-state hint + verify/fix picker query + refuse-to-guess-on-duplicate-names~~ **DONE 2026-05-30**; ~~PR2 = payer_alias learning~~ **DONE 2026-05-30**; ~~PR3 = stable sender-handle capture for same-name payers~~ **DONE 2026-05-30** (migration `payerhandle260530`; multi-row alias keyed on handle + ambiguity guard).

- [MED] **Auto-attribution candidate set includes ended tenants and contradicts its own docstring.** `attribution_service._get_lease_signed_applicants` (`attribution_service.py:44-59`) is documented "Fetch all **active** lease_signed applicants" but calls `applicant_repo.list_for_user(stage="lease_signed", limit=500)` with **no ended filter** — so `maybe_attribute_payment` can auto-attribute / propose a fresh rent payment to a moved-out tenant (`tenant_ended_at` set, or contract expired). The Tenants page and (now) both manual pickers use `list_tenants`, which excludes ended by default — so auto-match and manual-link now disagree on the candidate set. Decide the intended rule (almost certainly exclude ended for *new* payments) and align `_get_lease_signed_applicants` with `list_tenants`' ended filter, or document why ended must remain matchable. Separate from the 422 picker fix. _(`limit=500` vs the API's `le=100` is intentional here — it's a direct repo call, not the capped HTTP route.)_

- [LOW] **`attribution_service.py` crossed 500 LOC (492 → 522) in PR3.** Still under the 1000 hard limit and below the growth-guard's base-ref threshold for this PR, but the NEXT change that grows it will fail `check-file-size`. When that happens, extract the self-contained `_attribute_airbnb_payout` helper (~75 LOC) to a sibling module (mirrors PR2 splitting the pure matcher into `attribution_matcher.py`); the airbnb-payout tests patch `attribution_service.*` paths, so update those patch targets in the same move.

## 2026-08-30 — Test isolation: unregistered models break single-file backend runs

- [MED] **`tests/test_test_utils_routes.py` errors 17/22 when run alone: `no such table: pending_rent_receipts`.** `PendingRentReceipt` (`app/models/leases/pending_rent_receipt.py`) is not imported by any models package `__init__`, so at `conftest`'s `create_all` the table is absent from `Base.metadata` — but importing `app.main` later pulls it in via `services/leases/receipt_service.py`, so the `db` fixture's teardown loop over `metadata.sorted_tables` then tries to delete a table that was never created. Invisible in a full-suite run (some earlier module imports the model before `create_all`), which is why the suite is green; it bites `scripts/run-affected-tests.sh` whenever the admin domain is the only one selected. Fix by registering every model in the models package `__init__` (or an explicit `app/db/base.py` import block) so `create_all` and the teardown see the same set — a registry gap, not a rent-ledger issue. Reproduced on a branch with no rent-ledger code.

## 2026-10-15 — Rent reminders (feature PR)

- [MED] **No Playwright E2E for the Rent reminders card.** The PR shipped targeted unit/API/service tests only (per the task's test scope). A spec mirroring `e2e/rent-ledger.spec.ts` should seed a lease_signed tenant with a monthly schedule via `/test/seed-applicant`, set up a weekly-Sunday plan through the card, assert the preview message/amount, and click "Send email now" against a console email backend. Add it under the `rent_reminders` domain's `e2e_specs` in `scripts/test-map.json`.

- [LOW] **`rent_reminder_plans.user_id` / `rent_reminder_sends.user_id` FKs are unindexed.** Tenancy is organization-scoped and both tables index `organization_id` (and `applicant_id`), so no read path filters on `user_id`; the cost is only a sequential scan on the `ON DELETE CASCADE` when a user is deleted. Add `ix_*_user_id` if user deletion ever becomes slow or a per-user query appears.

## 2026-11-29 — Phone onboarding (feature PR)

- [LOW] **/onboarding can be reopened after it's finished, and has no way out.** Neither the website's `/onboarding` route nor the phone's `(app)/onboarding` (which mirrors it) checks `onboarding_completed`, so an owner/admin who opens it again and finishes overwrites the workspace's `tax_situations`, `dependents_count` and this year's filing status. Nothing links there, so only a typed URL or deep link reaches it. Separately, while gated, neither platform offers Sign out or Switch workspace, so an owner with a second workspace can't reach it until they answer the first one's questions. Decide whether a finished workspace should redirect away (and editing go through `PUT /tax-profile` on a settings page), and whether the gate should offer Sign out / Switch workspace; change web and phone together via the shared `needsOnboarding`.
