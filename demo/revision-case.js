import { reviewShifts } from "./revision-review.mjs";
import { action } from "./case.js";

// Only these fictional examples can be selected. The URL never supplies event text.
const conditions = [
  "The guard is in position while the line is idle.",
  "The guard is in position during a loaded run.",
];
const concernRef = "A-03";
const letter = (revision) => ["A", "B", "C"][revision - 1];
const stamp = (at) => at.slice(8, 10) + " Nov · " + at.slice(11, 16);

export function readRevision(params) {
  const scope = params.get("scope") === "a" ? "a" : "b";
  const coverage = ["day", "night", "both"].includes(params.get("coverage"))
    ? params.get("coverage") : "none";
  const concern = ["open", "resolved"].includes(params.get("concern"))
    ? params.get("concern") : "none";
  return {
    scope, coverage, concern,
    signed: ((scope === "b" && coverage === "both" && concern !== "open") ||
      (scope === "a" && concern === "resolved")) &&
      params.get("review") === "recorded",
  };
}

export function writeRevision(params, revision) {
  if (revision.scope === "a") params.set("scope", "a");
  if (revision.coverage !== "none") params.set("coverage", revision.coverage);
  if (revision.concern !== "none") params.set("concern", revision.concern);
  if (revision.signed) params.set("review", "recorded");
}

function replay({ scope, coverage, concern, signed }) {
  const events = [];
  function add(time, actor, revision, kind, data) {
    events.push({ actionId: action.id, at: "2026-11-" + time + ":00.000Z", actor, revision, kind, ...data });
  }
  function observe(time, actor, revision, shift, reference, note, result = "supports") {
    add(time, actor, revision, "observe", { shift, reference, note, result });
  }
  add("16T06:00", action.owner, 1, "scope", { condition: conditions[0] });
  observe("16T08:10", "Lee Kim", 1, "Day", "A-01", "I saw the guard in position before the line started.");
  observe("16T20:40", "Jo Park", 1, "Night", "A-02", "I saw the guard in position after the line stopped.");
  add("16T21:00", action.reviewer, 1, "review", { note: "Reviewed both accounts of the idle line." });
  if (concern !== "none") {
    observe("16T21:35", "Sam Dale", 1, "Night", concernRef,
      "The night log names line 2. Please confirm which conveyor Jo observed.", "concern");
  }
  if (scope === "b") {
    add("17T06:00", action.owner, 2, "scope", { condition: conditions[1] });
    if (coverage === "day" || coverage === "both") {
      observe("17T08:10", "Lee Kim", 2, "Day", "B-01", "The guard was in position as the first cartons passed.");
    }
    if (coverage === "night" || coverage === "both") {
      observe("17T20:40", "Jo Park", 2, "Night", "B-02", "I saw the guard in position during the night packing run.");
    }
  }
  const revision = scope === "a" ? 1 : 2;
  if (concern === "resolved") {
    add(revision === 1 ? "16T22:00" : "17T21:00", "Val Ortiz", revision, "resolve",
      { reference: concernRef, note: "Checked the signed log with Jo. The line 3 entry corrects a transcription error." });
  }
  const review = reviewShifts(action.id, events);
  if (signed && review.ready && !review.reviewed) {
    add(revision === 1 ? "16T22:30" : "17T21:30", action.reviewer, revision, "review",
      { note: "Reviewed both shift accounts against condition " + letter(revision) + "." });
  }
  return { events, report: reviewShifts(action.id, events) };
}

export function reviewedExample() {
  return replay({ scope: "b", coverage: "both", concern: "none", signed: true }).events;
}

function outcome(report) {
  if (report.concerns.length) return ["Concern still open", "Val Ortiz, shift supervisor, needs to check A-03 against the signed log. New shift notes cannot settle that report."];
  if (!report.ready) {
    const shifts = report.missing.length === 2 ? "day and night shifts" : "the " + report.missing[0].toLowerCase() + " shift";
    return ["Review reopened", "Maya Chen needs a loaded-run account from " + shifts + ". The earlier notes only cover the idle line."];
  }
  if (report.reviewed) return ["Packet reviewed", "Alex Morgan reviewed the evidence for condition " + letter(report.revision) + ". The action still awaits a separate decision."];
  return ["Ready for human review", "Both crews reported on this condition. Alex Morgan can now review their accounts."];
}

function eventDetail(event) {
  const verb = { scope: "Condition", observe: event.shift + " shift", resolve: "Resolved", review: "Reviewed" }[event.kind];
  return [letter(event.revision), verb,
    event.reference ?? "", event.condition ?? event.note].filter(Boolean).join(" · ");
}

