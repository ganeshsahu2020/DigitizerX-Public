import React,{useEffect,useMemo,useState,useCallback}from"react"
import {useLocation,useNavigate,useParams}from"react-router-dom"
import {
  ArrowLeft,
  FileSearch,
  ShieldCheck,
  ClipboardList,
  GitBranch,
  Wrench,
  CheckCircle2,
  FileText,
  AlertTriangle,
  Activity,
  CalendarDays,
  User,
  Building2,
  Hash,
  Thermometer,
  Droplets,
  Gauge,
  Loader2,
  Save,
  RefreshCw,
  GraduationCap
}from"lucide-react"
import {supabase}from"../utils/supabaseClient"
import RootCausePanel from"../components/environmentinvestigation/RootCausePanel"
import CapaPanel from"../components/environmentinvestigation/CapaPanel"
import ClosurePanel from"../components/environmentinvestigation/ClosurePanel"
import ReportPanel from"../components/environmentinvestigation/ReportPanel"
import EnvironmentInvestigationPdfDownloadButton from"../components/environmentinvestigation/EnvironmentInvestigationPdfDownloadButton"

const GATEWAY_BASE=(import.meta.env.VITE_GATEWAY_BASE_URL||"http://localhost:5132").replace(/\/$/,"")

const STORAGE_BUCKET="deviation-evidence"

const getEvidenceFolder=(summaryLike={})=>{
  const deviationId=String(summaryLike?.deviationUid||"").trim()
  const capaRef=String(summaryLike?.capaRef||"").trim()

  if(deviationId) return `deviations/${deviationId}`
  if(capaRef) return `capa/${capaRef.replace(/\s+/g,"-")}`
  return "unlinked-capa"
}

const TABS=[
  {key:"summary",label:"Summary",icon:FileSearch},
  {key:"containment",label:"Containment",icon:ShieldCheck},
  {key:"investigation",label:"Investigation",icon:ClipboardList},
  {key:"rootCause",label:"Root Cause",icon:GitBranch},
  {key:"capa",label:"CAPA",icon:Wrench},
  {key:"closure",label:"Closure",icon:CheckCircle2},
  {key:"report",label:"Report",icon:FileText}
]

const formatDateTime=(value)=>{
  if(!value) return "—"
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString()
}

const formatDateInput=(value)=>{
  if(!value) return ""
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return ""
  return date.toISOString().slice(0,10)
}

const formatDateTimeInput=(value)=>{
  if(!value) return ""
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return ""
  const tzOffset=date.getTimezoneOffset()*60000
  return new Date(date.getTime()-tzOffset).toISOString().slice(0,16)
}

const formatLabel=(value)=>{
  if(!value) return "—"
  return String(value)
    .replace(/_/g," ")
    .replace(/\b\w/g,(char)=>char.toUpperCase())
}

const formatValueWithUnit=(value,unit)=>{
  if(value==null||value==="") return "—"
  return `${value}${unit?` ${unit}`:""}`
}

const parseJsonObject=(value)=>{
  if(!value) return {}
  if(typeof value==="object"&&!Array.isArray(value)) return value

  try{
    const parsed=JSON.parse(value)
    return parsed&&typeof parsed==="object"&&!Array.isArray(parsed) ? parsed : {}
  }catch{
    return {}
  }
}

const parseBooleanLike=(value,defaultValue=false)=>{
  if(typeof value==="boolean") return value
  if(typeof value==="string"){
    const safe=value.trim().toLowerCase()
    if(safe==="true"||safe==="yes") return true
    if(safe==="false"||safe==="no") return false
  }
  return defaultValue
}

const getSessionActorSnapshot=(session)=>{
  const user=session?.user||null
  const meta=user?.user_metadata||{}
  const appMeta=user?.app_metadata||{}

  return{
    userId:user?.id||null,
    employeeId:
      meta.employee_id||
      meta.employeeId||
      appMeta.employee_id||
      appMeta.employeeId||
      user?.email||
      null,
    name:
      meta.full_name||
      meta.name||
      user?.email||
      "Unknown User"
  }
}

const buildInitialContainment=(workspace)=>{
  const json=parseJsonObject(workspace?.containmentDataJson)

  return{
    doorClosureChecked:parseBooleanLike(
      json.doorClosureChecked,
      Boolean(workspace?.doorClosureChecked)
    ),
    ahuChecked:parseBooleanLike(
      json.ahuChecked,
      Boolean(workspace?.ahuChecked)
    ),
    pressureCascadeChecked:parseBooleanLike(
      json.pressureCascadeChecked,
      Boolean(workspace?.pressureCascadeChecked)
    ),
    roomEntryRestricted:parseBooleanLike(
      json.roomEntryRestricted,
      Boolean(workspace?.roomEntryRestricted)
    ),
    materialExposureAssessed:parseBooleanLike(
      json.materialExposureAssessed,
      Boolean(workspace?.materialExposureAssessed)
    ),
    supervisorInformed:parseBooleanLike(
      json.supervisorInformed,
      Boolean(workspace?.supervisorInformed)
    ),
    productionDisposition:
      json.productionDisposition||
      workspace?.productionDisposition||
      "hold",
    initialContainmentAction:
      json.initialContainmentAction||
      workspace?.initialContainmentAction||
      workspace?.containmentAction||
      "",
    comment:
      json.comment||
      workspace?.containmentComment||
      workspace?.comment||
      ""
  }
}

const buildInitialInvestigation=(workspace)=>{
  const json=parseJsonObject(workspace?.investigationDataJson)

  return{
    deviationNo:workspace?.deviationNo||"",
    investigationRef:workspace?.investigationRef||"",
    capaRef:workspace?.capaRef||"",
    assignedDepartment:workspace?.assignedDepartment||"",
    assignedToEmployeeId:workspace?.assignedToEmployeeId||"",
    assignedToName:workspace?.assignedToName||"",
    targetClosureDate:formatDateInput(workspace?.targetClosureDate),
    openingComment:
      json.openingComment||
      workspace?.openingComment||
      workspace?.investigationOpeningComment||
      "",
    impactAssessment:
      json.impactAssessment||
      workspace?.impactAssessment||
      "",
    problemStatement:
      json.problemStatement||
      workspace?.problemStatement||
      workspace?.investigationSummary||
      "",
    suspectedCause:
      json.suspectedCause||
      workspace?.suspectedCause||
      "",
    actualCause:
      json.actualCause||
      workspace?.actualCause||
      workspace?.rootCause||
      "",
    productImpact:
      json.productImpact||
      workspace?.productImpact||
      "",
    batchImpact:
      json.batchImpact||
      workspace?.batchImpact||
      "",
    areaImpact:
      json.areaImpact||
      workspace?.areaImpact||
      "",
    riskRating:
      json.riskRating||
      workspace?.riskRating||
      "Medium"
  }
}

