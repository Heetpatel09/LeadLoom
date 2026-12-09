# Task-02 — Company & Account Management

## Scope

Implement Module 2 only: the `Company` Mongoose model, role-scoped company API, archive and deletion-request lifecycle, company list/detail React views, and focused verification. Contacts, leads, activities, intent scoring, campaigns, analytics, notifications, and natural-language search remain outside this task.

## Implemented backend

- `Company` model with required account fields, intent/status enums, assignee reference, archive state, deletion lifecycle fields, timestamps, and module-defined indexes.
- Protected company routes for list/detail/create/update/archive/restore/deletion-request/hard-delete operations.
- Server-side role scoping: Sales Representatives receive only assigned non-archived companies; Marketing Managers receive non-archived read-only companies; Sales Managers may manage active companies and read archived companies; Admins retain full access.
- AND-matching industry/location/size/status/archive filters, name search, server-side pagination, and ascending/descending sorting.
- Archive-first deletion: Sales Managers may request deletion for archived companies, pending deletion locks mutation to Admin, and hard deletion is Admin-only after linked-record cleanup checks.
- ObjectId and validation errors return predictable JSON status responses without stack traces.

## Implemented frontend

- `/companies` list with a sticky filter/sort toolbar, independently scrollable table, server-side pagination, and role-gated Add Company action.
- `/companies/:id` detail view with role-gated account actions and placeholders for later module content.
- Navigation entry for Companies; existing Charcoal, Dark Cyan, Alice Blue, and Inter/tabular-nums styling retained.

## Verification record

Verified on 9 December 2026:

- `npm test --workspace=backend` passed: 2 suites and 15 tests. The 5 company tests cover create permissions, representative ownership, marketing read-only behavior, filtering/pagination, archive/deletion restrictions, and invalid identifiers.
- `npm run build --workspace=frontend` passed; Vite transformed 41 modules.

## Known limits and follow-up

- No live MongoDB connection or browser end-to-end verification was performed.
- Cross-record hard-delete safety currently discovers registered Mongoose schemas whose fields reference `Company`; future Contact, Lead, Activity, CampaignAccount, and Task models must declare those references for cleanup checks to detect them.
- The assignee form accepts a user ObjectId and should later be replaced by a user-picker populated from authorized user APIs.
- No live credentials or production database values were added.
