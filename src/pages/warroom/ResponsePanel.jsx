import React from"react";
import {ChevronLeft,ChevronRight}from"lucide-react";

import EvidenceSelector from"./EvidenceSelector";
import EscalationPanel from"./EscalationPanel";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function ResponsePanel({
  followupCue,

  responseOptions,
  evidenceOptions,
  pickedResponseIdx,
  setPickedResponseIdx,

  pickedEvidence,
  onToggleEvidence,

  escList,
  pickedEscalation,
  setPickedEscalation,

  canProceed,
  qIndex,
  total,
  onPrev,
  onNext,

  docsByKey,
  onOpenDoc,
}){
  return(
    <div className={cx(
      "rounded-2xl",
      "border border-white/10 bg-black/30",
      "p-5 sm:p-7"
    )}>
      {followupCue&&(
        <div className={cx(
          "mb-5 rounded-xl border border-white/10 bg-white/[0.03]",
          "px-4 py-3"
        )}>
          <div className="text-xs tracking-[0.16em] uppercase text-slate-400">Inspector</div>
          <div className="mt-1 text-sm text-slate-200">One follow-up.</div>
        </div>
      )}

      {/* A) Primary Response */}
      <div>
        <div className="text-xs tracking-[0.18em] uppercase text-slate-400">A. Primary Response</div>
        <div className="mt-3 space-y-2">
          {(responseOptions||[]).map((opt,idx)=>(
            <button
              key={`${idx}-${opt?.text||"opt"}`}
              type="button"
              onClick={()=>setPickedResponseIdx(idx)}
              className={cx(
                "w-full text-left rounded-xl px-3 py-3",
                "border",
                pickedResponseIdx===idx
                  ?"border-slate-300/40 bg-white/5"
                  :"border-white/10 bg-transparent hover:bg-white/[0.03]"
              )}
            >
              <div className="text-sm text-slate-100 leading-relaxed">{opt?.text}</div>
            </button>
          ))}
        </div>
      </div>

      <EvidenceSelector
        evidenceOptions={evidenceOptions}
        pickedEvidence={pickedEvidence}
        onToggleEvidence={onToggleEvidence}
        docsByKey={docsByKey}
        onOpenDoc={onOpenDoc}
      />

      <EscalationPanel
        escList={escList}
        pickedEscalation={pickedEscalation}
        setPickedEscalation={setPickedEscalation}
      />

      <div className="mt-7 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onPrev}
          disabled={qIndex<=0}
          className={cx(
            "inline-flex items-center gap-2 rounded-xl px-4 py-3",
            "border border-white/10",
            "bg-transparent hover:bg-white/[0.03]",
            "text-sm text-slate-200",
            qIndex<=0&&"opacity-50 cursor-not-allowed hover:bg-transparent"
          )}
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!canProceed}
          className={cx(
            "inline-flex items-center gap-2 rounded-xl px-4 py-3",
            "border",
            canProceed
              ?"border-slate-300/40 bg-white/5 hover:bg-white/[0.07]"
              :"border-white/10 bg-white/[0.02] opacity-60 cursor-not-allowed",
            "text-sm font-medium"
          )}
        >
          {qIndex>=(total-1)?"Finalize":"Next"}
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {!canProceed&&(
        <div className="mt-3 text-xs text-slate-500">
          Required: primary response + 2–3 evidence + escalation decision.
        </div>
      )}
    </div>
  );
}