import { workspace } from "./workspace.mjs";
import { areas, modules, menuFor, exampleRate } from "./application-scope.mjs";
import { followUp } from "./dispute.mjs";
import { action, assumptions, renderDeskCosts } from "./case.js";
import { reviewedExample } from "./revision-case.js";
import { refresh } from "./refresh-case.js";
import { matchesShiftVersion, verificationBrief } from "./revision-review.mjs";

// Each decision uses the same event prefix regardless of the previous answer.
// A coordinator's proposed handoff must never rewrite the incoming reports.
const reviewed = reviewedExample();
const late = refresh(reviewed, "late");
const updates = [
  {
    at: "18:00", label: "Shift handoff", title: "Who needs a call before handoff?",
    brief: "After a near miss, maintenance logged the new conveyor guard. The checklist has two names. Help Maya get both crews’ accounts of a loaded run without asking twice.",
    file: verificationBrief(action.id, reviewed.slice(0, 6)),
  },
  {
    at: "20:40", label: "Night report", title: "The night report is in.",
    brief: "Jo sends a second report. Alex has time to review the file before shift change. Can you pass it along, or is someone still missing?",
    file: verificationBrief(action.id, reviewed.slice(0, 7)),
  },
  {
    at: "21:42", label: "Late message", title: "A challenge after review.",
    brief: "Alex reviewed the file at 21:30 and drafted a verification note. A message just arrived. Decide who needs to act before Alex uses that draft.",
    file: late.brief,
  },
];

const routes = {
  both: ["Ask both crews for reports", ["Day", "Night"]],
  night: ["Ask only the night crew", ["Night"]],
  review: ["Send the file to Alex for review", []],
  log: ["Ask Val to check the shift log", ["Supervisor"]],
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

// A bookmark selects entries from the local route catalog. Discard the entire
// selection on an unknown choice, extra step or ambiguous duplicate parameter.
function readPlan(params) {
  const values = params.getAll("plan");
  if (values.length !== 1) return [];
  const parts = values[0].split(".");
  if (parts.length > updates.length) return [];
  const choices = Object.keys(routes);
  const plan = [];
  for (const part of parts) {
    const choice = choices.find(key => key === part);
    if (!choice) return [];
    plan.push(choice);
  }
  return plan;
}

function locationFor(plan, showResult = false) {
  if (!plan.length) return "#/dispatch";
  const query = new URLSearchParams({plan: plan.join(".")});
  if (showResult) query.set("receipt", "yes");
  return "#/dispatch?" + query;
}

// Only local UI code supplies tag and class names. Browser append treats strings
// as literal text. No HTML parser handles a choice, a note or a link.
function element(tag, className, ...contents) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...contents);
  return node;
}

function link(href, className, label, arrow = false) {
  const anchor = element("a", className, label);
  anchor.href = href;
  if (arrow) {
    const icon = element("span", "", "→");
    icon.setAttribute("aria-hidden", "true");
    anchor.append(icon);
  }
  return anchor;
}

const heading = text => element("h2", "", text);
const paragraph = (...parts) => element("p", "", ...parts);
const label = text => element("p", "desk-label", text);
const bold = text => element("strong", "", text);
const stamp = entry => entry.at.slice(8, 10) + " Nov · " + entry.at.slice(11, 16);

