# LeadLoom (MarketPulse Specification)

LeadLoom is a planned B2B sales and marketing intelligence platform for a jewellery ERP provider. It follows the MarketPulse specification and is intended to use MongoDB, Express.js, React.js, Node.js, and Socket.IO.

**Current status:** Module 1 authentication, user management, and RBAC are implemented. Module 2 company and account management includes two-tier assignment, workload-count options, persisted Admin review notifications for Sales Manager-created companies, and React list/detail controls. Backend API tests run against an isolated in-memory MongoDB; a real MongoDB instance and browser end-to-end flows have not been verified in this environment.

## Scope & Build Approach
- **Full Feature Target:** All 8 core modules plus all 5 Section 12 AI capabilities are planned for inclusion before submission, with Section 12 AI features segregated into their corresponding modules as each module is developed (deterministic core functionality built first, followed by AI integration with fallback handling).
- **Logical Module Independence:** Each module is structured with clear boundaries so modules remain logically independent rather than tightly coupled.
- **Workflow & Review Loop:** Built in a tight ~1-week assessment window using Gemini (architect/reviewer) and Codex (repository executor). Codex must output a structured **Execution Report** after every prompt for review.

## 8 Modules & Mapped Section 12 AI Features
1. **Auth & User Management:** Registration, login/logout, JWT, bcrypt, RBAC (`Admin`, `Sales Manager`, `Sales Representative`, `Marketing Manager`), profile & user management.
2. **Company & Account Management:** Company CRUD/archive, Admin-to-Sales-Manager and manager-to-representative assignment, search, multi-filter, sort, pagination, company details + **12.3 Natural Language Search**.
3. **Contact & Lead Management:** Contacts per company, 7-stage leads (`New` to `Converted`/`Lost`), notes, follow-ups, conversion tracking + **12.2 AI Sales Assistant**.
4. **Website Activity & Visitor Tracking:** Demo ERP website (Homepage, Product, Pricing, About, Contact, Brochure download) + activity tracking API (`/api/activities`).
5. **Buying Intent Scoring Engine:** Backend rule scoring (`+5` to `+30`), deduplication, `0–100` score & tier (`Low Intent` `0–39`, `Medium Intent` `40–69`, `High Intent` `70–100`), score breakdown/timeline + **12.4 Advanced Intent Scoring**.
6. **Marketing Campaign Management:** Campaign CRUD/status (`Draft`, `Active`, `Completed`), audience targeting (`Jewellery`, `India`, intent threshold, company size), campaign accounts & metrics + **12.5 AI Campaign Generator**.
7. **Analytics Dashboard:** MongoDB aggregation pipelines for KPIs and charts + **12.1 AI-Powered Account Summary**.
8. **Tasks & Real-Time Notifications:** Tasks (`Pending`, `In Progress`, `Completed`, `Overdue`) + MongoDB & Socket.IO notifications.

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
```

Module 1 now adds the backend API, focused API tests, and a Vite React frontend. Later modules remain unimplemented.

## Task and Module Status

| Area | Status |
| --- | --- |
| Task-00: structure and documentation | Complete (documentation/structure verified) |
| Module 1: Auth & User Management | Implemented; role selection and senior-scoped provisioning verified by automated API tests |
| Module 2: Company & Account Management | Implemented; two-tier assignment, validated active-user options with workload counts, persisted Admin review notifications, role-scoped CRUD/archive/deletion, and React list/detail controls verified by API tests and frontend build |
| Modules 3–8 deterministic core | Not started |
| Section 12 AI capabilities | Not started |
| Dependencies and application code | Added for Module 1 |
| Local server and live MongoDB verification | Not run |

## Pre-Coding & Repository Docs
- `AGENTS.md` — Repository rules, workflow guardrails, and mandatory Codex Execution Report format.
- `docs/architecture.md` — System architecture, module boundaries, scoring rules/refresh behavior, and engineering constraints.
- `docs/database-design.md` — 9 MongoDB collections, schemas, and indexes.
- `docs/decisions.md` — accepted baseline decisions and deferred choices.
- `docs/tasks/task-00-project-structure-and-docs.md` — Task-00 scope and acceptance record.
- `docs/tasks/task-01-authentication-users-rbac.md` — Module 1 implementation record.
- `docs/tasks/task-02-company-account-management.md` — Module 2 implementation and verification record.
- `.env.example` is not present in the repository; `.gitignore` currently excludes `.env.*`, so local credentials must remain untracked and use safe local values.

## Documentation Workflow

Before each task, inspect all repository Markdown documentation. After each executed task, update this README and that task's Markdown record, then provide an Execution Report with verified commands, remaining risks, and next steps.

## Module 1 setup and use

1. Create a local `.env` with `MONGODB_URI` and `JWT_SECRET`; `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` are needed only to seed the first Admin. Optional settings include `PORT`, `JWT_EXPIRES_IN`, `CLIENT_URL`, and frontend `VITE_API_URL`. Keep credentials local; no `.env.example` template currently exists.
2. Run `npm install`.
3. Ensure MongoDB is running and start the API with `npm run dev --workspace=backend`. The backend defaults to port `5001`; set `PORT` only when you need a different port.
4. In another terminal, run `npm run seed:admin --workspace=backend` once. It is idempotent and never creates a second Admin.
5. Start the frontend with `npm run dev --workspace=frontend`, then open the Vite URL.

The API is mounted at `http://localhost:5001/api` by default: `/api/auth` provides registration, login, profile, and password endpoints, while `/api/users` is available only to Admins and Sales Managers. The frontend fallback targets that same address; use `VITE_API_URL` to override it. Public registration accepts Sales Manager, Marketing Manager, or Sales Representative, creates the chosen role as inactive, and returns no token until approval. Admins can provision all roles (subject to the single-Admin rule); Sales Managers can provision Sales Representatives only, with themselves assigned as `managerId`. The backend, not the UI, enforces active-account, role, single-Admin, self-action, and lifecycle constraints.

Run verification with `npm test --workspace=backend` and `npm run build --workspace=frontend`. The API tests use `mongodb-memory-server`; they are not a substitute for a real MongoDB deployment check.
