# LeadLoom — Architecture Decision Record

## ADR-001: Preserve module boundaries

**Status:** Accepted for the baseline (updated to include Module 9).  
**Decision:** Each of the eight core modules owns its routes, services, data-facing logic, and UI surface; dependencies use explicit contracts/identifiers. Module 9 (**Frontend and Web Design**) focuses on modifying frontend webpage layouts without altering backend business logic or database schemas unless explicitly approved.  
**Why:** It keeps the assessment project explainable and prevents a shared “god service.”  
**Trade-off:** Cross-module workflows need deliberate interfaces and tests.

## ADR-002: Deterministic core before AI

**Status:** Accepted.  
**Decision:** Complete and verify deterministic CRUD, RBAC, scoring, deduplication, aggregations, and notification persistence before each mapped AI capability.  
**Why:** External models are variable and unavailable responses must not stop core workflows.  
**Consequence:** AI services require validation and a non-AI fallback.

## ADR-003: Server-side authorization and metrics

**Status:** Accepted.  
**Decision:** The future Express API enforces role hierarchy, account scoping, approval flows, ObjectId validation, and dashboard aggregation.  
**Why:** Client-side rules can be bypassed and hardcoded dashboard values would be misleading.  
**Consequence:** API behavior is tested independently before React integration.

## ADR-004: Persist notifications before real-time delivery

**Status:** Accepted.  
**Decision:** Notifications are durable MongoDB records and are persisted before delivery over authenticated Socket.IO user rooms.
**Why:** A disconnected user must still see important events.  
**Consequence:** Socket messages are not the source of truth. If Socket.IO is not initialized (for example, in API tests), notification persistence remains available and emission safely no-ops.

## ADR-005: Apply intent score on session finalization

**Status:** Accepted and implemented for Module 5.
**Decision:** Activity points are applied by the backend only when `/api/activities/session-close` finalizes the visitor's session. The Company stores score, tier, current-cycle breakdown, last activity/scored timestamps, and processed session IDs; Activity documents store credited points and cycle timestamps for the timeline.
**Why:** Active browsing must not inflate persisted account scores, and repeated page-close/unload signals must not add points twice.
**Cooldown rule:** `SCORE_COOLDOWN_MINUTES` defaults to `30` and may be `0`. Expiration alone retains the persisted score. New activity after the cooldown starts a fresh zero-based cycle when that session is finalized.
**Deduplication:** Repeated matching `companyId + sessionId + eventType + visitedPage` events are counted at most once in the session. Activity ingestion rejects new company-linked events for already-finalized sessions.
**Consequence:** The UI shows the last persisted score while a new session is active or awaiting finalization. Section 12.4 Advanced Intent Scoring remains deferred until all eight core modules are complete.

## ADR-006: Use canonical documents under `docs/`

**Status:** Accepted.  
**Decision:** `docs/architecture.md` and `docs/database-design.md` are canonical. Existing root-level uppercase notes are retained as historical inputs but should not be edited as authoritative design documents.  
**Why:** The task specifies stable paths and task records live under `docs/tasks/`.

## ADR-007: Module 9 (Frontend and Web Design) for layout modifications

**Status:** Accepted and implemented.
**Decision:** **Module 9: Frontend and Web Design** covers frontend webpage layout modifications across existing views. It consumes existing API contracts and keeps backend business logic, RBAC, API contracts, and database schemas unchanged.
**Why:** Separates layout/page-structure changes from core domain logic while keeping token-conscious manual doc updates explicit.
**Consequence:** Layout updates preserve backend-enforced RBAC/scoping and use `#484747`, `#2D898B`, and `#DBEEFA` tokens with `Inter` / `tabular-nums` typography. An unassigned-company list filter remains unavailable until the existing Company API exposes it; the frontend must not present page-local filtering as a complete server-side filter.

## ADR-008: Website enquiry company matching and manager routing

**Status:** Accepted for Module 4.
**Decision:** Match an existing Company only by exact normalized website host; if the visitor omits a website or no host matches, create a new Company with the required initial Contact. Preserve an existing active Sales Manager assignment. If no manager is assigned, auto-assign when exactly one active Sales Manager exists; otherwise issue a persisted manager decision request. On rejection, offer it to the next active manager; after exhaustion, retain an Unassigned routing request and notify active Admins.
**Why:** Website host matching minimizes accidental company merges, and a distinct routing record avoids overloading the Lead `assignedTo` field, which represents Sales Representative ownership.
**Consequence:** The Company is assigned only when an existing assignment is retained, the sole manager auto-assigns, or a request is accepted. `Lead.assignedTo` remains unchanged.

## ADR-009: Repeated-visit cooldown behavior

**Status:** Accepted for Module 4; scoring remains Module 5.
**Decision:** A visitor returning in a distinct session after a previous tracked visit can generate one `Repeated Visit` event during each `SCORE_COOLDOWN_MINUTES` interval (default 30). A newly recorded repeated-visit event starts/resets the next interval.
**Why:** It records return behavior while limiting repeated signals inside the cooldown.
**Consequence:** Activity ingestion stores events only; it does not calculate intent points or mutate Company scores.

## ADR-010: Deterministic campaign audience and attribution

**Status:** Accepted for Module 6.
**Decision:** Campaign audience matching uses the Company service boundary and includes only non-archived companies within the actor's permitted ownership scope. Campaign-account additions are idempotent under the unique `{ campaignId, companyId }` index. Campaign-attributed enquiries and conversions use explicit CampaignAccount counters; the campaign conversion rate is `convertedLeadsCount / enquiriesCount * 100`, or zero when no enquiries exist.
**Why:** The Campaign module must not duplicate Company archival/ownership rules, and existing Lead documents do not identify their originating campaign. Inferring attribution from all leads belonging to targeted companies would overstate campaign outcomes.
**Consequence:** Marketing Managers and Admins own campaign writes and audience mutations. Sales Managers and Sales Representatives receive read-only data scoped to their active, non-archived companies. Section 12.5 AI Campaign Generator remains deferred until deterministic core verification and completion of the eight core modules.

## ADR-011: Keep task status deterministic and reminders idempotent

**Status:** Accepted and implemented for Module 8.
**Decision:** Persist task lifecycle state in MongoDB, transition incomplete past-due tasks to `Overdue`, and preserve their previous `Pending` or `In Progress` state so extending the due date restores it. A task may generate one `TASK_DUE_SOON` notification when due within 48 hours; `dueSoonNotifiedAt` is the atomic deduplication marker.
**Why:** Task status and reminders must be consistent across API requests, scheduled checks, and disconnected clients.
**Consequence:** The server performs a startup sweep and an unreferenced periodic sweep. Notification records are the durable source of truth, and Socket.IO is only the online delivery path. Section 12 AI capabilities remain deferred.
