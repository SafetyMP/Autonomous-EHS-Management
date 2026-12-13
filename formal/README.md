# Workflow and retention checks

[Application guide](../README.md) · [Documentation](../docs/README.md) · [Verification workflow](../.github/workflows/lean.yml)

From the repository root with Elan installed, run both checks used in CI. The first command checks the workflow models, including the generated tables and the shift evidence proof. Retention runs separately.

```bash
npm run verify:lean
lean -DwarningAsError=true --run formal/Retention.lean
```

After a CAPA policy change, run `lean --run formal/Capa.lean --write` and review the table diff. Database and router tests check how the application uses the modeled rules. Human reviewers still judge the evidence.

## Retention

The retention scheduler locks each candidate and rechecks its organization, hold, anonymization marker and deadline before acting. Deletion additionally requires a matching delete policy held through commit. The [Lean decision table](Retention.lean) covers the scheduler’s preserve, anonymize and delete choices across its five record classes. Program record editors preserve omitted hold and deadline fields. The existing policy lookup uses organization and record class.

## Corrective actions

The CAPA status mutation now reads its transition table from Lean. Every allowed update advances exactly one stage. Only a completed action can enter verification, and verified actions have no outgoing transition. The database enum types the table, and the existing workflow tests exercise every ordered pair through the application helper. [Mutation](../src/server/trpc/routers/capa.ts) · [Proof and generator](Capa.lean) · [Runtime tests](../tests/unit/workflow/capaTransitions.test.ts)

## Verification evidence and concurrency

The mutation also consumes Lean's evidence requirements. Moving to planned locks an approved plan record through commit. A conflicting change to that approval must finish before planning can proceed, or wait until planning commits. Moving from completed to verified requires at least 20 trimmed UTF-16 code units of notes. The database update matches the organization, action and observed status; if another reviewer has already advanced the row, the losing transaction writes no transition or audit event. Lean proves this stale-read and repeat-commit property in the transition model. Router tests check the actual SQL predicate, permission denial, trimmed-note boundary and history writes. In the disposable PostgreSQL CI job, two verification requests reach the write after reading the same completed action. The regression checks that only the winner’s notes, one transition and one audit event persist. Identity comes from the session, and a reviewer must assess the notes and the repair in the field. [Router regression tests](../tests/integration/trpc/capa-verification.test.ts)

## Approvals

The approval router locks each request before reading its ordered review steps. The [Lean decision table](Approval.lean) permits final approval only on the last pending step and makes approved, rejected and cancelled requests terminal. A PostgreSQL regression submits opposite votes on one final step and checks the persisted request, step and single audit entry. A withdrawal that observed a pending permit must also match its current status when writing. A concurrent final approval therefore keeps its permit status and audit history. Organization membership, human identity and assigned-step checks are enforced by the router. [Approval mutation](../src/server/trpc/routers/approval.ts)

## Incident closure

Incident status writes compare the current organization and status with the reviewed incident. Closing also compares the recorded root cause with the text that passed review. A competing update returns a conflict before writing transition or audit history. The [Lean model](Incident.lean) supplies the forward and administrator-only reopen edges used by the router and workflow catalog. An unrelated metadata edit changes only its submitted fields, including when it overlaps closure. The comparison protects the decision at commit time. Authorized later edits and the quality of a root-cause analysis remain separate.

## Controlled documents

Controlled-document metadata edits now use the [Lean-generated status list](DocumentMetadata.lean) in the database update. Draft and approved records accept edits. Obsolete and retained obsolete records reject them. The writer changes only the submitted fields and records an audit event after a successful update. A PostgreSQL test checks a concurrent retirement and two edits to different fields. This applies to the metadata editor. [Document router](../src/server/trpc/routers/document.ts)

## Shift evidence

[ShiftReview.lean](ShiftReview.lean) models one action with a sequential history of accepted entries. It proves that revising the condition resets readiness and review, a recorded review needs both supporting revisions and no unresolved concerns, and a concern persists through any sequence without its specific resolution. The proof assumes valid events. [The browser and server evaluator](../demo/revision-review.mjs) checks identity separation, reference uniqueness and sequence rules. [Runtime tests](../tests/unit/revision-review.test.ts) compare it with a revision-aware tracker. The proof does not cover JavaScript execution, database behavior, the truth of an observation or authorization.
