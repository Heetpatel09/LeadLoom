# LeadLoom — MongoDB Database Design

## Conventions

This document records the MongoDB/Mongoose schema baseline. The `Users`, `Companies`, `Contacts`, `Leads`, `Activities`, `LeadAssignmentRequests`, `Notifications`, `Campaigns`, and `CampaignAccounts` models currently exist; Tasks remain planned. Implemented and future collections use `createdAt` and `updatedAt` timestamps unless a future approved schema states otherwise. References are MongoDB ObjectIds and must be validated by the API before use. Referenced records must be checked for existence and authorization, not merely valid identifier format. **Module 9 (Frontend and Web Design)** focuses on modifying frontend webpage layouts and introduces no new collections or schema changes unless explicitly approved.

## 1. `Users`

- Fields: `name` (required), `email` (required, unique, lowercase/trimmed), `passwordHash` (required, not selected by default), `role` (`Admin` | `Sales Manager` | `Sales Representative` | `Marketing Manager`, default Sales Representative), `isActive`, and nullable `managerId` → `Users`.
- Lifecycle fields: deactivation reason/metadata may be added only with an approved schema update; records retain timestamps.
- Indexes: unique `{ email: 1 }`, `{ role: 1, isActive: 1 }`, `{ managerId: 1 }`.
- Constraints: only one Admin; public registration accepts Sales Manager, Marketing Manager, or Sales Representative and creates the selected role inactive; Admins may provision all roles subject to the single-Admin rule; Sales Managers may provision only Sales Representatives, whose `managerId` is their creating Sales Manager. Hierarchy and self-action restrictions are enforced in service logic, not by a client-provided field.

## 2. `Companies`

- Fields: `name` (required), `website`, `industry` (required), `location` (required), `employeeCount`, `annualRevenue`, `companySize` (Small | Medium | Large), `status` (Prospect | Customer | Inactive), `intentScore` (`0–100`, default `0`), `intentTier` (Low Intent | Medium Intent | High Intent), `intentScoreBreakdown` (current-cycle activity counts and credited points), `intentCycleStartedAt`, `intentLastActivityAt`, `intentScoreUpdatedAt`, and an internal `intentScoredSessions` list used for session-close idempotency; nullable `assignedManager` → `Users` (the managing Sales Manager), nullable `assignedTo` → `Users` (the Sales Representative), and `isArchived` (default false).
- Deletion lifecycle fields: `deletionRequested` (default false), `deletionStatus` (None | Pending Deletion), nullable `deletionRequestedBy` → `Users`, and nullable `deletionRequestedAt`.
- Assignment constraints: Admins may assign the managing Sales Manager; only that manager may assign a direct-report active Sales Representative. A Sales Manager-created company is assigned to that manager and creates an Admin review notification. Assignment option counts include archived companies.
- Indexes: text `{ name: "text" }`; `{ industry: 1, location: 1, companySize: 1, status: 1 }`; `{ intentScore: -1 }`; `{ annualRevenue: -1 }`; `{ assignedManager: 1, isArchived: 1 }`; `{ assignedTo: 1, isArchived: 1 }`.

## 3. `Contacts`

- Fields: `firstName` and `lastName` (required), `email` (required and normalized), `phone`, `designation`, and `companyId` → `Companies` (required).
- Indexes: `{ companyId: 1 }`, `{ email: 1 }`, `{ firstName: 1, lastName: 1 }`. A future uniqueness rule for email must account for the business's desired company scope.

## 4. `Leads`

- Fields: `title` (required), `companyId` → `Companies` (required), optional `contactId` → `Contacts`, `assignedTo` → `Users`, `stage` (New | Contacted | Qualified | Proposal | Negotiation | Converted | Lost), `estimatedValue`, `followUpDate`, notes `{ text, createdBy → Users, createdAt }`, and `convertedAt`.
- Approval fields: `approvalStatus` (Pending | Approved), nullable `approvedBy` → `Users`, and nullable `approvedAt`. Sales-Representative-created leads begin Pending. Rejection deletes/discards the pending record; approval writes the actor and timestamp.
- Indexes: `{ companyId: 1 }`, `{ assignedTo: 1, stage: 1 }`, `{ stage: 1, createdAt: -1 }`, `{ approvalStatus: 1, createdAt: -1 }`.

## 5. `Activities`

- Fields: nullable `companyId` → `Companies`, optional `visitorId`, `sessionId` (required), `eventType` (`Homepage Visit` | `Product Page Visit` | `Pricing Page Visit` | `Brochure Download` | `Contact Form Submission` | `Repeated Visit`), `visitedPage` (required), `timestamp` (default now), nullable `scoredPoints` and `scoreCycleStartedAt` written by Module 5, and optional `metadata`.
- Indexes: `{ companyId: 1, timestamp: -1 }`, `{ companyId: 1, sessionId: 1, eventType: 1, visitedPage: 1, timestamp: -1 }`, `{ sessionId: 1, eventType: 1, visitedPage: 1, timestamp: -1 }`, and `{ visitorId: 1, timestamp: -1 }`.
- Activity ingestion does not award points or update Company intent fields; those responsibilities belong to Module 5. `POST /api/activities/session-close` applies activity once for a company/session. A repeated visit is inferred on a distinct session for a known visitor and limited to one repeated event per visitor per configured cooldown. A completed score remains stored when cooldown elapses; a later session starts a fresh cycle when that session is finalized.

