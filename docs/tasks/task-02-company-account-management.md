# Task-02 — Company & Account Management

## Scope

Implement Module 2 only: the `Company` Mongoose model, role-scoped company API, two-tier assignment, Admin review notification persistence for Sales Manager-created companies, archive and deletion-request lifecycle, company list/detail React views, and focused verification. Contacts, leads, activities, intent scoring, campaigns, analytics, notification inbox/delivery UI, and natural-language search remain outside this task.

## Implemented backend

- `Company` model with required account fields, intent/status enums, nullable managing Sales Manager (`assignedManager`) and representative (`assignedTo`) references, archive state, deletion lifecycle fields, timestamps, and assignment indexes.
- Protected company routes for list/detail/create/update/archive/restore/deletion-request/hard-delete operations.
- Protected assignment-options endpoint returning active Sales Managers to Admins and active direct-report Sales Representatives to Sales Managers, each with a server-calculated assigned-company count.
- Server-side two-tier assignment enforcement: Admins assign companies to active Sales Managers; only a managing Sales Manager may assign an active direct-report Sales Representative. Manager changes clear the previous representative assignment. Sales Managers create companies under themselves and persist a `COMPANY_REVIEW_REQUESTED` notification for active Admins; Sales Representatives cannot create companies.
- Server-side role scoping: Sales Representatives receive only assigned non-archived companies; Marketing Managers receive non-archived read-only companies; Sales Managers manage only their own companies and read their archived companies; Admins retain full access.
- AND-matching industry/location/size/status/archive filters, name search, server-side pagination, and ascending/descending sorting with numeric values before explicit null and missing values.
- Archive-first deletion: Sales Managers may request deletion for archived companies, pending deletion locks mutation to Admin, and hard deletion is Admin-only after linked-record cleanup checks.
- ObjectId and validation errors return predictable JSON status responses without stack traces.

## Implemented frontend

- `/companies` list with a sticky filter/sort toolbar, independently scrollable table, server-side pagination, and role-gated Add Company action. The creation form uses a manager dropdown for Admins and a direct-report representative dropdown for Sales Managers; manager-created-company review feedback is shown.
- `/companies/:id` detail view with role-gated manager/representative assignment dropdowns, assignment workload counts, account actions, and placeholders for later module content.
- Navigation entry for Companies; existing Charcoal, Dark Cyan, Alice Blue, and Inter/tabular-nums styling retained.

## Verification record

Verified on 10 December 2026:

- `npm test --workspace=backend` passed: 2 suites and 18 tests. Company tests cover the two-tier assignment rules, manager auto-assignment and Admin notification, direct-report option scoping/workload counts, manager ownership, representative access, AND filters/pagination, numeric/null/missing sort order, archive/deletion restrictions, and invalid identifiers.
- `npm run build --workspace=frontend` passed; Vite transformed 41 modules.

## Known limits and follow-up

- No live MongoDB connection or browser end-to-end verification was performed.
- Admin review notifications are persisted, but Module 8 notification inbox/API and Socket.IO delivery are not implemented. No active Admin is treated as a service error when a Sales Manager creates a company; a notification persistence failure after company insertion could leave the company saved while the request reports failure because transactions are not configured.
- Existing company documents created before `assignedManager` was introduced are not migrated; Admins must assign a managing Sales Manager before those records appear in a Sales Manager's scoped company list.
- The repository has no `.env.example` file. Environment setup guidance was corrected in the README; no credentials or local environment files were edited.
- Cross-record hard-delete safety currently discovers registered Mongoose schemas whose fields reference `Company`; future Contact, Lead, Activity, CampaignAccount, and Task models must declare those references for cleanup checks to detect them.
- Assignment dropdown counts include archived assigned companies; inactive users are excluded from assignment options.
- No live credentials or production database values were added.