function evidence(file) {
  const log = element("section", "desk-log",
    element("div", "desk-log-top", heading("Line 3 · Shift log"), element("span", "", action.id)));
  log.setAttribute("aria-label", "Shift evidence");
  for (const shift of ["Day", "Night"]) {
    const entry = [...file.current, ...file.historical].find(row => row.shift === shift && row.result === "supports");
    log.append(element("div", "desk-entry",
      element("div", "", bold(shift + " · " + entry.actor),
        element("small", "", entry.reference + " / " + stamp(entry))),
      paragraph("“", entry.note, "”")));
  }
  const issue = file.concerns[0];
  if (issue) {
    log.append(element("div", "desk-dispute",
      bold(issue.reference + " · " + issue.actor + " · " + stamp(issue)),
      paragraph("“", issue.note, "”")));
  } else {
    log.append(element("p", "desk-target",
      bold("17 Nov · 06:00 / Request from " + action.owner), element("br"),
      "Please send each crew’s report from a loaded run."));
  }
  const entries = element("ol");
  const kinds = {scope: "Request", observe: "Observation", review: "Review"};
  for (const row of [...reviewed, ...file.concerns].slice(0, file.sequence)) {
    entries.append(element("li", "",
      bold(stamp(row) + " · " + row.actor),
      element("small", "", row.reference ?? kinds[row.kind]),
      paragraph(row.condition ?? row.note)));
  }
  log.append(element("details", "", element("summary", "", "Read all " + file.sequence + " entries"), entries));
  return log;
}

function response(panel, step, plan) {
  const { file } = updates[step];
  const choice = plan[step];
  const { expected, repeats, gaps } = compare(updates[step], choice);
  const changed = file.lastReview && !matchesShiftVersion(file.lastReview, file.sequence);
  const why = file.concerns.length
    ? "Val Ortiz can check B-03 against the signed log. " + (changed ? "Alex saw entry " + file.lastReview + ". The file now ends at " + file.sequence + ". EHS would keep the draft open until Alex checks the new entry." : "")
    : file.missing.length
      ? "Lee’s loaded-run report counts. Jo’s earlier report only covers the idle line. Asking both repeats Lee’s work. Sending the file now leaves Alex short a report."
      : "Both accounts cover the loaded run. Alex can review the evidence without asking the crews again. Only an authorized person can verify the action.";
  panel.append(label("Your handoff"), heading(routes[choice][0]),
    element("p", "desk-impact", gaps + " missed · " + repeats + " unnecessary"));
  if (choice !== expected) panel.append(paragraph(bold("Better route · " + routes[expected][0])));
  panel.append(paragraph(why),
    link(locationFor(plan), "desk-next", step === 2 ? "Compare the three handoffs" : "Continue to " + updates[step+1].at, true),
    link(locationFor(plan.slice(0, step)), "desk-retry", "Try a different route"));
}

function dispatch(article, step, plan, answered) {
  const { at, title, brief, file } = updates[step];
  const intro = element("div", "", label("North plant · Shift coordinator · 17 Nov"),
    element("h1", "", title), paragraph(brief));
  const image = element("img");
  image.src = "assets/line-three.svg";
  image.width = 350;
  image.height = 170;
  image.alt = "";
  const story = element("header", "desk-story", intro, image);
  story.dataset.caseOpening = "ehs";

  const timeline = element("ol", "desk-timeline");
  timeline.setAttribute("aria-label", "Shift timeline");
  updates.forEach((item, index) => {
    const marker = element("li", "", item.at, element("span", "", item.label));
    if (index === step) marker.setAttribute("aria-current", "step");
    timeline.append(marker);
  });

  const panel = element("section", "desk-choice");
  panel.id = "dispatch-choice";
  panel.setAttribute("aria-label", "Dispatch decision");
  if (answered) response(panel, step, plan);
  else {
    panel.append(label(at + " · Decision " + (step + 1) + " of 3"), heading("What would you do?"));
    for (const [key, [name]] of Object.entries(routes)) {
      const call = link(locationFor([...plan, key], true), "desk-route", name, true);
      call.dataset.call = key;
      panel.append(call);
    }
    if (step === 0) {
      const jump = element("button", "", "Choose the next call ↓");
      jump.type = "button";
      jump.addEventListener("click", () => {
        panel.querySelector(".desk-route").focus();
        panel.scrollIntoView({block:"start"});
      });
      intro.append(element("div", "desk-jump", jump,
        link("#/dispatch?benchmark=yes", "", "For managers · Is a pilot worth it? →")));
    }
  }
  article.append(story, timeline, element("div", "desk-grid", evidence(file), panel));
}

