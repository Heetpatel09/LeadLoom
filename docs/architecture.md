# LeadLoom — System Architecture

## Scope and status

This architecture record tracks LeadLoom against the MarketPulse specification. Deterministic Modules 1–8 (authentication/users/RBAC, companies/accounts, contacts/leads, website activity/visitor tracking, intent scoring, marketing campaigns, analytics, and tasks/notifications) are implemented. Module 9 (**Frontend and Web Design**) is implemented as a frontend-only presentation layer over the existing APIs. Section 12 AI integrations remain deferred.

## System shape

The planned system has four independently deployable concerns:

1. **React client and demo ERP website** — a shared responsive authenticated workspace shell plus public/demo pages that submit website activity through existing APIs.
2. **Express API** — authentication, authorization, deterministic domain rules, CRUD endpoints, aggregation endpoints, and input validation.
3. **MongoDB** — the ten persisted collections described in [database-design.md](database-design.md).
4. **Socket.IO notification channel** — authenticated real-time delivery for persisted notifications; MongoDB remains the source of truth and Socket.IO is never the only record of an important event.

Secrets and database connectivity remain server-side. The client consumes API responses and must not calculate authoritative scores, RBAC decisions, or dashboard metrics.

## Logical module boundaries

| Module | Owns | Interface boundary | AI capability after deterministic core |
| --- | --- | --- | --- |
| 1. Auth & User Management | identity, session, user lifecycle, RBAC | authenticated actor and role/active-state checks | None specified |
| 2. Company & Account Management | companies, assignment, archive/search/filter | company queries and validated mutations | 12.3 Natural Language Search |
| 3. Contact & Lead Management | contacts, leads, notes, approvals, follow-ups | company/contact/user references are validated | 12.2 AI Sales Assistant |
| 4. Activity & Visitor Tracking | demo ERP events, visitor intake, activity retrieval, manager routing requests | normalizes activity and delegates Company/Contact/Lead writes to their services | None specified |
| 5. Buying Intent Scoring | scoring, cooldown, deduplication, score timeline | consumes persisted eligible activities on explicit session finalization | 12.4 Advanced Intent Scoring (deferred) |
| 6. Marketing Campaigns | campaigns, audience selection, campaign accounts, deterministic performance metrics | uses the Company service boundary for active-company matching and role-scoped company visibility; does not own company records | 12.5 AI Campaign Generator (deferred) |
| 7. Analytics Dashboard | server-side KPI/chart aggregations | read-only, role-scoped aggregation over domain collections | 12.1 AI-Powered Account Summary (deferred) |
| 8. Tasks & Notifications | scoped tasks, persisted notifications, reminder checks, socket delivery | subscribes to domain events through explicit notification service calls | None specified |
| 9. Frontend and Web Design | shared responsive application shell, role-filtered navigation, reusable presentation primitives, and existing workspace page layouts | consumes existing API contracts; backend remains authoritative for authorization and data scope | None specified |

Modules may reference stable identifiers owned by another module, but may not duplicate another module's rules or mutate its records indirectly. Cross-module effects (for example, a lead assignment notification) should pass through a narrow service/event boundary. Module 9 modifies frontend webpage layouts over existing views and does not alter backend business rules, RBAC, API contracts, or database schemas. It uses the `#484747`, `#2D898B`, and `#DBEEFA` palette with Inter typography and tabular numerals.

The authenticated workspace uses a 64px white top bar, role-filtered 240px sidebar, and Alice Blue canvas. Shared primitives cover KPI cards, semantic badges, data tables, sticky filter/sort toolbars, and modal dialogs. `/requests` is a frontend alias for the existing manager assignment-request workflow; `/assignment-requests` remains supported. Company details compose existing Company, intent, Activity, Contact, and Lead reads into the account view. The Company list API does not currently support an unassigned-account filter; the UI does not approximate one client-side.

