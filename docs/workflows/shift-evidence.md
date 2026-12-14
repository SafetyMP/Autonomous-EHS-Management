# Review observations after a condition changes

[Try the fictional shift packet](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=revision) · [Set up the application](../runbooks/self-host-quickstart.md) · [Public walkthrough](../engineering/github-pages-demo.md)

## Save a shift packet

In **Actions & approvals → Corrective actions**, open a completed action. Use **Shift evidence review** for work that needs both day and night observations. The earlier field-check draft remains available separately for one-off notes in other contexts. Drafts stay in that browser tab.

1. The person issuing the condition records the work order and the circumstance to check. Each new issue gets a new number, including a return to earlier wording.
2. Observers sign in separately, open the same action and record their own shift, a unique observation ID, what they saw and when. Support must come from someone other than the condition issuer. A concern can come from the issuer too. The saved time records when the entry was made. Check original field times and observer independence against the source records.
3. A reviewer other than the reporting person follows up on each open concern, citing the observation ID and the evidence for the resolution. A later revision never resolves a concern on its own.
4. Once both shifts have supplied support and every concern has a recorded resolution, an authorized person outside the current observer list can record the packet review. A new observation reopens it. A new condition also moves all previous observations to history and requires both shifts again.
5. Open **Verify effectiveness** from the register or action details. Check **Shift evidence at verification** with the team before making a decision. If there are entries, acknowledge the last entry number after checking the file. The application allows verification without a shift packet. A matching sequence alone cannot judge whether the repair worked. Once verified, the action and its shift packet remain read-only. Escalate outstanding issues to the supervisor and record necessary follow-up as separate work.

Use record references instead of personal information. The packet carries no attachments. Verify the references in the original source. The public demo simulates the steps with fixed fictional records and never writes to a server.

## Check again while drafting verification notes

[Try five simulated refreshes](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=refresh). In the application, opening either verification form requests the saved history for this organization and action. Choose **Check for changes** to read it again without losing draft notes. The time shown is when the browser received the snapshot. Entry numbers determine the order.

- Expand **Changes since review** to compare later entries with the last recorded packet review. With no previous review, **Entries awaiting review** shows the whole history. An extra supporting note still needs review. A new issue with identical wording needs fresh support from both shifts.
- Compare missing shifts with open concern IDs, including any from earlier conditions. On the action page, **Shift evidence review** provides the full record and follow-up controls.
- An empty history means no packet was recorded. An unavailable read establishes nothing. The form hides the prior result while checking or after a failed refresh. Retry or ask the team about the original records.

If the night shift adds entry 9 while you draft against entry 8, a save against entry 8 stops. The form keeps your notes while it stays open. Choose **Check for changes**, read the new entries and revise your notes as needed. When the displayed sequence changes, the earlier acknowledgement clears. A failed or paused read disables confirmation. Once the review is complete, acknowledge the current entry and make a fresh decision. Acknowledging the file does not resolve a concern or count as a separate packet review.

### Application integration

For a transition to **verified**, pass the length of the reviewed `capa.shiftHistory` events array as `expectedShiftVersion` to `capa.updateStatus`. Omitting it asserts an empty history for compatibility with actions that never used shift evidence. A stale or future version returns `CONFLICT`. Reload and show the changes to a person before trying again. Never retry with the new version automatically.

Shift entry and verification transactions acquire the same action row lock. Under the default PostgreSQL read committed isolation, verification reads the validated history in a separate statement after acquiring the lock. A mismatch leaves the action, transition history and audit trail unchanged. If verification commits first, later shift submissions encounter a verified action. On success the status audit includes `shiftVersion`. This comparison assumes append-only histories written by the application. It cannot establish that a person inspected the source records.

## Access and history

Reading requires the existing CAPA read permission. Issuing a condition or adding an observation also requires CAPA update. Resolving a concern and recording a review instead require CAPA approve in addition to read. A demonstration administrator alone cannot both issue a condition and supply its supporting evidence. Use a separate authorized observer account to complete a packet.

The [server](../../src/server/trpc/routers/shiftReview.ts) locks the action in its organization, checks the submitted history version and appends a numbered event to the existing PostgreSQL workflow transition table under `capa_shift_review`. It records the audit event in the same transaction. The sequence, authenticated recorder and server time identify the exact prefix reviewed. Reload a stale packet and check its new condition before entering evidence again. A missing recorder or broken sequence prevents replay. There is no new schema or change to CAPA status rules.

## Compare the workflows

The [older draft helper](../../demo/effectiveness.mjs) evaluates one supplied packet. Its form clears independence confirmations after edits. The helper alone cannot tell whether resubmitted observations belong to a former condition. The [new evaluator](../../demo/revision-review.mjs) uses revision numbers and keeps an action-wide list of open concerns.

Run `npm run test:unit -- tests/unit/revision-review.test.ts` to reproduce the old helper substitution, same-text revision, return to an old condition, late concern, duplicate observation, and separate-reviewer cases. The tracker comparison counts support for each shift on the current revision and reconciles every concern against a resolution ID. It checks all four shift subsets with no concern, an open concern or a resolved concern. A well-maintained tracker can agree with all twelve results.

The [database test](../../tests/integration/trpc/capa-postgres.test.ts) uses a disposable seeded PostgreSQL instance in CI. The [browser test](../../tests/demo-pages/revision.spec.ts) covers the synthetic workflow. See the [formal model](../../formal/README.md#shift-evidence) for its assumptions. Before choosing a tool, compare time, missed concerns and stale observations on the same unseen cases with equivalent tracker fields. Neither the tests nor the model establish a field outcome or time saving.
