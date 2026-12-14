// Browser fixtures supply records and permissions. Production code supplies the
// menu, shortcuts, queue ranking, field horizon, transitions and review checks.
import { areas, menuFor } from "./application-scope.mjs";
import {
  allowedInspectionTransition, allowedWorkPermitTransition, filterFieldPendingItems,
  findWorkspaces, incidentEdges, intakeActions, nextCapaStatus, scoreActionQueueItem,
  sortActionQueueItems, tierLabels,
} from "./workspace-rules.mjs";
import { reviewShifts, ReviewError } from "./revision-review.mjs";

const flags = [
  ["canIncidentCreate", "Incident"], ["canObservationCreate", "Observation"],
  ["canInspectionCreate", "Inspection"], ["canPermitCreate", "Work permit"],
];

export function exampleMenu(layout, permissions, query, filter) {
  const visible = menuFor(layout);
  const sections = areas.map(group => ({
    title:group.name, items:group.items.filter(item => visible.includes(item))
      .map(item => ({href:item.route, label:item.title})),
  }));
  return findWorkspaces(sections, intakeActions(permissions), query, filter);
}

export function exampleQueue(owner, days, status) {
  const now = new Date("2026-11-16T12:00:00Z");
  function row(type, title, offset) {
    const dueAt = new Date(now.getTime() + offset * 86400000);
    return {type, title, dueAt:dueAt.toISOString(), ...scoreActionQueueItem({type, dueAt, now})};
  }
  // Fixed eligible rows from the perspective of one member. The live query
  // selects owned pending, planned or in-progress CAPAs before scoring them.
  const rows = [row("approval_step", "Permit approval", 1), row("training", "Training renewal", 3)];
  if (owner === "Maya" && ["pending_approval","planned","in_progress"].includes(status)) {
    rows.push(row("capa", "CA-46 · Reconcile line IDs", days));
  }
  return {desk:sortActionQueueItems(rows), field:filterFieldPendingItems(rows, now).slice(0, 3)};
}

export function exampleReview(reviewer) {
  const stamp = { actionId:"CA-46", revision:1, at:"2026-11-16T18:00:00Z" };
  return reviewShifts(stamp.actionId, [
    {...stamp, kind:"scope", actor:"Sam", condition:"Match each log entry to one line ID."},
    {...stamp, kind:"observe", shift:"Day", actor:"Jo", reference:"D-46", result:"supports", note:"Day log references line 3."},
    {...stamp, kind:"observe", shift:"Night", actor:"Lee", reference:"N-46", result:"supports", note:"Night log references line 4."},
    {...stamp, kind:"review", actor:reviewer, note:"Checked both references."},
  ]);
}

