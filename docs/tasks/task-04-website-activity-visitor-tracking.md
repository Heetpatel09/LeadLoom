# Task-04 — Website Activity and Visitor Tracking

## Scope and confirmed decisions

Implement Module 4 activity ingestion/retrieval, a public demo ERP, visitor contact intake, and Sales Manager routing without implementing Module 5 scoring math.

- **Candidate-confirmed company matching:** Reuse an existing Company only when its normalized website host matches. If the visitor supplies no website or no host matches, create a new Company and required initial Contact.
- **Candidate-confirmed routing:** Preserve an existing active managing Sales Manager. When no manager is assigned, auto-assign if there is exactly one active Sales Manager; otherwise create a pending request and notify the least-loaded active manager. Rejection routes to the next eligible manager. If no manager remains, keep the request unassigned and notify active Admins.
- **Candidate-confirmed repeated-visit cooldown:** A returning visitor with a distinct session may generate one Repeated Visit per `SCORE_COOLDOWN_MINUTES` window (default `30`). Recording a Repeated Visit starts/resets the next window.

## Implemented backend

- Added `Activity` with visitor/session IDs, six supported event types, company reference, path, metadata, timestamp, and indexes.
- Added public/optional-auth `POST /api/activities`; it validates activity data and Company references, suppresses exact same-session event duplicates during the cooldown, and infers Repeated Visit events.
- Added authenticated `GET /api/activities` with role/company/archive scoping, event and date filters, and pagination.
- Added `/api/activities/contact` for website enquiries. It records the form activity, resolves/creates the Company and Contact, creates an approved website Lead, and compensates persisted records if downstream creation fails.
- Added `LeadAssignmentRequest` and `/api/lead-assignment-requests` endpoints for Manager/Admin review, accept/reject, fallback routing, auto-assignment, and Admin notification when unassigned.
- `Lead.assignedTo` remains reserved for Sales Representative ownership; accepting a routing request assigns the Company’s `assignedManager`.
- Activity ingestion does not award points or update Company intent scores; those belong to Module 5.

## Implemented frontend

- Added public `/demo-erp` with Home, Product, Pricing, About, Contact, brochure download, visitor/session simulator, and automatic activity tracking.
- Added Manager/Admin `/assignment-requests` inbox with Accept and Reject-and-route-next actions.
- Added website activity timeline to Company details.
- Uses the existing Charcoal, Dark Cyan, Alice Blue, Inter, and `tabular-nums` design tokens.

## Verification

- `npm test`: passed, 4 suites and 33 tests.
- `npm run build --workspace=frontend`: passed; Vite transformed 45 modules.
- No live MongoDB or browser end-to-end checks were performed.
- No lint script is configured in the backend or frontend package manifests.

## Known limitations and risks

- No `.env.example` exists; this task did not inspect or modify the tagged `.env`.
- Visitor-to-Company matching intentionally does not merge by name/email when there is no website host; this avoids false merges but may create duplicate companies.
- Public contact intake has no rate-limiting or spam mitigation configured.
- The brochure is a generated plain-text sample, not a production marketing asset.
- Multi-document cleanup is compensating logic rather than a MongoDB transaction; live-database failure modes remain unverified.
- About page views have no dedicated event type in the agreed six-event enum and are not recorded as activity.

## Execution Report

### 1. Prompt & Scope Summary

Implemented the approved Module 4 request. Read `project.md`, `AGENTS.md`, `README.md`, all existing Markdown files under `docs/`, and checked for `.env.example` (not present). The tagged `.env` was not opened. Inspected existing company/contact/lead/notification services, auth middleware, API routing, tests, and company-detail UI.

### 2. Changes Made

Added Activity and LeadAssignmentRequest models/services/controllers/routes, optional authentication for public ingestion, Company/Contact/Lead service entry points for visitor intake, persisted notifications, demo ERP and assignment-request views, activity timeline, tests, README and canonical docs updates.

### 3. Commands & Verification

- `npm test`: passed, 4 suites and 33 tests.
- `npm run build --workspace=frontend`: passed; 45 modules transformed.
- No lint script is configured.
- Live MongoDB, real credentials, production behavior, and browser flows were not tested.

### 4. Edge Cases, Risks & Assumptions

- **Verified:** Website-host matching, no/single/multiple manager routing, rejection fallback/exhaustion, activity API validation/scoping, repeated-visit cooldown behavior, and frontend production compilation passed the checks above.
- **Candidate-reported/confirmed:** Website-host matching, manager-routing ownership, and cooldown-reset rule were selected by the user during implementation.
- **Assumption:** A Company’s existing active `assignedManager` remains its owner; visitor routing does not silently overwrite it.
- **Unknown:** Public endpoint behavior under production load, spam/abuse volume, concurrent manager actions against a live database, and UI behavior in a real browser.

### 5. Explainability & Next Steps

Module 4 records normalized behavioral events but leaves scoring to Module 5. Visitor Leads are separate from the Sales Representative `assignedTo` field; assignment requests independently track Manager decisions and update the Company manager assignment only on acceptance or the one-manager auto-assignment path. Recommended next step: run the application against a disposable MongoDB and manually walk through `/demo-erp`, then validate manager fallback and the Company activity timeline in a browser.
