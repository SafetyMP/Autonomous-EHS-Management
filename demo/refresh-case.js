import { action } from "./case.js";
import { reviewedExample, history, shiftSourceLinks } from "./revision-case.js";
import { matchesShiftVersion, verificationBrief } from "./revision-review.mjs";

const options = {
  late: "A late concern",
  reissue: "The same condition issued again",
  support: "Another supporting observation",
  same: "No new entries",
  unavailable: "Refresh fails",
};

export function readRefresh(params) {
  const update = params.get("update");
  return Object.hasOwn(options, update)
    ? { update, checked: params.get("checked") === "yes" }
    : { update: "late", checked: false };
}

// Every trial starts at the same reviewed, synthetic prefix. Only the response changes.
export function refresh(events, update) {
  if (update === "unavailable") return null;
  const prior = verificationBrief(action.id, events);
  const stamp = { actionId: action.id, at: "2026-11-17T21:42:00.000Z" };
  const entries = [...events];
  if (update === "reissue") {
    entries.push({ ...stamp, actor: action.owner, revision: prior.revision + 1,
      kind: "scope", condition: prior.condition });
  } else if (update === "late" || update === "support") {
    entries.push({ ...stamp, actor: "Sam Dale", revision: prior.revision,
      kind: "observe", shift: "Night", reference: "B-03",
      result: update === "late" ? "concern" : "supports",
      note: update === "late" ? "The packing log lists Line 2 for B-02. Which line did Jo check?"
        : "I saw the guard in place on Line 3 during the second packing run." });
  }
  return { entries, brief: verificationBrief(action.id, entries) };
}

// This is a local rehearsal. A matching sequence never decides effectiveness.
function decision(brief, draft, choice) {
  const matches = brief && matchesShiftVersion(draft, brief.sequence);
  const [heading, reason] = !brief
    ? ["Pause the handoff", "The read failed. Keep the notes and retry before making a decision."]
    : matches
      ? ["The entries still match", "Alex can consider the draft. Matching entries alone cannot establish that the repair worked."]
      : ["Verification would stop", `Alex checked entry ${draft}. The file now ends at entry ${brief.sequence}. The application keeps the draft open and saves no verification.`];
  const response = choice === "try"
    ? heading
    : matches ? "A second read is optional here" : "Good call. Keep the file open.";
  return `<strong>${response}</strong><p>${reason}</p>`;
}

function result(brief) {
  if (!brief) return `<h2>Packet unavailable</h2>
    <p>The refresh failed. The earlier snapshot cannot tell Alex what is on file now. Retry the check or ask the shift supervisor for the latest records.</p>`;
  const [title, next] = {
    concern: ["A concern arrived after review", "Ask Val Ortiz, the shift supervisor, to reconcile B-03 with the packing log before Alex reviews the packet again."],
    missing: ["Same wording, new condition", "Maya needs new accounts from both shifts. The earlier notes describe a different issue of the same condition."],
    review: ["The new note needs review", "Both shifts are covered. Alex still needs to read the additional supporting note."],
    reviewed: ["No change since review", "Alex’s review covers the entries returned at this check. Later entries could change the answer."],
  }[brief.disposition];
  return `<p class="revision-key">Condition ${brief.revision} · Entry ${brief.sequence}</p>
    <h2>${title}</h2>
    <p>${brief.condition}</p>
    <dl class="revision-register">
      <div><dt>Missing shifts</dt><dd>${brief.missing.join(" and ") || "None"}</dd></div>
      <div><dt>Open concerns</dt><dd>${brief.concerns.map(row => row.reference).join(", ") || "None"}</dd></div>
    </dl>
    ${brief.changes.map(row => `<p><strong>${row.actor} · ${row.at.slice(11, 16)} UTC</strong><br>${row.kind === "scope" ? "Issued condition " + row.revision + " again with identical wording." : row.reference + " · " + row.note}</p>`).join("")}
    <p>${next}</p>`;
}

