/**
 * Browser-safe preparation aid. Inputs are reviewer declarations, not trusted
 * records. This never decides CAPA status, permission, or operating safety.
 * All recorded times use the same site-local clock for the selected packet.
 * @typedef {{reference:string, completedAt:string, recordedBy:string}} Installation
 * @typedef {{time:string, observer:string, reference:string, context:string, independent:boolean, result:'supports'|'concern'|'unknown'}} Observation
 * @typedef {{install:Installation, expectedCondition:string, requiredContexts:string[], observations:Observation[]}} Packet
 * @typedef {{status:'incomplete'|'missing'|'concern'|'ready-for-review', missing:string[], qualified:Observation[], concerns:Observation[], install:Installation, expectedCondition:string}} Assessment
 */

/** @param {string} value */
const plain = (value) => value.trim().replace(/\s+/g, " ");
/** @param {string} value */
const key = (value) => plain(value).toLowerCase();

/** @param {string} value */
function siteMinute(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return NaN;
  const n = Date.parse(`${value}:00Z`);
  return Number.isFinite(n) && new Date(n).toISOString().startsWith(`${value}:`) ? n : NaN;
}

/** @param {Packet} packet @returns {Assessment} */
export function assessEffectiveness({ install, expectedCondition, requiredContexts, observations }) {
  const completed = siteMinute(install.completedAt);
  const contexts = new Map(requiredContexts.map((context) => [key(context), plain(context)]).filter(([id]) => id));
  const refs = new Map();
  for (const row of observations) refs.set(key(row.reference), (refs.get(key(row.reference)) ?? 0) + 1);
  // A submitted concern remains visible for human review even when its source is
  // not qualified to support effectiveness; qualification is not a delete filter.
  const concerns = observations.filter((row) => row.result === "concern");
  if (!Number.isFinite(completed) || !key(install.reference) || !key(install.recordedBy) || !key(expectedCondition) || contexts.size === 0) {
    return { status: concerns.length ? "concern" : "incomplete", missing: [...contexts.values()], qualified: [], concerns, install, expectedCondition };
  }
  const qualified = observations.filter((row) =>
    row.result === "supports" && row.independent && key(row.observer) && key(row.observer) !== key(install.recordedBy) &&
    key(row.reference) && key(row.reference) !== key(install.reference) && refs.get(key(row.reference)) === 1 &&
    contexts.has(key(row.context)) && siteMinute(row.time) > completed,
  );
  const covered = new Set(qualified.map((row) => key(row.context)));
  const missing = [...contexts.entries()].filter(([id]) => !covered.has(id)).map(([, name]) => name);
  return { status: concerns.length ? "concern" : missing.length ? "missing" : "ready-for-review", missing, qualified, concerns, install, expectedCondition };
}

/** @param {Assessment} report */
export function effectivenessSummary(report) {
  switch (report.status) {
    case "concern": return "A shift reported a concern. Keep it with the packet and ask the responsible supervisor to review it.";
    case "incomplete": return "Record what was installed, when, who recorded it and which operating contexts need a check.";
    case "ready-for-review": return "Each requested context has a qualifying observation for the reviewer. The reviewer still decides what the records support.";
    case "missing": {
      const contexts = report.missing;
      if (contexts.length === 1) return `${contexts[0]} still needs an observation from an independent source.`;
      return `${contexts.join(" and ")} still need observations from independent sources.`;
    }
  }
}

/** @param {Assessment} report */
export function formatEffectivenessNote(report) {
  const { install, expectedCondition, qualified, concerns } = report;
  const lines = ["Field-check handoff (draft)",
    `Installation record: ${plain(install.reference) || "not provided"} · ${plain(install.completedAt) || "time not provided"} · ${plain(install.recordedBy) || "source not provided"}`,
    `Condition to check: ${plain(expectedCondition) || "not provided"}`,
    ...qualified.map((row) => `Supporting observation: ${plain(row.context)} · ${plain(row.time)} · ${plain(row.observer)} · ${plain(row.reference)}`),
    ...concerns.map((row) => `Reported concern (review source): ${plain(row.context) || "context unspecified"} · ${plain(row.time) || "time unspecified"} · ${plain(row.observer) || "observer unspecified"} · ${plain(row.reference) || "reference unspecified"}`),
    `Next: ${effectivenessSummary(report)}`,
    "This handoff does not verify the action or authorize continued operation.",
  ];
  return lines.join("\n");
}
