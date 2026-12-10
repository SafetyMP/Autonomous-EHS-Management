import { describe, expect, it } from "vitest";
import { assessEffectiveness, formatEffectivenessNote } from "../../demo/effectiveness.mjs";

const install = { reference: "WO-21", completedAt: "2026-11-13T15:00", recordedBy: "maintenance lead" };
const check = { expectedCondition: "Transfer point during a working run", requiredContexts: ["Day shift", "Evening shift"] };
const day = { time: "2026-11-14T08:10", observer: "day operator", reference: "OBS-1", context: "Day shift", independent: true, result: "supports" as const };
const evening = { ...day, time: "2026-11-14T20:40", observer: "evening operator", reference: "OBS-2", context: "Evening shift" };
const run = (observations: Parameters<typeof assessEffectiveness>[0]["observations"]) => assessEffectiveness({ install, ...check, observations });

describe("CAPA field-evidence handoff", () => {
  it("separates installation and one supporting shift from both required contexts", () => {
    expect(run([])).toMatchObject({ status: "missing", missing: ["Day shift", "Evening shift"] });
    expect(run([day])).toMatchObject({ status: "missing", missing: ["Evening shift"] });
    expect(run([day, evening])).toMatchObject({ status: "ready-for-review", missing: [] });
  });
  it("does not count installer self-report, a pre-completion note or duplicate evidence as supporting coverage", () => {
    expect(run([{ ...day, observer: " Maintenance Lead " }, { ...evening, time: "2026-11-13T14:59" }])).toMatchObject({ status: "missing", qualified: [] });
    expect(run([day, { ...evening, reference: " obs-1 " }])).toMatchObject({ status: "missing", qualified: [] });
  });
  it("preserves an observed concern even if both shifts also have supporting records", () => {
    const concern = { ...evening, reference: "OBS-3", result: "concern" as const };
    const report = run([day, evening, concern]);
    expect(report.status).toBe("concern");
    expect(formatEffectivenessNote(report)).toContain("OBS-3");
    expect(formatEffectivenessNote(report)).toContain("This handoff does not verify the action or authorize continued operation.");
  });
  it("does not accept invented calendar times or build a draft without an installation record and test condition", () => {
    expect(run([{ ...day, time: "2026-02-30T12:00" }]).qualified).toEqual([]);
    expect(assessEffectiveness({ install: { ...install, reference: "" }, ...check, observations: [day] }).status).toBe("incomplete");
    expect(assessEffectiveness({ install, ...check, expectedCondition: " ", observations: [day] }).status).toBe("incomplete");
  });
});