export function renderRefresh(main, selection, save) {
  const events = reviewedExample();
  const prior = verificationBrief(action.id, events);
  const { update, checked } = selection.refresh;
  if (selection.view === "technical") {
    const packet = checked ? refresh(events, update) : null;
    main.innerHTML = `<article class="case-guide">
      <p class="case-kicker">Technical guide · ${action.id}</p>
      <h1>Which entries did Alex review?</h1>
      <p>Entry ${prior.lastReview} records the earlier review. A later observation or condition reopens the packet review. Changes follow the entry sequence, even when the wording stays the same.</p>
      <a class="guide-workspace-link" data-section="refresh" href="#/case?section=refresh">Return to the refresh check</a>
      <h2>${packet ? "Refreshed packet" : "Earlier snapshot only"} · November 2026 · UTC</h2>
      ${!packet ? `<p>${checked ? "The latest packet could not be read." : "No refresh requested."}</p>` : ""}
      ${history(packet?.entries ?? events)}
      <p>The <a target="_blank" rel="noopener noreferrer" href="https://github.com/SafetyMP/Autonomous-EHS-Management/blob/main/demo/revision-review.mjs">shared evaluator</a> reads fictional entries here. The application locks the action at save, reads the current entry count and compares it with the file Alex acknowledged. A mismatch stops the save. Verification remains a human decision.</p>
      ${shiftSourceLinks}
    </article>`;
    return;
  }
  main.innerHTML = `<article class="shift-brief revision-case">
    <header class="shift-hero">
      <div><p class="case-kicker">North plant · ${action.id} · 17 November</p>
        <h1>Does Alex have the latest evidence?</h1>
        <p>You’re covering the shift change. Alex reviewed the conveyor repair at 21:30. Verification freezes the file. Can Alex still use that draft?</p>
      </div>
      <div class="refresh-prior"><strong>Earlier snapshot · 21:30 UTC</strong>
        <p>Condition ${prior.revision} · Review at entry ${prior.lastReview}</p>
        <p>${prior.condition}</p>
        <p>${prior.current.map(row => row.shift + " " + row.reference).join(" · ")}</p>
      </div>
    </header>
    <section class="revision-desk refresh-desk" aria-label="Compare the shift packet">
      <div class="revision-inputs">
        <label for="shift-update">Try a shift update</label>
        <select id="shift-update">${Object.entries(options).map(([value, label]) =>
          `<option value="${value}">${label}</option>`).join("")}</select>
        <button type="button" class="work-link" id="refresh-packet" aria-controls="packet-delta">Check for changes</button>
        <p>Each rehearsal starts at entry 8. Nothing is submitted.</p>
      </div>
      <div class="revision-result">
        <div id="packet-delta" role="status" aria-atomic="true"></div>
        <div id="draft-choice" hidden>
          <h3>What would you tell Alex?</h3>
          <div class="draft-actions">
            <button type="button" data-choice="try">Try the 21:30 draft</button>
            <button type="button" data-choice="wait">Pause and recheck</button>
          </div>
          <div id="draft-feedback" role="status" aria-atomic="true"></div>
        </div>
        <p class="revision-limit">This simulation cannot verify the repair or close the action.</p>
      </div>
      <div class="revision-links"><a data-trace-link href="#/technical?section=refresh">Trace the packet history</a>
        <a data-section="revision" href="#/case?section=revision">Return to the revision check</a></div>
    </section>
  </article>`;
  const menu = main.querySelector("#shift-update");
  const delta = main.querySelector("#packet-delta");
  const choices = main.querySelector("#draft-choice");
  const feedback = main.querySelector("#draft-feedback");
  for (const button of choices.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      const trial = selection.refresh;
      if (!trial.checked) return;
      const brief = refresh(events, trial.update)?.brief;
      feedback.innerHTML = decision(brief, prior.sequence, button.dataset.choice);
      feedback.scrollIntoView({ block: "nearest" });
    });
  }
  menu.value = update;
  function draw() {
    const trial = selection.refresh;
    choices.hidden = !trial.checked;
    feedback.textContent = "";
    delta.innerHTML = trial.checked
      ? result(refresh(events, trial.update)?.brief)
      : "<h2>Latest packet not checked</h2><p>Compare the latest entries with the 21:30 review. Which notes would Alex need to revisit?</p>";
  }
  menu.addEventListener("change", () => {
    save({ refresh: { update: menu.value, checked: false } });
    draw();
  });
  main.querySelector("#refresh-packet").addEventListener("click", () => {
    save({ refresh: { update: menu.value, checked: true } });
    draw();
    delta.parentElement.scrollIntoView({ block: "nearest" });
  });
  draw();
}
