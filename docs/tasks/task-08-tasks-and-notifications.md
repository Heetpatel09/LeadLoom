# Task-08 — Task Management and Real-Time Notifications

## Scope and deferrals

Implement deterministic Core Module 8: role-scoped task management, overdue and 48-hour due-soon checks, persisted notification inbox APIs, authenticated Socket.IO delivery, domain notifications, and the task/notification workspace views. Section 12 AI capabilities remain deferred; Module 9 remains planned.

## Implemented backend

- Added the `Task` schema with due dates, lifecycle timestamps, required ownership references, and the requested query indexes. An internal, non-default-selected `statusBeforeOverdue` field preserves whether an incomplete task was Pending or In Progress when it becomes overdue.
- Added protected `/api/tasks` list/create/detail/update/delete routes and `POST /api/tasks/check-reminders`. Task filtering supports status, assignee, company, lead, escaped text search, due-date sort, and pagination.
- Admins can assign to any active user and delete tasks. Sales Managers can assign to themselves or active direct-report Sales Representatives and manage tasks in that scope. Sales Representatives create self-assigned tasks and may update status only. Marketing Managers can create/manage only self-assigned tasks. Referenced company/lead scope and cross-entity consistency are checked by backend services.
- Incomplete tasks whose due date is before now transition to Overdue. Extending an overdue task restores its previous Pending/In Progress state; completion records `completedAt`. The reminder window is 48 hours. A conditional task update claims `dueSoonNotifiedAt` before creating the notification and resets the claim if notification persistence fails.
- The server performs a startup reminder sweep and repeats it every 15 minutes using an unreferenced timer; timer setup is skipped in test mode.
- Added `/api/notifications` list/read/read-all operations. Queries and mutations are scoped to the authenticated user; list responses include filtered pagination and the user's unread count.
- Centralized notification persistence and delivery. A notification is written to MongoDB before `notification:new` is emitted to `user:<userId>`. Existing lifecycle, company-review, and lead-routing notification types remain supported. Socket.IO verifies the JWT and current active-user record before joining a private room; emission safely no-ops when the socket server is not initialized.
- Added notifications for high-intent threshold crossings, new lead assignments, lead-stage changes, due-soon tasks, and campaign enquiry goals. Existing assignment-request read/rollback operations also update connected clients' notification state.

## Implemented frontend

- Added authenticated `SocketContext`; it loads persisted notifications, connects with the current JWT, and keeps unread count/feed state current for new, read, and removed notifications.
- Added the Header Bell badge and recent-notification preview, `/tasks` with filters, assignment controls, create/edit, status actions and pagination, and `/notifications` with read/type filters, read actions, pagination, timestamps, and Company/Lead/Task/Campaign links.
- Added focused Lead and Task focus-link handling. Existing Tailwind tokens, Inter typography, and `tabular-nums` are used for counts and timestamps.

## Verification

Verified 10 December 2026:

- `npm test`: passed 8 suites / 52 tests. Tests cover assignment and record scope, overdue restoration, due-soon deduplication, notification ownership/read-all behavior, four domain triggers, and authenticated Socket.IO delivery/read updates.
- `npm run build`: passed; Vite transformed 81 modules.
- `git diff --check`: passed after removing newly introduced trailing whitespace.
- No live MongoDB or browser end-to-end checks were run. The Socket.IO test used a temporary HTTP server and the in-memory MongoDB test database.
- No lint command or frontend component-test script is configured. Root `npm test` runs the backend Jest suite.

## Verified, candidate-reported, assumptions, and unknowns

- **Verified:** The repository code, package manifests, test output, and production build confirm the implemented routes, models, UI, Socket.IO delivery, and test coverage above.
- **Candidate-reported:** The role rules, notification types, 48-hour reminder window, status names, visual tokens, and Section 12 AI deferral come from the Task 08 brief.
- **Implementation assumption:** High-intent notifications go to the Company's assigned Representative, or its managing Sales Manager when no Representative is assigned; active Admins are the fallback when the Company has no owner. Lead-stage notifications go to the assigned user, then the managing Sales Manager, then the actor. Campaign goal notifications go to the campaign creator when total campaign enquiries first cross `targetEnquiryGoal`; conversions remain a subset of enquiries.
- **Unknown:** Live MongoDB/index behavior, real deployment CORS/origin configuration, concurrent production writes, browser interaction/accessibility, and scheduled delivery under a continuously running production process remain unverified. Socket.IO requires the configured JWT secret and active user record, as does the HTTP API.
- The existing `.env.example` contained values that were not safe example placeholders. They were replaced with safe local/example placeholders; `.env` was not opened or modified. If any prior values were live credentials, rotate them.
- Installing the approved Socket.IO dependencies produced npm audit notices (27 findings in the backend workspace install output and 5 in the frontend workspace install output). No broad or forceful audit remediation was run.

## Execution report

### 1. Prompt & Scope Summary

Implemented Task 08 across backend, frontend, tests, and documentation. Read `project.md`, `AGENTS.md`, `README.md`, all existing Markdown files under `docs/`, and `.env.example`; `.env` was not opened. No separate plan/spec/task-breakdown artifacts or endpoint contract scripts were present, so the detailed Task 08 prompt was the implementation source. Updated `README.md`, canonical architecture/database/decision records, and this task record.

### 2. Changes Made

Added task and notification APIs/models/services, JWT-authenticated Socket.IO setup, persistence-first notification emission, domain notification triggers, frontend socket context and task/notification views, and focused tests. Added `socket.io` and `socket.io-client` after approval. Replaced unsafe `.env.example` values with safe placeholders; no credentials were added to source or documentation. Section 12 AI features remain deferred.

### 3. Commands & Verification

- `npm test` — final run passed 8 suites / 52 tests. An earlier full run exposed a missing import in the existing lead-assignment read flow; that regression was fixed before the final pass.
- `npm test --workspace=backend -- --runTestsByPath tests/taskNotification.test.js` — rerun passed 6 tests. The first run exposed a populated-reference lead-access comparison; the service now performs the authorization check before populating references.
- `npm run build` — final run passed; Vite transformed 81 modules.
- `git diff --check` — final result passed. An earlier run flagged trailing whitespace in `docs/decisions.md`; it was removed.
- `npm install socket.io --workspace=backend && npm install socket.io-client --workspace=frontend` — completed successfully, with the audit notices summarized above.
- No live MongoDB, manual live-server `curl` probes, lint, or browser end-to-end commands were run.

### 4. Edge Cases, Risks & Assumptions

**Verified:** API tests enforce task assignee and linked-record scopes; overdue tasks preserve/restore both incomplete states; due-soon notifications are deduplicated; notification reads cannot cross user boundaries; Socket.IO rejects invalid JWTs and emits persisted notifications to an authenticated recipient.  
**Assumptions:** Recipient selection and campaign enquiry-goal interpretation are described above. The app expects the existing API/JWT configuration and the `VITE_SOCKET_URL` example setting or its localhost fallback.  
**Risks/unknowns:** Live database index creation and production concurrency are unverified. No browser validation was performed. Rotate any prior `.env.example` values if they were valid credentials.

### 5. Explainability & Next Steps

MongoDB is authoritative for notification state; Socket.IO only reduces delivery latency for connected users. Task status is deterministic and server-derived, while `statusBeforeOverdue` preserves the prior incomplete state. The reminder marker prevents repeat alerts; MongoDB-backed API reads recover notifications for offline users. Recommended next step: review the API/test evidence, then walk through Admin, Sales Manager, Sales Representative, and Marketing Manager flows against a disposable MongoDB instance in a browser. Section 12 AI work should remain deferred until this module is accepted.
