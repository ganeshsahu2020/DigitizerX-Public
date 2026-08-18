import React,{useCallback,useEffect,useMemo,useRef,useState}from"react"
import {
  RefreshCw,
  Loader2,
  Save,
  GraduationCap,
  Boxes,
  ClipboardList,
  PanelRightClose,
  PanelRightOpen,
  Radar,
  Map,
  Link2,
  CheckCircle2,
  ArrowRightCircle,
  ShieldAlert,
  ShieldCheck,
  CircleAlert,
  BarChart3
}from"lucide-react"
import AiGuidanceCard from"./AiGuidanceCard"
import RootCauseWorkspace3D from"./RootCauseWorkspace3D"

const ROOT_CAUSE_GUIDANCE={
  why1:"Describe the direct observed problem or immediate failure.",
  why2:"Explain why the immediate failure happened.",
  why3:"Move deeper into system, equipment, method, or response weakness.",
  why4:"Identify why the weakness was not prevented or detected earlier.",
  why5:"End at the underlying system-level cause, not just the symptom."
}

const SCORE_WEIGHTS={
  whyDepth:40,
  evidence:25,
  timeline:15,
  fishbone:20
}

const WHY_KEYS=["why1","why2","why3","why4","why5"]

const FISHBONE_KEYS=[
  "fishboneMan",
  "fishboneMachine",
  "fishboneMethod",
  "fishboneMaterial",
  "fishboneMeasurement",
  "fishboneEnvironment"
]

const formatLabel=(value)=>{
  if(!value) return "—"
  return String(value)
    .replace(/_/g," ")
    .replace(/\b\w/g,(char)=>char.toUpperCase())
}

const getSelectedNodeLabel=(nodeKey)=>{
  const map={
    why1:"Why 1",
    why2:"Why 2",
    why3:"Why 3",
    why4:"Why 4",
    why5:"Why 5",
    fishboneMan:"Man",
    fishboneMachine:"Machine",
    fishboneMethod:"Method",
    fishboneMaterial:"Material",
    fishboneMeasurement:"Measurement",
    fishboneEnvironment:"Environment",
    timelineNotes:"Timeline Notes",
    evidenceNotes:"Evidence Notes"
  }

  return map[nodeKey]||"Linked Node"
}

const getNodeGroup=(nodeKey)=>{
  if(!nodeKey) return ""
  if(nodeKey.startsWith("why")) return "5whys"
  if(nodeKey.startsWith("fishbone")) return "fishbone"
  if(nodeKey==="timelineNotes") return "timeline"
  if(nodeKey==="evidenceNotes") return "shared"
  return ""
}

const getModeLabel=(methodType)=>{
  if(methodType==="5whys") return "5 Whys"
  if(methodType==="fishbone") return "Fishbone"
  if(methodType==="timeline") return "Timeline"
  return "RCA"
}

const getFirstEmptyKey=(keys,data)=>{
  for(const key of keys){
    if(!data?.[key]||!String(data[key]).trim()){
      return key
    }
  }
  return keys[0]||null
}

const hasText=(value)=>Boolean(value&&String(value).trim())

const getFishboneFilledCount=(rootCause)=>{
  return FISHBONE_KEYS.filter((key)=>hasText(rootCause?.[key])).length
}

const getQaBlockers=(rootCause)=>{
  const fishboneFilled=getFishboneFilledCount(rootCause)
  const blockers=[]

  if(!hasText(rootCause?.why5)){
    blockers.push({
      key:"missing-why5",
      label:"Why 5 missing",
      targetKey:"why5",
      targetMode:"5whys",
      level:"high"
    })
  }

  if(!hasText(rootCause?.evidenceNotes)){
    blockers.push({
      key:"missing-evidence",
      label:"Evidence notes missing",
      targetKey:"evidenceNotes",
      targetMode:getNodeGroup("evidenceNotes")==="shared" ? null : "5whys",
      level:"high"
    })
  }

  if(!hasText(rootCause?.timelineNotes)){
    blockers.push({
      key:"missing-timeline",
      label:"No timeline",
      targetKey:"timelineNotes",
      targetMode:"timeline",
      level:"medium"
    })
  }

  if(fishboneFilled<2){
    blockers.push({
      key:"low-fishbone-coverage",
      label:`Fishbone coverage below 2/6 (${fishboneFilled}/6)`,
      targetKey:getFirstEmptyKey(FISHBONE_KEYS,rootCause),
      targetMode:"fishbone",
      level:"medium"
    })
  }

  return blockers
}

