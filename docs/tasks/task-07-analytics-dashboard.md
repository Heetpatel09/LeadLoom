# Task-07 — Analytics Dashboard (Deterministic Aggregation Core)

## Scope and deferrals

Implement Module 7 as a read-only analytics layer over the existing Company, Contact, Lead, Campaign, CampaignAccount, and User collections. The work adds no collection and does not mutate domain records. Section 12.1 AI-Powered Account Summary remains deferred until the core modules are complete.

## Implemented backend

- Added protected `GET /api/analytics/dashboard`, available to Admin, Sales Manager, Sales Representative, and Marketing Manager; invalid roles are rejected with `403` and unauthenticated requests return `401`.
- Added MongoDB aggregation facets/lookups for eight KPI values and six chart datasets: lead stage, company industry, monthly lead generation, campaign performance, top high-intent companies, and Sales Representative performance.
- `Total Leads` counts Pending and Approved leads where permitted. Marketing Managers see Approved leads only; Sales Representatives see their own assigned leads at assigned active companies; Sales Managers see approved leads for managed active companies and pending leads assigned to their direct reports.
- Conversion rate is converted leads divided by scoped total leads, including pending leads in the denominator, or zero when there are no leads. Revenue Pipeline sums estimated values for leads whose stage is neither Converted nor Lost.
- Admin company, contact, and lead analytics include archived records. All other roles use non-archived company scope. Campaign analytics follow campaign visibility and exclude archived company associations, including for Admins.
- The high-intent dataset returns at most three companies with an exact company ID and intent metadata. The dashboard links to `/companies` with company, intent-tier, and archive filters; the company list applies those filters server-side.

## Implemented frontend

- Added protected `/dashboard` with all eight API-backed KPI cards and the analytics datasets rendered as compact responsive bar/list charts. The dashboard initially included the high-intent company selector; Task 09.1 removes that chart panel while retaining the `High Intent Accounts` KPI. The API response and its six chart datasets are unchanged.
- Added Dashboard navigation and a light workspace shell with desktop sidebar and mobile navigation. Dashboard metrics use tabular numerals; shared Charcoal, Dark Cyan, Alice Blue, and Inter design tokens are used.
- Pipeline values are formatted as grouped numbers without a currency symbol because the Lead schema does not define a currency unit.

## Task 09.1 frontend refinement

Verified 11 December 2026: `/dashboard` no longer renders a `High-intent companies` chart panel. The separate `High Intent Accounts` KPI remains in the top summary grid. The frontend formats `YYYY-MM` values as short month names plus year (for example, `Jan 2026`) and `MM` values as short month names; unrecognized or missing values safely fall back to their original/empty label. No backend aggregation or API response shape changed.

The five remaining chart panels are role-ordered with `Monthly lead generation` beside `Sales representative performance`; the final panel spans both desktop grid columns to avoid an empty trailing slot. The existing role-scoped performance dataset and all design tokens remain unchanged.

Task 09.1 verification: `npm run build --workspace=frontend` passed (89 modules transformed), `npm test` passed 8 suites / 52 tests, and `git diff --check` passed. No live MongoDB or browser end-to-end/visual check was run.

## Verification

The focused `backend/tests/analytics.test.js` suite covers authentication/role rejection, all KPI and chart outputs, pending-lead inclusion, archived and assigned-record scope, campaign visibility, company filter links, zero-lead conversion-rate safety, and the twelve-month series.

Workspace verification:

- `npm test`: passed, 7 suites / 46 tests. Jest emitted the configured Node experimental VM Modules warning.
- `npm run build`: passed; Vite transformed 49 modules.
- `git diff --check`: passed with no output or whitespace errors.
- Live MongoDB and browser end-to-end checks: not run.

## Verified, candidate-reported, assumptions, and unknowns

- **Verified:** Analytics uses database records and aggregates; the endpoint performs server-side authentication and role checks. The analytics report and task-specific tests provide the exact calculation and scope cases.
- **Candidate-reported:** Role names, pending lead denominator behavior, high-intent definition, UI tokens, and Section 12.1 deferral are requirements supplied in Task 07.
- **Assumption:** A high-intent company is defined by persisted `intentScore >= 70`, matching the documented intent tier threshold. Archived records remain visible to Admin analytics due the full-access rule; other roles retain the active company scope used by their existing services.
- **Unknown:** Production query latency/cardinality, behavior on a live MongoDB deployment, actual lead-value currency, and visual/accessibility behavior in a real browser. The UI displays pipeline numbers in the value unit stored on each Lead rather than guessing a currency.

## Execution report

### 1. Prompt & Scope Summary

Implemented Task 07 backend aggregation, route/controller, dashboard UI, company filter integration, focused API tests, and documentation. Read the required project/architecture/database/decision/task Markdown, checked for `.env.example` (not present), inspected the supplied dashboard reference, and did not open or modify `.env`.

### 2. Changes Made

See the backend and frontend sections above. `README.md` and this task record were updated; `docs/architecture.md` now marks deterministic Module 7 complete and records its role boundaries. No new dependencies or database schemas were introduced.

### 3. Commands & Verification

- `npm test` — exit 0; `Test Suites: 7 passed, 7 total`; `Tests: 46 passed, 46 total`.
- `npm run build` — exit 0; Vite 6.4.6 transformed 49 modules and completed the production build.
- `git diff --check` — exit 0; no output.
- No lint command is configured in the workspace packages. Live MongoDB and browser E2E checks were not run.

### 4. Edge Cases, Risks & Assumptions

See the verified/unknown notes above. Aggregation results reflect current record links and persisted approval/intent values. Campaign association metrics are limited to non-archived companies to preserve Module 6 visibility. No live MongoDB or browser verification is claimed.

### 5. Explainability & Next Steps

The backend scopes company IDs first, then computes each module’s metrics in MongoDB. The lead aggregate includes pending records for authorized roles before both total and converted counts are grouped, so the conversion denominator cannot silently omit pending leads. Recommended next step: review the API/test evidence and approve a live-database/browser walkthrough; Section 12.1 remains deferred.