function note(report) {
  return [
    "Synthetic shift handoff · " + action.id + " · North plant · Line 3",
    "Condition " + letter(report.revision) + " · " + report.condition,
    "Missing shifts · " + (report.missing.join(", ") || "None"),
    "Open concerns · " + (report.concerns.map((row) => row.reference).join(", ") || "None"),
    ...outcome(report),
    "This simulation does not verify the action or authorize continued operation.",
  ];
}

export function history(events) {
  return '<ol class="revision-log">' + events.map((e) =>
    '<li><strong>' + stamp(e.at) + ' · ' + e.actor + '</strong><span>' +
    eventDetail(e) + '</span></li>'
  ).join("") + '</ol>';
}

// Views are rebuilt only on navigation. Keep focus on each control during replay.
export function renderRevision(main, selection, save) {
  main.innerHTML = `<article class="shift-brief revision-case">
    <header class="shift-hero" data-case-opening="ehs">
      <div><p class="case-kicker">North plant · Shift coordinator</p>
        <h1>What happens to a safety fix under load?</h1>
        <p>After a near miss, maintenance fitted a guard on Line 3. Both shifts checked it while the conveyor was idle. Alex, the safety reviewer, now needs to know if it stays in place as cartons pass.</p>
        <p><strong>Compare A and B.</strong> Which notes can you send Alex, and what should the next shift check?</p>
      </div>
      <figure class="brief-figure"><figcaption>Packaging line 3 · Conveyor guard</figcaption>
        <div class="conveyor-drawing" role="img" aria-label="Two belts meet at the transfer point where the guard was installed."><span class="guard-callout">Transfer point</span><i class="transfer-guard"></i><i class="conveyor-box"></i><i class="conveyor-bed feed"></i><i class="conveyor-bed discharge"></i></div>
      </figure>
    </header>
    <section class="revision-desk" aria-label="Compare evidence across conditions">
      <div class="revision-inputs">
        <fieldset><legend>Which condition are you checking?</legend>
          <label><input type="radio" name="scope" value="a" id="shift-scope-a"><span><strong>A · Idle line</strong>16 Nov · Original</span></label>
          <label><input type="radio" name="scope" value="b" id="shift-scope-b"><span><strong>B · Loaded run</strong>17 Nov · Revised</span></label>
        </fieldset>
        <button type="button" id="jump-to-evidence" aria-controls="revision-summary"></button>
        <label for="shift-observations">Loaded-run observations</label>
        <select id="shift-observations"><option value="none">No new notes</option><option value="day">Day shift only</option><option value="night">Night shift only</option><option value="both">Both shifts</option></select>
        <label for="shift-concern">Dispute about the original night log</label>
        <select id="shift-concern"><option value="none">No concern reported</option><option value="open">A-03 · Wrong line reported</option><option value="resolved">A-03 · Supervisor resolved</option></select>
        <p id="shift-dispute"></p>
      </div>
      <div class="revision-result">
        <div id="revision-summary" role="status" tabindex="-1"></div>
        <button type="button" class="work-link" id="shift-review">Replay Alex’s review</button>
        <p class="revision-limit">Only the evidence review changes. This exercise cannot verify or close the action.</p>
        <a data-section="refresh" href="#/case?section=refresh" class="work-link refresh-link">Check for changes before verification</a>
        <details id="shift-handoff"><summary>Read the evidence handoff</summary><div></div></details>
      </div>
      <details class="revision-history"><summary>Inspect the original and current notes · UTC</summary><div id="revision-notes"></div></details>
      <div class="revision-links"><a data-trace-link href="#/technical?section=revision">Trace the revision check</a>
        <a data-section="brief" href="#/case?section=brief">Read the investigation brief</a>
        <a data-section="pilot" href="#/case?section=pilot">Compare the pilot costs</a></div>
    </section>
    <section class="field-invite">
      <div><h2>Explore the earlier investigation</h2><p>On 14 November, two operators disagreed about the guard. Decide who should follow up, or try a separate field round at the dock.</p></div>
      <div><a class="work-link" data-start-packet href="#/case?section=packet&amp;packet=evening">Start the shift handoff</a>
        <a data-section="round" href="#/case?section=round">Walk the dock</a></div>
    </section>
  </article>`;

  const scope = main.querySelectorAll('input[name="scope"]');
  const observations = main.querySelector("#shift-observations");
  const concern = main.querySelector("#shift-concern");
  const review = main.querySelector("#shift-review");
  const summary = main.querySelector("#revision-summary");
  const jump = main.querySelector("#jump-to-evidence");
  jump.addEventListener("click", () => {
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: "start" });
  });
  function draw() {
    const state = selection.revision;
    const { events, report } = replay(state);
    const [title, next] = outcome(report);
    for (const input of scope) input.checked = input.value === state.scope;
    observations.disabled = state.scope === "a";
    observations.value = observations.disabled ? "none" : state.coverage;
    concern.value = state.concern;
    main.querySelector("#shift-dispute").textContent = state.concern === "resolved"
      ? "Val Ortiz checked the signed log with Jo. The corrected entry confirms line 3."
      : state.concern === "open" ? "Sam Dale reported that the night log named line 2 instead of line 3." : "";
    const covered = 2 - report.missing.length;
    jump.textContent = title + " · " + covered + "/2 shifts ↓";
    summary.innerHTML = `<p class="revision-key">Condition ${letter(report.revision)} · ${covered} of 2 shifts covered</p>
      <p>${report.condition}</p>
      <dl class="revision-register">${["Day","Night"].map((shift) => {
        const past = report.historical.find((row) => row.shift === shift && row.result === "supports");
        const current = report.current.find((row) => row.shift === shift && row.result === "supports");
        return `<div><dt>${shift} shift</dt><dd>${current ? current.reference + " · " + current.actor : "Note needed"}</dd>
          ${past ? `<dd>${past.reference} · Historical</dd>` : ""}</div>`;
      }).join("")}</dl>
      <h2>${title}</h2><p>${next}</p>`;
    review.hidden = report.reviewed || !report.ready;
    main.querySelector("#revision-notes").innerHTML = history(events);
    const handoff = main.querySelector("#shift-handoff div");
    handoff.replaceChildren();
    for (const line of note(report)) {
      const item = document.createElement("p");
      item.textContent = line;
      handoff.append(item);
    }
    handoff.append(main.querySelector("#revision-notes ol").cloneNode(true));
  }
  function update(patch) {
    save({ revision: { ...selection.revision, signed: false, ...patch } });
    draw();
  }
  for (const radio of scope) radio.addEventListener("change", () => update({ scope: radio.value }));
  observations.addEventListener("change", () => update({ coverage: observations.value }));
  concern.addEventListener("change", () => update({ concern: concern.value }));
  review.addEventListener("click", () => {
    update({ signed: true });
    main.querySelector("#shift-handoff summary").focus({ preventScroll: true });
  });
  draw();
}