export function workspace({element, heading, button, paragraph, bold, source}, back, close, inspectModule) {
  const left = element("div", "desk-replay work-controls");
  const right = element("div", "scope-info work-record");
  const fields = element("div", "work-fields");
  const footer = element("div", "follow-buttons");
  const count = paragraph();
  count.setAttribute("role", "status");
  count.id = "work-count";
  const label = (text, input) => element("label", "", text, input);
  const choices = (id, pairs) => {
    const select = element("select", "", ...pairs.map(([value, text]) => new Option(text, value)));
    select.id = id;
    return select;
  };
  const query = element("input");
  query.type = "search";
  query.id = "work-query";
  query.placeholder = "Try shift evidence or TRIR";
  const mode = choices("work-mode", [["field","Field · limited menu"],["desk","Desk · full menu"]]);
  const filter = choices("work-filter", [["intake","Start a field record"],["all","All workspaces"],
    ["Core","Core workflows"],["Connected","Connected workspaces"],["Plumbing","Limited features"]]);
  const grants = element("fieldset", "work-grants", element("legend", "", "Example create permissions"));
  const permissions = flags.map(([key, name]) => {
    const box = element("input");
    box.type = "checkbox";
    box.name = key;
    box.id = "work-" + key;
    grants.append(element("label", "", box, name));
    return box;
  });
  fields.append(label("Menu", mode), label("Workspace guide", filter), label("Find a workspace", query), grants, count);
  const result = element("div");
  result.id = "work-result";
  result.setAttribute("role","status");
  const buttons = (...nodes) => element("div", "follow-buttons", ...nodes);
  function refs(...entries) {
    return element("div","work-refs", bold("GitHub · New tabs"),
      element("div","scope-files", ...entries.map(([title,path]) => source(path, title))));
  }
  const menuSources = refs(["Workspace search","src/lib/dashboard/workspace-guide.ts"],
    ["Field forms","src/lib/dashboard/field-intake.ts"],["Menu tests","tests/unit/dashboard/workspace-guide.test.ts"],
    ["Browser tests","tests/demo-pages/workspace.spec.ts"]);
  const actionSources = refs(["Queue rules","src/lib/tasks/actionQueue.ts"],
    ["Owner query","src/server/services/tasks/actionQueueQuery.ts"],
    ["Queue tests","tests/unit/tasks/action-queue.test.ts"],["Example tests","tests/unit/pages-workspace.test.ts"]);
  const end = () => [button("Reset example", "work-reset", reset),
    button("Back to draft check", "work-back", back), button("Return to my decision", "work-close", close)];

  function stage(title, text, record = true) {
    const h = heading(title);
    h.tabIndex = -1;
    footer.replaceChildren(...(record ? [button("Workspace results", "work-menu", menu)] : []), ...end());
    left.replaceChildren(h, paragraph("Local example · No sign-in or writes."), paragraph(text), footer);
    right.replaceChildren();
    if (left.isConnected) {
      h.focus({preventScroll:true});
      left.parentElement.scrollIntoView({block:"start"});
    }
  }
  function card(kicker, title, ...content) {
    right.replaceChildren(element("p","scope-stage",kicker), element("h3","",title), ...content);
  }
  let start = 0;
  function showResults() {
    const allowed = Object.fromEntries(permissions.map(box => [box.name, box.checked]));
    const matches = exampleMenu(mode.value, allowed, query.value, filter.value)
      .flatMap(group => group.items);
    const visible = matches.slice(start, start + 4);
    count.textContent = matches.length + " matches · " + menuFor(mode.value).length + " destinations in this menu";
    card("Workspace results", matches.length ? (start+1) + "–" + (start+visible.length) + " of " + matches.length : "No matches in this view");
    if (!matches.length) right.append(paragraph("Clear the search, try another menu or choose a sample create permission."));
    for (const {href, label:title, guide, action} of visible) {
      const item = element("div", "work-hit", bold(title), paragraph(tierLabels[guide.tier] + " · " + guide.task));
      if (action) {
        item.append(button(action.label, "work-" + href.split("/").at(-1), () => startRecord(href)));
      } else {
        item.append(button("Inspect " + title, "work-view-" + href.slice(1).replaceAll("/","-"),
          () => inspectModule(href, () => { menu(); return [left,right]; })));
      }
      right.append(item);
    }
    const pages = buttons();
    function page(offset) {
      start += offset;
      showResults();
      const h = right.querySelector("h3");
      h.tabIndex = -1;
      h.focus();
    }
    if (start > 0) pages.append(button("Previous", "work-prev", () => page(-4)));
    if (start + 4 < matches.length) pages.append(button("Next results", "work-next", () => page(4)));
    right.append(pages, menuSources);
  }
  function menu() {
    stage("Technical · Field workspace", "Try Report incident to see who gets the follow-up. Switch to All workspaces to search beyond forms.", false);
    footer.before(fields);
    showResults();
  }
  function reset() {
    mode.value = "field";
    filter.value = "intake";
    query.value = "";
    permissions.forEach((box,index) => { box.checked = index < 2; });
    start = 0;
    menu();
  }
  function search() { start = 0; showResults(); }
  query.addEventListener("input", search);
  mode.addEventListener("change", search);
  filter.addEventListener("change", search);
  grants.addEventListener("change", search);

  function startRecord(href) {
    const item = areas.flatMap(group => group.items).find(entry => entry.route === href);
    const sources = refs(["New form","src/app" + href + "/new/page.tsx"], ["Router",item.source[1]],
      ["Router tests",item.check], ["Example tests","tests/demo-pages/workspace.spec.ts"]);
    const route = element("code", "", href + "/new");
    const hint = paragraph("The form uses a fictional record. Later steps assume separate, authorized staff.");
    result.replaceChildren();
    if (item.key === "incidents") {
      stage("INC-17 · Open", "Two shift logs give different line numbers for one work order. The reporting account hands the case to an investigator.");
      footer.before(buttons(button("Start investigation", "work-investigate", () => {
        if (incidentEdges.open.investigating === "forward") plan();
      }), button("Try closing now", "work-skip", () => {
        if (incidentEdges.open.closed === "forbidden") result.textContent = "Blocked · Investigate first. Closing also needs a cause summary and justification.";
      })));
      card("Report incident · Core", "Two logs, one work order", route, hint, result, sources);
    } else if (item.key === "observations") {
      stage("OBS-17 · Open", "A colleague notices the duplicate reference. Assign follow-up and link an existing action.");
      const owner = choices("work-assignee", [["Maya","Maya"],["Lee","Lee"]]);
      footer.before(label("Follow-up owner", owner), buttons(button("Assign and link CA-46", "work-link", () => {
        result.textContent = "Acknowledged · " + owner.value + " owns follow-up. CA-46 is linked. The observation remains open for work.";
        owner.disabled = true;
        left.querySelector("#work-link").disabled = true;
        left.querySelector("h2").textContent = "OBS-17 · Acknowledged";
      })));
      card("Log observation · Core","Duplicate log reference", route, hint,
        paragraph("Assignment requires an organization member. Linking also requires CAPA read access."), result, sources);
    } else {
      const permit = item.key === "permits";
      let status = permit ? "draft" : "scheduled";
      stage(permit ? "PTW-17 · Work permit" : "INS-17 · Inspection",
        permit ? "A coordinator submits a draft to a named approver. Test whether a direct status change can activate it." :
          "An inspection is scheduled. Check what happens if you skip the in-progress step.");
      const moves = buttons();
      footer.before(moves);
      const state = element("h3");
      function update() {
        state.textContent = status.replaceAll("_"," ");
        moves.replaceChildren();
        const options = permit ? [["pending_approval","Submit to Alex"],["active","Try direct activation"]] :
          [["in_progress","Start inspection"],["completed","Complete inspection"]];
        for (const [next,text] of [...options,["cancelled","Cancel record"]]) {
          if (status === next || (next === "pending_approval" && status !== "draft")) continue;
          moves.append(button(text, "work-to-" + next, () => {
            const valid = permit ? allowedWorkPermitTransition({status},next) : allowedInspectionTransition(status,next);
            if (!valid) {
              result.textContent = permit ? "Blocked · Only approval resolution can activate a permit." :
                "Blocked · Start the inspection before completing it.";
              return;
            }
            status = next;
            result.textContent = status === "pending_approval" ? "Alex has the decision. The permit is still inactive." :
              "Recorded in this example only.";
            update();
            state.tabIndex = -1;
            state.focus();
          }));
        }
        if (["completed","cancelled"].includes(status)) moves.replaceChildren();
      }
      right.append(element("p","scope-stage",item.stage + " · Example status"),state,route,hint,result,sources);
      update();
    }
  }

  function plan() {
    stage("INC-17 · Investigating", "Plan CA-46 to reconcile the two line IDs. Compare Maya’s queues before assigning the work.");
    const owner = choices("work-owner", [["Maya","Maya"],["Lee","Lee"],["","Unassigned"]]);
    const due = choices("work-due", [["8","In 8 days"],["7","In 7 days"],["-1","Yesterday"]]);
    footer.before(label("Action owner",owner), label("Due date",due),
      buttons(button("Create linked action","work-create", () => advance(owner.value,Number(due.value),"planned"))));
    const preview = () => showQueue(owner.value,Number(due.value),"planned","Proposed action");
    owner.addEventListener("change", preview);
    due.addEventListener("change", preview);
    preview();
  }

  function showQueue(owner, days, status, phase) {
    const queue = exampleQueue(owner, days, status);
    function rows(title, items) {
      const list = element("ol","work-queue");
      for (const task of items) {
        list.append(element("li", task.type === "capa" ? "work-new" : "", task.title,
          element("span","",String(task.priorityScore))));
      }
      return element("div","",bold(title + " · " + items.length), list);
    }
    const explanation = owner !== "Maya" ? (owner ? "Lee owns the action. It leaves Maya’s queues." :
      "No owner means no personal queue receives this action.") : days > 7 ?
      "Desk only · Eight days is outside the field window. Compare seven days." :
      days < 0 ? "Overdue · CA-46 enters both queues, behind the approval." :
        "Due within seven days · CA-46 appears in both queues.";
    result.replaceChildren(rows("Desk tasks",queue.desk),rows("Field · Pending for you",queue.field),paragraph(explanation));
    card(phase + " · INC-17", "Maya’s task queues", paragraph("Lower scores appear first. Field shows up to three approvals and qualifying actions."), result, actionSources);
  }

  function advance(owner, days, status) {
    if (status === "completed") return review(owner);
    stage("CA-46 · " + status.replaceAll("_"," "), "Source INC-17 remains under investigation. " +
      (owner ? owner + " owns the correction." : "The action has no owner. Assign it here to follow the example."));
    const next = nextCapaStatus[status];
    footer.before(buttons(owner ?
      button(next === "completed" ? "Mark work complete" : "Start work", "work-advance", () => advance(owner,days,next)) :
      button("Assign Maya","work-assign", () => advance("Maya",days,status))));
    showQueue(owner, days, status, "Linked action");
  }

  function review(owner) {
    stage("CA-46 · Completed", owner + " finished the work. CA-46 leaves the pending queue. Two new shift records are ready for a person to review.");
    footer.before(buttons(button("Try Jo · Observer","work-self", () => check("Jo")),
      button("Try Alex · Independent","work-other", () => check("Alex"))));
    result.textContent = "Choose a reviewer. Both example accounts have review permission.";
    card("INC-17 · Still investigating","Who can review the file?",
      paragraph("Sam issued the condition. Jo checked the day log. Lee checked the night log."), result,
      refs(["Shift rules","demo/revision-review.mjs"],["Review API","src/server/trpc/routers/shiftReview.ts"],
        ["CAPA","src/server/trpc/routers/capa.ts"],["Review tests","tests/unit/revision-review.test.ts"]));
    function check(person) {
      try {
        if (exampleReview(person).reviewed) {
          result.textContent = "Reviewed by Alex · The action still needs a separate verification decision. The incident remains under investigation.";
          left.querySelector("#work-self").disabled = true;
          left.querySelector("#work-other").disabled = true;
        }
      } catch (error) {
        if (!(error instanceof ReviewError)) throw error;
        result.textContent = "Blocked · Jo supplied an observation. " + error.message;
      }
    }
  }
  reset();
  return [left,right];
}