The public demo ERP at `/demo-erp` posts visitor events to Module 4. Activity ingestion stores normalized events and does not calculate Module 5 intent points. On page close or explicit simulated session completion, the client sends a keepalive session-finalization request; Module 5 deduplicates and scores the session's company-linked activities on the backend. Visitor enquiries resolve a Company by exact normalized website host; new companies are created with their required initial Contact, and Leads are created through the Module 3 service boundary. Sales Manager routing state is persisted separately, with notification records for pending requests and unassigned fallback.

## RBAC and data scoping

- Roles are `Admin`, `Sales Manager`, `Sales Representative`, and `Marketing Manager`. The two manager roles are peers.
- `Marketing Manager` does not manage Sales Representative accounts and cannot approve their leads.
- Public registration accepts `Sales Manager`, `Marketing Manager`, or `Sales Representative`; each selected role is created inactive and registration returns `201` without a JWT while awaiting approval.
- Exactly one Admin may exist. An initial active Admin is created through the seed script; after that Admin is deleted, the seed script must be rerun.
- Admins may provision all roles, subject to the single-Admin rule. Sales Managers may create and delete Sales Representatives only, and newly created representatives are assigned to their creating Sales Manager. Marketing Managers cannot manage Sales Representative accounts. No user may deactivate or delete their own account, except the single Admin as explicitly allowed by the business rule.
- Sales Representatives may read only non-archived companies assigned to them. Server-side queries, not UI filtering, enforce this rule.
- Company assignment is two-tier: Admins set the managing `assignedManager` to an active Sales Manager; that Sales Manager may set `assignedTo` only to an active Sales Representative whose `managerId` matches the manager. Changing the managing Sales Manager clears the previous representative assignment.
- Company mutation is role-scoped: Marketing Managers are read-only for non-archived companies, Sales Representatives may update only assigned non-archived companies, Sales Managers may manage only companies whose `assignedManager` is themselves and may request deletion of their archived companies, and Admins retain full access. A deletion request locks further non-Admin mutation.
- Archived companies require archive-first lifecycle handling. A deletion request locks further mutation to Admin approval; hard deletion requires Admin action after cross-record cleanup.
- Admins and Sales Managers may create companies; a Sales Manager-created company is automatically assigned to that manager and a persisted `COMPANY_REVIEW_REQUESTED` notification is created for active Admins. Sales Representatives cannot create companies. A lead created by a Sales Representative remains pending until a permitted manager approves or rejects it.
- The protected company assignment-options endpoint returns active Sales Managers to Admins and active direct-report Sales Representatives to Sales Managers, including server-calculated company assignment counts. Counts include archived assigned companies.
- `/api/analytics/dashboard` is protected and read-only. Admin analytics include archived records; Sales Managers see active records for companies they manage; Sales Representatives see active records for companies assigned to them and only their own assigned leads; Marketing Managers see active companies and approved leads only. Pending leads are included for Admins and permitted Sales roles in total-lead and conversion-rate calculations.
- Analytics groups lead stages and monthly generation, companies by industry, campaign-account performance, high-intent companies, and Sales Representative performance in MongoDB. Campaign metrics for Sales roles include only visible company associations; archived company associations are excluded from campaign performance. The dashboard renders all values from this endpoint and links a selected high-intent company to the matching `/companies` filters.
- Before hard deletion, linked records must be reassigned or cleared. Deactivation keeps the user record and creates an immediate-senior notification (`managerId` when present; otherwise the appropriate Sales Manager or Admin).

## Deterministic intent scoring

| Activity | Points |
| --- | ---: |
| Homepage Visit | +5 |
| Product Page Visit | +10 |
| Pricing Page Visit | +20 |
| Brochure Download | +15 |
| Contact Form Submission | +30 |
| Repeated Website Visits | +10 |

Scores are clamped to `0–100`: `0–39` is Low Intent, `40–69` Medium Intent, and `70–100` High Intent. Activity points are not applied while a session is active. The explicit `POST /api/activities/session-close` endpoint applies eligible company-linked events once per company/session; matching duplicate events are suppressed using company, session, event type, and page. The Company stores its persisted score, tier, active-cycle breakdown, last activity/scored times, and processed session IDs; Activity records capture their credited points and cycle for an explainable chronological timeline.

