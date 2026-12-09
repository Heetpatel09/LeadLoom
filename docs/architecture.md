# LeadLoom — System Architecture

## Scope and status

This is the Task-00 architecture baseline for LeadLoom, using the MarketPulse specification. Module 1 authentication, user management, RBAC, and its React views and Module 2 company/account management have since been implemented; Module 9 (**Frontend and Web Design**, modifying frontend webpage layouts) has been added to the plan, while the remaining modules, real-time service, and AI integrations remain planned.

## System shape

The planned system has four independently deployable concerns:

1. **React client and demo ERP website** — authenticated workspace views plus public/demo pages that submit website activity through an API.
2. **Express API** — authentication, authorization, deterministic domain rules, CRUD endpoints, aggregation endpoints, and input validation.
3. **MongoDB** — the nine persisted collections described in [database-design.md](database-design.md).
4. **Socket.IO notification channel** — a future delivery mechanism for persisted notifications; it must never be the only record of an important event.

Secrets and database connectivity remain server-side. The client consumes API responses and must not calculate authoritative scores, RBAC decisions, or dashboard metrics.

## Logical module boundaries

| Module | Owns | Interface boundary | AI capability after deterministic core |
| --- | --- | --- | --- |
| 1. Auth & User Management | identity, session, user lifecycle, RBAC | authenticated actor and role/active-state checks | None specified |
| 2. Company & Account Management | companies, assignment, archive/search/filter | company queries and validated mutations | 12.3 Natural Language Search |
| 3. Contact & Lead Management | contacts, leads, notes, approvals, follow-ups | company/contact/user references are validated | 12.2 AI Sales Assistant |
| 4. Activity & Visitor Tracking | demo ERP events and activity ingestion | receives normalized activity events | None specified |
| 5. Buying Intent Scoring | scoring, cooldown, deduplication, score timeline | consumes persisted eligible activities | 12.4 Advanced Intent Scoring |
| 6. Marketing Campaigns | campaigns, audience selection, campaign accounts | queries eligible companies; does not own company records | 12.5 AI Campaign Generator |
| 7. Analytics Dashboard | server-side KPI/chart aggregations | read-only aggregation over domain collections | 12.1 AI-Powered Account Summary |
| 8. Tasks & Notifications | tasks, persisted notifications, future socket delivery | subscribes to domain events through explicit services | None specified |
| 9. Frontend and Web Design | frontend webpage layout structure and visual layout | consumes existing API contracts and backend-enforced permissions | None specified |

Modules may reference stable identifiers owned by another module, but may not duplicate another module's rules or mutate its records indirectly. Cross-module effects (for example, a lead assignment notification) should pass through a narrow service/event boundary. Module 9 modifies frontend webpage layouts over existing/planned views and must not alter backend business rules, RBAC, or database schemas unless explicitly approved.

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

Scores are clamped to `0–100`: `0–39` is Low Intent, `40–69` Medium Intent, and `70–100` High Intent. The system must retain an explainable breakdown and chronology of contributing events.

`SCORE_COOLDOWN_MINUTES` defaults to `30`. A Module-5 implementation must define and test the exact renewal rule before release: repeat signals within the cooldown must not inflate the score, while eligible post-cooldown signals can be processed according to the documented rule. Deduplication must prevent a matching `companyId`, `sessionId`, `eventType`, and `visitedPage` event in the defined window from double-counting.

The baseline defers the final refresh mechanism: either recalculate on writes/expiry events (active) or safely recompute on reads (lazy). Whichever is selected must keep company detail, lists, campaign targeting, and dashboard aggregates consistent.

## AI boundary and fallback behavior

Each mapped AI feature sits behind a validated backend service. Core CRUD, RBAC, scoring, deduplication, aggregation, and notification persistence must continue if an LLM is unavailable, invalid, slow, or returns unusable output. AI output must be schema-validated, attributed as generated, and never bypass authorization or directly write authoritative records without deterministic validation and user-approved workflow.

## API-first delivery rules

Build and independently verify backend endpoints before attaching React views. Validate ObjectIds, reject unauthorized mutations, handle missing records predictably, and generate dashboard values from MongoDB aggregations rather than hardcoded numbers. Module 1 and Module 2 API behavior has focused automated tests; broader module tests and formal API contracts remain future work.
