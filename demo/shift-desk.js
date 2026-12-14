import { action } from "./case.js";
import { reviewedExample } from "./revision-case.js";
import { refresh } from "./refresh-case.js";
import { matchesShiftVersion, verificationBrief } from "./revision-review.mjs";

// Each decision uses the same event prefix regardless of the previous answer.
// A coordinator's proposed handoff must never rewrite the incoming reports.
const reviewed = reviewedExample();
const updates = [
  {
    at: "18:00", title: "Who needs a call before handoff?",
    brief: "After a near miss, both crews saw a guard on a stopped conveyor. Now you need both reports with cartons moving. Avoid repeat work without missing a follow-up.",
    file: verificationBrief(action.id, reviewed.slice(0, 6)),
  },
  {
    at: "20:40", title: "The night report is in.",
    brief: "Jo sends a second report. Alex has time to review the file before shift change. Can you pass it along, or is someone still missing?",
    file: verificationBrief(action.id, reviewed.slice(0, 7)),
  },
  {
    at: "21:42", title: "A challenge after review.",
    brief: "Alex reviewed the file at 21:30 and drafted a verification note. A message just arrived. Decide who needs to act before Alex uses that draft.",
    file: refresh(reviewed, "late").brief,
  },
];

const routes = {
  both: ["Ask both crews for reports", ["Day", "Night"]],
  night: ["Ask only the night crew", ["Night"]],
  review: ["Send the file to Alex for review", []],
  log: ["Ask Val to reconcile the log", ["Supervisor"]],
};

function compare({ file }, choice) {
  const calls = routes[choice][1];
  const needed = [...file.missing];
  if (file.concerns.length) needed.push("Supervisor");
  const expected = Object.keys(routes).find((key) => {
    const recipients = routes[key][1];
    return recipients.length === needed.length && recipients.every(person => needed.includes(person));
  });
  return {
    expected,
    repeats: calls.filter(person => !needed.includes(person)).length,
    gaps: needed.filter(person => !calls.includes(person)).length,
  };
}

function locationFor(plan, showResult = false) {
  if (!plan.length) return "#/dispatch";
  return "#/dispatch?plan=" + plan.join(".") + (showResult ? "&amp;receipt=yes" : "");
}

function evidence(file) {
  const issue = file.concerns[0];
  const rows = ["Day", "Night"].map(shift => {
    const entry = [...file.current, ...file.historical].find(row => row.shift === shift && row.result === "supports");
    return `<div class="desk-entry">
      <div><strong>${shift} · ${entry.actor}</strong><small>${entry.reference} &nbsp; ${entry.at.slice(8, 10)} Nov · ${entry.at.slice(11, 16)}</small></div>
      <p>“${entry.note}”</p>
    </div>`;
  });
  return `<section class="desk-log" aria-label="Shift evidence">
    <div class="desk-log-top"><h2>Latest crew reports</h2><span>${action.id}</span></div>
    ${rows.join("")}
    ${issue ? `<div class="desk-dispute"><strong>${issue.reference} · ${issue.actor} · ${issue.at.slice(11, 16)}</strong><p>“${issue.note}”</p></div>` :
      `<p class="desk-target"><strong>17 Nov · 06:00 &nbsp; / &nbsp; New request</strong><br>${action.owner} needs each crew’s account of a loaded run.</p>`}
    <details><summary>Read all ${file.sequence} entries</summary><ol>${[...reviewed, ...file.concerns].slice(0, file.sequence).map(row =>
      `<li><b>${row.at.slice(8, 10)} Nov · ${row.at.slice(11, 16)} · ${row.actor}</b><br>${row.condition ?? row.note}</li>`).join("")}</ol></details>
  </section>`;
}

function response(step, plan) {
  const { file } = updates[step];
  const choice = plan[step];
  const { expected, repeats, gaps } = compare(updates[step], choice);
  const changed = file.lastReview && !matchesShiftVersion(file.lastReview, file.sequence);
  const why = file.concerns.length
    ? `Val Ortiz can check B-03 against the signed log. ${changed ? "Alex saw entry " + file.lastReview + ". The file now ends at " + file.sequence + ". The app would stop the stale save and keep the draft." : ""}`
    : file.missing.length
      ? "Lee’s loaded-run report counts. Jo’s earlier report only covers the idle line. Asking both repeats Lee’s work. Sending the file now leaves Alex short a report."
      : "Both accounts cover the loaded run. Alex can review the evidence without asking the crews again. Only an authorized person can verify the action.";
  return `<p class="desk-label">Your handoff</p><h2>${routes[choice][0]}</h2>
    <p class="desk-impact">${gaps} missed · ${repeats} unnecessary</p>
    ${choice !== expected ? `<p><strong>Better route · ${routes[expected][0]}</strong></p>` : ""}
    <p>${why}</p>
    <a class="desk-next" href="${locationFor(plan)}">${step === 2 ? "Compare the three handoffs" : "Continue to " + updates[step+1].at} <span aria-hidden="true">→</span></a>
    <a class="desk-retry" href="${locationFor(plan.slice(0, step))}">Try a different route</a>`;
}

