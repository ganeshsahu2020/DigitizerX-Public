import React,{useMemo}from"react"
import {
  RefreshCw,
  Loader2,
  Save,
  CheckCircle2,
  ShieldCheck,
  GraduationCap,
  FileCheck2,
  ClipboardSignature,
  Target,
  ArrowRight,
  CalendarDays,
  User,
  BookOpen,
  FileText,
  Activity
}from"lucide-react"
import AiGuidanceCard from"./AiGuidanceCard"

const CLOSURE_GUIDANCE={
  normalization:"Document when the process returned to a verified state and what evidence supports the restoration.",
  qaApproval:"Closure should confirm investigation completion, CAPA linkage, effectiveness readiness, and QA approval.",
  lessonsLearned:"Capture reusable learning that prevents recurrence across rooms, utilities, procedures, or training."
}

const getSafeText=(value,fallback="—")=>{
  const safe=String(value||"").trim()
  return safe||fallback
}

const getClosureSignal=(capa,closure)=>{
  const hasNormalization=Boolean(
    String(closure?.normalizedValue||"").trim()||
    String(closure?.normalizedAt||"").trim()
  )
  const hasQaApproval=Boolean(String(closure?.qaApprovedBy||"").trim())
  const hasFinalNote=Boolean(
    String(closure?.finalClosureNote||"").trim()||
    String(closure?.closureComment||"").trim()
  )
  const capaCompleted=Boolean(String(capa?.completionDate||"").trim())
  const effectivenessRequired=Boolean(capa?.effectivenessRequired)
  const effectivenessReviewed=Boolean(String(capa?.effectivenessReviewDate||"").trim())

  if(hasNormalization&&hasQaApproval&&hasFinalNote&&(!effectivenessRequired||effectivenessReviewed)){
    return{
      label:"Ready For Closure",
      color:"text-emerald-700",
      bg:"bg-emerald-50",
      border:"border-emerald-200"
    }
  }

  if(capaCompleted||hasNormalization){
    return{
      label:"Closure In Progress",
      color:"text-amber-700",
      bg:"bg-amber-50",
      border:"border-amber-200"
    }
  }

  return{
    label:"Awaiting Verification",
    color:"text-sky-700",
    bg:"bg-sky-50",
    border:"border-sky-200"
  }
}

const getEffectivenessState=(capa)=>{
  const effectivenessRequired=Boolean(capa?.effectivenessRequired)
  const hasReviewDate=Boolean(String(capa?.effectivenessReviewDate||"").trim())

  if(!effectivenessRequired){
    return{
      label:"Not Required",
      color:"text-slate-700",
      bg:"bg-slate-50",
      border:"border-slate-200"
    }
  }

  if(hasReviewDate){
    return{
      label:"Reviewed",
      color:"text-emerald-700",
      bg:"bg-emerald-50",
      border:"border-emerald-200"
    }
  }

  return{
    label:"Pending Review",
    color:"text-amber-700",
    bg:"bg-amber-50",
    border:"border-amber-200"
  }
}

const formatDateTime=(value)=>{
  if(!value) return "—"
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString()
}