`SCORE_COOLDOWN_MINUTES` defaults to `30` and accepts `0` to disable retention between completed cycles. Expiry alone does not clear or recompute a stored score. The first later activity session is scored against a fresh zero baseline when finalized; until that finalization, the previous score and tier remain stored. A repeated close is idempotent, and further activity for an already finalized company/session is rejected. Module 4 infers a `Repeated Visit` when the same visitor starts a distinct session after a prior visit and applies the same cooldown setting.

The deterministic Module 5 core is implemented. Section 12.4 Advanced Intent Scoring remains deferred until the eight core modules are complete; it must not alter deterministic score ownership, authorization, or fallback behavior.

## Deterministic campaign management

Module 6 owns `/api/campaigns`, `Campaign`, and `CampaignAccount`. Admins and Marketing Managers may create/update/archive campaigns, change status, preview matching companies, select accounts, add all matches, and maintain campaign-attributed enquiry/conversion counters. Sales Managers and Sales Representatives have read-only campaign access, with campaign visibility and account metrics restricted to associations for their active, non-archived companies. Company criteria and ownership checks stay inside the Company service boundary; campaign selection cannot attach archived or out-of-scope companies.

Campaign KPIs are computed from persisted CampaignAccount and Contact records. `enquiriesCount` and `convertedLeadsCount` are explicit campaign-attributed counters because Lead records have no campaign reference; conversion rate is converted leads divided by enquiries, and is zero when enquiries are zero. Section 12.5 AI Campaign Generator remains deferred until the deterministic core is verified and all eight core modules are complete.

## Task management and notification delivery

`/api/tasks` and `/api/notifications` are protected APIs. Admins may manage and assign tasks to any active user. Sales Managers are limited to themselves and their direct-report Sales Representatives; Sales Representatives may create self-assigned tasks and change only status on their tasks; Marketing Managers may manage only their own self-assigned tasks. Task-company and task-lead references are validated through their owning services, including archive and actor scope checks, and a supplied lead must belong to a supplied company.

Tasks store `Pending`, `In Progress`, `Completed`, or `Overdue`. Incomplete tasks whose due date is in the past transition to `Overdue`; an internal prior-status field lets a task return to `Pending` or `In Progress` if its date is extended. Completing a task records `completedAt`. Incomplete tasks due from now through the next 48 hours receive one `TASK_DUE_SOON` notification, tracked by `dueSoonNotifiedAt`. A startup sweep and an unreferenced 15-minute server interval cover existing tasks; automated tests do not start the server timer.

The notification service persists each notification before emitting `notification:new` to the recipient's `user:<userId>` room. Socket connections validate the existing JWT and active User record before joining a room. Existing lifecycle, company-review, and lead-routing notification types remain supported. Domain triggers notify the assigned company owner at the high-intent threshold, new lead assignees, the lead owner on stage changes, and the campaign creator when enquiry counts first cross the configured goal. If an unassigned high-intent company has no owner, active Admins are notified. Notification list and read operations are always scoped to the authenticated user.

## AI boundary and fallback behavior

Each mapped AI feature sits behind a validated backend service. Core CRUD, RBAC, scoring, deduplication, aggregation, and notification persistence must continue if an LLM is unavailable, invalid, slow, or returns unusable output. AI output must be schema-validated, attributed as generated, and never bypass authorization or directly write authoritative records without deterministic validation and user-approved workflow.

## API-first delivery rules

Build and independently verify backend endpoints before attaching React views. Validate ObjectIds, reject unauthorized mutations, handle missing records predictably, and generate dashboard values from MongoDB aggregations rather than hardcoded numbers. Modules 1–8 have focused automated API tests using in-memory MongoDB; live MongoDB and browser end-to-end checks remain unverified.
