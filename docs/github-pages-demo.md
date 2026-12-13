# EHS shift handoff and verification

## Which notes still apply?

[Open the revision check](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=revision) for a fictional follow-up to the North plant conveyor case. Maya Chen owns CAPA-021. Alex Morgan reviewed notes from both shifts while the line was idle. What can Alex conclude about a loaded run?

1. Select **A · Idle line**. Lee and Jo recorded the original observations on 16 November. Alex reviewed that packet.
2. Select **B · Loaded run**. The 17 November revision reopens the evidence review. A-01 and A-02 stay in history. Switch between day, night and both shifts to see which new observations count.
3. Choose **A-03 · Wrong line reported**. Both new shifts can have evidence while a question about the original log still requires follow-up. [Open this exact combination](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=revision&coverage=both&concern=open).
4. Choose **A-03 · Supervisor resolved** to load Val Ortiz’s fictional correction. With both new notes present, replay Alex’s review. Inspect the history, download a plain-text handoff or open the technical guide. The action still needs a separate human decision.

Each selection loads a complete synthetic event sequence. Changing an input replaces that replay, including any optional review. The URL contains scenario selectors. The [shared evaluator](../demo/revision-review.mjs) checks the events in order. The demo authenticates nobody and saves no events to the application.

A simple per-shift checklist would count the two original notes for both conditions. A tracker with an explicit revision column, separate current and historical observations and a register of unresolved concerns can make the same distinctions as this example. Compare missed concerns, stale notes counted as current and handoff time using the same records before choosing a tool.

## Review a change before verification

[Open the refresh check](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=refresh). Alex reviewed entry 8 at 21:30. Choose **Check for changes** and compare the incoming note with the earlier review. Try a supporting observation, a reissued condition, no change and a failed refresh. The technical guide shows the sequence behind the selected response.

As the shift lead, choose **Try the 21:30 draft**. A late concern, a new supporting observation and a reissue all move the file to entry 9. The old draft refers to entry 8, so verification would stop. For the concern, follow up with Val Ortiz about the packing log. Select **No new entries** to see what matching numbers establish. Try **Pause and recheck** when the read fails.

The walkthrough uses the same [sequence comparison](../demo/revision-review.mjs) as the [application](shift-evidence.md). The public site makes no submission. The application also checks permissions, status and notes, and compares the displayed version with the shift history while holding the action lock.

## Earlier shift handoff and dock round

On Maya’s original conveyor packet, switch from the installation-only record to the day observation and then to both shifts. The drafting rules show first two gaps, then one, then a reported concern. The note is synthetic and never changes the source record.


[Open the North plant case](https://safetymp.github.io/Autonomous-EHS-Management/) or [trace a selected evening handoff](https://safetymp.github.io/Autonomous-EHS-Management/#/technical?handoff=advanced&trial=evening&phase=record).

The [investigation brief](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=brief) introduces the EHS coordinator, maintenance, operators and closure reviewer. The issue is how a team follows a completed job across shifts and obtains working observations before it verifies a corrective action.

[Walk the dock](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=round) to inspect up to two stops on a receiving or dispatch round. Each collected note belongs to River Distribution’s CAPA-041. Issue a handover to the shift supervisor, a stop owner or the human reviewer. Collecting another observation changes the notebook. Previously issued handovers retain the evidence they had at issue. The dock guide opens on the reader’s round and follows it through field evidence, the review and its record effect.

[Open Maya’s conveyor file](https://safetymp.github.io/Autonomous-EHS-Management/#/case?section=packet) to apply the same method to a separate action. INC-1042 links a near miss on conveyor 3 to CAPA-021. Maya Chen records the installation. Two operators describe the guard at 08:10 and 20:40. The shift coordinator chooses which packet to return or send to Alex Morgan. The three cutoffs and two routing decisions have six distinct consequences. The conveyor drawing, handoff diagram and cost comparison use synthetic evidence. Only a human reviewer can verify the real action.

The EHS director compares email, a standardized tracker and a self-hosted console. At 600 annual reviews and $50 per hour, the illustrative first-year costs are $12,500, $9,600 and $11,000. Change the volume, time and costs to see when the order changes. The plant manager decides whether to fund a pilot that preserves worker observations and reduces handling costs. The case draws on the worker participation, control effectiveness and program evaluation sections of [OSHA 3885](https://www.govinfo.gov/content/pkg/GOVPUB-L35-PURL-gpo142334/pdf/GOVPUB-L35-PURL-gpo142334.pdf).

The technical workspace carries the selected packet, handoff and worksheet assumptions. Inspect three trial stops for each fixture. The installation-only trial exercises the short-notes rejection. Conflicting shift reports produce a human hold. A hypothetical repeat visit demonstrates an eligible transition with explicit reviewer acceptance. Change that same reviewer’s note to the abbreviated entry to see the length gate reject it and the modeled count of new transition entries fall from one to zero. The trace links to the actual router and transition tests. Its permalink restores the trial and stop, and a return link reopens the selected business case. The older dock and console bookmarks resolve to the current case or its trace.

The public artifact in [demo/](../demo/) uses static HTML, CSS and JavaScript. The case selection is encoded in the URL. Only example controls are accepted. This exercise makes no API calls or record mutations. See the [self-hosting guide](./self-host-quickstart.md) for the full application.

## Preview locally

From the repository root:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory demo
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). No application secrets, database setup, or npm installation are required for this static preview.

## Maintain publication and verify updates

1. In repository **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. This is the [GitHub-documented configuration](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow).
2. Use [`.github/workflows/pages-demo.yml`](../.github/workflows/pages-demo.yml) to publish the `demo/` artifact. Keep full-app source, environment files, and database exports out of that artifact.
3. Inspect the [workflow run](https://github.com/SafetyMP/Autonomous-EHS-Management/actions/workflows/pages-demo.yml) and its deployment URL. Confirm successful publication, then open the public URL and check the revision comparison, concern history, downloaded note, conveyor handoffs, worksheet values, selected trials, source links and refresh behavior under the repository subpath.
4. Point repository homepage metadata at the Pages URL after those checks succeed.

For each update, a successful workflow alone is not evidence that all walkthrough interactions work. Full-app CI, container publication, and production promotion remain separate from Pages publication.

## Previous Vercel public demo

GitHub Pages replaces the public demonstration surface. The previous Vercel public demo is deprecated; this change does not establish that its server error was repaired. Repository deployment settings and an optional Vercel promotion path are separate from the existing remote deployment. Remote Vercel retirement has not been established, and further Vercel work is outside the current scope.
