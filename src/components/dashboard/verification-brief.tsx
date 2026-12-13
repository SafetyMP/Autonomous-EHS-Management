"use client";

import { verificationBrief } from "../../../demo/revision-review.mjs";
import { trpc } from "@/trpc/react";

type Packet = { organizationId: string; correctiveActionId: string };
type Entry = Parameters<typeof verificationBrief>[1][number];

function entryLabel(entry: Entry) {
  switch (entry.kind) {
    case "scope": return `Condition ${entry.revision} issued · ${entry.condition}`;
    case "observe": return `${entry.shift} · ${entry.reference} · ${entry.result === "concern" ? "Concern" : "Support"}`;
    case "resolve": return `Follow-up on ${entry.reference}`;
    case "review": return "Packet reviewed";
  }
}

const guidance = {
  concern: "Follow up on open concerns with the supervisor.",
  missing: "Collect the missing observations for this condition.",
  review: "Both shifts are represented. Request a separate packet review.",
  reviewed: "Packet review covers the entries shown.",
};

function summarize(id: string, events: Entry[]) {
  try {
    return verificationBrief(id, events);
  } catch {
    // Reject an inconsistent stream, including entries from another action.
    return null;
  }
}

export function VerificationBrief(packet: Packet) {
  const history = trpc.capa.shiftHistory.useQuery(packet, {
    refetchOnMount: "always",
    retry: false,
  });
  // This query shares a cache with the editor. Never show a cached verdict
  // during the first read, after an unsuccessful refresh or while offline.
  const waiting = history.isFetching || (!history.isFetchedAfterMount && !history.isError && !history.isPaused);
  const snapshot = !waiting && !history.isPaused && !history.isError && history.data
    ? summarize(packet.correctiveActionId, history.data.events)
    : null;
  return (
    <section aria-label="Shift evidence at verification" className="my-4 min-w-0 space-y-2 rounded-lg border border-zinc-300 bg-zinc-50 p-3 text-sm text-zinc-900 [overflow-wrap:anywhere]">
      <p className="font-semibold">Shift evidence at verification</p>
      <div role="status" aria-atomic="true" className="space-y-1">
        {waiting ? <p>Checking shift evidence…</p>
          : !snapshot ? <p>Packet unavailable. Check with the shift team before relying on earlier evidence.</p>
          : snapshot.disposition === "absent" ? <p>No shift packet was recorded for this action.</p>
          : <>
            <p className="font-semibold">{guidance[snapshot.disposition]}</p>
            <p>Condition {snapshot.revision} · {snapshot.condition} · Latest entry #{snapshot.sequence}</p>
            {snapshot.missing.length > 0 && <p>Missing support · {snapshot.missing.join(" and ")}</p>}
            {snapshot.concerns.map((row) => <p key={row.reference} className="font-semibold text-amber-900">
              Open concern · {row.reference} · Condition {row.revision} · {row.shift}
              <span className="block font-normal">{row.note}</span>
            </p>)}
            <p>{!snapshot.lastReview ? "No packet review recorded."
              : snapshot.reviewed ? `Reviewed at entry #${snapshot.lastReview}.`
              : `Review #${snapshot.lastReview} predates ${snapshot.changes.length} later ${snapshot.changes.length === 1 ? "entry" : "entries"}.`}</p>
          </>}
        {snapshot && <p>Checked at <time>{new Date(history.dataUpdatedAt).toUTCString()}</time></p>}
      </div>
      {snapshot && snapshot.changes.length > 0 && <details>
        <summary className="cursor-pointer font-semibold">{snapshot.lastReview ? "Changes since review" : "Entries awaiting review"}</summary>
        <ol className="mt-2 space-y-1">
          {snapshot.changes.map((entry, i) =>
            <li key={i}>#{snapshot.lastReview + i + 1} · {entryLabel(entry)}</li>)}
        </ol>
      </details>}
      <button type="button" disabled={history.isFetching} className="btn-secondary" onClick={() => void history.refetch()}>
        Check for changes
      </button>
      <p>Evidence can change after this check. Verification freezes the packet even if concerns remain open. You decide whether to proceed.</p>
    </section>
  );
}