const buildInitialRootCause=(workspace)=>{
  const json=parseJsonObject(workspace?.rootCauseDataJson)

  return{
    methodType:json.methodType||workspace?.methodType||"5whys",
    why1:json.why1||workspace?.why1||"",
    why2:json.why2||workspace?.why2||"",
    why3:json.why3||workspace?.why3||"",
    why4:json.why4||workspace?.why4||"",
    why5:json.why5||workspace?.why5||"",
    fishboneMan:json.fishboneMan||workspace?.fishboneMan||"",
    fishboneMachine:json.fishboneMachine||workspace?.fishboneMachine||"",
    fishboneMethod:json.fishboneMethod||workspace?.fishboneMethod||"",
    fishboneMaterial:json.fishboneMaterial||workspace?.fishboneMaterial||"",
    fishboneMeasurement:json.fishboneMeasurement||workspace?.fishboneMeasurement||"",
    fishboneEnvironment:json.fishboneEnvironment||workspace?.fishboneEnvironment||"",
    timelineNotes:json.timelineNotes||workspace?.timelineNotes||"",
    evidenceNotes:
      json.evidenceNotes||
      workspace?.evidenceNotes||
      ""
  }
}

const buildInitialCapa=(workspace)=>{
  const json=parseJsonObject(workspace?.capaDataJson)

  return{
    correctiveAction:
      json.correctiveAction||
      workspace?.correctiveAction||
      "",
    preventiveAction:
      json.preventiveAction||
      workspace?.preventiveAction||
      "",
    owner:
      json.owner||
      json.capaOwner||
      workspace?.owner||
      workspace?.capaOwner||
      "",
    dueDate:formatDateInput(json.dueDate||workspace?.dueDate),
    completionDate:formatDateInput(json.completionDate||workspace?.completionDate),
    effectivenessRequired:
      json.effectivenessRequired!=null
        ?parseBooleanLike(json.effectivenessRequired,true)
        :workspace?.effectivenessRequired!=null
          ?Boolean(workspace.effectivenessRequired)
          :true,
    effectivenessReviewDate:formatDateInput(
      json.effectivenessReviewDate||workspace?.effectivenessReviewDate
    ),
    effectivenessCriteria:
      json.effectivenessCriteria||
      workspace?.effectivenessCriteria||
      "",
    effectivenessResult:
      json.effectivenessResult||
      workspace?.effectivenessResult||
      "pending",
    manualStage:
      json.manualStage||
      workspace?.manualStage||
      "",
    roleView:
      json.roleView||
      workspace?.roleView||
      "qaManager"
  }
}

const buildInitialClosure=(workspace)=>{
  const json=parseJsonObject(workspace?.closureDataJson)

  return{
    normalizedAt:formatDateTimeInput(json.normalizedAt||workspace?.normalizedAt),
    normalizedValue:
      json.normalizedValue||
      workspace?.normalizedValue||
      "",
    investigationCompletedBy:
      json.investigationCompletedBy||
      workspace?.investigationCompletedBy||
      "",
    qaApprovedBy:
      json.qaApprovedBy||
      workspace?.qaApprovedBy||
      "",
    closureCategory:
      json.closureCategory||
      workspace?.closureCategory||
      "Closed",
    finalDisposition:
      json.finalDisposition||
      workspace?.finalDisposition||
      "Accepted",
    lessonLearned:
      json.lessonLearned||
      workspace?.lessonLearned||
      "",
    finalClosureNote:
      json.finalClosureNote||
      workspace?.finalClosureNote||
      "",
    closureComment:
      json.closureComment||
      workspace?.closureComment||
      ""
  }
}

const buildInitialReport=(workspace)=>{
  const json=parseJsonObject(workspace?.reportDataJson)

  return{
    executiveSummary:json.executiveSummary||"",
    chronology:json.chronology||"",
    impactConclusion:json.impactConclusion||"",
    rootCauseConclusion:json.rootCauseConclusion||"",
    capaSummary:json.capaSummary||"",
    closureSummary:json.closureSummary||""
  }
}

const InfoCard=({icon:Icon,label,value,accent="text-slate-600"})=>(
  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex items-start gap-3">
      <div className={`mt-0.5 rounded-xl bg-slate-100 p-2 ${accent}`}>
        <Icon className="h-4 w-4"/>
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
        <div className="mt-1 break-words text-sm font-semibold text-slate-900">{value||"—"}</div>
      </div>
    </div>
  </div>
)

