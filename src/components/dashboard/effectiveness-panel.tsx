"use client";

import { useId, useRef, useState } from "react";
import { assessEffectiveness, effectivenessSummary, formatEffectivenessNote } from "../../../demo/effectiveness.mjs";
import { dfControl, dfMuted, dfSectionHeading } from "@/lib/dashboard-field-styles";

type Packet = Parameters<typeof assessEffectiveness>[0];
type Observation = Packet["observations"][number];
const emptyObservation: Observation = { time: "", observer: "", reference: "", context: "", independent: false, result: "unknown" };

/** A local preparation aid, deliberately separate from the verification form. */
export function EffectivenessPanel({ owner }: { owner: string }) {
  const heading = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [install, setInstall] = useState<Packet["install"]>({ reference: "", completedAt: "", recordedBy: "" });
  const [expectedCondition, setCondition] = useState("");
  const [contexts, setContexts] = useState("");
  const [observations, setObservations] = useState([{ id: 1, ...emptyObservation }]);
  const counter = useRef(2);
  const [copyMessage, setCopyMessage] = useState("");
  const assessment = assessEffectiveness({ install, expectedCondition, requiredContexts: contexts.split(","), observations });
  const note = formatEffectivenessNote(assessment);

  function editObservation(id: number, changes: Partial<Observation>) {
    setObservations((current) => current.map((row) => row.id === id
      ? { ...row, independent: false, ...changes }
      : row));
    setCopyMessage("");
  }

  function resetConfirmations() {
    setObservations((rows) => rows.map((row) => ({ ...row, independent: false })));
    setCopyMessage("");
  }

  return (
    <section aria-labelledby={heading} className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 id={heading} className={dfSectionHeading}>Prepare the effectiveness review</h2>
      <p className={`mt-2 ${dfMuted}`}>A completed work order records the repair, not whether it worked. Action owner: {owner}.</p>
      <details className="mt-3" onToggle={() => setCopyMessage("")}>
        <summary className="w-fit cursor-pointer font-semibold">Draft a field-check handoff</summary>
        <p className={`mt-3 ${dfMuted}`}>Use record IDs and the same site-local clock throughout. Independence and operating context are checked by people. This draft is held in this tab and does not change status or save evidence.</p>
        <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
          <legend className="font-semibold">Installation and review scope</legend>
          <label>Installation record ID<input className={dfControl} maxLength={160} value={install.reference} onChange={(e) => { setInstall({ ...install, reference: e.target.value }); resetConfirmations(); }} /></label>
          <label>Recorded by<input className={dfControl} maxLength={160} value={install.recordedBy} onChange={(e) => { setInstall({ ...install, recordedBy: e.target.value }); resetConfirmations(); }} /></label>
          <label>Installation completed at<input className={dfControl} type="datetime-local" value={install.completedAt} onChange={(e) => { setInstall({ ...install, completedAt: e.target.value }); resetConfirmations(); }} /></label>
          <label>Operating condition to check<input className={dfControl} maxLength={240} value={expectedCondition} onChange={(e) => { setCondition(e.target.value); resetConfirmations(); }} /></label>
          <label className="sm:col-span-2">Required contexts, separated by commas<input className={dfControl} maxLength={240} placeholder="Day shift, Evening shift" value={contexts} onChange={(e) => { setContexts(e.target.value); resetConfirmations(); }} /></label>
        </fieldset>
        {observations.map((row, index) => (
          <fieldset key={row.id} className="mt-4 grid gap-3 border-t border-border pt-2 sm:grid-cols-2">
            <legend className="font-semibold">Field observation {index + 1}</legend>
            <label>Observation record ID<input className={dfControl} maxLength={160} value={row.reference} onChange={(e) => editObservation(row.id, { reference: e.target.value })} /></label>
            <label>Observed by<input className={dfControl} maxLength={160} value={row.observer} onChange={(e) => editObservation(row.id, { observer: e.target.value, independent: false })} /></label>
            <label>Observation time<input className={dfControl} type="datetime-local" value={row.time} onChange={(e) => editObservation(row.id, { time: e.target.value })} /></label>
            <label>Context checked<input className={dfControl} maxLength={160} value={row.context} onChange={(e) => editObservation(row.id, { context: e.target.value })} /></label>
            <label>Reported result<select className={dfControl} value={row.result} onChange={(e) => {
              const result = e.target.value;
              if (result === "supports" || result === "concern" || result === "unknown") editObservation(row.id, { result });
            }}><option value="unknown">Not established</option><option value="supports">Supports the condition checked</option><option value="concern">Reports a concern</option></select></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={row.independent} onChange={(e) => editObservation(row.id, { independent: e.target.checked })} /> Observer independent of the installation</label>
          </fieldset>
        ))}
        <button type="button" className="btn-secondary mt-3" disabled={observations.length >= 8} onClick={() => {
          const id = counter.current++;
          setObservations((rows) => [...rows, { id, ...emptyObservation }]);
          setCopyMessage("");
        }}>Add another observation (up to 8)</button>
        <p role="status" className="mt-4 text-sm font-medium">{effectivenessSummary(assessment)}</p>
        <label className="mt-2 block">Handoff note<textarea ref={noteRef} className={dfControl} readOnly rows={9} value={note} /></label>
        <button type="button" className="btn-secondary mt-2" onClick={async () => {
          try { await navigator.clipboard.writeText(note); setCopyMessage("Draft handoff copied."); }
          catch { noteRef.current?.focus(); noteRef.current?.select(); setCopyMessage("The draft is selected. Copy it to your clipboard."); }
        }}>Copy draft handoff</button>
        {copyMessage && <p role="status" className="mt-2 text-sm">{copyMessage}</p>}
      </details>
    </section>
  );
}