function checklistPlan() {
  return updates.map(({ file }) => {
    const reports = [...file.current, ...file.historical].filter(row => row.result === "supports");
    return new Set(reports.map(row => row.shift)).size === 2 ? "review" : "both";
  });
}

function debrief(article, pilotURL, deskURL, plan = null) {
  const checklist = checklistPlan();
  const targeted = updates.map(step => compare(step, "review").expected);
  const approaches = [["Two names on file", checklist], ["Ask both crews every time", ["both", "both", "both"]], ["Follow the EHS evidence", targeted]];
  if (plan) approaches.unshift(["Your choices", plan]);
  const intro = element("div", "", label("North plant · End of shift · " + action.id),
    element("h1", "", "Should we pilot EHS for shift handoffs?"),
    paragraph("A work order tells you what maintenance installed. Only the crews can tell Alex what happened in use. Can one coordinator follow the repair across shifts with fewer repeat calls?"));
  const rows = element("tbody");
  for (const [name, choices] of approaches) {
    const results = updates.map((item, i) => compare(item, choices[i]));
    const method = element("th", "", name);
    method.scope = "row";
    rows.append(element("tr", "", method,
      element("td", "", results.reduce((n, r) => n + r.gaps, 0)),
      element("td", "", results.reduce((n, r) => n + r.repeats, 0))));
  }
  const table = element("table", "", element("thead", "", element("tr", "",
    ...["Approach", "Missed", "Extra"].map(name => element("th", "", name)))), rows);
  table.id = "desk-score";
  const story = link("https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/ehs.md",
    "desk-story-link", "SafetyMP · Why two signatures can leave a repair in doubt ↗");
  story.target = "_blank";
  story.rel = "noopener noreferrer";
  const log = element("section", "desk-log", heading("Follow-ups across three decisions"), table,
    paragraph("Two names hid the missing night report and Sam’s later question. Calling both crews every time added five requests and still left the disputed log unassigned."),
    paragraph("Each unassigned follow-up counts as a miss. Each unnecessary request counts as an extra. Check whether your tracker can show who owes an answer when the facts change."),
    paragraph(story));
  const panel = element("section", "desk-choice", label("Line 3 · Ownership"), heading("Who carries this across shifts?"),
    paragraph("Maya Chen owns the follow-up. Val Ortiz checks disputed entries. Alex Morgan reviews what the operators saw and decides whether the fix worked."));
  const reasons = [
    "Only the day crew has reported on a loaded run.",
    "Both crews now have reports for the same condition.",
    "A new note disputes which line was observed.",
  ];
  updates.forEach((item,i) => panel.append(paragraph(bold(item.at + " · " + routes[targeted[i]][0]),
    element("br"), plan ? "You chose “" + routes[plan[i]][0] + "”." : reasons[i])));
  panel.append(link(pilotURL, "desk-next", "Test your pilot costs", true),
    link(deskURL, "desk-retry", plan ? "Replay from 18:00" : deskURL === "#/dispatch" ? "Try the shift yourself" : "Resume your shift"));
  article.append(element("header", "desk-story", intro), element("div", "desk-grid", log, panel));
}

function pilot(article, workloadURL, deskURL, completed) {
  const intro = element("div", "", label("North plant · Pilot decision"),
    element("h1", "", "Would the time saved pay for EHS?"),
    paragraph("A faster handoff can leave a dispute open. Compare costs through final review. These fictional estimates include staff time, which may never become cash savings."));
  const model = element("section", "case-study desk-model");
  const decision = element("section", "desk-choice funding-choice", heading("What would you fund?"),
    link(workloadURL, "desk-next", completed ? "Return to your handoffs" : "Compare the handoffs", true),
    link(deskURL, "desk-retry", completed ? "Replay the shift" : "Go to shift desk"));
  article.append(element("header", "desk-story", intro), element("div", "desk-grid", model, decision));
  return model;
}

