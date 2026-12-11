# Task-09 — Frontend and Web Design

## Scope

Implement Module 9 as a frontend-only presentation layer across existing authenticated and public views. Preserve backend routes, authorization rules, scoring behavior, and database schemas; do not add frontend dependencies.

## Implemented

- Replaced the prior compact layout with a 64px LeadLoom top bar, role-filtered 240px sidebar, profile and sign-out controls, mobile navigation, and Alice Blue workspace canvas.
- Extracted `Topbar`, `Sidebar`, and `NotificationBell`. The bell uses `SocketContext`/`/api/notifications`, shows the unread count, supports mark-read and mark-all-read actions, and links to the notification feed.
- Added reusable `StatCard`, `StatusBadge`, `DataTable`, `FilterSortToolbar`, and accessible `Modal` primitives. Applied them to dashboard KPI cards, company/contact tables, status views, and forms.
- Standardized the palette (`#484747`, `#2D898B`, `#DBEEFA`), Inter typography, elevated cards, focus states, and tabular numerals.
- Refined existing login/registration, dashboard, companies, company details, contacts, leads, tasks, campaigns, notifications, users, profile, and demo ERP views while retaining their existing service/API operations.
- Added role-ordered dashboard charts, high-intent company navigation, sticky list toolbars, company intent bars, a 14-day activity grid, and tabbed company signals/contacts/leads/activities panels.
- Added `/requests` as a frontend alias to the existing manager assignment-request workflow; retained `/assignment-requests`.
- Updated task creation's default due date to 48 hours and added the public demo's close/reopen website simulator, company-ID control, and successful-signal log based on activity API responses.

## API and scope boundaries

- No backend source files, schemas, API routes, authorization rules, scoring rules, or package manifests were changed. No dependency was added.
- Public registration continues to use the current backend contract: it submits one of the allowed requested roles, receives no JWT, and remains inactive pending administrator activation. The UI now states this explicitly.
- `/api/companies` has no unassigned-account filter. The frontend does not misrepresent filtering the current page as a complete server-side unassigned view. This remains a backend/API follow-up requiring separate approval.
- The 14-day company heatmap uses the existing Activity endpoint and its supported date filter; the existing endpoint limits each response to 100 activities.
- Demo ERP About views are not recorded as activity because the existing backend event enum has no About-page event.

## Execution Report

### 1. Prompt & Scope Summary

Implemented Task 09 for the frontend and documentation only. Inspected `project.md`, `AGENTS.md`, `README.md`, all Markdown under `docs/`, the supplied project/UI attachments, frontend source/package files, and backend route files. Updated `README.md`, `docs/architecture.md`, `docs/decisions.md`, and this task record.

### 2. Changes Made

Added the shared shell and reusable UI primitives; refined the existing public, workspace, and company-detail experiences; added the `/requests` route alias; improved role navigation and notification controls; and exposed the demo's close/reopen and event log. Existing API contracts and backend authority remain unchanged.

### 3. Commands & Verification

- `npm run build --workspace=frontend` — passed; Vite 6.4.6 transformed 89 modules and built the production bundle (331.08 kB JavaScript, 95.62 kB gzip).
- `npm test` — passed; 8 suites and 52 tests. Jest printed the configured Node experimental VM Modules warning.
- `git diff --check` — the first final check found trailing spaces in the ADR-007 Markdown lines; those spaces were removed and the check was rerun successfully.
- Live MongoDB, browser end-to-end flows, screen-reader/accessibility testing, and responsive visual inspection were not run.

### 4. Edge Cases, Risks & Assumptions

- **Verified from source:** Company details use existing company/intent/activity/contact/lead endpoints; assignment changes use the existing `PATCH /api/companies/:id` contract; notification operations remain scoped by existing APIs and Socket.IO context.
- **Candidate-reported:** Colors, typography, workspace layout, route coverage, and display expectations are from the Task 09 brief and supplied project references.
- **Assumption:** The existing browser-only session simulator and API endpoint behavior remain suitable for the educational demo.
- **Known limitation:** The unassigned company tab/filter was not implemented because no existing backend query supports it and this task prohibits changing API contracts. Activity responses are capped at 100 records per request.
- **Unknown:** Live database behavior, real browser interaction, visual fidelity on target devices, accessible keyboard/screen-reader experience, and browser delivery of pagehide session-close requests.

### 5. Explainability & Next Steps

Module 9 owns visual structure and presentation only. The client continues to send CRUD, analytics, activity, and notification operations through the same APIs; backend services remain authoritative for role access, assignment, scoring, and data. A candidate can explain the shell composition (`Topbar` + `Sidebar` + `Outlet`), reusable UI primitives, and the decision not to invent an unsupported filter. Recommended next step: run the existing application against a disposable MongoDB and perform a browser walkthrough for each role; consider the unassigned-company filter only through a separately approved API change.

## Task 09.1 — Analytics Dashboard Refinement

### Prompt & Scope Summary

Refined `/dashboard` for chart-grid balance and month-label readability. Inspected the existing dashboard and canonical Task 07/Task 09 documentation. Updated this task record, [README.md](../../README.md), and [task-07-analytics-dashboard.md](./task-07-analytics-dashboard.md). Changes remain frontend-only.

### Changes Made

- Removed the `High-intent companies` chart panel. Kept the `High Intent Accounts` KPI card.
- Placed `Sales representative performance` beside `Monthly lead generation` across role-based chart orders. The remaining final chart spans both columns at desktop widths to remove the empty trailing grid slot.
- Formatted `YYYY-MM` labels as `Jan 2026`, etc., and `MM` labels as abbreviated month names. Unexpected values fall back to the original label; missing values render empty.
- Preserved backend endpoint/aggregation response shape, role-scoped data, existing colors, Inter typography, and tabular numerals.

### Commands & Verification

- `npm run build --workspace=frontend` — passed; Vite transformed 89 modules.
- `npm test` — passed; 8 suites / 52 tests. Jest printed its configured Node experimental VM Modules warning.
- `git diff --check` — passed with no whitespace errors.
- No live MongoDB, browser visual walkthrough, or end-to-end role journey was run.

### Edge Cases, Risks & Assumptions

- **Verified:** UI source retains the `High Intent Accounts` KPI and formats supported month values without changing API usage. Unmatched string values are passed through as-is; nullish values render as an empty label.
- **Candidate-reported:** Dashboard roles, required visual tokens, and no-backend-change boundary follow the Task 09.1 request.
- **Unknown:** Browser-level visual balance and role-specific display against live records are not verified; automated tests cover backend/API behavior, not React rendering.
- The frontend still receives the `highIntentCompanies` analytics dataset from the existing API but no longer renders it as a dashboard chart.

### Explainability & Next Steps

The month formatter is display-only, so the server continues to return the same aggregation data. The KPI remains independent of the removed chart, and backend authorization/scoping still determines each role's metrics. Recommended next step: perform a browser walkthrough of the four roles if visual verification is required.

## Task 09.2 — Demo ERP Workspace Navigation

Added a role-aware link in the Demo ERP header: authenticated users see **Back to Dashboard** (`/dashboard`), and public visitors see **Workspace Sign In** (`/login`). The React Router link does not change the simulated page/session state or invoke activity tracking; existing tracking and session-finalization behavior are unchanged. No backend files, API contracts, or dependencies were changed.
