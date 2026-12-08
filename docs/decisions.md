# LeadLoom — Architecture Decision Record

## ADR-001: Preserve module boundaries

**Status:** Accepted for the baseline.  
**Decision:** Each of the eight modules owns its routes, services, data-facing logic, and UI surface; dependencies use explicit contracts/identifiers.  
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
**Decision:** Notifications are durable MongoDB records; Socket.IO is a later delivery enhancement.  
**Why:** A disconnected user must still see important events.  
**Consequence:** Socket messages are not the source of truth.

## ADR-005: Defer score-refresh mechanism until Module 5

**Status:** Deferred.  
**Question:** Should cooldown-expiry scoring use active recomputation or lazy recomputation on read?  
**Decision owner:** Candidate, before implementation.  
**Constraint:** All reads and aggregates must report a consistent score/tier and duplicate activity must never add points twice.

## ADR-006: Use canonical documents under `docs/`

**Status:** Accepted.  
**Decision:** `docs/architecture.md` and `docs/database-design.md` are canonical. Existing root-level uppercase notes are retained as historical inputs but should not be edited as authoritative design documents.  
**Why:** The task specifies stable paths and task records live under `docs/tasks/`.