const Field=({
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

export default function EnvironmentInvestigation(){
  const navigate=useNavigate()
  const location=useLocation()
  const{deviationUid}=useParams()

  const routeState=location.state||{}
  const[activeTab,setActiveTab]=useState("summary")
  const[workspace,setWorkspace]=useState(null)
  const[loading,setLoading]=useState(true)
  const[refreshing,setRefreshing]=useState(false)
  const[pageError,setPageError]=useState("")
  const[pageInfo,setPageInfo]=useState("")
  const[saveBusy,setSaveBusy]=useState("")
  const[aiBusy,setAiBusy]=useState("")
  const[aiInfo,setAiInfo]=useState("")
  const[aiGeneratedStages,setAiGeneratedStages]=useState({})
  const[currentActor,setCurrentActor]=useState(null)
  const[aiTeachingMode,setAiTeachingMode]=useState(true)
  const[evidenceCount,setEvidenceCount]=useState(0)

  const[containment,setContainment]=useState(()=>buildInitialContainment(null))
  const[investigation,setInvestigation]=useState(()=>buildInitialInvestigation(null))
  const[rootCause,setRootCause]=useState(()=>buildInitialRootCause(null))
  const[capa,setCapa]=useState(()=>buildInitialCapa(null))
  const[closure,setClosure]=useState(()=>buildInitialClosure(null))
  const[reportData,setReportData]=useState(()=>buildInitialReport(null))

  const loadActor=useCallback(async()=>{
    const{
      data:{session}
    }=await supabase.auth.getSession()

    const actor=getSessionActorSnapshot(session)
    setCurrentActor(actor)
    return actor
  },[])

  const applyWorkspaceToForms=useCallback((item)=>{
    setWorkspace(item)
    setContainment(buildInitialContainment(item))
    setInvestigation(buildInitialInvestigation(item))
    setRootCause(buildInitialRootCause(item))
    setCapa(buildInitialCapa(item))
    setClosure(buildInitialClosure(item))
    setReportData(buildInitialReport(item))
    setAiGeneratedStages({})
    setAiInfo("")
  },[])

  const fetchWorkspace=useCallback(async(showRefreshState=false)=>{
    if(!deviationUid){
      setPageError("Deviation UID not found in route.")
      setLoading(false)
      return
    }

    try{
      if(showRefreshState){
        setRefreshing(true)
      }else{
        setLoading(true)
      }

      setPageError("")
      setPageInfo("")

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/deviations/${deviationUid}`,
        {
          method:"GET",
          headers:{
            accept:"application/json"
          }
        }
      )

      const result=await response.json().catch(()=>null)

      if(!response.ok){
        throw new Error(result?.error||result?.message||"Failed to load deviation workspace.")
      }

      const item=result?.item||null

      if(!item){
        throw new Error("Deviation workspace payload not found.")
      }

      applyWorkspaceToForms(item)
    }catch(err){
      setPageError(err?.message||"Failed to load deviation workspace.")
    }finally{
      setLoading(false)
      setRefreshing(false)
    }
  },[deviationUid,applyWorkspaceToForms])

  const loadEvidenceCount=useCallback(async()=>{
    try{
      const folder=getEvidenceFolder({
        deviationUid,
        capaRef:workspace?.capaRef||routeState?.capaRef||""
      })

      const{data,error}=await supabase.storage
        .from(STORAGE_BUCKET)
        .list(folder,{
          limit:100,
          sortBy:{column:"name",order:"asc"}
        })

      if(error) throw error

      const files=(data||[]).filter((item)=>item.name&&item.name!==".emptyFolderPlaceholder")
      setEvidenceCount(files.length)
    }catch{
      setEvidenceCount(0)
    }
  },[deviationUid,workspace?.capaRef,routeState?.capaRef])

  useEffect(()=>{
    loadActor().catch(()=>{})
    fetchWorkspace(false)
  },[loadActor,fetchWorkspace])

  useEffect(()=>{
    if(!deviationUid&&!workspace?.capaRef&&!routeState?.capaRef) return
    loadEvidenceCount()
  },[deviationUid,workspace?.capaRef,routeState?.capaRef,loadEvidenceCount])

  const summaryData=useMemo(()=>{
    const item=workspace||{}
    return{
      deviationUid:deviationUid||routeState?.deviationUid||"—",
      deviationNo:item?.deviationNo||routeState?.deviationNo||"Pending generation",
      investigationRef:item?.investigationRef||routeState?.investigationRef||"Pending generation",
      capaRef:item?.capaRef||routeState?.capaRef||"Pending generation",
      evidenceCount:evidenceCount,
      roomId:item?.roomId||routeState?.roomId||"—",
      roomName:item?.roomName||"—",
      sensorId:item?.sensorId||routeState?.sensorId||"—",
      sensorName:item?.sensorName||"—",
      eventUid:item?.eventUid||routeState?.eventUid||"—",
      alertType:item?.alertType||routeState?.alertType||"—",
      alertSeverity:item?.alertSeverity||routeState?.alertSeverity||item?.severity||"—",
      eventStatus:item?.eventStatus||item?.currentStatus||routeState?.eventStatus||"Under Investigation",
      source:item?.source||routeState?.source||"Factory3D",
      openedAt:item?.openedAt||routeState?.openedAt||null,
      acknowledgedAt:item?.acknowledgedAt||null,
      acknowledgedByEmployeeId:item?.acknowledgedByEmployeeId||null,
      actualValue:item?.actualValue,
      actualUnit:item?.actualUnit,
      limitValue:item?.limitValue,
      limitUnit:item?.limitUnit,
      deviationPercent:item?.deviationPercent,
      eventMessage:item?.eventMessage||null,
      eventTemperature:item?.eventTemperature,
      eventHumidity:item?.eventHumidity,
      eventDifferentialPressure:item?.eventDifferentialPressure,
      assignedDepartment:item?.assignedDepartment||"",
      assignedToName:item?.assignedToName||"",
      assignedToEmployeeId:item?.assignedToEmployeeId||"",
      targetClosureDate:item?.targetClosureDate||null
    }
  },[workspace,deviationUid,routeState,evidenceCount])

  const buildAiDraftPayload=useCallback((stage)=>({
    stage,
    eventUid:summaryData.eventUid||null,
    deviationUid:deviationUid||null,
    roomId:summaryData.roomId||"",
    roomName:summaryData.roomName||"",
    roomCategory:workspace?.roomCategory||"",
    sensorId:summaryData.sensorId||"",
    eventType:workspace?.eventType||"",
    eventStatus:workspace?.currentStatus||summaryData.eventStatus||"",
    alertType:summaryData.alertType||"",
    alertSeverity:summaryData.alertSeverity||"",
    parameterType:
      String(summaryData.alertType||"").toLowerCase().includes("temperature")
        ?"temperature"
        :String(summaryData.alertType||"").toLowerCase().includes("humidity")
          ?"humidity"
          :"dp",
    actualValue:summaryData.actualValue!=null?Number(summaryData.actualValue):null,
    actualUnit:summaryData.actualUnit||null,
    limitValue:summaryData.limitValue!=null?Number(summaryData.limitValue):null,
    limitUnit:summaryData.limitUnit||null,
    eventStartedAt:summaryData.openedAt||null,
    eventEndedAt:workspace?.normalizedAt||null,
    eventDurationMinutes:workspace?.eventDurationMinutes||null,
    acknowledged:Boolean(summaryData.acknowledgedAt),
    acknowledgedByEmployeeId:summaryData.acknowledgedByEmployeeId||null,
    source:"EnvironmentInvestigation",
    assignedDepartment:investigation.assignedDepartment||null,
    assignedToEmployeeId:investigation.assignedToEmployeeId||null,
    assignedToName:investigation.assignedToName||null,
    targetClosureDate:investigation.targetClosureDate||null,
    investigationSummary:investigation.problemStatement||investigation.openingComment||null,
    rootCause:investigation.actualCause||null,
    correctiveAction:capa.correctiveAction||null,
    preventiveAction:capa.preventiveAction||null,
    impactAssessment:investigation.impactAssessment||null,
    productImpact:investigation.productImpact||null,
    batchImpact:investigation.batchImpact||null,
    riskRating:investigation.riskRating||null,
    finalClosureNote:closure.finalClosureNote||null,
    closureComment:closure.closureComment||null,
    additionalContext:`AI draft requested for ${stage} stage in deviation workspace ${deviationUid||""}.`
  }),[
    summaryData,
    deviationUid,
    workspace,
    investigation,
    capa,
    closure
  ])

  const saveSection=useCallback(async(sectionKey,payload,successMessage)=>{
    if(!deviationUid){
      setPageError("Deviation UID not found in route.")
      return
    }

    try{
      setSaveBusy(sectionKey)
      setPageError("")
      setPageInfo("")

      const actor=currentActor||await loadActor()

      const requestPayload={
        ...payload,
        performedBy:actor?.userId||null,
        performedByEmployeeId:actor?.employeeId||null,
        performedByName:actor?.name||null,
        sourceModule:"EnvironmentInvestigation",
        sourceScreen:"Environment Investigation Workspace",
        sourceSystem:"DigitizerX UI"
      }

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/deviations/${deviationUid}/${sectionKey}`,
        {
          method:"PUT",
          headers:{
            "Content-Type":"application/json",
            accept:"application/json"
          },
          body:JSON.stringify(requestPayload)
        }
      )

      const result=await response.json().catch(()=>null)

      if(!response.ok){
        throw new Error(result?.error||result?.message||`Failed to save ${sectionKey}.`)
      }

      setPageInfo(successMessage)
      await fetchWorkspace(true)
    }catch(err){
      setPageError(err?.message||`Failed to save ${sectionKey}.`)
    }finally{
      setSaveBusy("")
    }
  },[deviationUid,currentActor,loadActor,fetchWorkspace])

  const applyContainmentAiDraft=useCallback((draft)=>{
    if(!draft) return

    setContainment((prev)=>({
      ...prev,
      productionDisposition:draft.productionDisposition??prev.productionDisposition??"hold",
      initialContainmentAction:draft.initialContainmentAction??prev.initialContainmentAction??"",
      comment:draft.containmentComment??prev.comment??""
    }))
  },[])

  const applyInvestigationAiDraft=useCallback((draft)=>{
    if(!draft) return

    setInvestigation((prev)=>({
      ...prev,
      openingComment:draft.openingComment??prev.openingComment??"",
      impactAssessment:draft.impactAssessment??prev.impactAssessment??"",
      problemStatement:draft.problemStatement??prev.problemStatement??"",
      suspectedCause:draft.suspectedCause??prev.suspectedCause??"",
      actualCause:draft.actualCause??prev.actualCause??"",
      productImpact:draft.productImpact??prev.productImpact??"",
      batchImpact:draft.batchImpact??prev.batchImpact??"",
      areaImpact:draft.areaImpact??prev.areaImpact??"",
      riskRating:draft.riskRating??prev.riskRating??"Medium"
    }))
  },[])

  const applyRootCauseAiDraft=useCallback((draft)=>{
    if(!draft) return

    setRootCause((prev)=>({
      ...prev,
      methodType:draft.methodType??prev.methodType??"5whys",
      why1:draft.why1??prev.why1??"",
      why2:draft.why2??prev.why2??"",
      why3:draft.why3??prev.why3??"",
      why4:draft.why4??prev.why4??"",
      why5:draft.why5??prev.why5??"",
      fishboneMan:draft.fishboneMan??prev.fishboneMan??"",
      fishboneMachine:draft.fishboneMachine??prev.fishboneMachine??"",
      fishboneMethod:draft.fishboneMethod??prev.fishboneMethod??"",
      fishboneMaterial:draft.fishboneMaterial??prev.fishboneMaterial??"",
      fishboneMeasurement:draft.fishboneMeasurement??prev.fishboneMeasurement??"",
      fishboneEnvironment:draft.fishboneEnvironment??prev.fishboneEnvironment??"",
      timelineNotes:draft.timelineNotes??prev.timelineNotes??"",
      evidenceNotes:draft.evidenceNotes??prev.evidenceNotes??""
    }))

    setInvestigation((prev)=>({
      ...prev,
      suspectedCause:draft.suspectedCause??prev.suspectedCause??"",
      actualCause:draft.actualCause??prev.actualCause??""
    }))
  },[])

  const applyCapaAiDraft=useCallback((draft)=>{
    if(!draft) return

    setCapa((prev)=>({
      ...prev,
      correctiveAction:draft.correctiveAction??prev.correctiveAction??"",
      preventiveAction:draft.preventiveAction??prev.preventiveAction??"",
      owner:draft.owner??draft.capaOwner??prev.owner??"",
      dueDate:draft.dueDate??prev.dueDate??"",
      completionDate:draft.completionDate??prev.completionDate??"",
      effectivenessRequired:
        draft.effectivenessRequired!=null
          ?parseBooleanLike(draft.effectivenessRequired,true)
          :prev.effectivenessRequired??true,
      effectivenessReviewDate:draft.effectivenessReviewDate??prev.effectivenessReviewDate??"",
      effectivenessCriteria:draft.effectivenessCriteria??prev.effectivenessCriteria??"",
      effectivenessResult:draft.effectivenessResult??prev.effectivenessResult??"pending",
      manualStage:draft.manualStage??prev.manualStage??"",
      roleView:draft.roleView??prev.roleView??"qaManager"
    }))
  },[])

  const applyClosureAiDraft=useCallback((draft)=>{
    if(!draft) return

    setClosure((prev)=>({
      ...prev,
      normalizedValue:draft.normalizedValue??prev.normalizedValue??"",
      investigationCompletedBy:draft.investigationCompletedBy??prev.investigationCompletedBy??"",
      qaApprovedBy:draft.qaApprovedBy??prev.qaApprovedBy??"",
      closureCategory:draft.closureCategory??prev.closureCategory??"Closed",
      finalDisposition:draft.finalDisposition??prev.finalDisposition??"Accepted",
      lessonLearned:draft.lessonLearned??prev.lessonLearned??"",
      finalClosureNote:draft.finalClosureNote??prev.finalClosureNote??"",
      closureComment:draft.closureComment??prev.closureComment??""
    }))
  },[])

  const applyReportAiDraft=useCallback((draft)=>{
    if(!draft) return

    setReportData((prev)=>({
      ...prev,
      executiveSummary:draft.executiveSummary??prev.executiveSummary??"",
      chronology:draft.chronology??prev.chronology??"",
      impactConclusion:draft.impactConclusion??prev.impactConclusion??"",
      rootCauseConclusion:draft.rootCauseConclusion??prev.rootCauseConclusion??"",
      capaSummary:draft.capaSummary??prev.capaSummary??"",
      closureSummary:draft.closureSummary??prev.closureSummary??""
    }))

    setAiInfo(draft.aiSummary||"AI summary generated.")
  },[])

  const handleGenerateAiDraft=useCallback(async(stage)=>{
    try{
      setAiBusy(stage)
      setPageError("")
      setPageInfo("")

      if(stage!=="report-summary"){
        setAiInfo("")
      }

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/deviation-ai-draft/generate`,
        {
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            accept:"application/json"
          },
          body:JSON.stringify(buildAiDraftPayload(stage))
        }
      )

      const result=await response.json().catch(()=>null)

      if(!response.ok){
        throw new Error(result?.error||result?.message||"Failed to generate AI draft.")
      }

      const draft=result?.draft||{}

      if(stage==="containment") applyContainmentAiDraft(draft)
      if(stage==="investigation") applyInvestigationAiDraft(draft)
      if(stage==="root-cause") applyRootCauseAiDraft(draft)
      if(stage==="capa") applyCapaAiDraft(draft)
      if(stage==="closure") applyClosureAiDraft(draft)
      if(stage==="report-summary") applyReportAiDraft(draft)

      setAiGeneratedStages((prev)=>({
        ...prev,
        [stage]:true
      }))

      setPageInfo("AI draft generated. Please review and edit before saving.")
    }catch(err){
      setPageError(err?.message||"Failed to generate AI draft.")
    }finally{
      setAiBusy("")
    }
  },[
    buildAiDraftPayload,
    applyContainmentAiDraft,
    applyInvestigationAiDraft,
    applyRootCauseAiDraft,
    applyCapaAiDraft,
    applyClosureAiDraft,
    applyReportAiDraft
  ])

  const handleClearAiDraft=useCallback((stage)=>{
    if(stage==="containment"){
      setContainment((prev)=>({
        ...prev,
        productionDisposition:"hold",
        initialContainmentAction:"",
        comment:""
      }))
    }

    if(stage==="investigation"){
      setInvestigation((prev)=>({
        ...prev,
        openingComment:"",
        impactAssessment:"",
        problemStatement:"",
        suspectedCause:"",
        actualCause:"",
        productImpact:"",
        batchImpact:"",
        areaImpact:"",
        riskRating:"Medium"
      }))
    }

    if(stage==="root-cause"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"5whys",
        why1:"",
        why2:"",
        why3:"",
        why4:"",
        why5:"",
        fishboneMan:"",
        fishboneMachine:"",
        fishboneMethod:"",
        fishboneMaterial:"",
        fishboneMeasurement:"",
        fishboneEnvironment:"",
        timelineNotes:"",
        evidenceNotes:""
      }))
    }

    if(stage==="capa"){
      setCapa((prev)=>({
        ...prev,
        correctiveAction:"",
        preventiveAction:"",
        owner:"",
        dueDate:"",
        completionDate:"",
        effectivenessRequired:true,
        effectivenessReviewDate:"",
        effectivenessCriteria:"",
        effectivenessResult:"pending",
        manualStage:"",
        roleView:"qaManager"
      }))
    }

    if(stage==="closure"){
      setClosure((prev)=>({
        ...prev,
        normalizedValue:"",
        investigationCompletedBy:"",
        qaApprovedBy:"",
        closureCategory:"Closed",
        finalDisposition:"Accepted",
        lessonLearned:"",
        finalClosureNote:"",
        closureComment:""
      }))
    }

    if(stage==="report-summary"){
      setReportData({
        executiveSummary:"",
        chronology:"",
        impactConclusion:"",
        rootCauseConclusion:"",
        capaSummary:"",
        closureSummary:""
      })
      setAiInfo("")
    }

    setAiGeneratedStages((prev)=>({
      ...prev,
      [stage]:false
    }))

    setPageInfo("AI draft cleared for this section.")
  },[])

  const handleSaveContainment=useCallback(async()=>{
    await saveSection(
      "containment",
      {
        doorClosureChecked:Boolean(containment.doorClosureChecked),
        ahuChecked:Boolean(containment.ahuChecked),
        pressureCascadeChecked:Boolean(containment.pressureCascadeChecked),
        roomEntryRestricted:Boolean(containment.roomEntryRestricted),
        materialExposureAssessed:Boolean(containment.materialExposureAssessed),
        supervisorInformed:Boolean(containment.supervisorInformed),
        productionDisposition:containment.productionDisposition||null,
        initialContainmentAction:containment.initialContainmentAction.trim()||null,
        comment:containment.comment.trim()||null,
        aiAssisted:Boolean(aiGeneratedStages["containment"]),
        aiStageUsed:aiGeneratedStages["containment"]?"containment":null
      },
      "Containment section saved successfully."
    )
  },[containment,saveSection,aiGeneratedStages])

  const handleSaveInvestigation=useCallback(async()=>{
    await saveSection(
      "investigation",
      {
        assignedTo:null,
        assignedToEmployeeId:investigation.assignedToEmployeeId.trim()||null,
        assignedToName:investigation.assignedToName.trim()||null,
        assignedDepartment:investigation.assignedDepartment.trim()||null,
        targetClosureDate:investigation.targetClosureDate||null,
        openingComment:investigation.openingComment.trim()||null,
        impactAssessment:investigation.impactAssessment.trim()||null,
        problemStatement:investigation.problemStatement.trim()||null,
        suspectedCause:investigation.suspectedCause.trim()||null,
        actualCause:investigation.actualCause.trim()||null,
        productImpact:investigation.productImpact.trim()||null,
        batchImpact:investigation.batchImpact.trim()||null,
        areaImpact:investigation.areaImpact.trim()||null,
        riskRating:investigation.riskRating.trim()||null,
        aiAssisted:Boolean(aiGeneratedStages["investigation"]),
        aiStageUsed:aiGeneratedStages["investigation"]?"investigation":null
      },
      "Investigation section saved successfully."
    )
  },[investigation,saveSection,aiGeneratedStages])

  const handleSaveRootCause=useCallback(async()=>{
    await saveSection(
      "root-cause",
      {
        methodType:rootCause.methodType||null,
        why1:rootCause.why1.trim()||null,
        why2:rootCause.why2.trim()||null,
        why3:rootCause.why3.trim()||null,
        why4:rootCause.why4.trim()||null,
        why5:rootCause.why5.trim()||null,
        fishboneMan:rootCause.fishboneMan.trim()||null,
        fishboneMachine:rootCause.fishboneMachine.trim()||null,
        fishboneMethod:rootCause.fishboneMethod.trim()||null,
        fishboneMaterial:rootCause.fishboneMaterial.trim()||null,
        fishboneMeasurement:rootCause.fishboneMeasurement.trim()||null,
        fishboneEnvironment:rootCause.fishboneEnvironment.trim()||null,
        timelineNotes:rootCause.timelineNotes.trim()||null,
        evidenceNotes:rootCause.evidenceNotes.trim()||null,
        aiAssisted:Boolean(aiGeneratedStages["root-cause"]),
        aiStageUsed:aiGeneratedStages["root-cause"]?"root-cause":null
      },
      "Root cause section saved successfully."
    )
  },[rootCause,saveSection,aiGeneratedStages])

  const handleSaveCapa=useCallback(async()=>{
    await saveSection(
      "capa",
      {
        correctiveAction:capa.correctiveAction.trim()||null,
        preventiveAction:capa.preventiveAction.trim()||null,
        owner:capa.owner.trim()||null,
        dueDate:capa.dueDate||null,
        completionDate:capa.completionDate||null,
        effectivenessRequired:Boolean(capa.effectivenessRequired),
        effectivenessReviewDate:capa.effectivenessReviewDate||null,
        effectivenessCriteria:capa.effectivenessCriteria.trim()||null,
        effectivenessResult:(capa.effectivenessResult||"pending").trim()||"pending",
        manualStage:capa.manualStage.trim()||null,
        roleView:(capa.roleView||"qaManager").trim()||"qaManager",
        aiAssisted:Boolean(aiGeneratedStages["capa"]),
        aiStageUsed:aiGeneratedStages["capa"]?"capa":null
      },
      "CAPA section saved successfully."
    )
  },[capa,saveSection,aiGeneratedStages])

  const handleSaveClosure=useCallback(async()=>{
    await saveSection(
      "closure",
      {
        normalizedAt:closure.normalizedAt?new Date(closure.normalizedAt).toISOString():null,
        normalizedValue:closure.normalizedValue.trim()||null,
        investigationCompletedBy:closure.investigationCompletedBy.trim()||null,
        qaApprovedBy:closure.qaApprovedBy.trim()||null,
        closureCategory:closure.closureCategory.trim()||null,
        finalDisposition:closure.finalDisposition.trim()||null,
        lessonLearned:closure.lessonLearned.trim()||null,
        finalClosureNote:closure.finalClosureNote.trim()||null,
        closureComment:closure.closureComment.trim()||null,
        aiAssisted:Boolean(aiGeneratedStages["closure"]),
        aiStageUsed:aiGeneratedStages["closure"]?"closure":null
      },
      "Closure section saved successfully."
    )
  },[closure,saveSection,aiGeneratedStages])

  const handleOpenEventLogbook=useCallback(()=>{
    navigate("/dashboard/environment-event-logbook",{
      state:{
        source:"EnvironmentInvestigation",
        roomContext:{
          roomId:summaryData.roomId||"",
          roomName:summaryData.roomName||"",
          sensorId:summaryData.sensorId||"",
          eventUid:summaryData.eventUid||"",
          eventStatus:summaryData.eventStatus||"",
          alertType:summaryData.alertType||"",
          alertSeverity:summaryData.alertSeverity||"",
          deviationNo:summaryData.deviationNo||"",
          investigationRef:summaryData.investigationRef||"",
          capaRef:summaryData.capaRef||"",
          acknowledged:Boolean(summaryData.acknowledgedAt),
          source:summaryData.source||"gateway"
        }
      }
    })
  },[navigate,summaryData])

  const renderSummaryTab=()=>(
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <InfoCard icon={Hash} label="Deviation No" value={summaryData.deviationNo} accent="text-red-600"/>
        <InfoCard icon={ClipboardList} label="Investigation Ref" value={summaryData.investigationRef} accent="text-sky-600"/>
        <InfoCard icon={Wrench} label="CAPA Ref" value={summaryData.capaRef} accent="text-amber-600"/>
        <InfoCard icon={FileText} label="Evidence Files" value={String(summaryData.evidenceCount||0)} accent="text-teal-600"/>
        <InfoCard icon={AlertTriangle} label="Status" value={workspace?.currentStatus||summaryData.eventStatus} accent="text-violet-600"/>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Event Context</h3>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <InfoCard icon={Building2} label="Room ID" value={summaryData.roomId}/>
            <InfoCard icon={Activity} label="Sensor ID" value={summaryData.sensorId}/>
            <InfoCard icon={Hash} label="Event UID" value={summaryData.eventUid}/>
            <InfoCard icon={CalendarDays} label="Opened At" value={formatDateTime(summaryData.openedAt)}/>
            <InfoCard icon={ShieldCheck} label="Alert Type" value={formatLabel(summaryData.alertType)}/>
            <InfoCard icon={AlertTriangle} label="Alert Severity" value={formatLabel(summaryData.alertSeverity)}/>
            <InfoCard icon={Gauge} label="Actual Value" value={formatValueWithUnit(summaryData.actualValue,summaryData.actualUnit)}/>
            <InfoCard icon={Gauge} label="Limit Value" value={formatValueWithUnit(summaryData.limitValue,summaryData.limitUnit)}/>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Investigation Assignment</h3>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <InfoCard icon={Building2} label="Assigned Department" value={investigation.assignedDepartment||summaryData.assignedDepartment||"—"}/>
            <InfoCard icon={User} label="Assigned To" value={investigation.assignedToName||summaryData.assignedToName||"—"}/>
            <InfoCard icon={Hash} label="Employee ID" value={investigation.assignedToEmployeeId||summaryData.assignedToEmployeeId||"—"}/>
            <InfoCard icon={CalendarDays} label="Target Closure Date" value={investigation.targetClosureDate||formatDateInput(summaryData.targetClosureDate)||"—"}/>
            <InfoCard icon={User} label="Acknowledged By" value={summaryData.acknowledgedByEmployeeId||"—"}/>
            <InfoCard icon={CalendarDays} label="Acknowledged At" value={formatDateTime(summaryData.acknowledgedAt)}/>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <InfoCard icon={Thermometer} label="Temperature" value={summaryData.eventTemperature!=null?`${summaryData.eventTemperature} °C`:"—"}/>
        <InfoCard icon={Droplets} label="Humidity" value={summaryData.eventHumidity!=null?`${summaryData.eventHumidity} %`:"—"}/>
        <InfoCard icon={Gauge} label="Differential Pressure" value={summaryData.eventDifferentialPressure!=null?`${summaryData.eventDifferentialPressure} Pa`:"—"}/>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900">Event Message</h3>
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
          {summaryData.eventMessage||"No event message available."}
        </div>
      </div>
    </div>
  )

  const renderContainmentTab=()=>(
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold text-slate-900">Immediate Containment Checklist</h3>
            {aiGeneratedStages["containment"]&&<AiDraftBadge/>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {aiGeneratedStages["containment"]&&(
              <button
                type="button"
                onClick={()=>handleClearAiDraft("containment")}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear AI Draft
              </button>
            )}

            <button
              type="button"
              onClick={()=>handleGenerateAiDraft("containment")}
              disabled={aiBusy==="containment"}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                aiBusy==="containment"
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                  :"border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
              }`}
            >
              {aiBusy==="containment"?<Loader2 className="h-4 w-4 animate-spin"/>:<RefreshCw className="h-4 w-4"/>}
              AI Draft
            </button>

            <button
              type="button"
              onClick={handleSaveContainment}
              disabled={saveBusy==="containment"}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                saveBusy==="containment"
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                  :"bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {saveBusy==="containment"?<Loader2 className="h-4 w-4 animate-spin"/>:<Save className="h-4 w-4"/>}
              Save Containment
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {[
            ["doorClosureChecked","Door Closure Checked"],
            ["ahuChecked","AHU Checked"],
            ["pressureCascadeChecked","Pressure Cascade Checked"],
            ["roomEntryRestricted","Room Entry Restricted"],
            ["materialExposureAssessed","Material Exposure Assessed"],
            ["supervisorInformed","Supervisor Informed"]
          ].map(([key,label])=>(
            <label
              key={key}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
            >
              <input
                type="checkbox"
                checked={Boolean(containment[key])}
                onChange={(e)=>setContainment((prev)=>({...prev,[key]:e.target.checked}))}
              />
              <span className="text-sm text-slate-800">{label}</span>
            </label>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-600">Production Disposition</span>
            <select
              value={containment.productionDisposition}
              onChange={(e)=>setContainment((prev)=>({...prev,productionDisposition:e.target.value}))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
            >
              <option value="hold">Hold</option>
              <option value="continue">Continue With Caution</option>
              <option value="stopped">Stopped</option>
            </select>
          </label>

          <Field
            label="Initial Containment Action"
            value={containment.initialContainmentAction}
            onChange={(value)=>setContainment((prev)=>({...prev,initialContainmentAction:value}))}
            textarea
            rows={4}
            placeholder="Door closure checked, AHU reviewed, room isolated, supervisor informed..."
          />

          <div className="md:col-span-2">
            <Field
              label="Containment Comment"
              value={containment.comment}
              onChange={(value)=>setContainment((prev)=>({...prev,comment:value}))}
              textarea
              rows={4}
              placeholder="Document immediate actions taken by operator/supervisor"
            />
          </div>
        </div>
      </div>
    </div>
  )

  const renderInvestigationTab=()=>(
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold text-slate-900">Investigation Details</h3>
            {aiGeneratedStages["investigation"]&&<AiDraftBadge/>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {aiGeneratedStages["investigation"]&&(
              <button
                type="button"
                onClick={()=>handleClearAiDraft("investigation")}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear AI Draft
              </button>
            )}

            <button
              type="button"
              onClick={()=>handleGenerateAiDraft("investigation")}
              disabled={aiBusy==="investigation"}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                aiBusy==="investigation"
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                  :"border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
              }`}
            >
              {aiBusy==="investigation"?<Loader2 className="h-4 w-4 animate-spin"/>:<RefreshCw className="h-4 w-4"/>}
              AI Draft
            </button>

            <button
              type="button"
              onClick={handleSaveInvestigation}
              disabled={saveBusy==="investigation"}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                saveBusy==="investigation"
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                  :"bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {saveBusy==="investigation"?<Loader2 className="h-4 w-4 animate-spin"/>:<Save className="h-4 w-4"/>}
              Save Investigation
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Deviation No" value={investigation.deviationNo} onChange={()=>{}} disabled/>
          <Field label="Investigation Ref" value={investigation.investigationRef} onChange={()=>{}} disabled/>
          <Field label="CAPA Ref" value={investigation.capaRef} onChange={()=>{}} disabled/>
          <Field
            label="Risk Rating"
            value={investigation.riskRating}
            onChange={(value)=>setInvestigation((prev)=>({...prev,riskRating:value}))}
            placeholder="Low / Medium / High / Critical"
          />
          <Field
            label="Assigned Department"
            value={investigation.assignedDepartment}
            onChange={(value)=>setInvestigation((prev)=>({...prev,assignedDepartment:value}))}
            placeholder="QA / Engineering / Production"
          />
          <Field
            label="Target Closure Date"
            value={investigation.targetClosureDate}
            onChange={(value)=>setInvestigation((prev)=>({...prev,targetClosureDate:value}))}
            type="date"
          />
          <Field
            label="Assigned To Employee ID"
            value={investigation.assignedToEmployeeId}
            onChange={(value)=>setInvestigation((prev)=>({...prev,assignedToEmployeeId:value}))}
            placeholder="EMP-QA-001"
          />
          <Field
            label="Assigned To Name"
            value={investigation.assignedToName}
            onChange={(value)=>setInvestigation((prev)=>({...prev,assignedToName:value}))}
            placeholder="QA Reviewer Name"
          />
          <Field
            label="Opening Comment"
            value={investigation.openingComment}
            onChange={(value)=>setInvestigation((prev)=>({...prev,openingComment:value}))}
            textarea
            rows={4}
            placeholder="Reason for opening the investigation"
          />
          <Field
            label="Impact Assessment"
            value={investigation.impactAssessment}
            onChange={(value)=>setInvestigation((prev)=>({...prev,impactAssessment:value}))}
            textarea
            rows={4}
            placeholder="Initial impact on room, materials, batch, and operations"
          />
          <Field
            label="Problem Statement"
            value={investigation.problemStatement}
            onChange={(value)=>setInvestigation((prev)=>({...prev,problemStatement:value}))}
            textarea
            rows={4}
            placeholder="State the deviation/problem clearly"
          />
          <Field
            label="Suspected Cause"
            value={investigation.suspectedCause}
            onChange={(value)=>setInvestigation((prev)=>({...prev,suspectedCause:value}))}
            textarea
            rows={4}
            placeholder="Initial suspected cause"
          />
          <Field
            label="Actual Cause"
            value={investigation.actualCause}
            onChange={(value)=>setInvestigation((prev)=>({...prev,actualCause:value}))}
            textarea
            rows={4}
            placeholder="Confirmed actual cause after investigation"
          />
          <Field
            label="Area Impact"
            value={investigation.areaImpact}
            onChange={(value)=>setInvestigation((prev)=>({...prev,areaImpact:value}))}
            textarea
            rows={4}
            placeholder="Impact on area/room operations"
          />
          <Field
            label="Product Impact"
            value={investigation.productImpact}
            onChange={(value)=>setInvestigation((prev)=>({...prev,productImpact:value}))}
            textarea
            rows={4}
            placeholder="Impact on product/material"
          />
          <Field
            label="Batch Impact"
            value={investigation.batchImpact}
            onChange={(value)=>setInvestigation((prev)=>({...prev,batchImpact:value}))}
            textarea
            rows={4}
            placeholder="Impact on batch/disposition"
          />
        </div>
      </div>
    </div>
  )

  const renderRootCauseTab=()=>(
    <RootCausePanel
      rootCause={rootCause}
      setRootCause={setRootCause}
      aiTeachingMode={aiTeachingMode}
      aiGenerated={Boolean(aiGeneratedStages["root-cause"])}
      aiBusy={aiBusy==="root-cause"}
      saveBusy={saveBusy==="root-cause"}
      onGenerateAiDraft={()=>handleGenerateAiDraft("root-cause")}
      onClearAiDraft={()=>handleClearAiDraft("root-cause")}
      onSave={handleSaveRootCause}
    />
  )

  const renderCapaTab=()=>(
    <CapaPanel
      capa={capa}
      setCapa={setCapa}
      rootCause={rootCause}
      summaryData={summaryData}
      investigation={investigation}
      aiTeachingMode={aiTeachingMode}
      aiGenerated={Boolean(aiGeneratedStages["capa"])}
      aiBusy={aiBusy==="capa"}
      saveBusy={saveBusy==="capa"}
      onGenerateAiDraft={()=>handleGenerateAiDraft("capa")}
      onClearAiDraft={()=>handleClearAiDraft("capa")}
      onSave={handleSaveCapa}
      onOpenRca={()=>setActiveTab("rootCause")}
      onEvidenceChanged={loadEvidenceCount}
    />
  )

  const renderClosureTab=()=>(
    <ClosurePanel
      closure={closure}
      setClosure={setClosure}
      capa={capa}
      summaryData={summaryData}
      aiTeachingMode={aiTeachingMode}
      aiGenerated={Boolean(aiGeneratedStages["closure"])}
      aiBusy={aiBusy==="closure"}
      saveBusy={saveBusy==="closure"}
      onGenerateAiDraft={()=>handleGenerateAiDraft("closure")}
      onClearAiDraft={()=>handleClearAiDraft("closure")}
      onSave={handleSaveClosure}
      onOpenCapa={()=>setActiveTab("capa")}
      onOpenReport={()=>setActiveTab("report")}
    />
  )

  const renderReportTab=()=>(
  <ReportPanel
    summaryData={summaryData}
    containment={containment}
    investigation={investigation}
    rootCause={rootCause}
    capa={capa}
    closure={closure}
    reportData={reportData}
    aiTeachingMode={aiTeachingMode}
    aiGenerated={Boolean(aiGeneratedStages["report-summary"])}
    aiBusy={aiBusy==="report-summary"}
    aiInfo={aiInfo}
    onGenerateAiDraft={()=>handleGenerateAiDraft("report-summary")}
    onClearAiDraft={()=>handleClearAiDraft("report-summary")}
    onDraftClosure={()=>handleGenerateAiDraft("closure")}
    onExportPdf={()=>{}}
    exportPdfButton={
      <EnvironmentInvestigationPdfDownloadButton
        summaryData={summaryData}
        containment={containment}
        investigation={investigation}
        rootCause={rootCause}
        capa={capa}
        closure={closure}
        reportData={reportData}
      />
    }
    onOpenRootCause={()=>setActiveTab("rootCause")}
    onOpenCapa={()=>setActiveTab("capa")}
    onOpenClosure={()=>setActiveTab("closure")}
  />
)

  const renderActiveTab=()=>{
    switch(activeTab){
      case "summary":
        return renderSummaryTab()
      case "containment":
        return renderContainmentTab()
      case "investigation":
        return renderInvestigationTab()
      case "rootCause":
        return renderRootCauseTab()
      case "capa":
        return renderCapaTab()
      case "closure":
        return renderClosureTab()
      case "report":
        return renderReportTab()
      default:
        return renderSummaryTab()
    }
  }

  if(loading){
    return(
      <div className="min-h-screen bg-slate-100">
        <div className="grid min-h-screen place-items-center p-6">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-700 shadow-sm">
            <Loader2 className="h-5 w-5 animate-spin"/>
            Loading investigation workspace...
          </div>
        </div>
      </div>
    )
  }

  return(
    <div className="min-h-screen bg-slate-100">
      <div className="space-y-4 p-3 sm:p-4 xl:p-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700">
                  {workspace?.currentStatus||"Under Investigation"}
                </span>

                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                  Deviation UID: {summaryData.deviationUid}
                </span>

                <button
                  type="button"
                  onClick={()=>setAiTeachingMode((prev)=>!prev)}
                  className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                >
                  <GraduationCap className="h-3.5 w-3.5"/>
                  {aiTeachingMode?"AI Teaching Mode On":"AI Teaching Mode Off"}
                </button>
              </div>

              <h1 className="mt-3 text-2xl font-semibold text-slate-900">
                Environment Investigation Workspace
              </h1>

              <p className="mt-1 text-sm text-slate-600">
                {summaryData.roomId} • {summaryData.sensorId} • Opened {formatDateTime(summaryData.openedAt)}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={()=>navigate(-1)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4"/>
                Back
              </button>

              <button
                type="button"
                onClick={()=>fetchWorkspace(true)}
                disabled={refreshing}
                className={`inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium ${
                  refreshing
                    ?"text-slate-400 cursor-not-allowed"
                    :"text-slate-700 hover:bg-slate-50"
                }`}
              >
                {refreshing?<Loader2 className="h-4 w-4 animate-spin"/>:<RefreshCw className="h-4 w-4"/>}
                Refresh
              </button>

              <button
                type="button"
                onClick={handleOpenEventLogbook}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Open Event Logbook
              </button>
            </div>
          </div>
        </div>

        {pageError&&(
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {pageError}
          </div>
        )}

        {pageInfo&&(
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {pageInfo}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
          <InfoCard icon={Building2} label="Room" value={summaryData.roomId}/>
          <InfoCard icon={Activity} label="Sensor" value={summaryData.sensorId}/>
          <InfoCard icon={AlertTriangle} label="Alert Type" value={formatLabel(summaryData.alertType)}/>
          <InfoCard icon={ShieldCheck} label="Severity" value={formatLabel(summaryData.alertSeverity)}/>
          <InfoCard icon={Thermometer} label="Temperature" value={summaryData.eventTemperature!=null?`${summaryData.eventTemperature} °C`:"—"}/>
          <InfoCard icon={Gauge} label="Differential Pressure" value={summaryData.eventDifferentialPressure!=null?`${summaryData.eventDifferentialPressure} Pa`:"—"}/>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {TABS.map((tab)=>{
              const Icon=tab.icon
              const active=activeTab===tab.key

              return(
                <button
                  key={tab.key}
                  type="button"
                  onClick={()=>setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-medium ${
                    active
                      ?"bg-slate-900 text-white"
                      :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="h-4 w-4"/>
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        {renderActiveTab()}
      </div>
    </div>
  )
}