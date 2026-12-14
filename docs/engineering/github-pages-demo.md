# EHS shift handoff and verification

## Run the shift desk

[Work through three decisions](https://safetymp.github.io/Autonomous-EHS-Management/) or [open the manager comparison](https://safetymp.github.io/Autonomous-EHS-Management/#/dispatch?benchmark=yes). A completed work order says what maintenance installed. To judge whether the change worked, a reviewer needs the operators’ accounts. Give one coordinator responsibility across shifts and assign each unresolved question to a person. Test whether that process reduces repeat work while preserving evidence. At North plant every shift needs a report for the current operating condition. A separate supervisor reconciles disputed log entries.

| Time | Evidence available | What a targeted request would do |
| --- | --- | --- |
| 18:00 | Lee reported on a loaded run. Jo’s earlier note covers only an idle line. | Ask the night crew. Asking both crews repeats Lee’s work. |
| 20:40 | Jo has supplied a loaded-run account. | Hand the reports to Alex for human review. |
| 21:42 | After Alex reviewed entry 8, Sam’s entry 9 disputes the line number. | Ask Val to check the original log. The application would stop a save against entry 8. |

After the last call, check what came back. The supervisor’s response for **A-03** refers to an earlier idle-line exercise. It leaves the packing-log dispute **B-03** open. Choose **B-03 · Signed packing sheet** for Val’s matching clarification. Compare **Use the 21:30 review** with **Ask Alex to review again**. Only a fresh review reflects the correction. The expanded history keeps Sam’s question, Val’s response and Alex’s review together. Changing Val’s reply clears the later decision. Assigning work after a missed call leaves the original three-call tally intact.

Open **Technical** in the header at any time. Compare the earlier draft, the current record and a failed read against the file currently displayed. A matching entry count checks freshness only. **Return to my decision** leaves the shift and worksheet untouched.

The technical panel displays the actual `matchesShiftVersion` result and links to [the shared check](../../demo/revision-review.mjs), [the application’s verification transaction](../../src/server/trpc/routers/capa.ts) and [the locked history read](../../src/server/trpc/routers/shiftReview.ts). Use the [browser tests](../../tests/demo-pages/desk.spec.ts) for the simulation and the [router tests](../../tests/integration/trpc/capa-verification.test.ts) for write behavior.

On **Pilot costs**, compare **Keep the tracker** and **Pilot EHS** against your call counts, outstanding work and the modeled costs. Changing a cost assumption clears the funding choice while preserving the shift history.

The [shift desk](../../demo/shift-desk.js) compares your calls against the [same evaluator](../../demo/revision-review.mjs) used by the authenticated application. Each missed contact counts once. Each request to someone without an assigned follow-up counts once as extra. Sending a file for review makes no new evidence request. The snapshots stay fixed across choices so everyone sees the same incoming records. Each link stores only predefined selections.

On these examples, a checklist that forwards a file once it has both names misses two follow-ups. Asking both crews every time creates five extra requests and still leaves the disputed log unassigned. A tracker that records changing conditions and open concerns can match the targeted route. This comparison tests specific rules on one fictional case. It says nothing about the error rate of another product or the financial return of a deployment.

For a pilot, replay the same recently completed cases with your current system and the console. Count repeated requests, unresolved questions and staff minutes separately. Enter measured handling time and operating costs in the [cost worksheet](https://safetymp.github.io/Autonomous-EHS-Management/#/dispatch?pilot=yes). The worksheet uses separate assumptions and cannot infer savings from the shift exercise.

## Compare the workflow with alternatives

- For a team focused on recording who signed off and when, [BeaconHS](https://github.com/braedonsaunders/beaconhs/blob/abe32fe4c2d48fee740b88b0756f11c46f58535d/apps/web/src/app/%28app%29/corrective-actions/_actions.ts#L544-L656) records the verifier, notes and time separately from closure.
- For a team with a numerical sampling target, [Corrective Action Engine](https://github.com/opencircuitlabs/corrective-action-engine/blob/74e41e374738a3ab1e589f9da2bf172b5930edf2/src/index.js#L73-L81) checks the effectiveness decision, sample count and closure approval.
- For changing shift conditions, [Autonomous EHS](../workflows/shift-evidence.md) checks which reports apply and whether the file changed before saving. An organization that already handles both checks reliably may gain little by migrating.

These comparisons cover specific source paths. Neither of the simplified routing rules in the walkthrough represents a named competitor.

## Navigation and earlier bookmarks

**Shift desk**, **Workload** and **Pilot costs** stay on the Line 3 exercise. Open the workload or worksheet during a decision, then return to the desk to continue. On a completed shift, choose **Return to your handoffs** to see your comparison again. The address keeps your selected answers and worksheet assumptions. The **Technical details and source** disclosure links to the implementation.

The earlier exercises below are separate teaching examples. Their existing bookmarks retain the selected records and controls. Use **Back to shift desk** in their header to start the current exercise.

## Which notes still apply?

[Open the revision check](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=revision) for a fictional follow-up to the North plant conveyor case. Maya Chen owns CAPA-021. Alex Morgan reviewed notes from both shifts while the line was idle. What can Alex conclude about a loaded run?

1. Select **A · Idle line**. Lee and Jo recorded the original observations on 16 November. Alex reviewed that packet.
2. Select **B · Loaded run**. The 17 November revision reopens the evidence review. A-01 and A-02 stay in history. Switch between day, night and both shifts to see which new observations count.
3. Choose **A-03 · Wrong line reported**. Both new shifts can have evidence while a question about the original log still requires follow-up. [Open this exact combination](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=revision&coverage=both&concern=open).
4. Choose **A-03 · Supervisor resolved** to load Val Ortiz’s fictional correction. With both new notes present, replay Alex’s review. Expand **Read the evidence handoff** to inspect the history and review outcome in place. The action still needs a separate human decision.

Each selection loads a complete synthetic event sequence. Changing an input replaces that replay, including any optional review. The URL contains scenario selectors. The [shared evaluator](../../demo/revision-review.mjs) checks the events in order. The demo authenticates nobody and saves no events to the application.

A simple per-shift checklist would count the two original notes for both conditions. A tracker with an explicit revision column, separate current and historical observations and a register of unresolved concerns can make the same distinctions as this example. Compare missed concerns, stale notes counted as current and handoff time using the same records before choosing a tool.

## Review a change before verification

[Open the refresh check](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=refresh). Alex reviewed entry 8 at 21:30. Choose **Check for changes** and compare the incoming note with the earlier review. Try a supporting observation, a reissued condition, no change and a failed refresh. The technical guide shows the sequence behind the selected response.

As the shift lead, choose **Try the 21:30 draft**. A late concern, a new supporting observation and a reissue all move the file to entry 9. The old draft refers to entry 8, so verification would stop. For the concern, follow up with Val Ortiz about the packing log. Select **No new entries** to see what matching numbers establish. Try **Pause and recheck** when the read fails.

The walkthrough uses the same [sequence comparison](../../demo/revision-review.mjs) as the [application](../workflows/shift-evidence.md). The public site makes no submission. The application also checks permissions, status and notes, and compares the displayed version with the shift history while holding the action lock.

## Earlier shift handoff and dock round

On Maya’s original conveyor packet, switch from the installation-only record to the day observation and then to both shifts. The drafting rules show first two gaps, then one, then a reported concern. The note is synthetic and never changes the source record.


[Open the North plant case](https://safetymp.github.io/Autonomous-EHS-Management/) or [trace a selected evening handoff](https://safetymp.github.io/Autonomous-EHS-Management/#/technical?handoff=advanced&trial=evening&phase=record).

The [investigation brief](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=brief) introduces the EHS coordinator, maintenance, operators and closure reviewer. The issue is how a team follows a completed job across shifts and obtains working observations before it verifies a corrective action.

[Walk the dock](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=round) to inspect up to two stops on a receiving or dispatch round. Each collected note belongs to River Distribution’s CAPA-041. Issue a handover to the shift supervisor, a stop owner or the human reviewer. Collecting another observation changes the notebook. Previously issued handovers retain the evidence they had at issue. The dock guide opens on the reader’s round and follows it through field evidence, the review and its record effect.

[Open Maya’s conveyor file](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=packet) to apply the same method to a separate action. INC-1042 links a near miss on conveyor 3 to CAPA-021. Maya Chen records the installation. Two operators describe the guard at 08:10 and 20:40. The shift coordinator chooses which packet to return or send to Alex Morgan. The three cutoffs and two routing decisions have six distinct consequences. The conveyor drawing, handoff diagram and cost comparison use synthetic evidence. Only a human reviewer can verify the real action.

The EHS director compares email, a standardized tracker and a self-hosted console. At 600 annual reviews and $50 per hour, the illustrative first-year costs are $12,500, $9,600 and $11,000. Change the volume, time and costs to see when the order changes. The plant manager decides whether to fund a pilot that preserves worker observations and reduces handling costs. The case draws on the worker participation, control effectiveness and program evaluation sections of [OSHA 3885](https://www.govinfo.gov/content/pkg/GOVPUB-L35-PURL-gpo142334/pdf/GOVPUB-L35-PURL-gpo142334.pdf).

The technical workspace carries the selected packet, handoff and worksheet assumptions. Inspect three trial stops for each fixture. The installation-only trial exercises the short-notes rejection. Conflicting shift reports produce a human hold. A hypothetical repeat visit demonstrates an eligible transition with explicit reviewer acceptance. Change that same reviewer’s note to the abbreviated entry to see the length gate reject it and the modeled count of new transition entries fall from one to zero. The trace links to the actual router and transition tests. Its permalink restores the trial and stop, and a return link reopens the selected business case. The older dock and console bookmarks resolve to the current case or its trace.

The public artifact in [demo/](../../demo/) uses static HTML, CSS and JavaScript. The case selection is encoded in the URL. Only example controls are accepted. This exercise makes no API calls or record mutations. See the [self-hosting guide](../runbooks/self-host-quickstart.md) for the full application.

## Preview locally

From the repository root:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory demo
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). No application secrets, database setup, or npm installation are required for this static preview.

## Maintain publication and verify updates

1. In repository **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. This is the [GitHub-documented configuration](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow).
2. Use [`.github/workflows/pages-demo.yml`](../../.github/workflows/pages-demo.yml) to publish the `demo/` artifact. Keep full-app source, environment files, and database exports out of that artifact.
3. Inspect the [workflow run](https://github.com/SafetyMP/Autonomous-EHS-Management/actions/workflows/pages-demo.yml) and its deployment URL. Confirm successful publication, then open the public URL and check the shift desk, management comparison, revision comparison, concern history, inline notes, supervisor reply, technical comparison, funding decision, conveyor handoffs, worksheet values, selected trials, source links and refresh behavior under the repository subpath.
4. Point repository homepage metadata at the Pages URL after those checks succeed.

For each update, a successful workflow alone is not evidence that all walkthrough interactions work. Full-app CI, container publication, and production promotion remain separate from Pages publication.

## Previous Vercel public demo

GitHub Pages replaces the public demonstration surface. The previous Vercel public demo is deprecated; this change does not establish that its server error was repaired. Repository deployment settings and an optional Vercel promotion path are separate from the existing remote deployment. Remote Vercel retirement has not been established, and further Vercel work is outside the current scope.
