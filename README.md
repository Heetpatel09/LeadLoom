# LeadLoom

LeadLoom is a planned B2B sales and marketing intelligence platform for a jewellery ERP provider. It follows the MarketPulse specification and is intended to use MongoDB, Express.js, React.js, Node.js, and Socket.IO.

**Current status:** Deterministic Core Modules 1–8 are implemented. Module 1 provides authentication, user management, and RBAC. Module 2 provides company/account management, two-tier assignment, persisted Admin review notifications, and React list/detail controls. Module 3 provides contacts, leads, mandatory initial company contacts, inline company creation, pending representative lead approval/rejection, and role-scoped React views. Module 4 provides the public demo ERP, activity ingestion/retrieval, visitor enquiry intake, and persistent Sales Manager routing requests. Module 5 applies deterministic intent points only when an activity session is finalized, preserves the last score after cooldown expiry, and resets the scoring cycle when later activity is finalized. Module 6 provides deterministic campaign CRUD, role-scoped read access, active-company audience matching/selection, campaign-account attribution counters, and server-calculated campaign metrics. Module 7 provides a protected, read-only MongoDB analytics endpoint with eight KPIs and six chart datasets; the dashboard displays five chart panels, keeps the High Intent Accounts KPI, and formats monthly labels. Module 8 provides scoped task management, persisted notifications, authenticated private Socket.IO delivery, and task/notification views. Module 9 implements the shared responsive workspace shell, role-filtered navigation, notification actions, reusable UI primitives, and polished layouts for the existing workspace/public views without changing backend contracts or schemas; the Demo ERP header links authenticated users to the dashboard and public visitors to sign-in. All Section 12 AI extensions remain deferred; a live MongoDB instance and browser end-to-end flows have not been verified.

**Task 06 verification (10 December 2026):** `npm test` passed 6 suites / 42 tests. `npm run build` passed and transformed 48 modules. `git diff --check` passed. No live MongoDB or browser end-to-end verification was performed.

**Task 07 verification (10 December 2026):** `npm test` passed 7 suites / 46 tests. `npm run build` passed and transformed 49 modules. `git diff --check` passed. Live MongoDB and browser end-to-end checks were not run; details are in [docs/tasks/task-07-analytics-dashboard.md](docs/tasks/task-07-analytics-dashboard.md).

**Task 08 verification (10 December 2026):** `npm test` passed 8 suites / 52 tests. `npm run build` passed and transformed 81 modules. `git diff --check` passed. No live MongoDB or browser end-to-end checks were run; details are in [docs/tasks/task-08-tasks-and-notifications.md](docs/tasks/task-08-tasks-and-notifications.md).

**Task 09 verification (11 December 2026):** `npm run build --workspace=frontend` passed. `npm test` passed 8 suites / 52 tests. `git diff --check` passed. No live MongoDB or browser end-to-end checks were run; details and known API boundaries are in [docs/tasks/task-09-frontend-web-design.md](docs/tasks/task-09-frontend-web-design.md).

**Task 09.1 verification (11 December 2026):** The dashboard no longer displays the High-intent companies chart panel; the High Intent Accounts KPI remains. Monthly lead labels now use abbreviated month names with year when available, and representative performance is paired with monthly generation. `npm run build --workspace=frontend` passed (89 modules), `npm test` passed 8 suites / 52 tests, and `git diff --check` passed. No browser visual walkthrough or live MongoDB check was run; details are in [docs/tasks/task-09-frontend-web-design.md](docs/tasks/task-09-frontend-web-design.md).

**Task 09.2 verification (11 December 2026):** Added Demo ERP header navigation to `/dashboard` for authenticated users and `/login` for public visitors. `npm run build --workspace=frontend`, `npm test`, and `git diff --check` passed. No browser interaction check was run; details are in [docs/tasks/task-09-frontend-web-design.md](docs/tasks/task-09-frontend-web-design.md).

