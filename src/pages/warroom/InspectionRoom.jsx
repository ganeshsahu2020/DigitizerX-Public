import React,{useMemo}from"react";
import {Clock,ChevronLeft,ChevronRight}from"lucide-react";

import InspectorPrompt from"./InspectorPrompt";
import ResponsePanel from"./ResponsePanel";
import EvidenceSelector from"./EvidenceSelector";
import EscalationPanel from"./EscalationPanel";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function InspectionRoom({
  scenario,
  inspectionType,
  scenarioCategory,
  strictness,

  questions,
  qIndex,
  timerSec,
  formatTimer,
  currentQuestion,
  followupCue,

  responseOptions,
  evidenceOptions,

  pickedResponseIdx,
  setPickedResponseIdx,

  pickedEvidence,
  onToggleEvidence,

  pickedEscalation,
  setPickedEscalation,

  canProceed,
  onPrev,
  onNext,

  docsByKey,
  onOpenDoc,
}){
  const isFollowup=String(currentQuestion?._type||"base")==="followup";

  const escList=useMemo(()=>[
    {key:"continue",label:"Continue answering"},
    {key:"request_qa",label:"Request QA Head"},
    {key:"request_it",label:"Request IT"},
    {key:"pause_docs",label:"Pause for document retrieval"},
  ],[]);

  const typeLabel=useMemo(()=>{
    const k=String(inspectionType||"").toLowerCase();
    if(k==="gmp") return"GMP Routine";
    if(k==="di") return"Data Integrity Focus";
    if(k==="part11") return"Part 11 Focus";
    if(k==="forcause") return"For-Cause Inspection";
    return inspectionType||"";
  },[inspectionType]);

  const catLabel=useMemo(()=>{
    const k=String(scenarioCategory||"").toLowerCase();
    if(k==="gmp_ops") return"GMP Operations";
    if(k==="alcoa") return"ALCOA+ / DI";
    if(k==="equipment") return"Equipment";
    if(k==="material") return"Material";
    if(k==="facility") return"Facility";
    return scenarioCategory||"";
  },[scenarioCategory]);

  const strictLabel=useMemo(()=>{
    const k=String(strictness||"").toLowerCase();
    if(k==="standard") return"Standard";
    if(k==="critical") return"Critical";
    if(k==="adversarial") return"Adversarial";
    return strictness||"";
  },[strictness]);

  return(
    <div className="mt-8 sm:mt-10">
      {/* Top row */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs tracking-[0.18em] text-slate-400 uppercase">DigitizerX – Inspection War Room</div>
          <div className="text-base sm:text-lg font-semibold text-slate-100">Regulatory Inspection Simulation</div>

          <div className="text-[11px] text-slate-400">
            <span className="text-[#60A5FA]">{typeLabel||"—"}</span>
            <span className="mx-2 text-slate-600">•</span>
            <span>{catLabel||"—"}</span>
            <span className="mx-2 text-slate-600">•</span>
            <span className="uppercase tracking-wide">{strictLabel||"—"}</span>
          </div>
        </div>

        <div className={cx(
          "flex items-center gap-2",
          "text-xs text-slate-300",
          "bg-white/5 border border-white/10",
          "rounded-lg px-3 py-2"
        )}>
          <Clock className="w-4 h-4 text-slate-300" />
          <span className="tabular-nums">{formatTimer(timerSec)}</span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Inspector Prompt (split) */}
        <InspectorPrompt
          scenario={scenario}
          qIndex={qIndex}
          total={questions?.length||0}
          questionText={currentQuestion?.question_text}
          isFollowup={isFollowup}
        />

        {/* Response + Evidence + Escalation (split panels) */}
        <div className={cx(
          "rounded-2xl",
          "border border-white/10 bg-black/30",
          "p-5 sm:p-7"
        )}>
          <ResponsePanel
            responseOptions={responseOptions||[]}
            pickedResponseIdx={pickedResponseIdx}
            setPickedResponseIdx={setPickedResponseIdx}
          />

          <EvidenceSelector
            evidenceOptions={evidenceOptions||[]}
            pickedEvidence={pickedEvidence||[]}
            onToggleEvidence={onToggleEvidence}
            docsByKey={docsByKey}
            onOpenDoc={onOpenDoc}
          />

          <EscalationPanel
            escList={escList}
            pickedEscalation={pickedEscalation}
            setPickedEscalation={setPickedEscalation}
          />

          {/* Controls */}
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
              {qIndex>=(questions.length-1)?"Finalize":"Next"}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {!canProceed&&(
            <div className="mt-3 text-xs text-slate-500">
              Required: primary response + 2–3 evidence + escalation decision.
            </div>
          )}

          {followupCue&&(
            <div className="mt-3 text-xs text-slate-500">
              Inspector: one follow-up.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}