const PanelField=React.forwardRef(({
  label,
  value,
  onChange,
  onFocus,
  placeholder="",
  type="text",
  rows=4,
  textarea=false,
  disabled=false,
  hint="",
  active=false,
  badgeText=""
},ref)=>(
  <label className="space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-medium text-slate-600">{label}</span>

      {active&&(
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-sky-700">
          <Radar className="h-3 w-3"/>
          {badgeText||"Selected in 3D"}
        </span>
      )}
    </div>

    {textarea?(
      <textarea
        ref={ref}
        value={value}
        onChange={(e)=>onChange(e.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        rows={rows}
        disabled={disabled}
        className={`w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none disabled:bg-slate-50 ${
          active
            ?"border-sky-400 ring-2 ring-sky-100 focus:border-sky-500"
            :"border-slate-200 focus:border-slate-400"
        }`}
      />
    ):(
      <input
        ref={ref}
        type={type}
        value={value}
        onChange={(e)=>onChange(e.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        disabled={disabled}
        className={`w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none disabled:bg-slate-50 ${
          active
            ?"border-sky-400 ring-2 ring-sky-100 focus:border-sky-500"
            :"border-slate-200 focus:border-slate-400"
        }`}
      />
    )}

    {hint&&<div className="text-xs leading-5 text-slate-500">{hint}</div>}
  </label>
))

PanelField.displayName="PanelField"

const AiDraftBadge=()=>(
  <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
    AI Draft generated — review before save
  </span>
)

const SectionCard=({active=false,title,children})=>(
  <div
    className={`rounded-2xl border p-4 transition-all ${
      active
        ?"border-sky-300 bg-sky-50/40 shadow-[0_0_0_3px_rgba(14,165,233,0.08)]"
        :"border-transparent bg-transparent"
    }`}
  >
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="text-sm font-semibold text-slate-800">{title}</div>

      {active&&(
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-sky-700">
          <Radar className="h-3 w-3"/>
          Active 3D Focus
        </span>
      )}
    </div>

    {children}
  </div>
)

const StatusPill=({
  label,
  value,
  active=false,
  success=false,
  icon:Icon,
  onClick
})=>(
  <button
    type="button"
    onClick={onClick}
    className={`w-full rounded-xl border px-3 py-2 text-left transition ${
      active
        ?"border-sky-300 bg-sky-50"
        :success
          ?"border-emerald-200 bg-emerald-50"
          :"border-slate-200 bg-white hover:bg-slate-50"
    }`}
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {Icon&&(
          <div className={`rounded-lg p-1 ${
            active
              ?"bg-sky-100 text-sky-700"
              :success
                ?"bg-emerald-100 text-emerald-700"
                :"bg-slate-100 text-slate-600"
          }`}>
            <Icon className="h-3.5 w-3.5"/>
          </div>
        )}

        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </div>
          <div className="truncate text-xs font-semibold text-slate-900">
            {value}
          </div>
        </div>
      </div>

      <ArrowRightCircle className="h-4 w-4 shrink-0 text-slate-400"/>
    </div>
  </button>
)

const ScoreBreakdownCard=({label,score,weight,description})=>{
  const fullScore=Math.round(score)
  const earned=Math.round((weight*score)/100)

  return(
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {fullScore}%
          </div>
        </div>

        <div className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700">
          Weight {weight}% · Earned {earned}
        </div>
      </div>

      <div className="mt-3 h-2 rounded-full bg-slate-100">
        <div
          className="h-2 rounded-full bg-slate-900 transition-all"
          style={{width:`${Math.max(6,fullScore)}%`}}
        />
      </div>

      <div className="mt-2 text-xs leading-5 text-slate-500">
        {description}
      </div>
    </div>
  )
}

const ReadinessScoreBand=({scoreData,rootCause,onBlockerClick})=>{
  const{
    totalScore,
    label,
    tone,
    whyScore,
    evidenceScore,
    timelineScore,
    fishboneScore
  }=scoreData

  const qaBlockers=getQaBlockers(rootCause)

  const toneClasses=tone==="strong"
    ?"border-emerald-200 bg-emerald-50 text-emerald-900"
    :tone==="moderate"
      ?"border-amber-200 bg-amber-50 text-amber-900"
      :"border-red-200 bg-red-50 text-red-900"

  const toneSubText=tone==="strong"
    ?"This RCA is approaching regulator-grade completeness."
    :tone==="moderate"
      ?"This RCA is usable, but still needs strengthening before QA-grade review."
      :"This RCA is still weak for GMP review and should be strengthened."

  const thresholdStatus=totalScore>=85
    ?{
      label:"QA Review Ready",
      description:"Meets the preferred readiness threshold for QA-facing RCA review.",
      chipClass:"border-emerald-200 bg-emerald-100 text-emerald-800"
    }
    :totalScore>=60
      ?{
        label:"Investigator Review",
        description:"Reasonable RCA structure is present, but further strengthening is recommended before QA review.",
        chipClass:"border-amber-200 bg-amber-100 text-amber-800"
      }
      :{
        label:"Not Ready",
        description:"RCA does not yet meet the minimum expected threshold for formal review.",
        chipClass:"border-red-200 bg-red-100 text-red-800"
      }

  const thresholdMarkerLeft=`${Math.min(100,Math.max(0,totalScore))}%`

  return(
    <div className={`rounded-2xl border p-4 ${toneClasses}`}>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <BarChart3 className="h-4 w-4"/>
                RCA Completeness Score
              </div>

              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="text-3xl font-bold">
                  {totalScore}%
                </div>

                <div className="rounded-full border border-white/70 bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-wide">
                  {label}
                </div>

                <div className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${thresholdStatus.chipClass}`}>
                  {thresholdStatus.label}
                </div>
              </div>

              <div className="mt-2 text-xs leading-6 opacity-90">
                {toneSubText}
              </div>

              <div className="mt-1 text-xs leading-6 font-medium opacity-90">
                {thresholdStatus.description}
              </div>
            </div>

            <div className="rounded-2xl border border-white/70 bg-white/70 px-4 py-3 text-xs leading-6">
              <div><strong>5 Whys:</strong> {SCORE_WEIGHTS.whyDepth}%</div>
              <div><strong>Evidence:</strong> {SCORE_WEIGHTS.evidence}%</div>
              <div><strong>Timeline:</strong> {SCORE_WEIGHTS.timeline}%</div>
              <div><strong>Fishbone:</strong> {SCORE_WEIGHTS.fishbone}%</div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-white/70 bg-white/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                QA Review Threshold
              </div>

              <div className="flex flex-wrap gap-2 text-[10px] font-semibold uppercase tracking-wide">
                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-1 text-red-700">
                  &lt;60 Not Ready
                </span>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-amber-700">
                  60–84 Investigator Review
                </span>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700">
                  85+ QA Review Ready
                </span>
              </div>
            </div>

            <div className="relative mt-4 h-3 rounded-full bg-slate-200">
              <div className="absolute inset-y-0 left-0 rounded-l-full bg-red-300" style={{width:"60%"}}/>
              <div className="absolute inset-y-0 rounded-none bg-amber-300" style={{left:"60%",width:"25%"}}/>
              <div className="absolute inset-y-0 right-0 rounded-r-full bg-emerald-300" style={{width:"15%"}}/>

              <div className="absolute top-[-6px] h-6 w-[2px] bg-slate-700" style={{left:"60%"}}/>
              <div className="absolute top-[-6px] h-6 w-[2px] bg-slate-700" style={{left:"85%"}}/>

              <div
                className="absolute top-1/2 h-5 w-5 -translate-y-1/2 -translate-x-1/2 rounded-full border-2 border-slate-900 bg-white shadow"
                style={{left:thresholdMarkerLeft}}
                title={`Current RCA completeness: ${totalScore}%`}
              />
            </div>

            <div className="mt-2 flex justify-between text-[10px] font-semibold text-slate-600">
              <span>0</span>
              <span>60</span>
              <span>85</span>
              <span>100</span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <ScoreBreakdownCard
              label="5 Whys Depth"
              score={whyScore}
              weight={SCORE_WEIGHTS.whyDepth}
              description="Measures completeness and depth of causal drill-down."
            />
            <ScoreBreakdownCard
              label="Evidence"
              score={evidenceScore}
              weight={SCORE_WEIGHTS.evidence}
              description="Measures whether objective supporting evidence is documented."
            />
            <ScoreBreakdownCard
              label="Timeline"
              score={timelineScore}
              weight={SCORE_WEIGHTS.timeline}
              description="Measures whether chronology before, during, and after event is captured."
            />
            <ScoreBreakdownCard
              label="Fishbone Coverage"
              score={fishboneScore}
              weight={SCORE_WEIGHTS.fishbone}
              description="Measures breadth of contributing-factor review across categories."
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white/80 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-red-600"/>
            QA Blockers
          </div>

          <div className="mt-2 text-xs leading-6 text-slate-600">
            Hard-stop gaps that reduce QA readiness for GMP-style RCA review.
          </div>

          {qaBlockers.length===0?(
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              No hard blockers identified. RCA meets the minimum structural expectations for QA-facing review.
            </div>
          ):(
            <div className="mt-4 space-y-2">
              {qaBlockers.map((blocker)=>(
                <button
                  key={blocker.key}
                  type="button"
                  onClick={()=>onBlockerClick(blocker.targetKey,blocker.targetMode)}
                  className="w-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-sm font-medium text-red-800 transition hover:bg-red-100"
                >
                  {blocker.label}
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-600">
            Recommendation: close all blockers before moving to formal QA review, even if the score band looks acceptable.
          </div>
        </div>
      </div>
    </div>
  )
}

const MiniMapLegend=({
  methodType,
  selectedNode,
  rootCause,
  onJumpToWhy,
  onJumpToFishbone,
  onJumpToTimeline,
  onJumpToEvidence
})=>{
  const activeGroup=getNodeGroup(selectedNode)

  const whyValues=[
    rootCause?.why1,
    rootCause?.why2,
    rootCause?.why3,
    rootCause?.why4,
    rootCause?.why5
  ]
  const fishboneValues=[
    rootCause?.fishboneMan,
    rootCause?.fishboneMachine,
    rootCause?.fishboneMethod,
    rootCause?.fishboneMaterial,
    rootCause?.fishboneMeasurement,
    rootCause?.fishboneEnvironment
  ]

  const whyCompleted=whyValues.filter((item)=>Boolean(item?.trim())).length
  const fishboneCompleted=fishboneValues.filter((item)=>Boolean(item?.trim())).length
  const timelineReady=Boolean(rootCause?.timelineNotes?.trim())
  const evidenceReady=Boolean(rootCause?.evidenceNotes?.trim())

  const cards=[
    {
      key:"5whys",
      label:"5 Whys",
      items:["Why 1","Why 2","Why 3","Why 4","Why 5"],
      active:methodType==="5whys"||activeGroup==="5whys"
    },
    {
      key:"fishbone",
      label:"Fishbone",
      items:["Man","Machine","Method","Material","Measurement","Environment"],
      active:methodType==="fishbone"||activeGroup==="fishbone"
    },
    {
      key:"timeline",
      label:"Timeline",
      items:["Timeline Notes"],
      active:methodType==="timeline"||selectedNode==="timelineNotes"
    },
    {
      key:"shared",
      label:"Evidence",
      items:["Evidence Notes"],
      active:selectedNode==="evidenceNotes"
    }
  ]

  return(
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Map className="h-4 w-4 text-sky-600"/>
          RCA Minimap
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700">
            Mode: {getModeLabel(methodType)}
          </span>
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-1 font-medium text-sky-700">
            Node: {selectedNode?getSelectedNodeLabel(selectedNode):"None"}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card)=>(
          <div
            key={card.key}
            className={`rounded-xl border p-3 ${
              card.active
                ?"border-sky-300 bg-sky-50"
                :"border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className={`text-xs font-semibold uppercase tracking-wide ${
                card.active?"text-sky-700":"text-slate-500"
              }`}>
                {card.label}
              </div>

              {card.active&&(
                <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                  Active
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {card.items.map((item)=>(
                <span
                  key={item}
                  className={`rounded-full px-2 py-1 text-[10px] font-medium ${
                    item===getSelectedNodeLabel(selectedNode)
                      ?"border border-sky-300 bg-sky-100 text-sky-800"
                      :"border border-slate-200 bg-slate-50 text-slate-600"
                  }`}
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Connector Status
        </div>

        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          <StatusPill
            label="5 Whys"
            value={`Completed: ${whyCompleted}/5`}
            active={methodType==="5whys"||activeGroup==="5whys"}
            success={whyCompleted===5}
            icon={CheckCircle2}
            onClick={onJumpToWhy}
          />

          <StatusPill
            label="Fishbone"
            value={`Branches: ${fishboneCompleted}/6`}
            active={methodType==="fishbone"||activeGroup==="fishbone"}
            success={fishboneCompleted===6}
            icon={CheckCircle2}
            onClick={onJumpToFishbone}
          />

          <StatusPill
            label="Timeline"
            value={timelineReady?"Ready: Yes":"Ready: No"}
            active={methodType==="timeline"||selectedNode==="timelineNotes"}
            success={timelineReady}
            icon={CheckCircle2}
            onClick={onJumpToTimeline}
          />

          <StatusPill
            label="Evidence"
            value={evidenceReady?"Linked: Yes":"Linked: No"}
            active={selectedNode==="evidenceNotes"}
            success={evidenceReady}
            icon={Link2}
            onClick={onJumpToEvidence}
          />
        </div>
      </div>
    </div>
  )
}

const ValidationPill=({item,onClick})=>(
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
      item.level==="high"
        ?"border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
        :item.level==="medium"
          ?"border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
          :"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
    }`}
  >
    {item.level==="high"
      ?<ShieldAlert className="h-3.5 w-3.5"/>
      :item.level==="medium"
        ?<CircleAlert className="h-3.5 w-3.5"/>
        :<ShieldCheck className="h-3.5 w-3.5"/>
    }
    {item.label}
  </button>
)

const ReadinessGate=({items,onJump})=>{
  const highCount=items.filter((item)=>item.level==="high").length
  const mediumCount=items.filter((item)=>item.level==="medium").length

  const readinessLabel=items.length===0
    ?"RCA readiness looks strong for GMP review."
    :`${highCount} critical gap${highCount===1?"":"s"}, ${mediumCount} recommended item${mediumCount===1?"":"s"} pending.`

  return(
    <div className={`rounded-2xl border p-4 ${
      items.length===0
        ?"border-emerald-200 bg-emerald-50"
        :"border-amber-200 bg-amber-50"
    }`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={`flex items-center gap-2 text-sm font-semibold ${
            items.length===0?"text-emerald-800":"text-amber-900"
          }`}>
            {items.length===0
              ?<ShieldCheck className="h-4 w-4"/>
              :<ShieldAlert className="h-4 w-4"/>
            }
            GMP RCA Readiness Gate
          </div>

          <div className={`mt-1 text-xs leading-6 ${
            items.length===0?"text-emerald-700":"text-amber-800"
          }`}>
            {readinessLabel} Save remains available, but unresolved items should be reviewed before final QA-facing completion.
          </div>
        </div>

        <div className="rounded-full border border-white/70 bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
          Save allowed
        </div>
      </div>

      {items.length>0&&(
        <div className="mt-4 flex flex-wrap gap-2">
          {items.map((item)=>(
            <ValidationPill
              key={item.key}
              item={item}
              onClick={()=>onJump(item.targetKey,item.targetMode)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function RootCausePanel({
  rootCause,
  setRootCause,
  setInvestigation,
  aiTeachingMode,
  aiGenerated,
  aiBusy,
  saveBusy,
  onGenerateAiDraft,
  onClearAiDraft,
  onSave
}){
  const[viewMode,setViewMode]=useState("form")
  const[selectedNode,setSelectedNode]=useState(null)
  const[auditTrailOpen,setAuditTrailOpen]=useState(false)

  const why1Ref=useRef(null)
  const why2Ref=useRef(null)
  const why3Ref=useRef(null)
  const why4Ref=useRef(null)
  const why5Ref=useRef(null)
  const fishboneManRef=useRef(null)
  const fishboneMachineRef=useRef(null)
  const fishboneMethodRef=useRef(null)
  const fishboneMaterialRef=useRef(null)
  const fishboneMeasurementRef=useRef(null)
  const fishboneEnvironmentRef=useRef(null)
  const timelineNotesRef=useRef(null)
  const evidenceNotesRef=useRef(null)

  const fieldRefs=useMemo(()=>({
    why1:why1Ref,
    why2:why2Ref,
    why3:why3Ref,
    why4:why4Ref,
    why5:why5Ref,
    fishboneMan:fishboneManRef,
    fishboneMachine:fishboneMachineRef,
    fishboneMethod:fishboneMethodRef,
    fishboneMaterial:fishboneMaterialRef,
    fishboneMeasurement:fishboneMeasurementRef,
    fishboneEnvironment:fishboneEnvironmentRef,
    timelineNotes:timelineNotesRef,
    evidenceNotes:evidenceNotesRef
  }),[])

  const selectedNodeText=useMemo(()=>{
    if(!selectedNode) return ""

    const map={
      why1:rootCause.why1,
      why2:rootCause.why2,
      why3:rootCause.why3,
      why4:rootCause.why4,
      why5:rootCause.why5,
      fishboneMan:rootCause.fishboneMan,
      fishboneMachine:rootCause.fishboneMachine,
      fishboneMethod:rootCause.fishboneMethod,
      fishboneMaterial:rootCause.fishboneMaterial,
      fishboneMeasurement:rootCause.fishboneMeasurement,
      fishboneEnvironment:rootCause.fishboneEnvironment,
      timelineNotes:rootCause.timelineNotes,
      evidenceNotes:rootCause.evidenceNotes
    }

    return map[selectedNode]||""
  },[selectedNode,rootCause])

  const scoreData=useMemo(()=>{
    const whyCompleted=WHY_KEYS.filter((key)=>hasText(rootCause?.[key])).length
    const fishboneCompleted=FISHBONE_KEYS.filter((key)=>hasText(rootCause?.[key])).length
    const evidenceReady=hasText(rootCause?.evidenceNotes)
    const timelineReady=hasText(rootCause?.timelineNotes)
    const why5Ready=hasText(rootCause?.why5)

    let whyScore=(whyCompleted/5)*70
    if(why5Ready){
      whyScore+=30
    }
    if(whyScore>100){
      whyScore=100
    }

    const evidenceScore=evidenceReady ? 100 : 0
    const timelineScore=timelineReady ? 100 : 0
    const fishboneScore=Math.min(100,(fishboneCompleted/6)*100)

    const totalScore=Math.round(
      (whyScore*SCORE_WEIGHTS.whyDepth)/100+
      (evidenceScore*SCORE_WEIGHTS.evidence)/100+
      (timelineScore*SCORE_WEIGHTS.timeline)/100+
      (fishboneScore*SCORE_WEIGHTS.fishbone)/100
    )

    let label="Weak"
    let tone="weak"

    if(totalScore>=85){
      label="Strong"
      tone="strong"
    }else if(totalScore>=60){
      label="Moderate"
      tone="moderate"
    }

    return{
      whyCompleted,
      fishboneCompleted,
      evidenceReady,
      timelineReady,
      whyScore,
      evidenceScore,
      timelineScore,
      fishboneScore,
      totalScore,
      label,
      tone
    }
  },[rootCause])

  const readinessItems=useMemo(()=>{
    const items=[]

    const whyCompleted=WHY_KEYS.filter((key)=>hasText(rootCause?.[key])).length
    const fishboneCompleted=FISHBONE_KEYS.filter((key)=>hasText(rootCause?.[key])).length

    if(!hasText(rootCause?.why5)){
      items.push({
        key:"missing-why5",
        label:"Why 5 not completed",
        targetKey:"why5",
        targetMode:"5whys",
        level:"high"
      })
    }

    if(whyCompleted<3){
      items.push({
        key:"insufficient-why-depth",
        label:`5 Whys depth low (${whyCompleted}/5 complete)`,
        targetKey:getFirstEmptyKey(WHY_KEYS,rootCause),
        targetMode:"5whys",
        level:"high"
      })
    }

    if(fishboneCompleted===0){
      items.push({
        key:"missing-fishbone",
        label:"No fishbone contributors documented",
        targetKey:"fishboneMan",
        targetMode:"fishbone",
        level:"medium"
      })
    }

    if(!hasText(rootCause?.evidenceNotes)){
      items.push({
        key:"missing-evidence",
        label:"Evidence notes missing",
        targetKey:"evidenceNotes",
        targetMode:null,
        level:"high"
      })
    }

    if(!hasText(rootCause?.timelineNotes)){
      items.push({
        key:"missing-timeline",
        label:"Timeline notes missing",
        targetKey:"timelineNotes",
        targetMode:"timeline",
        level:"medium"
      })
    }

    if(!hasText(rootCause?.why1)){
      items.push({
        key:"missing-why1",
        label:"Why 1 not documented",
        targetKey:"why1",
        targetMode:"5whys",
        level:"high"
      })
    }

    return items
  },[rootCause])

  const handleFieldChange=(key,value)=>{
    setRootCause((prev)=>({
      ...prev,
      [key]:value
    }))
  }

  const handleFieldFocus=(nodeKey)=>{
    setSelectedNode(nodeKey)
  }

  const focusTarget=useCallback((nodeKey,targetMode=null,preferredViewMode=null)=>{
    if(!nodeKey) return

    const nextViewMode=preferredViewMode||viewMode

    setSelectedNode(nodeKey)

    if(targetMode==="5whys"&&rootCause.methodType!=="5whys"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"5whys"
      }))
    }

    if(targetMode==="fishbone"&&rootCause.methodType!=="fishbone"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"fishbone"
      }))
    }

    if(targetMode==="timeline"&&rootCause.methodType!=="timeline"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"timeline"
      }))
    }

    if(nextViewMode==="workspace3d"){
      setViewMode("workspace3d")
      return
    }

    setViewMode("form")
  },[rootCause.methodType,viewMode,setRootCause])

  const jumpToFirstEmptyWhy=useCallback(()=>{
    const nextKey=getFirstEmptyKey(WHY_KEYS,rootCause)
    focusTarget(nextKey,"5whys",viewMode)
  },[rootCause,focusTarget,viewMode])

  const jumpToFirstEmptyFishbone=useCallback(()=>{
    const nextKey=getFirstEmptyKey(FISHBONE_KEYS,rootCause)
    focusTarget(nextKey,"fishbone",viewMode)
  },[rootCause,focusTarget,viewMode])

  const jumpToTimeline=useCallback(()=>{
    focusTarget("timelineNotes","timeline",viewMode)
  },[focusTarget,viewMode])

  const jumpToEvidence=useCallback(()=>{
    focusTarget("evidenceNotes",null,viewMode)
  },[focusTarget,viewMode])

  const jumpToValidationTarget=useCallback((targetKey,targetMode)=>{
    focusTarget(targetKey,targetMode,viewMode)
  },[focusTarget,viewMode])

  useEffect(()=>{
    if(viewMode!=="form"||!selectedNode) return

    const refObject=fieldRefs[selectedNode]
    const element=refObject?.current

    if(!element) return

    requestAnimationFrame(()=>{
      element.scrollIntoView({
        behavior:"smooth",
        block:"center"
      })

      if(document.activeElement!==element){
        element.focus()
      }
    })
  },[selectedNode,viewMode,fieldRefs,rootCause.methodType])

  useEffect(()=>{
    if(viewMode!=="workspace3d") return

    if(selectedNode&&selectedNode.startsWith("fishbone")&&rootCause.methodType!=="fishbone"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"fishbone"
      }))
      return
    }

    if(selectedNode&&selectedNode.startsWith("why")&&rootCause.methodType!=="5whys"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"5whys"
      }))
      return
    }

    if(selectedNode==="timelineNotes"&&rootCause.methodType!=="timeline"){
      setRootCause((prev)=>({
        ...prev,
        methodType:"timeline"
      }))
    }
  },[selectedNode,viewMode,rootCause.methodType,setRootCause])

  const isSelected=(nodeKey)=>selectedNode===nodeKey
  const isGroupSelected=(groupKey)=>getNodeGroup(selectedNode)===groupKey
  const badgeText=selectedNode?`${getSelectedNodeLabel(selectedNode)} selected`:"Selected in 3D"

  const renderFormView=()=>(
    <>
      <div className="mt-4">
        <ReadinessScoreBand
          scoreData={scoreData}
          rootCause={rootCause}
          onBlockerClick={jumpToValidationTarget}
        />
      </div>

      <div className="mt-4">
        <ReadinessGate
          items={readinessItems}
          onJump={jumpToValidationTarget}
        />
      </div>

      <div className="mt-4">
        <MiniMapLegend
          methodType={rootCause.methodType}
          selectedNode={selectedNode}
          rootCause={rootCause}
          onJumpToWhy={jumpToFirstEmptyWhy}
          onJumpToFishbone={jumpToFirstEmptyFishbone}
          onJumpToTimeline={jumpToTimeline}
          onJumpToEvidence={jumpToEvidence}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {["5whys","fishbone","timeline"].map((method)=>(
          <button
            key={method}
            type="button"
            onClick={()=>{
              handleFieldChange("methodType",method)

              if(method==="5whys"){
                setSelectedNode("why1")
              }else if(method==="fishbone"){
                setSelectedNode("fishboneMan")
              }else{
                setSelectedNode("timelineNotes")
              }
            }}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              rootCause.methodType===method
                ?"bg-slate-900 text-white"
                :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {formatLabel(method)}
          </button>
        ))}
      </div>

      {rootCause.methodType==="5whys"&&(
        <SectionCard active={isGroupSelected("5whys")} title="5 Whys Analysis">
          <div className="grid gap-4 md:grid-cols-2">
            <PanelField
              ref={why1Ref}
              label="Why 1"
              value={rootCause.why1}
              onChange={(value)=>handleFieldChange("why1",value)}
              onFocus={()=>handleFieldFocus("why1")}
              textarea
              rows={3}
              hint={aiTeachingMode?ROOT_CAUSE_GUIDANCE.why1:""}
              active={isSelected("why1")}
              badgeText={badgeText}
            />
            <PanelField
              ref={why2Ref}
              label="Why 2"
              value={rootCause.why2}
              onChange={(value)=>handleFieldChange("why2",value)}
              onFocus={()=>handleFieldFocus("why2")}
              textarea
              rows={3}
              hint={aiTeachingMode?ROOT_CAUSE_GUIDANCE.why2:""}
              active={isSelected("why2")}
              badgeText={badgeText}
            />
            <PanelField
              ref={why3Ref}
              label="Why 3"
              value={rootCause.why3}
              onChange={(value)=>handleFieldChange("why3",value)}
              onFocus={()=>handleFieldFocus("why3")}
              textarea
              rows={3}
              hint={aiTeachingMode?ROOT_CAUSE_GUIDANCE.why3:""}
              active={isSelected("why3")}
              badgeText={badgeText}
            />
            <PanelField
              ref={why4Ref}
              label="Why 4"
              value={rootCause.why4}
              onChange={(value)=>handleFieldChange("why4",value)}
              onFocus={()=>handleFieldFocus("why4")}
              textarea
              rows={3}
              hint={aiTeachingMode?ROOT_CAUSE_GUIDANCE.why4:""}
              active={isSelected("why4")}
              badgeText={badgeText}
            />

            <div className="md:col-span-2">
              <PanelField
                ref={why5Ref}
                label="Why 5"
                value={rootCause.why5}
                onChange={(value)=>handleFieldChange("why5",value)}
                onFocus={()=>handleFieldFocus("why5")}
                textarea
                rows={3}
                hint={aiTeachingMode?ROOT_CAUSE_GUIDANCE.why5:""}
                active={isSelected("why5")}
                badgeText={badgeText}
              />
            </div>
          </div>
        </SectionCard>
      )}

      {rootCause.methodType==="fishbone"&&(
        <SectionCard active={isGroupSelected("fishbone")} title="Fishbone Analysis">
          <div className="grid gap-4 md:grid-cols-2">
            <PanelField
              ref={fishboneManRef}
              label="Man"
              value={rootCause.fishboneMan}
              onChange={(value)=>handleFieldChange("fishboneMan",value)}
              onFocus={()=>handleFieldFocus("fishboneMan")}
              textarea
              rows={3}
              active={isSelected("fishboneMan")}
              badgeText={badgeText}
            />
            <PanelField
              ref={fishboneMachineRef}
              label="Machine"
              value={rootCause.fishboneMachine}
              onChange={(value)=>handleFieldChange("fishboneMachine",value)}
              onFocus={()=>handleFieldFocus("fishboneMachine")}
              textarea
              rows={3}
              active={isSelected("fishboneMachine")}
              badgeText={badgeText}
            />
            <PanelField
              ref={fishboneMethodRef}
              label="Method"
              value={rootCause.fishboneMethod}
              onChange={(value)=>handleFieldChange("fishboneMethod",value)}
              onFocus={()=>handleFieldFocus("fishboneMethod")}
              textarea
              rows={3}
              active={isSelected("fishboneMethod")}
              badgeText={badgeText}
            />
            <PanelField
              ref={fishboneMaterialRef}
              label="Material"
              value={rootCause.fishboneMaterial}
              onChange={(value)=>handleFieldChange("fishboneMaterial",value)}
              onFocus={()=>handleFieldFocus("fishboneMaterial")}
              textarea
              rows={3}
              active={isSelected("fishboneMaterial")}
              badgeText={badgeText}
            />
            <PanelField
              ref={fishboneMeasurementRef}
              label="Measurement"
              value={rootCause.fishboneMeasurement}
              onChange={(value)=>handleFieldChange("fishboneMeasurement",value)}
              onFocus={()=>handleFieldFocus("fishboneMeasurement")}
              textarea
              rows={3}
              active={isSelected("fishboneMeasurement")}
              badgeText={badgeText}
            />
            <PanelField
              ref={fishboneEnvironmentRef}
              label="Environment"
              value={rootCause.fishboneEnvironment}
              onChange={(value)=>handleFieldChange("fishboneEnvironment",value)}
              onFocus={()=>handleFieldFocus("fishboneEnvironment")}
              textarea
              rows={3}
              active={isSelected("fishboneEnvironment")}
              badgeText={badgeText}
            />
          </div>
        </SectionCard>
      )}

      {rootCause.methodType==="timeline"&&(
        <SectionCard active={isSelected("timelineNotes")} title="Timeline Review">
          <PanelField
            ref={timelineNotesRef}
            label="Timeline Notes"
            value={rootCause.timelineNotes}
            onChange={(value)=>handleFieldChange("timelineNotes",value)}
            onFocus={()=>handleFieldFocus("timelineNotes")}
            textarea
            rows={6}
            placeholder="Document timeline before/during/after event"
            hint={aiTeachingMode?"Include pre-alert condition, acknowledgement, room activity, engineering checks, stabilization, and follow-up actions.":""}
            active={isSelected("timelineNotes")}
            badgeText={badgeText}
          />
        </SectionCard>
      )}

      <SectionCard active={isSelected("evidenceNotes")} title="Evidence Review">
        <PanelField
          ref={evidenceNotesRef}
          label="Evidence Notes"
          value={rootCause.evidenceNotes}
          onChange={(value)=>handleFieldChange("evidenceNotes",value)}
          onFocus={()=>handleFieldFocus("evidenceNotes")}
          textarea
          rows={4}
          placeholder="Attach or reference evidence, screenshots, trend review, observations"
          hint={aiTeachingMode?"Reference EMS/BMS trends, access records, maintenance logs, calibration status, and engineering observations.":""}
          active={isSelected("evidenceNotes")}
          badgeText={badgeText}
        />
      </SectionCard>
    </>
  )

  return(
    <div className="space-y-4">
      {aiTeachingMode&&(
        <AiGuidanceCard title="AI Teaching Mode — Root Cause" icon={GraduationCap}>
          Use 5 Whys to move from the visible event to the underlying system weakness. Avoid stopping at symptom language only. A good root cause usually ends at a preventable gap in maintenance, control strategy, SOP, alarm response, monitoring review, or training effectiveness.
        </AiGuidanceCard>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold text-slate-900">Root Cause Tools</h3>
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
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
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
                  ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                  :"bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {saveBusy?<Loader2 className="h-4 w-4 animate-spin"/>:<Save className="h-4 w-4"/>}
              Save Root Cause
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {["form","workspace3d"].map((mode)=>(
            <button
              key={mode}
              type="button"
              onClick={()=>setViewMode(mode)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                viewMode===mode
                  ?"bg-slate-900 text-white"
                  :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {mode==="form"?<ClipboardList className="h-4 w-4"/>:<Boxes className="h-4 w-4"/>}
              {mode==="form"?"Form View":"3D Workspace"}
            </button>
          ))}

          <button
            type="button"
            onClick={()=>setAuditTrailOpen((prev)=>!prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {auditTrailOpen?<PanelRightClose className="h-4 w-4"/>:<PanelRightOpen className="h-4 w-4"/>}
            {auditTrailOpen?"Hide Audit Trail":"Show Audit Trail"}
          </button>
        </div>

        {viewMode==="form"?(
          <div className="mt-4">
            {renderFormView()}
          </div>
        ):(
          <div className="mt-4">
            <ReadinessScoreBand
              scoreData={scoreData}
              rootCause={rootCause}
              onBlockerClick={jumpToValidationTarget}
            />

            <div className="mt-4">
              <ReadinessGate
                items={readinessItems}
                onJump={jumpToValidationTarget}
              />
            </div>

            <div className="mt-4">
              <RootCauseWorkspace3D
                rootCause={rootCause}
                setRootCause={setRootCause}
                setInvestigation={setInvestigation}
                aiTeachingMode={aiTeachingMode}
                selectedNode={selectedNode}
                setSelectedNode={setSelectedNode}
                auditTrailOpen={auditTrailOpen}
                selectedNodeText={selectedNodeText}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}