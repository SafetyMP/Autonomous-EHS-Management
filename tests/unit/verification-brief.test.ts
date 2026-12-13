import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VerificationBrief } from "@/components/dashboard/verification-brief";
import { verificationBrief } from "../../demo/revision-review.mjs";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/trpc/react", () => ({ trpc: { capa: { shiftHistory: { useQuery: query } } } }));

const packet = { organizationId: "org", correctiveActionId: "CAPA-021" };
const actionId = packet.correctiveActionId;
const stamp = { actionId, at: "2026-11-16T08:00:00Z", actor: "Maya", revision: 1 };
const issue = { ...stamp, kind: "scope", condition: "Loaded line" } as const;
const day = {
  ...stamp, kind: "observe", actor: "Lee", reference: "D1", shift: "Day",
  result: "supports", note: "Day log received.",
} as const;
const night = { ...day, actor: "Jo", reference: "N1", shift: "Night" } as const;
const review = { ...stamp, actor: "Alex", kind: "review", note: "Read both logs." } as const;
const concern = { ...night, result: "concern", reference: "C1", note: "Check the log." } as const;
const reviewed = [issue, day, night, review];
const renewed = { ...issue, revision: 2 };
const data = { events: reviewed };

function render(overrides: object = {}) {
  query.mockReturnValue({ isFetchedAfterMount: true, dataUpdatedAt: 1, data, ...overrides });
  return renderToStaticMarkup(createElement(VerificationBrief, packet));
}

describe("evidence shown alongside manual verification", () => {
  beforeEach(() => query.mockReset());

  it("requests a fresh read for this organization and action on opening, without a submit control", () => {
    const html = render();
    expect(query).toHaveBeenCalledWith(packet, expect.objectContaining({ refetchOnMount: "always" }));
    expect(html).toContain("Reviewed at entry #4");
    expect(html).toMatch(/<button type="button"[^>]*>Check for changes/);
    expect(html).not.toMatch(/<form|type="submit"/);
  });

  it("distinguishes successful empty history from an unavailable, offline or stale read", () => {
    expect(render({ data: { events: [] } })).toContain("No shift packet was recorded");
    for (const stale of [
      { isError: true }, { data: undefined, isError: true }, { isPaused: true },
      { data: { events: [{ ...issue, actionId: "another" }] } },
    ]) {
      const html = render(stale);
      expect(html).toContain("Packet unavailable");
      expect(html).not.toMatch(/No shift packet|Reviewed at|Loaded line|Checked at/);
    }
    for (const waiting of [{ isFetching: true }, { isFetchedAfterMount: false }]) {
      const html = render(waiting);
      expect(html).toContain("Checking shift evidence");
      expect(html).not.toMatch(/Reviewed at|Loaded line|No shift packet/);
    }
  });

  it("asks to acknowledge each nonempty version and disables saving when the snapshot is unavailable", () => {
    const controls = { label: "Mark verified", pending: false, onConfirm: vi.fn(), onCancel: vi.fn() };
    function form(overrides: object) {
      query.mockReturnValue({ isFetchedAfterMount: true, dataUpdatedAt: 1, data, ...overrides });
      return renderToStaticMarkup(createElement(VerificationBrief, { ...packet, controls }));
    }
    expect(form({})).toContain("I checked the shift file through entry #4.");
    expect(form({ data: { events: [...reviewed, concern] } })).toContain("through entry #5.");
    expect(form({ data: { events: [] } })).not.toContain('type="checkbox"');
    for (const state of [{ isError: true }, { isFetching: true }, { isPaused: true }]) {
      expect(form(state)).not.toContain('type="checkbox"');
      expect(form(state)).toMatch(/type="submit"[^>]*disabled/);
    }
    expect(controls.onConfirm).not.toHaveBeenCalled();
  });

  it("shows the late concern alongside missing shifts on a new issue with identical words", () => {
    const events = [...reviewed, concern, renewed];
    expect(verificationBrief(actionId, events)).toMatchObject({
      revision: 2, sequence: 6, disposition: "concern", lastReview: 4,
      changes: [concern, renewed], missing: ["Day", "Night"], reviewed: false,
    });
    const html = render({ data: { events } });
    expect(html).toContain("Open concern · C1 · Condition 1");
    expect(html).toContain("Missing support · Day and Night");
    expect(html).toContain("#5 · Night · C1 · Concern");
    expect(html).toContain("#6 · Condition 2 issued");
    expect(html).not.toContain("Packet review covers");
  });

  it("separates a need for observations from a need for review, including after resolution", () => {
    const reissue = verificationBrief(actionId, [...reviewed, renewed]);
    expect(reissue.disposition).toBe("missing");
    expect(reissue.lastReview).toBe(4);
    const extra = { ...day, reference: "D2" };
    expect(verificationBrief(actionId, [...reviewed, extra]).disposition).toBe("review");
    const resolve = { ...stamp, kind: "resolve", reference: "C1", note: "Reviewed the log." } as const;
    const fixed = [...reviewed, concern, resolve];
    expect(verificationBrief(actionId, fixed).disposition).toBe("review");
    expect(verificationBrief(actionId, [...fixed, review])).toMatchObject({
      disposition: "reviewed", lastReview: 7, changes: [], sequence: 7,
    });
  });
});
