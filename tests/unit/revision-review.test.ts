import { describe, expect, it } from "vitest";
import { assessEffectiveness } from "../../demo/effectiveness.mjs";
import { reviewShifts } from "../../demo/revision-review.mjs";

const actionId = "CAPA-021";
const stamp = { actionId, at: "2026-11-16T08:00:00Z", actor: "Maya", revision: 1 };
const issue = { ...stamp, kind: "scope", condition: "Idle line" } as const;
const day = {
  ...stamp, kind: "observe", actor: "Lee", reference: "D1", shift: "Day",
  result: "supports", note: "Day log confirms.",
} as const;
const night = { ...day, actor: "Jo", reference: "N1", shift: "Night" } as const;
const review = { ...stamp, actor: "Alex", kind: "review", note: "Read both logs." } as const;
const concern = { ...night, result: "concern", reference: "C1", note: "Check the line number." } as const;
const second = { ...issue, condition: "Loaded line", revision: 2 };
const signed = [issue, day, night, review];
const secondPair = [{ ...day, revision: 2, reference: "D2" }, { ...night, revision: 2, reference: "N2" }];
const resolve = {
  ...stamp, actor: "Supervisor", revision: 2, reference: "C1", kind: "resolve", note: "Checked the corrected log.",
} as const;

describe("shift evidence", () => {
  it("isolates the former unversioned helper from the saved evidence workflow", () => {
    const legacy = {
      install: { reference: "W1", completedAt: "2026-11-16T06:00", recordedBy: stamp.actor },
      requiredContexts: ["Day", "Night"],
      observations: [day, night].map((e) => ({
        reference: e.reference, context: e.shift, observer: e.actor,
        time: "2026-11-16T08:00", independent: true, result: e.result,
      })),
    };
    for (const expectedCondition of [issue.condition, second.condition]) {
      expect(assessEffectiveness({ ...legacy, expectedCondition }).status).toBe("ready-for-review");
    }
    expect(reviewShifts(actionId, signed).reviewed).toBe(true);
    for (const next of [second, { ...second, condition: issue.condition }]) {
      expect(reviewShifts(actionId, [...signed, next])).toMatchObject({
        revision: 2, reviewed: false, ready: false, missing: ["Day", "Night"], historical: [day, night],
      });
    }
  });

  it("carries contrary evidence across a new condition and a return to the old condition", () => {
    const reopened = [...signed, concern];
    expect(reviewShifts(actionId, reopened).reviewed).toBe(false);
    const revised = [...reopened, second, ...secondPair];
    expect(reviewShifts(actionId, revised)).toMatchObject({ missing: [], concerns: [concern], ready: false });
    const sign = { ...review, revision: 2 };
    expect(() => reviewShifts(actionId, [...revised, sign])).toThrow();
    expect(() => reviewShifts(actionId, [...revised, { ...resolve, actor: concern.actor }])).toThrow();
    expect(() => reviewShifts(actionId, [...revised, { ...resolve, reference: "C9" }])).toThrow();
    const settled = [...revised, resolve, sign];
    expect(reviewShifts(actionId, settled)).toMatchObject({ ready: true, reviewed: true, concerns: [] });
    expect(reviewShifts(actionId, [...settled, { ...issue, revision: 3 }])).toMatchObject({
      missing: ["Day", "Night"], reviewed: false, current: [],
    });
  });

  it("rejects borrowed, duplicate, stale or self-reviewed observations", () => {
    expect(() => reviewShifts(actionId, [issue, { ...day, actionId: "other" }])).toThrow();
    expect(() => reviewShifts(actionId, [issue, day, { ...night, reference: " d1 " }])).toThrow();
    expect(() => reviewShifts(actionId, [issue, second, day])).toThrow();
    expect(() => reviewShifts(actionId, [issue, { ...day, actor: stamp.actor }])).toThrow();
    expect(() => reviewShifts(actionId, [issue, day, night, { ...review, actor: day.actor }])).toThrow();
    expect(() => reviewShifts(actionId, [issue, day, review])).toThrow();
  });

  it("matches an independent tracker keyed by revision and unresolved reference over every shift subset", () => {
    // Count support rows by revision and shift like two COUNTIFS cells, then
    // reconcile findings with resolution IDs across the entire action.
    for (let mask = 0; mask < 4; mask++) {
      for (const concernState of ["absent", "open", "resolved"]) {
        const rows = [...signed, ...(concernState === "absent" ? [] : [concern]), second,
          ...secondPair.filter((_, i) => (mask & (1 << i)) !== 0), ...(concernState === "resolved" ? [resolve] : [])];
        const findings = rows.filter((e) => e.kind === "observe" && e.result === "concern");
        const resolved: string[] = rows.filter((e) => e.kind === "resolve").map((e) => e.reference);
        const complete = ["Day", "Night"].every((shift) => rows.some((e) =>
          e.kind === "observe" && e.shift === shift && e.revision === 2 && e.result === "supports"));
        const clear = findings.every((e) => e.kind === "observe" && resolved.includes(e.reference));
        expect(reviewShifts(actionId, rows).ready).toBe(complete && clear);
      }
    }
  });
});