// Retain only the known numeric planning inputs when moving between desk views.
// Each link starts with a local route and a validated sequence of choices.
function withCosts(route, values) {
  const [base, query] = route.split("?");
  const params = new URLSearchParams(query);
  for (const [key, standard] of Object.entries(assumptions)) {
    if (values[key] === standard) params.delete(key);
    else params.set(key, values[key]);
  }
  return base + (params.size ? "?" + params : "");
}

function button(text, id, handler) {
  const node = element("button", "", text);
  node.type = "button";
  node.id = id;
  node.addEventListener("click", handler);
  return node;
}

function trialState(params, plan) {
  const canRespond = plan.length === updates.length;
  const assigned = canRespond && (plan[2] === "log" || params.get("assigned") === "yes");
  const reply = assigned && params.getAll("reply").length === 1 ?
    ["old", "current"].find(item => item === params.get("reply")) ?? "" : "";
  const check = assigned && params.getAll("check").length === 1 ?
    ["fresh", "prior", "hold"].find(item => item === params.get("check")) ?? "" : "";
  return {assigned, reply, check};
}

function reviewStatus(state) {
  const {file} = followUp(late.entries, state.reply, state.check);
  if (file.reviewed) return "Alex reviewed the corrected file. The repair still needs a separate human decision.";
  if (!file.ready) return state.assigned ? "Val still owes a response to B-03." : "Maya still needs to assign B-03 to Val.";
  return "Val answered B-03. Alex still owes a fresh review.";
}

function disputePanel(state, onChange) {
  const block = element("section", "desk-dispute-panel");
  block.setAttribute("aria-label", "Resolve the disputed line number");
  const note = element("div", "reply-card");
  const result = element("div", "review-result");
  result.id = "follow-result";
  result.setAttribute("role", "status");
  const controls = element("div", "follow-controls");
  const trail = element("ol", "follow-history");
  const assign = button("Ask Val to investigate now", "assign-val", () => {
    state.assigned = true;
    render();
    controls.querySelector("button").focus();
  });
  const reply = (value) => {
    state.reply = value;
    state.check = "";
    render();
  };
  const decide = (value) => {
    state.check = value;
    render();
  };
  const replies = element("div", "follow-buttons",
    button("A-03 · Earlier correction", "reply-old", () => reply("old")),
    button("B-03 · Signed packing sheet", "reply-current", () => reply("current")),
    button("No reply yet", "reply-pending", () => reply("")));
  const choices = element("div", "follow-buttons",
    button("Use the 21:30 review", "review-prior", () => decide("prior")),
    button("Ask Alex to review again", "review-fresh", () => decide("fresh")),
    button("Leave for the next shift", "review-hold", () => decide("hold")));
  controls.append(
    element("div", "", element("h4", "", "Which record does Val return?"), replies, note),
    element("div", "", element("h4", "", "What should Alex do?"), choices, result));
  block.append(element("h3", "", "Can Alex review the file now?"),
    paragraph("Sam questions which line Jo observed. A call to Val assigns the work. The answer must address B-03."),
    assign, controls, element("details", "", element("summary", "", "Read the shift record after 21:30"), trail));
  function render() {
    assign.hidden = state.assigned;
    controls.hidden = !state.assigned;
    for (const [i, value] of ["old","current",""].entries())
      replies.children[i].setAttribute("aria-pressed", String(state.reply === value));
    for (const [i, value] of ["prior","fresh","hold"].entries())
      choices.children[i].setAttribute("aria-pressed", String(state.check === value));
    const {file, correction, changes, priorStillCurrent} = followUp(late.entries, state.reply, state.check);
    note.replaceChildren(bold(correction ? "Val Ortiz · " + correction.reference : "Awaiting Val’s reply"),
      paragraph(correction?.note ?? "Both crews reported, but the line number is still in dispute."));
    const status = file.reviewed ? "Fresh review recorded · entry " + file.sequence :
      state.check === "prior" && !priorStillCurrent ? "Earlier review out of date" :
      state.check === "hold" ? "Next shift takes over" :
      !file.ready ? "Review blocked · B-03 open" : "B-03 resolved · new review needed";
    result.replaceChildren(bold(status), paragraph(reviewStatus(state)));
    if (state.check === "prior") result.append(paragraph("Alex checked entry 8. The record now ends at entry " + file.sequence + ". The old draft cannot be used."));
    if (state.check === "fresh" && !file.ready) result.append(paragraph("Two reports cannot settle Sam’s question. A fresh review needs the matching correction first."));
    trail.replaceChildren(...changes.map(row => element("li", "",
      bold(stamp(row) + " · " + row.actor + (row.reference ? " · " + row.reference : "")), paragraph(row.note))));
    onChange();
  }
  render();
  return block;
}

