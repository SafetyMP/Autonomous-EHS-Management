import { matchesShiftVersion, verificationBrief } from "./revision-review.mjs";

// A fixed, fictional reply to Jo's packing log. An older response remains
// outside this history. Only a matching reply may append a resolution.
const responses = {
  old: {
    reference: "A-03",
    note: "The correction concerns Jo’s earlier note on the idle line. It does not identify the line in the packing log.",
  },
  current: {
    reference: "B-03",
    note: "Jo and I compared B-02 with the signed packing sheet. The carton run was on Line 3. The copied line number was wrong.",
  },
};

/**
 * Evaluate a synthetic continuation of the displayed B-03 dispute. Snapshots
 * are rebuilt from the original events so changing the reply undoes any review.
 * @param {Parameters<typeof verificationBrief>[1]} source
 * @param {string} reply
 * @param {string} choice
 */
export function followUp(source, reply, choice) {
  const events = [...source];
  const { actionId, revision } = events.at(-1);
  const initial = verificationBrief(actionId, events);
  const correction = Object.hasOwn(responses, reply) ? responses[reply] : null;
  const applies = correction && initial.concerns.some(row => row.reference === correction.reference);
  if (applies) {
    events.push({ actionId, revision, kind: "resolve", actor: "Val Ortiz",
      at: "2026-11-17T21:55:00Z", ...correction });
  }
  const pending = verificationBrief(actionId, events);
  if (choice === "fresh" && applies && pending.ready && !pending.reviewed) {
    events.push({ actionId, revision, kind: "review", actor: "Alex Morgan",
      at: "2026-11-17T22:00:00Z", note: "I checked B-01 and B-02 against the loaded run and read Val’s correction to B-03." });
  }
  const file = verificationBrief(actionId, events);
  return {
    correction, file, changes: events.slice(initial.lastReview),
    priorStillCurrent: matchesShiftVersion(initial.lastReview, file.sequence),
  };
}