const PanelField=({
  label,
  value,
  onChange,
  placeholder="",
  type="text",
  rows=4,
  textarea=false,
  disabled=false,
  hint=""
})=>(
  <label className="space-y-1">
    <span className="text-xs font-medium text-slate-600">{label}</span>

    {textarea?(
      <textarea
        value={value}
        onChange={(e)=>onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        disabled={disabled}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 disabled:bg-slate-50"
      />
    ):(

      <input
        type={type}
        value={value}
        onChange={(e)=>onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 disabled:bg-slate-50"
      />
    )}

    {hint&&<div className="text-xs text-slate-500">{hint}</div>}
  </label>
)

const AiDraftBadge=()=>(
  <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
    AI Draft generated — review before save
  </span>
)

const SignalCard=({icon:Icon,label,value,accentClass="text-slate-700"})=>(
  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
    <div className="flex items-start gap-3">
      <div className={`rounded-xl bg-white p-2 shadow-sm ${accentClass}`}>
        <Icon className="h-4 w-4"/>
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </div>
        <div className={`mt-1 text-sm font-semibold ${accentClass}`}>
          {value}
        </div>
      </div>
    </div>
  </div>
)

const HandoffStep=({
  title,
  description,
  status,
  statusClass="text-slate-700 bg-slate-50 border-slate-200"
})=>(
  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${statusClass}`}>
        {status}
      </span>
    </div>
    <div className="mt-2 text-xs leading-6 text-slate-600">
      {description}
    </div>
  </div>
)

export default function ClosurePanel({
  closure,
  setClosure,
  capa,
  summaryData,
  aiTeachingMode,
  aiGenerated,
  aiBusy,
  saveBusy,
  onGenerateAiDraft,
  onClearAiDraft,
  onSave,
  onOpenCapa,
  onOpenReport
}){
  const closureSignal=useMemo(()=>{
    return getClosureSignal(capa,closure)
  },[capa,closure])

  const effectivenessState=useMemo(()=>{
    return getEffectivenessState(capa)
  },[capa])

  const handleFieldChange=(key,value)=>{
    setClosure((prev)=>({
      ...prev,
      [key]:value
    }))
  }

  return(
    <div className="space-y-4">
      {aiTeachingMode&&(
        <div className="grid gap-4 md:grid-cols-3">
          <AiGuidanceCard title="Normalization" icon={Activity}>
            {CLOSURE_GUIDANCE.normalization}
          </AiGuidanceCard>

          <AiGuidanceCard title="QA Approval" icon={ShieldCheck}>
            {CLOSURE_GUIDANCE.qaApproval}
          </AiGuidanceCard>

          <AiGuidanceCard title="Lessons Learned" icon={GraduationCap}>
            {CLOSURE_GUIDANCE.lessonsLearned}
          </AiGuidanceCard>
        </div>
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold text-slate-900">Closure Verification Room</h3>
            {aiGenerated&&<AiDraftBadge/>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {aiGenerated&&(
              <button
                type="button"
                onClick={onClearAiDraft}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear AI Draft
              </button>
            )}

            <button
              type="button"
              onClick={onGenerateAiDraft}
              disabled={aiBusy}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                aiBusy
                  ?"cursor-not-allowed bg-slate-300 text-slate-600"
                  :"border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
              }`}
            >
              {aiBusy?<Loader2 className="h-4 w-4 animate-spin"/>:<RefreshCw className="h-4 w-4"/>}
              AI Draft
            </button>

            <button
              type="button"
              onClick={onSave}
              disabled={saveBusy}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                saveBusy
                  ?"cursor-not-allowed bg-slate-300 text-slate-600"
                  :"bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {saveBusy?<Loader2 className="h-4 w-4 animate-spin"/>:<Save className="h-4 w-4"/>}
              Save Closure
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SignalCard
            icon={CheckCircle2}
            label="Closure Signal"
            value={closureSignal.label}
            accentClass={closureSignal.color}
          />

          <SignalCard
            icon={Target}
            label="Effectiveness"
            value={effectivenessState.label}
            accentClass={effectivenessState.color}
          />

          <SignalCard
            icon={CalendarDays}
            label="Normalized At"
            value={closure.normalizedAt?formatDateTime(closure.normalizedAt):"—"}
            accentClass="text-sky-700"
          />

          <SignalCard
            icon={User}
            label="QA Approval"
            value={getSafeText(closure.qaApprovedBy,"Pending QA Approval")}
            accentClass="text-violet-700"
          />
        </div>

        <div className="mt-4 grid gap-3 xl:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
          <HandoffStep
            title="CAPA Completion"
            description={`Completion date: ${getSafeText(capa?.completionDate,"Pending")}`}
            status={String(capa?.completionDate||"").trim()?"done":"pending"}
            statusClass={
              String(capa?.completionDate||"").trim()
                ?"text-emerald-700 bg-emerald-50 border-emerald-200"
                :"text-amber-700 bg-amber-50 border-amber-200"
            }
          />

          <div className="hidden xl:grid place-items-center">
            <ArrowRight className="h-4 w-4 text-slate-400"/>
          </div>

          <HandoffStep
            title="Effectiveness Gate"
            description={`Review date: ${getSafeText(capa?.effectivenessReviewDate,"Pending review")}`}
            status={effectivenessState.label}
            statusClass={`${effectivenessState.color} ${effectivenessState.bg} ${effectivenessState.border}`}
          />

          <div className="hidden xl:grid place-items-center">
            <ArrowRight className="h-4 w-4 text-slate-400"/>
          </div>

          <HandoffStep
            title="QA Approval"
            description={`Approver: ${getSafeText(closure.qaApprovedBy,"Pending approval")}`}
            status={String(closure.qaApprovedBy||"").trim()?"signed":"pending"}
            statusClass={
              String(closure.qaApprovedBy||"").trim()
                ?"text-emerald-700 bg-emerald-50 border-emerald-200"
                :"text-amber-700 bg-amber-50 border-amber-200"
            }
          />

          <div className="hidden xl:grid place-items-center">
            <ArrowRight className="h-4 w-4 text-slate-400"/>
          </div>

          <HandoffStep
            title="Final Closure"
            description={`Disposition: ${getSafeText(closure.finalDisposition,"Pending disposition")}`}
            status={getSafeText(closure.closureCategory,"Closed")}
            statusClass={`${closureSignal.color} ${closureSignal.bg} ${closureSignal.border}`}
          />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileCheck2 className="h-4 w-4 text-emerald-600"/>
              Verification & Normalization
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <PanelField
                label="Normalized At"
                value={closure.normalizedAt}
                onChange={(value)=>handleFieldChange("normalizedAt",value)}
                type="datetime-local"
                hint={aiTeachingMode?CLOSURE_GUIDANCE.normalization:""}
              />

              <PanelField
                label="Normalized Value"
                value={closure.normalizedValue}
                onChange={(value)=>handleFieldChange("normalizedValue",value)}
                placeholder="Environmental conditions restored within approved limits"
              />

              <PanelField
                label="Closure Category"
                value={closure.closureCategory}
                onChange={(value)=>handleFieldChange("closureCategory",value)}
                placeholder="Closed / Rejected / Reopened"
              />

              <PanelField
                label="Final Disposition"
                value={closure.finalDisposition}
                onChange={(value)=>handleFieldChange("finalDisposition",value)}
                placeholder="Accepted / Rejected / On Hold"
              />

              <div className="md:col-span-2">
                <PanelField
                  label="Final Closure Note"
                  value={closure.finalClosureNote}
                  onChange={(value)=>handleFieldChange("finalClosureNote",value)}
                  textarea
                  rows={5}
                  placeholder="Structured final closure note covering restoration, verification, linked CAPA completion, and closure rationale"
                />
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <BookOpen className="h-4 w-4 text-amber-600"/>
              Lessons & Knowledge Retention
            </div>

            <div className="mt-4 grid gap-4">
              <PanelField
                label="Lesson Learned"
                value={closure.lessonLearned}
                onChange={(value)=>handleFieldChange("lessonLearned",value)}
                textarea
                rows={4}
                placeholder="Capture reusable learning from this event, root cause, CAPA outcome, and closure decision"
                hint={aiTeachingMode?CLOSURE_GUIDANCE.lessonsLearned:""}
              />

              <PanelField
                label="Closure Comment"
                value={closure.closureComment}
                onChange={(value)=>handleFieldChange("closureComment",value)}
                textarea
                rows={4}
                placeholder="Final closure summary for auditors, reviewers, and future reference"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ClipboardSignature className="h-4 w-4 text-violet-600"/>
              Approval & Sign-Off Chain
            </div>

            <div className="mt-4 grid gap-4">
              <PanelField
                label="Investigation Completed By"
                value={closure.investigationCompletedBy}
                onChange={(value)=>handleFieldChange("investigationCompletedBy",value)}
                placeholder="Investigator name"
              />

              <PanelField
                label="QA Approved By"
                value={closure.qaApprovedBy}
                onChange={(value)=>handleFieldChange("qaApprovedBy",value)}
                placeholder="QA approver name"
                hint={aiTeachingMode?CLOSURE_GUIDANCE.qaApproval:""}
              />
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600">
              <div><span className="font-semibold text-slate-800">Deviation:</span> {getSafeText(summaryData?.deviationNo,"Pending generation")}</div>
              <div><span className="font-semibold text-slate-800">CAPA Reference:</span> {getSafeText(summaryData?.capaRef,"Pending generation")}</div>
              <div><span className="font-semibold text-slate-800">Room:</span> {getSafeText(summaryData?.roomId,"—")}</div>
              <div><span className="font-semibold text-slate-800">Alert Context:</span> {getSafeText(summaryData?.alertType,"Environmental deviation")}</div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-sky-600"/>
              Closure Handoff Actions
            </div>

            <div className="mt-4 grid gap-3">
              <button
                type="button"
                onClick={onOpenCapa}
                className="inline-flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-800 hover:bg-white"
              >
                Review linked CAPA before final closure
                <ArrowRight className="h-4 w-4 text-slate-400"/>
              </button>

              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-800 hover:bg-white"
              >
                Continue to report draft after closure
                <ArrowRight className="h-4 w-4 text-slate-400"/>
              </button>
            </div>

            <div className={`mt-4 rounded-2xl border p-4 text-sm ${closureSignal.border} ${closureSignal.bg} ${closureSignal.color}`}>
              <div className="font-semibold">Current closure readiness</div>
              <div className="mt-1 leading-6">
                {closureSignal.label}. Ensure normalization evidence, CAPA linkage, QA approval, and closure summary are complete before final report generation.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}