export const shiftSourceLinks = `<p>
  <a target="_blank" rel="noopener noreferrer" href="https://github.com/SafetyMP/Autonomous-EHS-Management">Autonomous EHS on GitHub</a> ·
  <a target="_blank" rel="noopener noreferrer" href="https://github.com/SafetyMP/Autonomous-EHS-Management/blob/main/src/server/trpc/routers/shiftReview.ts">Shift history router</a> ·
  <a target="_blank" rel="noopener noreferrer" href="https://github.com/SafetyMP/Autonomous-EHS-Management/blob/main/tests/integration/trpc/capa-postgres.test.ts">PostgreSQL tests</a>
  · Opens in new tabs</p>`;

export function renderRevisionTrace(main, selection, caseHref) {
  const { events, report } = replay(selection.revision);
  main.innerHTML = `<article class="case-guide">
    <p class="case-kicker">Technical guide · CAPA-021</p>
    <h1>Trace the shift evidence</h1>
    <p>Each observation belongs to one action, condition revision and shift. Changing the condition starts a new review. Earlier supporting notes stay in the history. An unresolved concern follows the action across revisions.</p>
    <h2>Condition ${letter(report.revision)} · ${outcome(report)[0]}</h2>
    <p>${report.condition} ${outcome(report)[1]}</p>
    <a id="revision-return" class="guide-workspace-link">Return to the revision check</a>
    <h2>Packet history · November 2026 · UTC</h2>${history(events)}
    <h2>Compare with a shift checklist</h2>
    <p>A checklist that counts any supporting note for each shift finds both crews. Matching the current condition gives ${2 - report.missing.length} of 2 shifts.
      A tracker with separate condition revisions and open concerns can make the same distinction.</p>
    <p>The <a target="_blank" rel="noopener noreferrer" href="https://github.com/SafetyMP/Autonomous-EHS-Management/blob/main/demo/revision-review.mjs">shared review code</a> evaluates these fictional events in memory. This page never authenticates observers, saves records or changes the action.</p>
    ${shiftSourceLinks}
  </article>`;
  main.querySelector("#revision-return").href = caseHref;
}