function dispatch(step, plan, answered) {
  const { at, title, brief, file } = updates[step];
  return `<header class="desk-story" data-case-opening="ehs">
    <div><p class="desk-label">North plant · Shift coordinator · 17 Nov</p>
    <h1>${title}</h1><p>${brief}</p>
    ${step === 0 && !answered ? `<div class="desk-jump"><button type="button">Choose the next call ↓</button>
    <a href="#/dispatch?benchmark=yes">For managers · Compare workloads →</a></div>` : ""}</div>
    <img src="assets/line-three.svg" width="350" height="170" alt=""></header>
    <ol class="desk-timeline" aria-label="Shift timeline">${updates.map((item, i) =>
      `<li ${i === step ? 'aria-current="step"' : ""}>${item.at}<span>${["Handoff","Report","Message"][i]}</span></li>`).join("")}</ol>
    <div class="desk-grid">${evidence(file)}
      <section class="desk-choice" id="dispatch-choice" aria-label="Dispatch decision">
        ${answered ? response(step, plan) :
          `<p class="desk-label">${at} · Decision ${step+1} of 3</p>
          <h2>What would you do?</h2>
          ${Object.entries(routes).map(([key, [label]]) =>
            `<a class="desk-route" data-call="${key}" href="${locationFor([...plan, key], true)}">${label}<span aria-hidden="true">→</span></a>`
          ).join("")}`}
      </section>
    </div>`;
}

function debrief(plan = null) {
  const checklist = updates.map(({ file }) => {
    const reports = [...file.current, ...file.historical].filter(row => row.result === "supports");
    return new Set(reports.map(row => row.shift)).size === 2 ? "review" : "both";
  });
  const targeted = updates.map(step => compare(step, "review").expected);
  const approaches = [["Two names on file", checklist], ["Ask both crews every time", ["both", "both", "both"]], ["Follow the EHS evidence", targeted]];
  if (plan) approaches.unshift(["Your choices", plan]);
  return `<header class="desk-story"><div>
      <p class="desk-label">North plant · End of shift · ${action.id}</p>
      <h1>Can we cut repeat work without missing a report?</h1>
      <p>One repair. Three handoffs. A checklist counts both shifts, even when the conveyor was idle or a report is in dispute. EHS separates old reports from current ones and tracks unresolved questions.</p>
    </div></header>
    <div class="desk-grid">
      <section class="desk-log">
        <h2>Follow-ups across three decisions</h2>
        <table id="desk-score"><thead><tr><th>Routing method</th><th>Missed</th><th>Extra</th></tr></thead>
        <tbody>${approaches.map(([name, choices]) => {
          const results = updates.map((item, i) => compare(item, choices[i]));
          return `<tr><th scope="row">${name}</th><td>${results.reduce((n, r) => n + r.gaps, 0)}</td><td>${results.reduce((n, r) => n + r.repeats, 0)}</td></tr>`;
        }).join("")}</tbody></table>
        <p>A two-name checklist forwards any file with both crews represented. It misses the change of conditions and the disputed log. A well-kept tracker with revision and concern fields could catch both.</p>
        <p>Each unnecessary request counts once. A missing report or unresolved concern without a follow-up counts as one miss. For a pilot, replay the same files with both systems and measure staff time. These examples cannot predict savings or safety outcomes.</p>
      </section>
      <section class="desk-choice"><p class="desk-label">The EHS evidence</p><h2>Who needs to act?</h2>
      ${updates.map((item,i) => `<p><strong>${item.at} · ${routes[targeted[i]][0]}</strong><br>${plan ? "You chose “" + routes[plan[i]][0] + "”." : ["Only the day crew has reported on a loaded run.", "Both crews now have reports for the same condition.", "A new note disputes which line was observed."][i]}</p>`).join("")}
      <a class="desk-next" href="#/case?section=pilot">Test your pilot costs <span aria-hidden="true">→</span></a>
      <a class="desk-retry" href="#/dispatch">${plan ? "Replay from 18:00" : "Try the shift yourself"}</a></section>
    </div>`;
}

export function renderDesk(main, params) {
  const raw = params.get("plan")?.split(".") ?? [];
  const plan = raw.length <= updates.length && raw.every(key => Object.hasOwn(routes, key)) ? raw : [];
  const answered = plan.length > 0 && params.get("receipt") === "yes";
  const step = plan.length - Number(answered);
  main.innerHTML = `<article class="desk">
    ${params.get("benchmark") === "yes" ? debrief() : step === updates.length ? debrief(plan) : dispatch(step, plan, answered)}
    <p class="desk-caption">Synthetic exercise · Each decision uses the same incoming records for everyone. No requests are sent. No action is verified.</p>
    <details class="desk-more"><summary>Explore the full case and technical evidence</summary>
      <nav aria-label="Detailed exercises">
        <a data-section="revision" href="#/case?section=revision">Compare review conditions</a>
        <a data-section="refresh" href="#/case?section=refresh">Check for changes before verification</a>
        <a data-start-packet href="#/case?section=packet&amp;packet=evening">Start the shift handoff</a>
        <a data-section="round" href="#/case?section=round">Walk the dock</a>
        <a data-section="pilot" href="#/case?section=pilot">Compare the pilot costs</a>
      </nav>
    </details>
  </article>`;
  main.querySelector(".desk-jump button")?.addEventListener("click", () => {
    main.querySelector(".desk-route").focus();
    main.querySelector(".desk-choice").scrollIntoView({block:"start"});
  });
  if (answered && params.get("benchmark") !== "yes") {
    const panel = main.querySelector("#dispatch-choice");
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
    if (panel.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({ block: "start" });
  }
}
