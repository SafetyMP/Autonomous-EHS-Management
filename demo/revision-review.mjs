// Shared by the synthetic Pages replay and the authenticated server. Sequence,
// not wall-clock time, determines which records a reviewer could have seen.
/**
 * @typedef {'Day'|'Night'} Shift
 * @typedef {{actionId:string, revision:number, actor:string, at:string}} Stamp
 * @typedef {Stamp & {kind:'observe', shift:Shift, reference:string, result:'supports'|'concern', note:string}} Observation
 * @typedef {Stamp & {kind:'scope', condition:string}} Scope
 * @typedef {Stamp & {kind:'resolve', reference:string, note:string}} Resolution
 * @typedef {Stamp & {kind:'review', note:string}} Review
 * @typedef {Scope | Observation | Resolution | Review} ShiftEvent
 */

export class ReviewError extends Error {}

/** @param {string} value */
const key = (value) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** @param {Observation[]} current @returns {Shift[]} */
function missingShifts(current) {
  /** @type {Shift[]} */
  const shifts = ["Day", "Night"];
  return shifts.filter((shift) => !current.some((row) => row.shift === shift && row.result === "supports"));
}

/**
 * A reviewed packet only covers the exact prefix of events reviewed. Any new
 * observation or condition change reopens the evidence review, never the CAPA.
 * @param {string} actionId
 * @param {ShiftEvent[]} events
 */
export function reviewShifts(actionId, events) {
  let revision = 0;
  let condition = "";
  let issuer = "";
  let reviewed = false;
  /** @type {Observation[]} */
  let current = [];
  /** @type {Observation[]} */
  const historical = [];
  /** @type {Map<string, Observation>} */
  const open = new Map();
  const seen = new Set();

  for (const e of events) {
    if (!actionId || e.actionId !== actionId || !e.actor.trim() || !Number.isFinite(Date.parse(e.at))) {
      throw new ReviewError("Each entry needs this action, a recorder and a time.");
    }
    if (e.kind === "scope") {
      if (e.revision !== revision + 1 || !e.condition.trim()) {
        throw new ReviewError("Issue the next condition revision before adding observations.");
      }
      revision = e.revision;
      condition = e.condition;
      issuer = e.actor;
      historical.push(...current);
      current = [];
      reviewed = false;
      continue;
    }
    if (!revision || e.revision !== revision) {
      throw new ReviewError("The condition changed. Check the current revision first.");
    }
    if (e.note.trim().length < 5) throw new ReviewError("Record a note of at least five characters.");
    if (e.kind === "observe") {
      const ref = key(e.reference);
      if (!ref || seen.has(ref)) throw new ReviewError("Use a new observation record ID.");
      if (!["Day", "Night"].includes(e.shift) || !["supports", "concern"].includes(e.result)) {
        throw new ReviewError("Check the shift and reported result.");
      }
      if (e.actor === issuer && e.result === "supports") {
        throw new ReviewError("A different person must record supporting observations.");
      }
      seen.add(ref);
      current.push(e);
      if (e.result === "concern") open.set(ref, e);
      reviewed = false;
    } else if (e.kind === "resolve") {
      const ref = key(e.reference);
      const concern = open.get(ref);
      if (!concern || concern.actor === e.actor) {
        throw new ReviewError("A separate reviewer must follow up on an open concern.");
      }
      open.delete(ref);
      reviewed = false;
    } else if (e.kind === "review") {
      if (reviewed || open.size || missingShifts(current).length || current.some((row) => row.actor === e.actor)) {
        throw new ReviewError("Review requires both shifts, no unresolved concerns and a separate reviewer.");
      }
      reviewed = true;
    } else {
      throw new ReviewError("Unknown review entry.");
    }
  }
  const missing = missingShifts(current);
  const ready = !missing.length && !open.size;
  return { revision, condition, missing, current, historical, concerns: [...open.values()], ready, reviewed };
}

/**
 * An advisory view of a successful history read, never a status transition.
 * A missing or failed read must not be supplied as an empty event stream.
 * @param {string} actionId
 * @param {Parameters<typeof reviewShifts>[1]} events
 */
export function verificationBrief(actionId, events) {
  const state = reviewShifts(actionId, events);
  const lastReview = events.map((entry) => entry.kind).lastIndexOf("review") + 1;
  /** @type {"absent" | "concern" | "missing" | "review" | "reviewed"} */
  const disposition = !state.revision ? "absent" :
    state.concerns.length ? "concern" :
    state.missing.length ? "missing" :
    state.reviewed ? "reviewed" : "review";
  return { ...state, sequence: events.length, lastReview, changes: events.slice(lastReview), disposition };
}

/**
 * Compare two versions of the same validated, append-only action history.
 * @param {number} draft
 * @param {number} latest
 */
export function matchesShiftVersion(draft, latest) {
  return Number.isSafeInteger(draft) && draft >= 0 && draft === latest;
}
