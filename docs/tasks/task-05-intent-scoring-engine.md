# Task-05 — Deterministic Buying Intent Scoring Engine

## Scope

Implement Module 5's deterministic backend scoring engine and integrate persisted company intent score, tier, breakdown, and timeline into Companies, Company Details, and `/demo-erp`. Section 12.4 Advanced Intent Scoring remains deferred.

## Implemented backend

- Added `intentScoringService` with the six Module 4 event weights, `0–100` clamping, tier boundaries, current-cycle per-type contribution totals, and chronological event details.
- Added `POST /api/activities/session-close`. The demo sends it on `pagehide` and when simulating a reopen; requests use `fetch` keepalive and wait for pending activity submissions. The endpoint only scores company-linked events for the matching visitor/session.
- The Company's score and tier change only on session finalization. A repeated close is idempotent, post-close company-linked events for that session are rejected, and duplicate event type/page pairs in a session are scored once.
- `SCORE_COOLDOWN_MINUTES` defaults to 30 and accepts zero. Cooldown expiry leaves the existing score and tier intact; activity from a later session causes a fresh scoring cycle only when that session is finalized.
- Added `GET /api/companies/:id/intent`, using the existing company authorization and role-scoping rules. It returns cooldown/reset metadata, breakdown, and chronology.
- Company create/update APIs no longer accept a client-supplied authoritative `intentScore`.

## Implemented frontend

- Companies shows the persisted numeric score with tabular numerals and its intent-tier badge; existing ascending/descending `intentScore` sorting is preserved.
- Company Details shows current score/tier, cooldown and reset state, per-event contribution/count, and chronological scored/awaiting-close timeline.
- `/demo-erp` associates the session's pre-contact activities when an enquiry resolves its Company, sends activity and close requests with keepalive, and starts a fresh session after explicit reopen or page restoration.
- Section 12.4 / AI scoring was not added.

## Verification

Automated coverage in `backend/tests/intentScoring.test.js` checks all six weights, clamping, tier boundaries, score/tier list output and sorting, duplicate suppression, deferred scoring, idempotent close, post-close rejection, cooldown persistence/reset, timeline cycle status, and scoped access/status errors.

- `npm test`: passed, 5 suites / 38 tests.
- `npm run build`: passed; Vite transformed 45 modules.
- `git diff --check`: passed with no whitespace errors.
- No lint command is configured. Live MongoDB, browser end-to-end behavior, and page-close delivery have not been verified.

## Risks and assumptions

- Session idempotency uses an internal list on each Company document. It is suitable for the current project scale, but needs an archival/retention strategy if the number of scored sessions per company grows substantially.
- The public demo uses client-provided visitor/session IDs; these are correlation identifiers, not authentication. Scoring only processes persisted events associated with the submitted session and company.
- `Repeated Website Visits` maps to Module 4's persisted event type `Repeated Visit` and is worth 10 points.
- Keepalive/pagehide behavior is covered by compilation and API tests, not a real browser/network shutdown test.

## Execution report

### 1. Prompt & Scope Summary

Implemented deterministic Module 5 only, preserving Module 1–4 authorization and workflow boundaries. Updated the required [README.md](../../README.md), canonical design docs, and this Task-05 record. No `.env` file was opened or modified; `.env.example` is not present.

### 2. Changes Made

Added backend scoring/session-close and company intent breakdown endpoints, score persistence and cooldown state, activity deduplication/contribution metadata, Companies sorting/display, Company Details breakdown/timeline, and `/demo-erp` session completion wiring. Added focused intent-scoring API tests. Section 12.4 remains deferred.

### 3. Commands & Verification

`npm test`, `npm run build`, and `git diff --check` passed with the results above. No tests, builds, or live checks are claimed beyond these commands.

### 4. Edge Cases, Risks & Assumptions

**Verified:** The test suite covers score boundaries, cap, duplicate events, session-close idempotency, cooldown retention/reset, persisted list sorting, and role-scoped intent access.  
**Candidate-confirmed:** The six point weights, cooldown/reset semantics, score tiers, session-close update behavior, and Section 12.4 deferral come from the task requirements.  
**Assumption:** The browser's pagehide request is a best-effort close signal; the explicit simulated reopen path also awaits finalization.  
**Unknown:** Real-browser unload delivery, concurrent production traffic, live MongoDB behavior, and long-term retention volume.

### 5. Explainability & Next Steps

The backend owns all authoritative score calculations. Session-close is idempotent per company/session; score expiry is informational and does not erase the stored score; a later session starts a fresh baseline only after it is finalized. Recommended next step: approve a browser walkthrough against a disposable MongoDB before relying on pagehide delivery in a deployed environment.
