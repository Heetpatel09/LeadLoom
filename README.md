# LeadLoom

LeadLoom is a planned B2B sales and marketing intelligence platform for a jewellery ERP provider. It follows the MarketPulse specification and is intended to use MongoDB, Express.js, React.js, Node.js, and Socket.IO.

**Current status:** Modules 1–7 are implemented. Module 1 provides authentication, user management, and RBAC. Module 2 provides company/account management, two-tier assignment, persisted Admin review notifications, and React list/detail controls. Module 3 provides contacts, leads, mandatory initial company contacts, inline company creation, pending representative lead approval/rejection, and role-scoped React views. Module 4 provides the public demo ERP, activity ingestion/retrieval, visitor enquiry intake, and persistent Sales Manager routing requests. Module 5 applies deterministic intent points only when an activity session is finalized, preserves the last score after cooldown expiry, and resets the scoring cycle when later activity is finalized. Module 6 provides deterministic campaign CRUD, role-scoped read access, active-company audience matching/selection, campaign-account attribution counters, and server-calculated campaign metrics. Module 7 provides a protected, read-only MongoDB analytics endpoint and a live dashboard with eight KPIs, six chart datasets, and role-scoped high-intent company links. Section 12.1 AI-Powered Account Summary, Section 12.4 Advanced Intent Scoring, and Section 12.5 AI Campaign Generator remain deferred until all eight core modules are complete. Backend API tests use isolated in-memory MongoDB; a live MongoDB instance and browser end-to-end flows have not been verified. Module 9 (**Frontend and Web Design**) remains planned.

**Task 06 verification (10 December 2026):** `npm test` passed 6 suites / 42 tests. `npm run build` passed and transformed 48 modules. `git diff --check` passed. No live MongoDB or browser end-to-end verification was performed.

**Task 07 verification (10 December 2026):** `npm test` passed 7 suites / 46 tests. `npm run build` passed and transformed 49 modules. `git diff --check` passed. Live MongoDB and browser end-to-end checks were not run; details are in [docs/tasks/task-07-analytics-dashboard.md](docs/tasks/task-07-analytics-dashboard.md).

## Scope & Build Approach
- **Full Feature Target:** All 8 core modules plus all 5 Section 12 AI capabilities and **Module 9 (Frontend and Web Design)** are planned for inclusion, with core modules built first, Section 12 AI features handled according to project decisions, and Module 9 covering frontend webpage layout modifications without altering backend business logic or database schemas unless explicitly needed.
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
8. **Tasks & Real-Time Notifications:** Tasks (`Pending`, `In Progress`, `Completed`, `Overdue`) + MongoDB & Socket.IO notifications.
9. **Frontend and Web Design:** Modifying frontend webpage layouts across existing views while keeping backend logic, RBAC, and database schemas intact unless explicitly approved.

## UI Tokens

- Charcoal: `#484747`
- Dark Cyan: `#2D898B`
- Alice Blue: `#DBEEFA`
- Typography: Inter, with tabular numerals for metrics.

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
  tasks/task-09-frontend-web-design.md
