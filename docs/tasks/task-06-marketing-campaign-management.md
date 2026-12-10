# Task-06 — Marketing Campaign Management (Deterministic Core)

## Scope

Implement Module 6 campaign CRUD, deterministic audience matching and selection, campaign-account attribution, metrics, role-scoped read access, and `/campaigns` and `/campaigns/:id` views. Defer Section 12.5 AI Campaign Generator.

## Implemented backend

- Added `Campaign` and `CampaignAccount` models with the requested fields, validation, timestamps, unique campaign/company association index, and supporting indexes.
- Added protected `/api/campaigns` routes for status/search/archive-filtered listing, creation, details, edits, status changes, archive/restore, archived hard deletion, audience preview, selected/all-matching account selection, campaign-account metric updates, and account removal.
- Admins and Marketing Managers have campaign write/audience control. Sales Managers and Sales Representatives are read-only and see campaigns/accounts only where the company association is within their active, non-archived company scope.
- Company audience filters and ownership/archive scoping are implemented in `companyService`; matching uses case-insensitive exact industry/location, selected company sizes, and minimum intent score.
- CampaignAccount selection is idempotent and only accepts active, non-archived, permitted companies. Campaign-account metrics enforce non-negative integer counters and do not allow converted leads to exceed enquiries.
- Campaign metrics are calculated from persisted CampaignAccount and Contact records. Campaign-attributed enquiry/conversion counts use CampaignAccount counters because existing Lead records have no campaign reference. Conversion rate is converted leads divided by enquiries (0 when the denominator is zero).
- Errors use the existing safe JSON error middleware; route parameters are validated as ObjectIds.

## Implemented frontend

- Added `/campaigns` with status/search/archive filters, role-gated create/edit/archive actions, audience criteria, paged candidate preview, individual selection, and “Add selected” / “Add all matching” actions.
- Added `/campaigns/:id` with campaign criteria, status controls, tabular-numeric KPI cards, associated campaign accounts, and role-gated attribution counter/removal controls.
- Added campaign API helpers, protected routes, and navigation; UI uses existing Inter and Charcoal, Dark Cyan, Alice Blue, and `tabular-nums` tokens.
- Section 12.5 was not implemented.

## Verification

Verified 10 December 2026:

- `npm test`: passed, 6 suites / 42 tests. Campaign tests cover audience filtering, archive eligibility, selected/all-matching idempotency, KPI aggregation, role-based writes and scoped reads, input errors, status/search filters, and archived deletion lifecycle.
- `npm run build`: passed; Vite transformed 48 modules.
- `git diff --check`: passed.
- No live MongoDB or browser end-to-end verification was performed.

## Risks and assumptions

- **Verified:** automated API tests run with `mongodb-memory-server`; frontend production bundle compiles.
- **Task-specified:** Module 6 is deterministic, marketing/admin own writes, sales roles are read-only/scoped, and Section 12.5 remains deferred.
- **Assumption:** Conversion rate uses converted leads divided by campaign enquiries. The denominator is explicit in the API result and UI label.
- **Attribution limit:** Campaign enquiry/conversion counters are maintained by campaign-specific operations; generic Leads cannot be attributed automatically without a campaign reference. Counters are manually set by Marketing Managers/Admins in the detail view.
- **Unknown:** behavior against a live MongoDB deployment, concurrent production load, and browser interaction/accessibility have not been verified. Hard deletion removes CampaignAccount links after archive; cross-document deletion is not transactional.

## Execution report

### 1. Prompt & Scope Summary

Implemented Task 06 as requested. Read `project.md`, `AGENTS.md`, `README.md`, all existing Markdown files under `docs/`, and inspected the backend company/auth/lead patterns, the tagged `intentScoringService.js`, the frontend route/layout/API patterns, and existing tests. Updated the required [README.md](../../README.md), this Task-06 record, and canonical architecture, database, and decisions documents.

### 2. Changes Made

Added Campaign and CampaignAccount models, campaign service/controller/routes, company-service audience matching, API tests, frontend API helpers and campaign list/detail views, protected routes and navigation. Documentation now records access boundaries, eligibility, attribution counters, conversion-rate definition, and Section 12.5 deferral.

### 3. Commands & Verification

- `npm test` — passed: 6 suites, 42 tests.
- `npm run build` — passed: Vite transformed 48 modules.
- `git diff --check` — passed with no whitespace errors.
- Live MongoDB, browser end-to-end, and deployment checks were not run.

### 4. Edge Cases, Risks & Assumptions

**Verified:** The tests cover selected and bulk idempotent additions, non-archived eligibility, sales-role scope, denied mutations, metrics, invalid criteria/IDs, status/search filters, and archive-before-delete.  
**Candidate-reported:** Role policy, campaign criteria, deterministic-core-first sequencing, and deferral of Section 12.5 are from the task requirements.  
**Assumption:** Conversion rate uses `convertedLeadsCount / enquiriesCount`; only campaign-attributed counters are used for these metrics because Leads lack campaign attribution.  
**Unknown:** Live MongoDB index creation/concurrent writes, production data behavior, browser layout/accessibility, and end-to-end role journeys.

### 5. Explainability & Next Steps

Company remains the owner of archival and assignment rules; Campaign asks the Company service for eligible, role-scoped records. CampaignAccount is the attribution boundary and unique index makes duplicate selection safe. Campaign KPIs are server-calculated. Recommended next step: test the four role journeys and audience actions against a disposable MongoDB instance in a browser before production use.