## Scope & Build Approach
- **Full Feature Target:** The deterministic eight core modules are implemented. The five Section 12 AI capabilities remain deferred, and **Module 9 (Frontend and Web Design)** is planned to cover webpage layout modifications without altering backend business logic or database schemas unless explicitly needed.
- **Logical Module Independence:** Each module is structured with clear boundaries so modules remain logically independent rather than tightly coupled.
- **Workflow & Review Loop:** Built in a tight ~1-week assessment window using Gemini (architect/reviewer) and Codex (repository executor). Codex must output a structured **Execution Report** after every prompt for review.

## Modules & Mapped Section 12 AI Features
1. **Auth & User Management:** Registration, login/logout, JWT, bcrypt, RBAC (`Admin`, `Sales Manager`, `Sales Representative`, `Marketing Manager`), profile & user management.
2. **Company & Account Management:** Company CRUD/archive, Admin-to-Sales-Manager and manager-to-representative assignment, search, multi-filter, sort, pagination, company details + **12.3 Natural Language Search**.
3. **Contact & Lead Management:** Contacts per company, 7-stage leads (`New` to `Converted`/`Lost`), notes, follow-ups, conversion tracking + **12.2 AI Sales Assistant**.
4. **Website Activity & Visitor Tracking:** Demo ERP at `/demo-erp` (Homepage, Product, Pricing, About, Contact, Brochure download), activity API (`/api/activities`), visitor contact-to-lead flow, and manager routing requests (`/api/lead-assignment-requests`).
5. **Buying Intent Scoring Engine:** Backend rule scoring (`+5` to `+30`), deduplication, `0–100` score & tier (`Low Intent` `0–39`, `Medium Intent` `40–69`, `High Intent` `70–100`), score breakdown/timeline + **12.4 Advanced Intent Scoring**.
6. **Marketing Campaign Management:** Campaign CRUD/status (`Draft`, `Active`, `Completed`), audience targeting (`Jewellery`, `India`, intent threshold, company size), campaign accounts & metrics + **12.5 AI Campaign Generator**.
7. **Analytics Dashboard:** MongoDB aggregation pipelines for KPIs and charts + **12.1 AI-Powered Account Summary**.
8. **Tasks & Real-Time Notifications:** Scoped task CRUD, overdue/due-soon reminders, persisted notifications, JWT-authenticated Socket.IO user rooms, and `/tasks` and `/notifications` views.
9. **Frontend and Web Design:** Shared authenticated shell, role-filtered navigation, live notification dropdown, reusable data primitives, and consistent views over the existing APIs. No backend RBAC, scoring, API contract, or schema changes.

## UI Tokens

- Charcoal: `#484747`
- Dark Cyan: `#2D898B`
- Alice Blue: `#DBEEFA`
- Typography: Inter, with tabular numerals for metrics.

## Module 9 workspace

The authenticated routes render under a 64px white top bar, a 240px role-filtered sidebar, and an Alice Blue workspace canvas. Existing public login, registration, and demo ERP views remain public. The UI consumes existing APIs; backend routes remain authoritative for permissions and data scope. List pages use pinned filter toolbars and independently scrollable table regions, while company details include the 14-day activity grid, intent score/breakdown, contacts, leads, and activity panels.

`/requests` is a frontend route alias for the existing manager assignment-request API and retains `/assignment-requests` for compatibility. The existing company-list API does not expose an unassigned-account filter, so Module 9 does not simulate one using only the currently loaded page.

## Directory Map

```text
backend/
  src/{config,models,controllers,services,routes,middleware,utils,scripts}/
  tests/
frontend/
  src/{components,context,pages,services,hooks}/
docs/
  architecture.md
  database-design.md
  decisions.md
  tasks/task-00-project-structure-and-docs.md
  tasks/task-01-authentication-users-rbac.md
  tasks/task-02-company-account-management.md
  tasks/task-03-contact-lead-management.md
  tasks/task-04-website-activity-visitor-tracking.md
  tasks/task-05-intent-scoring-engine.md
  tasks/task-08-tasks-and-notifications.md
  tasks/task-09-frontend-web-design.md
