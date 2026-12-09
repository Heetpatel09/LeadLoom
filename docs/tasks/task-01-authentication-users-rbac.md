# Task-01 — Authentication, Users & RBAC

## Scope

Implement Module 1 only: identity, authentication, user lifecycle, RBAC, an idempotent Admin seed path, and the corresponding React views. Companies, leads, campaigns, tasks, activities, scoring, analytics, Socket.IO, and AI features remain outside this task.

## Delivered implementation

- Express/Mongoose API with `User` and minimal lifecycle `Notification` models.
- JWT Bearer authentication, active-account enforcement on every protected request, role authorization, ObjectId/request validation, and safe JSON error responses.
- Public registration accepts `Sales Manager`, `Marketing Manager`, or `Sales Representative`; the selected role is created inactive and the response contains no JWT. Missing, invalid, and `Admin` registration roles are rejected with `400`.
- Admin and Sales Manager provisioning/lifecycle endpoints enforce the single-Admin rule, Sales Manager rep-only control, self-deactivation/deletion restrictions, and a staged deactivation flow.
- Admins can provision Sales Managers, Marketing Managers, and Sales Representatives. Sales Managers can provision only Sales Representatives, which are assigned to the creating manager; Marketing Managers and Sales Representatives receive `403` for user creation.
- Hard deletion checks every registered Mongoose schema field that references `User`; a linked reference returns `409` until reassigned or cleared. This supports downstream modules without importing their business logic.
- A manual `seed:admin` script reads `MONGODB_URI`, `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` from environment variables, fails fast when values are missing, and is idempotent.
- Vite/React frontend with pending-registration feedback, protected and role-aware routes, profile/password editing, and user-management UI. It applies the documented Charcoal, Dark Cyan, Alice Blue, and Inter tokens.

## Verification record

Verified on 9 December 2026:

- `npm test --workspace=backend` passed: 1 suite and 10 tests. Coverage exercises each allowed pending-registration role, missing/invalid/Admin-role rejection, blocked inactive login, Admin provisioning, Sales Manager provisioning and assignment restrictions, denial for Marketing Managers and Sales Representatives, single-Admin prevention, ObjectId validation, and deactivation revoking protected access.
- `npm run build --workspace=frontend` passed.
- The frontend build confirms the updated registration and user-management pages compile.

## Known limits and follow-up

- No live MongoDB or browser end-to-end verification was performed; local `.env` credentials were not created or inspected. The frontend has no configured component-test runner, so registration radio behavior was build-checked but not browser-tested.
- Deletion blocking is intentionally dynamic: it finds currently registered Mongoose schemas with `ref: 'User'`. Later modules must declare user references through their schemas for this guard to see them.
- Notifications are persisted as a Module-1 lifecycle boundary only. Module 8 should expand its enum and delivery behavior without replacing persisted records.
- `npm install` reported 25 dependency audit findings and package deprecation warnings. No automated remediation was applied because upgrades may be breaking and need review.

## Configuration maintenance

Verified on 9 December 2026: the backend's default port and the frontend fallback API URL were changed from `5000` to `5001` to avoid a candidate-reported local port conflict. Environment values still take precedence, so `PORT` and `VITE_API_URL` may be set explicitly when a different deployment address is required.
