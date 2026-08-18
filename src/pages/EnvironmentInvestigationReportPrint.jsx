import React,{useEffect,useMemo,useState,useCallback,useRef}from"react"
import {useLocation,useNavigate,useParams}from"react-router-dom"
import {supabase}from"../utils/supabaseClient"

const DIGITIZERX_LOGO_URL="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png"
const STORAGE_BUCKET="deviation-evidence"

const getSafeText=(value,fallback="—")=>{
  const safe=String(value||"").trim()
  return safe||fallback
}

const formatLabel=(value)=>{
  if(!value) return "—"
  return String(value)
    .replace(/_/g," ")
    .replace(/\b\w/g,(char)=>char.toUpperCase())
}

const formatDateTime=(value)=>{
  if(!value) return "—"
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString()
}

const formatValueWithUnit=(value,unit)=>{
  if(value==null||value==="") return "—"
  return `${value}${unit?` ${unit}`:""}`
}

const getEvidenceFolder=(summaryData={})=>{
  const deviationId=String(summaryData?.deviationUid||"").trim()
  const capaRef=String(summaryData?.capaRef||"").trim()

  if(deviationId) return `deviations/${deviationId}`
  if(capaRef) return `capa/${capaRef.replace(/\s+/g,"-")}`
  return "unlinked-capa"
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

const buildSentence=(parts=[],fallback="")=>{
  const clean=parts
    .map((item)=>String(item||"").trim())
    .filter(Boolean)

  if(clean.length===0) return fallback

  return clean
    .map((item)=>{
      const normalized=item.replace(/\s+/g," ").trim()
      if(/[.!?]$/.test(normalized)) return normalized
      return `${normalized}.`
    })
    .join(" ")
}

const MetricBlock=({label,value})=>(
  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
    <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
      {label}
    </div>
    <div className="mt-1 break-words text-sm font-semibold text-slate-900">
      {value}
    </div>
  </div>
)

const NarrativeSection=({title,text})=>(
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
      {title}
    </div>
    <div className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-800">
      {getSafeText(text,"Not yet drafted.")}
    </div>
  </div>
)

const EvidenceRow=({file,index})=>{
  const category=getFileCategory(file.name,file.metadata?.mimetype||"")

  return(
    <tr className="border-t border-slate-200">
      <td className="px-3 py-2 text-sm text-slate-700">{index+1}</td>
      <td className="px-3 py-2 text-sm font-medium text-slate-900">{file.name}</td>
      <td className="px-3 py-2 text-sm text-slate-700">{category.toUpperCase()}</td>
      <td className="px-3 py-2 text-sm text-slate-700">
        {file.metadata?.size?`${Math.ceil(file.metadata.size/1024)} KB`:"—"}
      </td>
    </tr>
  )
}

export default function EnvironmentInvestigationReportPrint(){
  const navigate=useNavigate()
  const location=useLocation()
  const{deviationUid}=useParams()

  const state=location.state||{}
  const summaryData=state.summaryData||{}
  const containment=state.containment||{}
  const investigation=state.investigation||{}
  const rootCause=state.rootCause||{}
  const capa=state.capa||{}
  const closure=state.closure||{}
  const reportData=state.reportData||{}

  const[evidenceFiles,setEvidenceFiles]=useState([])
  const[evidenceBusy,setEvidenceBusy]=useState(false)
  const[evidenceError,setEvidenceError]=useState("")
  const[logoReady,setLogoReady]=useState(false)
  const[autoPrintTriggered,setAutoPrintTriggered]=useState(false)

  const pageRef=useRef(null)

  const evidenceFolder=useMemo(()=>{
    return getEvidenceFolder(summaryData)
  },[summaryData])

  const loadEvidenceFiles=useCallback(async()=>{
    try{
      setEvidenceBusy(true)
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
      setEvidenceError(err?.message||"Failed to load evidence register.")
      setEvidenceFiles([])
    }finally{
      setEvidenceBusy(false)
    }
  },[evidenceFolder])

  useEffect(()=>{
    loadEvidenceFiles()
  },[loadEvidenceFiles])

  const stageCompletionPercent=useMemo(()=>{
    const checks=[
      Boolean(String(containment?.initialContainmentAction||containment?.comment||"").trim()),
      Boolean(String(investigation?.problemStatement||"").trim()&&String(investigation?.actualCause||"").trim()),
      Boolean(String(investigation?.actualCause||rootCause?.why5||rootCause?.fishboneMethod||"").trim()),
      Boolean(String(capa?.correctiveAction||"").trim()&&String(capa?.preventiveAction||"").trim()),
      Boolean(String(closure?.finalClosureNote||closure?.closureComment||"").trim())
    ]

    const done=checks.filter(Boolean).length
    return Math.round((done/checks.length)*100)
  },[containment,investigation,rootCause,capa,closure])

  const derivedReportNarrative=useMemo(()=>{
    const executiveSummaryFallback=`Deviation ${getSafeText(summaryData?.deviationNo,"Pending generation")} was opened for ${getSafeText(summaryData?.roomId,"the affected room")} based on ${formatLabel(summaryData?.alertType)} with severity ${formatLabel(summaryData?.alertSeverity)}. Containment, investigation, root cause review, CAPA, and closure activities were performed in DigitizerX.`

    const chronologyFallback=buildSentence([
      containment?.initialContainmentAction&&`Containment started with ${containment.initialContainmentAction}`,
      containment?.comment&&`Containment comment recorded: ${containment.comment}`,
      investigation?.openingComment&&`Investigation opening noted: ${investigation.openingComment}`,
      investigation?.problemStatement&&`Problem statement established: ${investigation.problemStatement}`,
      investigation?.actualCause&&`Cause evaluation concluded: ${investigation.actualCause}`,
      capa?.correctiveAction&&`Corrective action defined: ${capa.correctiveAction}`,
      capa?.preventiveAction&&`Preventive action defined: ${capa.preventiveAction}`,
      closure?.finalClosureNote&&`Closure note recorded: ${closure.finalClosureNote}`
    ],"Chronology not yet finalized.")

    const impactConclusionFallback=buildSentence([
      investigation?.impactAssessment&&`Overall impact assessment: ${investigation.impactAssessment}`,
      investigation?.areaImpact&&`Area impact: ${investigation.areaImpact}`,
      investigation?.productImpact&&`Product impact: ${investigation.productImpact}`,
      investigation?.batchImpact&&`Batch impact: ${investigation.batchImpact}`
    ],"Impact conclusion not yet finalized.")

    const rootCauseConclusionFallback=buildSentence([
      investigation?.actualCause&&`Actual cause: ${investigation.actualCause}`,
      rootCause?.why5&&`5 Whys conclusion: ${rootCause.why5}`,
      rootCause?.fishboneMethod&&`Fishbone pathway: ${rootCause.fishboneMethod}`,
      rootCause?.evidenceNotes&&`Supporting evidence: ${rootCause.evidenceNotes}`
    ],"Root cause conclusion not yet finalized.")

    const capaSummaryFallback=buildSentence([
      capa?.correctiveAction&&`Corrective action: ${capa.correctiveAction}`,
      capa?.preventiveAction&&`Preventive action: ${capa.preventiveAction}`,
      capa?.owner&&`CAPA owner: ${capa.owner}`,
      capa?.dueDate&&`Due date: ${capa.dueDate}`,
      capa?.completionDate&&`Completion date: ${capa.completionDate}`,
      capa?.effectivenessCriteria&&`Effectiveness criteria: ${capa.effectivenessCriteria}`,
      capa?.effectivenessResult&&`Effectiveness result: ${formatLabel(capa.effectivenessResult)}`,
      (summaryData?.evidenceCount||evidenceFiles.length)>0&&`Supporting evidence files attached: ${summaryData?.evidenceCount||evidenceFiles.length}`
    ],"CAPA summary not yet finalized.")

    const closureSummaryFallback=buildSentence([
      closure?.normalizedAt&&`Normalized at: ${closure.normalizedAt}`,
      closure?.normalizedValue&&`Normalized value: ${closure.normalizedValue}`,
      closure?.finalDisposition&&`Final disposition: ${closure.finalDisposition}`,
      closure?.finalClosureNote&&`Final closure note: ${closure.finalClosureNote}`,
      closure?.lessonLearned&&`Lesson learned: ${closure.lessonLearned}`,
      closure?.closureComment&&`Closure comment: ${closure.closureComment}`
    ],"Closure summary not yet finalized.")

    return{
      executiveSummary:getSafeText(reportData?.executiveSummary,"")||executiveSummaryFallback,
      chronology:getSafeText(reportData?.chronology,"")||chronologyFallback,
      impactConclusion:getSafeText(reportData?.impactConclusion,"")||impactConclusionFallback,
      rootCauseConclusion:getSafeText(reportData?.rootCauseConclusion,"")||rootCauseConclusionFallback,
      capaSummary:getSafeText(reportData?.capaSummary,"")||capaSummaryFallback,
      closureSummary:getSafeText(reportData?.closureSummary,"")||closureSummaryFallback
    }
  },[
    summaryData,
    containment,
    investigation,
    rootCause,
    capa,
    closure,
    reportData,
    evidenceFiles
  ])

  useEffect(()=>{
    document.body.classList.add("dx-report-print-mode")
    return()=>{
      document.body.classList.remove("dx-report-print-mode")
    }
  },[])

  useEffect(()=>{
    if(autoPrintTriggered) return
    if(!logoReady) return
    if(evidenceBusy) return
    if(!pageRef.current) return

    let cancelled=false

    const runPrint=async()=>{
      try{
        if(document.fonts?.ready){
          await document.fonts.ready
        }

        await new Promise((resolve)=>requestAnimationFrame(()=>resolve()))
        await new Promise((resolve)=>requestAnimationFrame(()=>resolve()))
        await new Promise((resolve)=>setTimeout(resolve,250))

        if(cancelled) return

        setAutoPrintTriggered(true)
        window.print()
      }catch{
        if(cancelled) return
        setAutoPrintTriggered(true)
        window.print()
      }
    }

    runPrint()

    return()=>{
      cancelled=true
    }
  },[logoReady,evidenceBusy,autoPrintTriggered])

  return(
    <div className="min-h-screen bg-slate-200 p-4 print:bg-white print:p-0">
      <style>
        {`
          @page{
            size:A4;
            margin:14mm;
          }

          @media print{
            html,body{
              background:#ffffff !important;
            }

            .print-hide{
              display:none !important;
            }

            .print-avoid-break{
              break-inside:avoid;
              page-break-inside:avoid;
            }

            .print-page-break{
              break-before:page;
              page-break-before:always;
            }
          }
        `}
      </style>

      <div
        ref={pageRef}
        className="mx-auto max-w-[980px] space-y-4 rounded-3xl bg-white p-6 shadow-lg print:max-w-none print:rounded-none print:p-0 print:shadow-none"
      >
        <div className="print-hide flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-sm text-slate-600">
            Print preview for GMP report export. Use destination: <span className="font-semibold text-slate-900">Save as PDF</span>.
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={()=>window.print()}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Print / Save PDF
            </button>

            <button
              type="button"
              onClick={()=>navigate(-1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back
            </button>
          </div>
        </div>

        <div className="print-avoid-break border border-slate-200">
          <div className="border-b border-slate-200 p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white">
                  <img
                    src={DIGITIZERX_LOGO_URL}
                    alt="DigitizerX"
                    className="h-11 w-11 object-contain"
                    onLoad={()=>setLogoReady(true)}
                    onError={()=>setLogoReady(true)}
                  />
                </div>

                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-700">
                    DigitizerX Professional GMP Report
                  </div>
                  <h1 className="mt-1 text-2xl font-semibold text-slate-900">
                    Environmental Deviation Investigation Report
                  </h1>
                  <div className="mt-2 text-sm leading-7 text-slate-600">
                    Structured pharmaceutical deviation report including event context, containment, investigation, root cause analysis, CAPA, closure verification, evidence register, and final executive narrative.
                  </div>
                </div>
              </div>

              <div className="min-w-[220px] rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Report Metadata
                </div>
                <div className="mt-2 space-y-2 text-sm text-slate-700">
                  <div><span className="font-semibold text-slate-900">Deviation:</span> {getSafeText(summaryData?.deviationNo,"Pending generation")}</div>
                  <div><span className="font-semibold text-slate-900">Investigation:</span> {getSafeText(summaryData?.investigationRef,"Pending generation")}</div>
                  <div><span className="font-semibold text-slate-900">CAPA:</span> {getSafeText(summaryData?.capaRef,"Pending generation")}</div>
                  <div><span className="font-semibold text-slate-900">Printed:</span> {formatDateTime(new Date().toISOString())}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-5">
            <MetricBlock label="Current Status" value={getSafeText(summaryData?.eventStatus,"Under Investigation")}/>
            <MetricBlock label="Alert Type" value={formatLabel(summaryData?.alertType)}/>
            <MetricBlock label="Alert Severity" value={formatLabel(summaryData?.alertSeverity)}/>
            <MetricBlock label="Room ID" value={getSafeText(summaryData?.roomId)}/>
            <MetricBlock label="Report Completion" value={`${stageCompletionPercent}%`}/>
          </div>
        </div>

        <div className="print-avoid-break space-y-3 border border-slate-200 p-6">
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
            1. Executive Narrative
          </div>

          <div className="grid gap-3">
            <NarrativeSection title="Executive Summary" text={derivedReportNarrative.executiveSummary}/>
            <NarrativeSection title="Chronology" text={derivedReportNarrative.chronology}/>
            <NarrativeSection title="Impact Conclusion" text={derivedReportNarrative.impactConclusion}/>
            <NarrativeSection title="Root Cause Conclusion" text={derivedReportNarrative.rootCauseConclusion}/>
            <NarrativeSection title="CAPA Summary" text={derivedReportNarrative.capaSummary}/>
            <NarrativeSection title="Closure Summary" text={derivedReportNarrative.closureSummary}/>
          </div>
        </div>

        <div className="print-avoid-break space-y-4 border border-slate-200 p-6">
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
            2. Event Context and Analytics
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <MetricBlock label="Sensor ID" value={getSafeText(summaryData?.sensorId)}/>
            <MetricBlock label="Event UID" value={getSafeText(summaryData?.eventUid)}/>
            <MetricBlock label="Opened At" value={formatDateTime(summaryData?.openedAt)}/>
            <MetricBlock label="Actual Value" value={formatValueWithUnit(summaryData?.actualValue,summaryData?.actualUnit)}/>
            <MetricBlock label="Limit Value" value={formatValueWithUnit(summaryData?.limitValue,summaryData?.limitUnit)}/>
            <MetricBlock label="Assigned Department" value={getSafeText(summaryData?.assignedDepartment||investigation?.assignedDepartment)}/>
            <MetricBlock label="Temperature" value={summaryData?.eventTemperature!=null?`${summaryData.eventTemperature} °C`:"—"}/>
            <MetricBlock label="Humidity" value={summaryData?.eventHumidity!=null?`${summaryData.eventHumidity} %`:"—"}/>
            <MetricBlock label="Differential Pressure" value={summaryData?.eventDifferentialPressure!=null?`${summaryData.eventDifferentialPressure} Pa`:"—"}/>
          </div>

          <NarrativeSection
            title="Event Message / Effect Statement"
            text={investigation?.problemStatement||investigation?.openingComment||summaryData?.eventMessage||"Environmental deviation under investigation"}
          />
        </div>

        <div className="print-page-break space-y-4 border border-slate-200 p-6">
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
            3. Investigation Steps
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="space-y-3 print-avoid-break">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
                  Step 1 — Containment
                </div>
                <div className="mt-3 grid gap-3">
                  <NarrativeSection title="Initial Containment Action" text={containment?.initialContainmentAction}/>
                  <NarrativeSection title="Containment Comment" text={containment?.comment}/>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
                  Step 2 — Investigation
                </div>
                <div className="mt-3 grid gap-3">
                  <NarrativeSection title="Opening Comment" text={investigation?.openingComment}/>
                  <NarrativeSection title="Problem Statement" text={investigation?.problemStatement}/>
                  <NarrativeSection title="Impact Assessment" text={investigation?.impactAssessment}/>
                  <NarrativeSection
                    title="Area / Product / Batch Impact"
                    text={[
                      getSafeText(investigation?.areaImpact,"No area impact noted."),
                      getSafeText(investigation?.productImpact,"No product impact noted."),
                      getSafeText(investigation?.batchImpact,"No batch impact noted.")
                    ].join(" ")}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 print-avoid-break">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">
                  Step 3 — Root Cause Analysis
                </div>
                <div className="mt-3 grid gap-3">
                  <MetricBlock label="Method Type" value={getSafeText(rootCause?.methodType,"5whys")}/>
                  <NarrativeSection title="Actual Cause" text={investigation?.actualCause}/>
                  <NarrativeSection title="5 Whys Root" text={rootCause?.why5}/>
                  <NarrativeSection title="Fishbone Pathway" text={rootCause?.fishboneMethod}/>
                  <NarrativeSection title="Evidence Notes" text={rootCause?.evidenceNotes}/>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
                  Step 4 — CAPA
                </div>
                <div className="mt-3 grid gap-3">
                  <MetricBlock label="CAPA Owner" value={getSafeText(capa?.owner,"Unassigned")}/>
                  <MetricBlock label="Due Date" value={getSafeText(capa?.dueDate,"Pending")}/>
                  <MetricBlock label="Completion Date" value={getSafeText(capa?.completionDate,"Pending")}/>
                  <MetricBlock label="Effectiveness Result" value={formatLabel(capa?.effectivenessResult||"pending")}/>
                  <NarrativeSection title="Corrective Action" text={capa?.correctiveAction}/>
                  <NarrativeSection title="Preventive Action" text={capa?.preventiveAction}/>
                  <NarrativeSection title="Effectiveness Criteria" text={capa?.effectivenessCriteria}/>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 border border-slate-200 p-6">
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
            4. Closure Verification
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <MetricBlock label="Normalized At" value={getSafeText(closure?.normalizedAt,"Pending")}/>
            <MetricBlock label="Normalized Value" value={getSafeText(closure?.normalizedValue,"Pending")}/>
            <MetricBlock label="Investigation Completed By" value={getSafeText(closure?.investigationCompletedBy,"Pending")}/>
            <MetricBlock label="QA Approved By" value={getSafeText(closure?.qaApprovedBy,"Pending")}/>
            <MetricBlock label="Closure Category" value={getSafeText(closure?.closureCategory,"Closed")}/>
            <MetricBlock label="Final Disposition" value={getSafeText(closure?.finalDisposition,"Accepted")}/>
          </div>

          <div className="grid gap-3">
            <NarrativeSection title="Final Closure Note" text={closure?.finalClosureNote}/>
            <NarrativeSection title="Lesson Learned" text={closure?.lessonLearned}/>
            <NarrativeSection title="Closure Comment" text={closure?.closureComment}/>
          </div>
        </div>

        <div className="print-page-break space-y-4 border border-slate-200 p-6">
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
            5. Evidence Register
          </div>

          {evidenceError&&(
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {evidenceError}
            </div>
          )}

          {evidenceBusy?(
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-500">
              Loading evidence register...
            </div>
          ):evidenceFiles.length===0?(
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-500">
              No evidence uploaded for this deviation.
            </div>
          ):(
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="min-w-full text-left">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">#</th>
                    <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">File Name</th>
                    <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Category</th>
                    <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Size</th>
                  </tr>
                </thead>
                <tbody>
                  {evidenceFiles.map((file,index)=>(
                    <EvidenceRow
                      key={file.id||file.name}
                      file={file}
                      index={index}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-4 border border-slate-200 p-6">
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
            6. GMP Certification Footer
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <MetricBlock label="Prepared In" value="DigitizerX Investigation Workspace"/>
            <MetricBlock label="Report Type" value="Pharma Deviation Investigation Report"/>
            <MetricBlock label="Quality Style" value="GMP / CAPA / RCA Integrated"/>
            <MetricBlock label="Branding" value="DigitizerX Professional Report"/>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 text-slate-700">
            This report consolidates event context, containment, investigation, root cause review, CAPA planning, closure verification, analytics, evidence register, and final narrative into a single professional DigitizerX GMP-style document suitable for QA review, management visibility, archival printing, and PDF export.
          </div>

          <div className="grid gap-4 pt-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Prepared By</div>
              <div className="mt-10 border-t border-slate-300 pt-2 text-xs text-slate-500">Name / Signature / Date</div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Reviewed By</div>
              <div className="mt-10 border-t border-slate-300 pt-2 text-xs text-slate-500">QA Review / Signature / Date</div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Approved By</div>
              <div className="mt-10 border-t border-slate-300 pt-2 text-xs text-slate-500">Final Approval / Signature / Date</div>
            </div>
          </div>
        </div>

        {!summaryData?.deviationUid&&deviationUid&&(
          <div className="print-hide rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Print page opened without route state payload for deviation <span className="font-semibold">{deviationUid}</span>. Open it from the investigation workspace export button so all sections populate correctly.
          </div>
        )}
      </div>
    </div>
  )
}