import React,{useCallback,useEffect,useMemo,useRef,useState}from"react"
import {
  RefreshCw,
  Loader2,
  Save,
  ClipboardCheck,
  Lightbulb,
  Sparkles,
  Workflow,
  Target,
  ShieldAlert,
  Link2,
  Upload,
  FileText,
  Image as ImageIcon,
  Video,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle
}from"lucide-react"
import {supabase}from"../../utils/supabaseClient"
import AiGuidanceCard from"./AiGuidanceCard"
import CapaControlRoom3D from"./CapaControlRoom3D"

const STORAGE_BUCKET="deviation-evidence"

const CAPA_GUIDANCE={
  correctiveAction:"Immediate action to control, restore, correct, or contain the deviation.",
  preventiveAction:"Systemic action to prevent recurrence through SOP, engineering, maintenance, training, or monitoring improvement.",
  effectivenessCriteria:"State how you will verify the action worked and that recurrence has been prevented.",
  lifecycle:"Move the CAPA through initiation, planning, implementation, verification, and closure with ownership and due dates visible at every stage."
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

const StageChip=({active,label,color})=>(
  <div
    className={`rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide ${
      active
        ?"text-white"
        :"border border-slate-200 bg-white text-slate-600"
    }`}
    style={active?{backgroundColor:color}:{}}  
  >
    {label}
  </div>
)

const getSafeText=(value,fallback="—")=>{
  const safe=String(value||"").trim()
  return safe||fallback
}

const sanitizeFileName=(value)=>{
  return String(value||"file")
    .trim()
    .replace(/\s+/g,"-")
    .replace(/[^a-zA-Z0-9._-]/g,"")
}

const getFileCategory=(fileName,mimeType="")=>{
  const safeName=String(fileName||"").toLowerCase()
  const safeMime=String(mimeType||"").toLowerCase()

  if(safeMime.startsWith("image/")||/\.(png|jpg|jpeg|gif|webp|bmp|svg)$/.test(safeName)){
    return "image"
  }

  if(safeMime.startsWith("video/")||/\.(mp4|mov|avi|mkv|webm)$/.test(safeName)){
    return "video"
  }

  return "document"
}

const getEffectivenessCoach=(capa,rootCause,evidenceCount)=>{
  let score=0
  const actions=[]

  const ownerReady=Boolean(String(capa?.owner||"").trim())
  const correctiveReady=String(capa?.correctiveAction||"").trim().length>=20
  const preventiveReady=String(capa?.preventiveAction||"").trim().length>=20
  const dueReady=Boolean(capa?.dueDate)
  const completionReady=Boolean(capa?.completionDate)
  const effectivenessRequired=Boolean(capa?.effectivenessRequired)
  const reviewDateReady=!effectivenessRequired||Boolean(capa?.effectivenessReviewDate)
  const criteriaText=String(capa?.effectivenessCriteria||"").trim()
  const criteriaReady=criteriaText.length>=60
  const rootCauseReady=Boolean(
    String(rootCause?.why5||"").trim()||
    String(rootCause?.fishboneMethod||"").trim()||
    String(rootCause?.fishboneMachine||"").trim()||
    String(rootCause?.fishboneEnvironment||"").trim()
  )
  const evidenceReady=evidenceCount>0

  if(ownerReady) score+=10
  else actions.push("Assign a clear CAPA owner.")

  if(correctiveReady) score+=15
  else actions.push("Write a specific corrective action with what, who, and when.")

  if(preventiveReady) score+=15
  else actions.push("Write a preventive action that removes recurrence risk systemically.")

  if(rootCauseReady) score+=10
  else actions.push("Link the CAPA explicitly to the confirmed root cause.")

  if(dueReady) score+=8
  else actions.push("Set a due date.")

  if(completionReady) score+=8
  else actions.push("Record the completion date after implementation.")

  if(effectivenessRequired) score+=8
  else actions.push("Keep effectiveness verification enabled unless not required by procedure.")

  if(reviewDateReady) score+=8
  else actions.push("Set an effectiveness review date.")

  if(criteriaReady) score+=12
  else actions.push("Make effectiveness criteria measurable, observable, and time-bound.")

  if(evidenceReady) score+=6
  else actions.push("Upload supporting evidence such as photos, SOP revision, training proof, or execution records.")

  const keywords=[
    "recurrence",
    "trend",
    "review",
    "monitor",
    "zero",
    "within",
    "days",
    "batch",
    "alarm",
    "logbook",
    "verification"
  ]

  const keywordHits=keywords.filter((item)=>criteriaText.toLowerCase().includes(item)).length
  if(keywordHits>=3){
    score+=8
  }else{
    actions.push("Strengthen criteria with measurable phrases such as recurrence trend, review window, monitoring result, or acceptance threshold.")
  }

  const headline=
    score>=90
      ?"Excellent effectiveness readiness"
      :score>=75
        ?"Strong, but a few gaps remain"
        :score>=60
          ?"Moderate readiness"
          :"Low readiness"

  return{
    score:Math.min(100,score),
    headline,
    actions:actions.slice(0,4)
  }
}

const getDerivedStage=(capa)=>{
  if(capa?.manualStage) return capa.manualStage

  const hasActions=Boolean(
    String(capa?.correctiveAction||"").trim()||
    String(capa?.preventiveAction||"").trim()
  )
  const hasOwner=Boolean(String(capa?.owner||"").trim())
  const hasCompletion=Boolean(capa?.completionDate)
  const effectivenessRequired=Boolean(capa?.effectivenessRequired)
  const hasEffectivenessDate=Boolean(capa?.effectivenessReviewDate)
  const effectivenessResult=(capa?.effectivenessResult||"pending").toLowerCase()

  if(!hasOwner&&!hasActions) return "initiation"
  if(hasOwner&&!hasActions) return "investigation"
  if(hasActions&&!hasCompletion) return "planning"
  if(hasActions&&hasOwner&&!hasCompletion) return "implementation"

  if(hasCompletion&&effectivenessRequired){
    if(effectivenessResult==="yes"&&hasEffectivenessDate) return "closure"
    return "verification"
  }

  if(hasCompletion&&!effectivenessRequired) return "closure"

  return "planning"
}

const STAGE_COLORS={
  initiation:"#0ea5e9",
  investigation:"#8b5cf6",
  planning:"#06b6d4",
  implementation:"#14b8a6",
  verification:"#f59e0b",
  closure:"#22c55e"
}

function EvidenceUploadPanel({
  summaryData,
  evidenceFiles,
  setEvidenceFiles,
  onEvidenceChanged
}){
  const inputRef=useRef(null)
  const[evidenceBusy,setEvidenceBusy]=useState(false)
  const[evidenceInfo,setEvidenceInfo]=useState("")
  const[evidenceError,setEvidenceError]=useState("")

  const evidenceFolder=useMemo(()=>{
    const deviationId=String(summaryData?.deviationUid||"").trim()
    const capaRef=String(summaryData?.capaRef||"").trim()

    if(deviationId) return `deviations/${deviationId}`
    if(capaRef) return `capa/${capaRef.replace(/\s+/g,"-")}`
    return "unlinked-capa"
  },[summaryData])

  const loadEvidence=useCallback(async()=>{
    try{
      setEvidenceError("")
      const{data,error}=await supabase.storage
        .from(STORAGE_BUCKET)
        .list(evidenceFolder,{
          limit:100,
          sortBy:{column:"name",order:"asc"}
        })

      if(error) throw error

      const files=(data||[]).filter((item)=>item.name&&item.name!==".emptyFolderPlaceholder")
      setEvidenceFiles(files)
    }catch(err){
      setEvidenceError(err?.message||"Failed to load evidence files.")
    }
  },[evidenceFolder,setEvidenceFiles])

  useEffect(()=>{
    loadEvidence()
  },[loadEvidence])

  const handleUpload=useCallback(async(event)=>{
    const files=Array.from(event.target.files||[])
    if(files.length===0) return

    try{
      setEvidenceBusy(true)
      setEvidenceError("")
      setEvidenceInfo("")

      for(const file of files){
        const safeName=`${Date.now()}-${sanitizeFileName(file.name)}`
        const filePath=`${evidenceFolder}/${safeName}`

        const{error}=await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(filePath,file,{
            cacheControl:"3600",
            upsert:false,
            contentType:file.type||undefined
          })

        if(error) throw error
      }

    await loadEvidence()

      if(onEvidenceChanged){
        await onEvidenceChanged()
      }

      setEvidenceInfo(`${files.length} evidence file(s) uploaded successfully.`)

      if(inputRef.current){
        inputRef.current.value=""
      }
    }catch(err){
      setEvidenceError(
        err?.message||
        "Failed to upload evidence. Check bucket name and storage policies."
      )
    }finally{
      setEvidenceBusy(false)
    }
  },[evidenceFolder,loadEvidence,onEvidenceChanged])

  const handleDelete=useCallback(async(fileName)=>{
    try{
      setEvidenceBusy(true)
      setEvidenceError("")
      setEvidenceInfo("")

      const filePath=`${evidenceFolder}/${fileName}`
      const{error}=await supabase.storage
        .from(STORAGE_BUCKET)
        .remove([filePath])

      if(error) throw error

    await loadEvidence()

      if(onEvidenceChanged){
        await onEvidenceChanged()
      }

      setEvidenceInfo("Evidence file removed.")
    }catch(err){
      setEvidenceError(err?.message||"Failed to remove evidence file.")
    }finally{
      setEvidenceBusy(false)
    }
  },[evidenceFolder,loadEvidence,onEvidenceChanged])

  const handleOpen=useCallback(async(fileName)=>{
    try{
      setEvidenceError("")
      const filePath=`${evidenceFolder}/${fileName}`

      const{data,error}=await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(filePath,3600)

      if(error) throw error

      if(data?.signedUrl){
        window.open(data.signedUrl,"_blank","noopener,noreferrer")
      }
    }catch(err){
      setEvidenceError(err?.message||"Failed to open evidence file.")
    }
  },[evidenceFolder])

  return(
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Evidence Upload
          </div>
          <div className="mt-1 text-xs leading-6 text-slate-500">
            Upload images, videos, SOP revisions, training records, calibration reports, or execution proof.
          </div>
        </div>

        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
          evidenceBusy
            ?"bg-slate-300 text-slate-600"
            :"border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
        }`}>
          {evidenceBusy?<Loader2 className="h-4 w-4 animate-spin"/>:<Upload className="h-4 w-4"/>}
          Upload Evidence
          <input
            ref={inputRef}
            type="file"
            multiple
            onChange={handleUpload}
            className="hidden"
            accept=".png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.mp4,.mov,.avi,.mkv,.webm"
          />
        </label>
      </div>

      {evidenceError&&(
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {evidenceError}
        </div>
      )}

      {evidenceInfo&&(
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {evidenceInfo}
        </div>
      )}

      <div className="mt-4 grid gap-3">
        {evidenceFiles.length===0?(
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-sm text-slate-500">
            No evidence uploaded yet.
          </div>
        ):(
          evidenceFiles.map((file)=>{
            const category=getFileCategory(file.name,file.metadata?.mimetype||"")
            const Icon=
              category==="image"
                ?ImageIcon
                :category==="video"
                  ?Video
                  :FileText

            return(
              <div
                key={file.id||file.name}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-slate-500"/>
                    <div className="truncate text-sm font-medium text-slate-900">
                      {file.name}
                    </div>
                  </div>

                  <div className="mt-1 text-xs text-slate-500">
                    {category.toUpperCase()} • {file.metadata?.size?`${Math.ceil(file.metadata.size/1024)} KB`:"Size unavailable"}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={()=>handleOpen(file.name)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5"/>
                    Open
                  </button>

                  <button
                    type="button"
                    onClick={()=>handleDelete(file.name)}
                    className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5"/>
                    Delete
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

export default function CapaPanel({
  capa,
  setCapa,
  rootCause={},
  summaryData={},
  investigation={},
  aiTeachingMode,
  aiGenerated,
  aiBusy,
  saveBusy,
  onGenerateAiDraft,
  onClearAiDraft,
  onSave,
  onOpenRca,
  onEvidenceChanged
}){
  const[evidenceFiles,setEvidenceFiles]=useState([])

  const handleFieldChange=(key,value)=>{
    setCapa((prev)=>({
      ...prev,
      [key]:value
    }))
  }

  const currentStage=getDerivedStage(capa)

  const effectivenessCoach=useMemo(()=>{
    return getEffectivenessCoach(capa,rootCause,evidenceFiles.length)
  },[capa,rootCause,evidenceFiles.length])

  const handleApplyCoachTargets=useCallback(()=>{
    const today=new Date()
    const reviewDate=new Date()
    reviewDate.setDate(today.getDate()+30)

    setCapa((prev)=>({
      ...prev,
      effectivenessRequired:true,
      dueDate:prev.dueDate||today.toISOString().slice(0,10),
      effectivenessReviewDate:prev.effectivenessReviewDate||reviewDate.toISOString().slice(0,10),
      effectivenessCriteria:
        prev.effectivenessCriteria||
        "No repeat excursion for 30 days after implementation, documented review of alarm/event log, QA verification of related record updates, and no adverse trend observed in the affected area."
    }))
  },[setCapa])

  return(
    <div className="space-y-4">
      {aiTeachingMode&&(
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <AiGuidanceCard title="Lifecycle Flow" icon={Workflow}>
            {CAPA_GUIDANCE.lifecycle}
          </AiGuidanceCard>

          <AiGuidanceCard title="Corrective Action" icon={ClipboardCheck}>
            {CAPA_GUIDANCE.correctiveAction}
          </AiGuidanceCard>

          <AiGuidanceCard title="Preventive Action" icon={Lightbulb}>
            {CAPA_GUIDANCE.preventiveAction}
          </AiGuidanceCard>

          <AiGuidanceCard title="Effectiveness First" icon={Target}>
            {CAPA_GUIDANCE.effectivenessCriteria}
          </AiGuidanceCard>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-base font-semibold text-slate-900">
              Effectiveness Coach
            </div>
            <div className="mt-1 text-sm text-slate-600">
              Frontend guidance to help users reach greater than 90% effectiveness readiness without backend change.
            </div>
          </div>

          <button
            type="button"
            onClick={handleApplyCoachTargets}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
          >
            <Sparkles className="h-4 w-4"/>
            Apply Suggested Targets
          </button>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-[220px_1fr]">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Target className="h-3.5 w-3.5"/>
              Readiness Score
            </div>

            <div className="mt-4 flex items-center justify-center">
              <div className={`relative grid h-32 w-32 place-items-center rounded-full border-[12px] ${
                effectivenessCoach.score>=90
                  ?"border-emerald-300"
                  :effectivenessCoach.score>=75
                    ?"border-amber-300"
                    :"border-red-300"
              }`}>
                <div className="text-center">
                  <div className="text-2xl font-semibold text-slate-900">
                    {effectivenessCoach.score}%
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    readiness
                  </div>
                </div>
              </div>
            </div>

            <div className={`mt-4 rounded-xl px-3 py-2 text-xs font-semibold ${
              effectivenessCoach.score>=90
                ?"bg-emerald-50 text-emerald-700"
                :effectivenessCoach.score>=75
                  ?"bg-amber-50 text-amber-700"
                  :"bg-red-50 text-red-700"
            }`}>
              {effectivenessCoach.headline}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              {effectivenessCoach.score>=90?<CheckCircle2 className="h-4 w-4 text-emerald-500"/>:<AlertTriangle className="h-4 w-4 text-amber-500"/>}
              Actions to move above 90%
            </div>

            <div className="mt-4 grid gap-2">
              {effectivenessCoach.actions.length===0?(
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-700">
                  This CAPA already meets strong effectiveness-readiness conditions. Review evidence and finalize only after verification is actually complete.
                </div>
              ):(
                effectivenessCoach.actions.map((item,index)=>(
                  <div
                    key={`coach-${index}`}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700"
                  >
                    {item}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <CapaControlRoom3D
        capa={capa}
        setCapa={setCapa}
        rootCause={rootCause}
        summaryData={summaryData}
        investigation={investigation}
        onOpenRca={onOpenRca}
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold text-slate-900">CAPA Planning & Execution</h3>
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
              Save CAPA
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <StageChip active={currentStage==="initiation"} label="Initiation" color={STAGE_COLORS.initiation}/>
          <StageChip active={currentStage==="investigation"} label="Investigation" color={STAGE_COLORS.investigation}/>
          <StageChip active={currentStage==="planning"} label="Planning" color={STAGE_COLORS.planning}/>
          <StageChip active={currentStage==="implementation"} label="Implementation" color={STAGE_COLORS.implementation}/>
          <StageChip active={currentStage==="verification"} label="Verification" color={STAGE_COLORS.verification}/>
          <StageChip active={currentStage==="closure"} label="Closure" color={STAGE_COLORS.closure}/>
        </div>

        <div className="mt-5 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldAlert className="h-4 w-4 text-red-500"/>
                Action Definition
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <PanelField
                  label="Corrective Action"
                  value={capa.correctiveAction}
                  onChange={(value)=>handleFieldChange("correctiveAction",value)}
                  textarea
                  rows={5}
                  placeholder="Immediate corrective action"
                  hint={aiTeachingMode?CAPA_GUIDANCE.correctiveAction:""}
                />

                <PanelField
                  label="Preventive Action"
                  value={capa.preventiveAction}
                  onChange={(value)=>handleFieldChange("preventiveAction",value)}
                  textarea
                  rows={5}
                  placeholder="Long-term preventive action"
                  hint={aiTeachingMode?CAPA_GUIDANCE.preventiveAction:""}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Workflow className="h-4 w-4 text-sky-500"/>
                Ownership & Timing
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <PanelField
                  label="CAPA Owner"
                  value={capa.owner}
                  onChange={(value)=>handleFieldChange("owner",value)}
                  placeholder="Owner name / employee id"
                />

                <PanelField
                  label="Due Date"
                  value={capa.dueDate}
                  onChange={(value)=>handleFieldChange("dueDate",value)}
                  type="date"
                />

                <PanelField
                  label="Completion Date"
                  value={capa.completionDate}
                  onChange={(value)=>handleFieldChange("completionDate",value)}
                  type="date"
                />

                <label className="space-y-1">
                  <span className="text-xs font-medium text-slate-600">Manual Lifecycle Focus</span>
                  <select
                    value={capa.manualStage||currentStage}
                    onChange={(e)=>handleFieldChange("manualStage",e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                  >
                    <option value="initiation">Initiation</option>
                    <option value="investigation">Investigation</option>
                    <option value="planning">Planning</option>
                    <option value="implementation">Implementation</option>
                    <option value="verification">Verification</option>
                    <option value="closure">Closure</option>
                  </select>
                </label>
              </div>
            </div>

            <EvidenceUploadPanel
              summaryData={summaryData}
              evidenceFiles={evidenceFiles}
              setEvidenceFiles={setEvidenceFiles}
              onEvidenceChanged={onEvidenceChanged}
            />
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Target className="h-4 w-4 text-emerald-500"/>
                Effectiveness Verification
              </div>

              <div className="mt-4 grid gap-4">
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <input
                    type="checkbox"
                    checked={Boolean(capa.effectivenessRequired)}
                    onChange={(e)=>handleFieldChange("effectivenessRequired",e.target.checked)}
                  />
                  <span className="text-sm text-slate-800">Effectiveness Verification Required</span>
                </label>

                <PanelField
                  label="Effectiveness Review Date"
                  value={capa.effectivenessReviewDate}
                  onChange={(value)=>handleFieldChange("effectivenessReviewDate",value)}
                  type="date"
                />

                <PanelField
                  label="Effectiveness Criteria"
                  value={capa.effectivenessCriteria}
                  onChange={(value)=>handleFieldChange("effectivenessCriteria",value)}
                  textarea
                  rows={4}
                  placeholder="How effectiveness will be verified"
                  hint={aiTeachingMode?CAPA_GUIDANCE.effectivenessCriteria:""}
                />

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-600">Was this CAPA effective?</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["pending","yes","no"].map((result)=>(
                      <button
                        key={result}
                        type="button"
                        onClick={()=>handleFieldChange("effectivenessResult",result)}
                        className={`rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-wide ${
                          (capa.effectivenessResult||"pending")===result
                            ?result==="yes"
                              ?"bg-emerald-600 text-white"
                              :result==="no"
                                ?"bg-red-600 text-white"
                                :"bg-amber-500 text-white"
                            :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {result}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Link2 className="h-4 w-4 text-violet-500"/>
                  RCA Handoff
                </div>

                {onOpenRca&&(
                  <button
                    type="button"
                    onClick={onOpenRca}
                    className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-medium text-violet-700 hover:bg-violet-100"
                  >
                    <Link2 className="h-3.5 w-3.5"/>
                    Jump to RCA
                  </button>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-7 text-slate-700">
                <div><span className="font-semibold text-slate-900">Deviation:</span> {summaryData?.deviationNo||"Pending generation"}</div>
                <div><span className="font-semibold text-slate-900">CAPA Ref:</span> {summaryData?.capaRef||"Pending generation"}</div>
                <div><span className="font-semibold text-slate-900">Assigned Department:</span> {investigation?.assignedDepartment||"—"}</div>
                <div><span className="font-semibold text-slate-900">Why 5 / Root Cause Node:</span> {rootCause?.why5||rootCause?.fishboneMethod||rootCause?.fishboneMachine||"Not yet confirmed"}</div>
                <div><span className="font-semibold text-slate-900">Evidence Notes:</span> {rootCause?.evidenceNotes||"Not yet documented"}</div>
                <div><span className="font-semibold text-slate-900">Evidence Files:</span> {evidenceFiles.length}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}