## 6. `Campaigns`

- Fields: `name` (required, trimmed), `description` (trimmed), `targetIndustry` and `targetLocation` (trimmed), `targetCompanySizes` (Small | Medium | Large), `minimumIntentScore` (`0–100`, default `0`), `startDate`, `endDate`, `status` (Draft | Active | Completed, default Draft), `targetEnquiryGoal` (default `5`), `createdBy` → `Users` (required), and `isArchived` (default false).
- Uses timestamps.
- Indexes: `{ status: 1, isArchived: 1 }`, `{ createdBy: 1 }`.
- Admins and Marketing Managers own campaign writes and audience mutations. Sales Managers and Sales Representatives can read only campaigns/accounts tied to their own active, non-archived companies.
- Audience matching is case-insensitive exact matching for industry/location and filters on company size and intent threshold. Company eligibility, archival, and sales ownership scoping are queried through the Company service boundary.

## 7. `CampaignAccounts`

- Fields: `campaignId` → `Campaigns` (required), `companyId` → `Companies` (required), `enquiriesCount` (default `0`, minimum `0`), `convertedLeadsCount` (default `0`, minimum `0`), and `addedAt` (default now).
- Uses timestamps.
- Indexes: unique `{ campaignId: 1, companyId: 1 }`; `{ companyId: 1 }`.
- Enquiry and conversion counters represent campaign attribution; they are not inferred from generic Lead records because Leads do not have a campaign reference. Contacts targeted are counted from current Contacts for active associated companies. Campaign conversion rate is converted leads divided by enquiries (zero if there are no enquiries).
- Adding selected/all-matching companies is idempotent. Only active, non-archived, role-permitted companies are eligible; later archival hides an association from current audience and metrics without deleting historical membership.

## 8. `Tasks`

- Fields: `title` (required, trimmed), optional trimmed `description`, `assignedTo` → `Users` (required), `createdBy` → `Users` (required), nullable `companyId` → `Companies`, nullable `leadId` → `Leads`, `dueDate` (required), `status` (Pending | In Progress | Completed | Overdue, default Pending), nullable `completedAt`, and nullable `dueSoonNotifiedAt`.
- Internal lifecycle field: `statusBeforeOverdue` (Pending | In Progress, excluded from default selection) preserves the incomplete status when an overdue task's due date is extended into the future.
- Uses timestamps.
- Indexes: `{ assignedTo: 1, status: 1, dueDate: 1 }`, `{ companyId: 1 }`, `{ leadId: 1 }`.
- Authorization is enforced by Task services: Admins can assign to any active user; Sales Managers can assign to themselves or active direct-report Sales Representatives; Sales Representatives and Marketing Managers are self-only. Sales Representatives can update task status only. Referenced companies and leads must be accessible to the actor; a lead and company supplied together must refer to the same company.
- Incomplete tasks with a past due date transition to Overdue and restore their prior Pending/In Progress state when extended into the future. Completion records `completedAt`. A due-soon notification is emitted once per task when its due date is between now and 48 hours ahead.

## 9. `Notifications`

- Fields: `userId` → `Users` (required), `type` (HIGH_INTENT | LEAD_ASSIGNED | TASK_DUE_SOON | LEAD_STATUS_CHANGED | CAMPAIGN_TARGET_REACHED | USER_DEACTIVATED | USER_DELETED | COMPANY_REVIEW_REQUESTED | LEAD_ASSIGNMENT_REQUESTED | LEAD_ASSIGNMENT_UNASSIGNED), `title` (required), `message` (required), `entityType`, optional `entityId`, and `isRead` (default false).
- Indexes: `{ userId: 1, isRead: 1, createdAt: -1 }`, `{ type: 1, createdAt: -1 }`.
- All notifications are persisted before `notification:new` is emitted to the authenticated recipient's private Socket.IO room. Notification list/read APIs scope queries to `userId` from the authenticated request.

## 10. `LeadAssignmentRequests`

- Fields: `companyId` → `Companies`, unique `leadId` → `Leads`, nullable `managerId` → `Users`, `attemptedManagerIds` → `Users`, `status` (Pending | Accepted | Unassigned), and nullable `resolvedAt`.
- Indexes: unique `{ leadId: 1 }`, `{ managerId: 1, status: 1, createdAt: -1 }`, `{ companyId: 1, createdAt: -1 }`.
- Routing requests are created for visitor-generated leads. Acceptance assigns the Company to the selected Sales Manager; rejection routes to another active manager. One active manager is auto-assigned; exhausted/no-manager requests remain unassigned and notify active Admins. The Lead `assignedTo` field remains reserved for Sales Representative assignment.

## Referential integrity and deletion workflow

MongoDB does not enforce cross-collection foreign keys. Service operations must therefore validate every reference, restrict unauthorized writes, and perform reassignment/clearing checks before a hard user deletion. Deactivation preserves the user and creates the required notification. A future transaction strategy may be justified for multi-document lifecycle operations, but it is not selected in Task-00.
