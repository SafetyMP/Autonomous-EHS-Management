"use client";

import Link from "next/link";
import { useState } from "react";
import { trpc } from "@/trpc/react";
import { dfControlMt, dfMuted, dfSectionHeading } from "@/lib/dashboard-field-styles";

type Props = {
  organizationId: string;
  correctiveActionId: string;
  readOnly: boolean;
  members?: { userId: string; email?: string | null }[];
};

export function ShiftReviewPanel({ organizationId, correctiveActionId, readOnly, members }: Props) {
  const packet = { organizationId, correctiveActionId };
  const history = trpc.capa.shiftHistory.useQuery(packet);
  const [message, setMessage] = useState("");
  const save = trpc.capa.recordShift.useMutation({
    onSuccess: async ({ revision, sequence }) => {
      await history.refetch();
      setMessage("Saved entry " + sequence + " for condition " + revision + ".");
    },
  });
  if (history.isError) {
    return <p role="alert">The shift packet is unavailable. <button className="btn-secondary" onClick={() => void history.refetch()}>Retry</button></p>;
  }
  if (!history.data) return <p role="status">Loading shift packet…</p>;

  const { events, state, canRecord, canReview, userId } = history.data;
  const { revision, condition, missing, concerns, historical, reviewed, ready, current } = state;
  const label = (id: string) => members?.find((person) => person.userId === id)?.email || id;
  const reviewersOnly = current.some((row) => row.actor === userId);
  const issuer = events.find((row) => row.kind === "scope" && row.revision === revision)?.actor;
  const record = (entry: Parameters<typeof save.mutate>[0]["entry"]) => {
    setMessage("");
    save.mutate({ ...packet, expectedVersion: events.length, entry });
  };
  const summary = !revision ? "No condition issued" : reviewed ? "Packet reviewed" :
    concerns.length ? "Supervisor follow-up needed" : ready ? "Ready for review" : "Collecting observations";

  return (
    <section id="shift-review" aria-labelledby="shift-title" className="space-y-4 rounded-xl border border-border bg-surface p-5 [overflow-wrap:anywhere] sm:p-6">
      <h2 id="shift-title" className={dfSectionHeading}>Shift evidence review</h2>
      <p className={dfMuted}>The packet covers day and night observations for this action. New conditions require fresh evidence. Only the separate verification step changes the action status.</p>
      <div role="status" className="space-y-2 rounded-lg bg-zinc-50 p-4">
        <p className="font-semibold">{summary}</p>
        {revision > 0 && <>
          <p>Condition {revision} · {condition}</p>
          <p className={dfMuted}>Issued by {label(issuer!)} · {historical.length} earlier observations retained</p>
          {missing.length > 0 && <p>Needed for this condition · {missing.join(" and ")} shift</p>}
          {current.map((row) => <p key={row.reference}>{row.shift} · {row.reference} · {row.result === "supports" ? "Support" : concerns.some((open) => open.reference === row.reference) ? "Open concern" : "Resolved concern"} · {label(row.actor)} — {row.note}</p>)}
        </>}
        {message && <p>{message}</p>}
      </div>
      {readOnly && <p className={dfMuted}>Verification froze this packet. Take unresolved concerns to the supervisor and record any follow-up in the <Link href="/dashboard/capa" className="underline">corrective action register</Link>.</p>}
      {save.error && <p role="alert">{save.error.message}</p>}
      <button type="button" disabled={history.isFetching || save.isPending} className="btn-secondary" onClick={() => {
        setMessage("");
        save.reset();
        void history.refetch();
      }}>Reload packet</button>
      {events.length > 0 && <details>
        <summary className="cursor-pointer font-semibold">Review history · {events.length} entries</summary>
        <ol className="mt-2 divide-y divide-border">
          {events.map((row, index) => <li key={index} className="py-3">
            <p className="font-medium">#{index + 1} · Condition {row.revision} · {label(row.actor)}</p>
            <p className={dfMuted}><time dateTime={row.at}>{new Date(row.at).toUTCString()}</time></p>
            {row.kind === "scope" ? <p>Scope issued — {row.condition}</p> : <p>
              {row.kind === "observe" ? row.shift + " · " + row.reference + " · " + row.result :
                row.kind === "resolve" ? "Follow-up on " + row.reference : "Packet reviewed"} — {row.note}
            </p>}
          </li>)}
        </ol>
      </details>}
      {/* Never carry an in-progress form onto a replacement packet after a refetch. */}
      <fieldset key={events.length} disabled={save.isPending || history.isFetching} className="min-w-0 space-y-4">
        <legend className="sr-only">Shift packet entries</legend>
        {concerns.map((row) => <div key={row.reference} className="rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold">Open concern · Condition {row.revision} · {row.shift} · {row.reference}</p>
          <p>{label(row.actor)} — {row.note}</p>
          {!readOnly && canReview && row.actor !== userId && <form className="mt-3 space-y-2" onSubmit={(e) => {
            e.preventDefault();
            record({ kind: "resolve", reference: row.reference, note: String(new FormData(e.currentTarget).get("note")) });
          }}>
            <label className="block">Follow-up evidence for {row.reference}<textarea className={dfControlMt} required minLength={5} maxLength={1000} name="note" /></label>
            <button className="btn-secondary">Record resolution</button>
          </form>}
        </div>)}
        {!readOnly && canRecord && <details open={!revision}>
          <summary className="cursor-pointer font-semibold">{revision ? "Issue a revised condition" : "Set the condition for both shifts"}</summary>
          <form className="mt-3 space-y-2" onSubmit={(e) => {
            e.preventDefault();
            record({ kind: "scope", condition: String(new FormData(e.currentTarget).get("condition")) });
          }}>
            <label className="block">Condition {revision + 1} and work record reference<textarea name="condition" required minLength={5} maxLength={320} className={dfControlMt} /></label>
            <p className={dfMuted}>Both shifts must supply new observations. Earlier concerns remain open until a reviewer records follow-up.</p>
            <button className="btn-primary">Issue condition {revision + 1}</button>
          </form>
        </details>}
        {!readOnly && canRecord && revision > 0 && <details>
          <summary className="cursor-pointer font-semibold">Record my observation for condition {revision}</summary>
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            record({
              kind: "observe", reference: String(form.get("reference")), note: String(form.get("note")),
              shift: form.get("shift") === "Day" ? "Day" : "Night",
              result: form.get("result") === "supports" ? "supports" : "concern",
            });
          }}>
            <label>Shift<select className={dfControlMt} name="shift"><option>Day</option><option>Night</option></select></label>
            <label>Observation ID<input className={dfControlMt} name="reference" maxLength={120} required /></label>
            <label className="sm:col-span-2">Result<select className={dfControlMt} name="result" defaultValue="" required>
              <option value="" disabled>Select a finding</option>
              <option value="concern">Report a concern</option>
              {issuer !== userId && <option value="supports">Supports this condition</option>}
            </select></label>
            {issuer === userId && <p className={dfMuted}>You issued this condition. Another person must supply supporting evidence.</p>}
            <label className="sm:col-span-2">What I observed and when<textarea className={dfControlMt} name="note" minLength={5} maxLength={1000} required /></label>
            <button className="btn-secondary">Save observation</button>
          </form>
        </details>}
        {!readOnly && ready && !reviewed && (canReview && !reviewersOnly ?
          <form className="space-y-2" onSubmit={(e) => {
            e.preventDefault();
            record({ kind: "review", note: String(new FormData(e.currentTarget).get("note")) });
          }}>
            <label className="block">Reviewer findings for condition {revision}<textarea className={dfControlMt} required minLength={5} maxLength={1000} name="note" /></label>
            <button className="btn-primary">Record packet review</button>
          </form> : <p>A separate authorized reviewer must record the review.</p>)}
      </fieldset>
    </section>
  );
}