// These are repository paths, never values from a bookmark or the shift data.
function source(path, caption) {
  const repo = "https://github.com/SafetyMP/Autonomous-EHS-Management";
  const kind = path.endsWith("/") ? "/tree/main/" : "/blob/main/";
  const anchor = link(path ? repo + kind + path : repo, "", caption);
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function exampleCalculator() {
  const hours = element("select", "", new Option("200,000", "200000"),
    new Option("400,000", "400000"), new Option("0", "0"));
  hours.id = "sample-hours";
  const output = element("output");
  output.id = "sample-rate";
  const update = () => {
    const rate = exampleRate(Number(hours.value));
    output.value = rate === null ? "Rate unavailable · No hours" : "2 × 200,000 ÷ " + hours.selectedOptions[0].text + " = " + rate;
  };
  hours.addEventListener("change", update);
  update();
  return element("div", "scope-calculator", element("label", "", "Browser example · Hours worked", hours), output);
}

function applicationExplorer(back, close, route) {
  const area = element("select");
  area.id = "scope-area";
  const feature = element("select");
  feature.id = "scope-feature";
  const mode = element("select", "", new Option("Desk", "desk"), new Option("Field · limited role", "field"));
  mode.id = "scope-mode";
  const navigation = element("div", "", element("label", "", "Menu preview", mode));
  const visibility = paragraph();
  visibility.setAttribute("role", "status");
  navigation.append(visibility);
  const info = element("div", "scope-info");
  info.id = "scope-info";
  info.setAttribute("aria-live", "polite");
  const byArea = () => areas[area.selectedIndex].items;
  const selected = () => byArea()[feature.selectedIndex];
  function preview() {
    const items = menuFor(mode.value);
    visibility.replaceChildren(bold(items.length + " of " + modules.length + " destinations · " +
      (items.includes(selected()) ? "Listed" : "Hidden")), " in this menu. Access still depends on permissions.");
  }
  function show() {
    const item = selected();
    navigation.hidden = !item.route;
    if (item.route) preview();
    const tiers = { Core:"Full workflow", Connected:"Linked workspace", Plumbing:"Limited implementation" };
    const subtitle = item.route ? item.stage + " · " + tiers[item.stage] : item.stage;
    info.replaceChildren(element("p", "scope-stage", subtitle), element("h3", "", item.title));
    if (item.route) info.append(element("code", "", item.route));
    info.append(paragraph(item.description), paragraph(bold("Inspect locally · "), item.inspect));
    if (item.key === "analytics/incidence-rates") info.append(exampleCalculator());
    const files = element("div", "scope-files");
    for (const path of item.source) {
      const filename = path.split("/").filter(Boolean).at(-1);
      files.append(source(path, filename === "page.tsx" ? "Page" : filename));
    }
    info.append(paragraph(bold("Source · GitHub opens in new tabs")), files,
      paragraph(bold("Test · "), source(item.check, item.evidence)));
  }
  function populate() {
    feature.replaceChildren(...byArea().map(item => new Option(item.title, item.key)));
    show();
  }
  for (const group of areas) area.append(new Option(group.name + " (" + group.items.length + ")", group.name));
  area.addEventListener("change", populate);
  feature.addEventListener("change", show);
  mode.addEventListener("change", preview);
  if (route) area.selectedIndex = areas.findIndex(group => group.items.some(item => item.route === route));
  populate();
  if (route) {
    feature.selectedIndex = byArea().findIndex(item => item.route === route);
    show();
  }
  const title = heading("Technical · Application map");
  title.tabIndex = -1;
  const controls = element("div", "desk-replay", title,
    paragraph("Browse the dashboard and services. Examples run here with fictional data. No server connections."),
    element("label", "", "Work area or service", area), element("label", "", "Feature", feature), navigation,
    element("div", "follow-buttons", button(route ? "Back to workspace" : "Back to draft check", "back-draft", back),
      button("Return to my decision", "close-map", close)));
  return [controls, info];
}

function developerTrace() {
  return element("section", "desk-source",
    element("h3", "", "Trace the verification check"),
    paragraph(source("", "EHS on GitHub"), " · New tabs"),
    element("ol", "",
      element("li", "", source("demo/shift-desk.js", "shift-desk.js"), " passes entry counts to ",
        source("demo/revision-review.mjs", "revision-review.mjs"), ". Both must be equal, nonnegative safe integers."),
      element("li", "", "Server · ", source("src/server/trpc/routers/capa.ts", "capa.ts · updateStatus"),
        " uses ", element("code", "", "expectedShiftVersion ?? 0"), ". An omitted version matches only empty history."),
      element("li", "", source("src/server/trpc/routers/shiftReview.ts", "shiftReview.ts"),
        " locks the action before counting events. A mismatch raises ", element("code", "", "CONFLICT"), " before any write.")),
    paragraph(bold("Tests"), " · ", source("tests/demo-pages/desk.spec.ts", "Browser"), " · ",
      source("tests/integration/trpc/capa-verification.test.ts", "Router writes"), " · ",
      source("tests/integration/trpc/capa-postgres.test.ts", "PostgreSQL")));
}

// The technical panel reads the currently displayed snapshot. A count match
// checks freshness only, independently from the shift review or closure.
function technicalPanel(article, navigation, currentFile) {
  const section = element("section", "desk-tech");
  section.hidden = true;
  section.id = "desk-tech";
  const title = heading("Technical · Draft freshness");
  title.tabIndex = -1;
  const select = element("select");
  select.id = "draft-source";
  const field = element("label", "", "Version supplied by the reviewer", select);
  const result = element("div", "tech-outcome");
  result.setAttribute("role", "status");
  result.id = "draft-result";
  const trigger = button("Technical", "open-technical", () => {
    if (!section.hidden) return close();
    section.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    title.focus({preventScroll:true});
    section.scrollIntoView({block:"start"});
  });
  trigger.setAttribute("aria-controls", section.id);
  trigger.setAttribute("aria-expanded", "false");
  function close() {
    section.hidden = true;
    section.replaceChildren(replay, trace);
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus({preventScroll:true});
    navigation.scrollIntoView({block:"start"});
  }
  navigation.append(trigger);
  const replay = element("div", "desk-replay", title,
    paragraph("Browser simulation · No API calls or writes."),
    field, result);
  const trace = developerTrace();
  function display(nodes) {
    section.replaceChildren(...nodes);
    section.querySelector("h2").focus({preventScroll:true});
    section.scrollIntoView({block:"start"});
  }
  const work = button("Try the field workspace →", "open-workspace", () => {
    const back = () => {
      display([replay,trace]);
      work.focus({preventScroll:true});
    };
    const inspect = (route, resume) => display(applicationExplorer(() => display(resume()), close, route));
    display(workspace({element, heading, button, paragraph, bold, source}, back, close, inspect));
  });
  field.before(work);
  const browse = button("Explore 33 modules and services →", "open-map", () => {
    const back = () => {
      section.replaceChildren(replay, trace);
      browse.focus({preventScroll:true});
      section.scrollIntoView({block:"start"});
    };
    display(applicationExplorer(back, close));
  });
  replay.append(element("div", "follow-buttons", browse, button("Return to my decision", "close-technical", close)));
  section.append(replay, trace);
  article.prepend(section);
  function evaluate() {
    const file = currentFile();
    const draft = select.value === "latest" ? file.sequence : reviewed.length > file.sequence ? file.lastReview : reviewed.length;
    if (select.value === "unavailable") {
      result.replaceChildren(bold("Pause · current record unavailable"),
        paragraph("Read failed. Skip matchesShiftVersion and keep the draft. A failed read is different from an empty history."));
      return;
    }
    const match = matchesShiftVersion(draft, file.sequence);
    result.replaceChildren(bold(match ? "Versions match" : "Draft out of date"),
      paragraph("Draft entry " + draft + " · Latest entry " + file.sequence),
      element("code", "desk-call", "matchesShiftVersion(" + draft + ", " + file.sequence + ") → " + match),
      paragraph(match ? "Only the version matches. Permissions, status and verification notes are separate checks." :
        "The server would reject this draft. Reload the history."),
      paragraph(file.concerns.length ? "Open question · B-03 still needs a matching reply." :
        file.reviewed ? "Alex reviewed the file. Verification is separate." :
        file.missing.length ? "Missing shift · " + file.missing.join(" and ") : "Current reports still need human review."));
  }
  function refreshTechnical() {
    const file = currentFile();
    const prior = reviewed.length > file.sequence ? file.lastReview : reviewed.length;
    select.replaceChildren(new Option("Earlier review · entry " + prior, "earlier"),
      new Option("Current record · entry " + file.sequence, "latest"),
      new Option("Current record unavailable", "unavailable"));
    evaluate();
  }
  select.addEventListener("change", evaluate);
  refreshTechnical();
  return refreshTechnical;
}

function fundingDecision(panel, plan, state) {
  const calls = plan ?? checklistPlan();
  const counts = updates.map((item,index) => compare(item,calls[index]));
  const missed = counts.reduce((n,r) => n + r.gaps,0);
  const extra = counts.reduce((n,r) => n + r.repeats,0);
  const {file} = followUp(late.entries, state.reply, state.check);
  const summary = element("div", "funding-summary",
    label(plan ? "Your three calls" : "Sample · Two names on file"),
    element("div", "funding-counts",
      element("div", "", bold(missed), " missed"), element("i", "", " · "),
      element("div", "", bold(extra), " extra")),
    paragraph(plan ? reviewStatus(state) : "The checklist missed the need for a new night report and a check of the disputed log."));
  const outcome = element("div", "funding-result");
  outcome.id = "funding-result";
  outcome.setAttribute("role","status");
  let costs;
  function choose(pilot) {
    if (!costs) return;
    keep.setAttribute("aria-pressed", String(!pilot));
    pilotButton.setAttribute("aria-pressed", String(pilot));
    const {amount, difference} = costs;
    const comparison = Math.abs(difference) < .5 ? "Both options cost the same to the nearest dollar." :
      "EHS costs " + amount + (difference > 0 ? " more" : " less") + " than the tracker in year one.";
    const handoff = !file.ready
      ? "Sam’s question is open. Maya must track it through Val’s answer and Alex’s review."
      : !file.reviewed ? "Val answered Sam. Maya still needs Alex to review the correction."
      : "Maya got Sam’s question back to Alex for review. Include that second review in the cost.";
    const price = Math.abs(difference) < .5 ? "Costs are tied" :
      (difference < 0) === pilot ? "Lower modeled cost" : "Higher modeled cost";
    const next = pilot
      ? "Maya can time the same cases through review in both systems. Keep the tracker if it does as well for less."
      : "Give each question a named owner. Have Maya time the same cases before changing tools.";
    outcome.replaceChildren(bold((pilot ? "Pilot EHS" : "Keep the tracker") + " · " + price), paragraph(comparison),
      paragraph(handoff), element("h3", "", "What to measure next"), paragraph(next),
      paragraph("Count missing accounts, repeat calls and unresolved questions alongside staff minutes."));
  }
  const keep = button("Keep the tracker", "fund-tracker", () => choose(false));
  const pilotButton = button("Pilot EHS", "fund-pilot", () => choose(true));
  summary.append(element("div", "follow-buttons", keep, pilotButton), outcome);
  panel.insertBefore(summary, panel.querySelector(".desk-next"));
  return (comparison) => {
    costs = comparison;
    keep.disabled = pilotButton.disabled = !costs;
    for (const option of [keep, pilotButton]) option.setAttribute("aria-pressed", "false");
    outcome.textContent = costs ? "" : "Complete the worksheet first.";
  };
}

export function renderDesk(main, navigation, params, values) {
  const plan = readPlan(params);
  const answered = plan.length > 0 && params.get("receipt") === "yes";
  const step = plan.length - Number(answered);
  const completed = step === updates.length;
  const showCosts = params.get("pilot") === "yes";
  const showWorkload = completed || params.get("benchmark") === "yes";
  const resume = locationFor(plan, answered);
  const deskURL = completed ? "#/dispatch" : resume;
  const prefix = resume + (plan.length ? "&" : "?");
  const workloadURL = completed ? resume : prefix + "benchmark=yes";
  const pilotURL = prefix + "pilot=yes";
  navigation.replaceChildren(link(deskURL, "", "Shift desk"), link(workloadURL, "", "Workload"), link(pilotURL, "", "Pilot costs"));
  navigation.children[showCosts ? 2 : showWorkload ? 1 : 0].setAttribute("aria-current", "page");
  const article = element("article", "desk");
  let model;
  if (showCosts) model = pilot(article, workloadURL, deskURL, completed);
  else if (showWorkload) debrief(article, pilotURL, deskURL, completed ? plan : null);
  else dispatch(article, step, plan, answered);
  article.append(element("p", "desk-caption", "Synthetic exercise · Everyone receives the same shift reports. No requests are sent. No action is verified."));
  main.replaceChildren(article);
  const panel = article.querySelector("#dispatch-choice");
  const state = trialState(params, plan);
  const snapshot = () => plan.length === updates.length
    ? followUp(late.entries, state.reply, state.check).file
    : updates[step].file;
  const refreshTechnical = technicalPanel(article, navigation, snapshot);
  function withReview(route) {
    if (plan.length !== updates.length) return route;
    const query = new URLSearchParams(route.split("?")[1]);
    if (query.get("plan") !== plan.join(".")) return route;
    if (state.assigned && plan[2] !== "log") query.set("assigned", "yes");
    if (state.reply) query.set("reply", state.reply);
    if (state.check) query.set("check", state.check);
    return "#/dispatch?" + query;
  }
  const links = [...navigation.querySelectorAll('a[href^="#/dispatch"]'), ...article.querySelectorAll('a[href^="#/dispatch"]')]
    .map(anchor => [anchor, anchor.hash]);
  function updateLinks(inputs) {
    for (const [anchor, route] of links) anchor.href = withCosts(withReview(route), inputs);
  }
  if (model) {
    const onComparison = fundingDecision(article.querySelector(".desk-choice"), completed ? plan : null, state);
    renderDeskCosts(model, values, ({assumptions: inputs}) => {
      updateLinks(inputs);
      history.replaceState(null, "", withCosts(withReview(pilotURL), inputs));
    }, onComparison);
  } else if (plan.length === updates.length && (!showWorkload || completed)) {
    const handoff = article.querySelector(".desk-choice");
    const latest = element("p", "desk-impact");
    handoff.insertBefore(latest, handoff.querySelector(".desk-next"));
    const follow = disputePanel(state, () => {
      latest.textContent = reviewStatus(state);
      updateLinks(values);
      refreshTechnical();
      history.replaceState(null, "", withCosts(withReview(resume), values));
    });
    article.querySelector(".desk-grid").after(follow);
    if (panel) {
      follow.append(element("div", "desk-choice follow-next",
        panel.querySelector(".desk-next"), panel.querySelector(".desk-retry")));
    }
  } else updateLinks(values);
  if (answered && panel) {
    panel.tabIndex = -1;
    panel.focus({preventScroll:true});
    if (panel.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({block:"start"});
  }
}
