import React,{useEffect,useMemo,useRef,useState}from"react"
import {Canvas,useFrame}from"@react-three/fiber"
import {Line,OrbitControls}from"@react-three/drei"
import {
  ShieldCheck,
  Search,
  ClipboardList,
  Wrench,
  BadgeCheck,
  CheckCircle2,
  Clock3,
  Link2,
  BarChart3,
  Target,
  User,
  Network,
  GitBranch,
  FileCheck2,
  Sparkles,
  Maximize2,
  Minimize2,
  Activity,
  AlertTriangle
}from"lucide-react"

const STAGES=[
  {
    key:"initiation",
    label:"Initiation",
    short:"INIT",
    icon:ShieldCheck,
    position:[-7.5,0.2,0],
    color:"#0ea5e9"
  },
  {
    key:"investigation",
    label:"Investigation",
    short:"INV",
    icon:Search,
    position:[-4.5,1.2,0],
    color:"#8b5cf6"
  },
  {
    key:"planning",
    label:"Planning",
    short:"PLAN",
    icon:ClipboardList,
    position:[-1.5,0.2,0],
    color:"#06b6d4"
  },
  {
    key:"implementation",
    label:"Implementation",
    short:"IMPL",
    icon:Wrench,
    position:[1.8,-0.9,0],
    color:"#14b8a6"
  },
  {
    key:"verification",
    label:"Verification",
    short:"VER",
    icon:BadgeCheck,
    position:[5.2,0.2,0],
    color:"#f59e0b"
  },
  {
    key:"closure",
    label:"Closure",
    short:"CLOSE",
    icon:CheckCircle2,
    position:[8.2,1.2,0],
    color:"#22c55e"
  }
]

const ROLE_VIEWS=[
  {key:"operator",label:"Operator Task View"},
  {key:"qaManager",label:"QA Manager Control Room"},
  {key:"executive",label:"Executive Overview"}
]

const GLOBAL_CODES=[
  "Documentation Error",
  "Equipment Failure",
  "Training Issue",
  "Procedure Gap",
  "Utility Excursion",
  "Calibration Drift"
]

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value))
const lerp=(start,end,t)=>start+((end-start)*t)

const getViewportType=()=>{
  if(typeof window==="undefined") return "desktop"
  const width=window.innerWidth
  if(width<768) return "mobile"
  if(width<1280) return "tablet"
  return "desktop"
}

const formatDate=(value)=>{
  if(!value) return "—"
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString()
}

const getSafeText=(value,fallback="—")=>{
  const safe=String(value||"").trim()
  return safe||fallback
}

const getDerivedStage=(capa)=>{
  if(capa?.manualStage) return capa.manualStage

  const hasActions=Boolean(
    String(capa?.correctiveAction||"").trim()||
    String(capa?.preventiveAction||"").trim()
  )
  const hasOwner=Boolean(String(capa?.owner||"").trim())
  const hasCompletion=Boolean(capa?.completionDate)
  const needsEffectiveness=Boolean(capa?.effectivenessRequired)
  const hasEffectivenessDate=Boolean(capa?.effectivenessReviewDate)
  const effectivenessResult=(capa?.effectivenessResult||"pending").toLowerCase()

  if(!hasOwner&&!hasActions) return "initiation"
  if(hasOwner&&!hasActions) return "investigation"
  if(hasActions&&!hasCompletion) return "planning"
  if(hasActions&&hasOwner&&!hasCompletion) return "implementation"

  if(hasCompletion&&needsEffectiveness){
    if(effectivenessResult==="yes"&&hasEffectivenessDate) return "closure"
    return "verification"
  }

  if(hasCompletion&&!needsEffectiveness) return "closure"

  return "planning"
}

const getStageIndex=(stageKey)=>{
  const index=STAGES.findIndex((item)=>item.key===stageKey)
  return index===-1 ? 0 : index
}

const getPodStatus=(capa)=>{
  const dueDate=capa?.dueDate ? new Date(capa.dueDate) : null
  const completionDate=capa?.completionDate ? new Date(capa.completionDate) : null
  const effectivenessRequired=Boolean(capa?.effectivenessRequired)
  const effectivenessResult=(capa?.effectivenessResult||"pending").toLowerCase()
  const today=new Date()

  if(effectivenessRequired&&completionDate&&!capa?.effectivenessReviewDate){
    return{
      key:"effectivenessPending",
      label:"Effectiveness Check Pending",
      color:"#f59e0b",
      glow:"#fbbf24"
    }
  }

  if(effectivenessRequired&&effectivenessResult==="no"){
    return{
      key:"ineffective",
      label:"Returned / Ineffective",
      color:"#ef4444",
      glow:"#f87171"
    }
  }

  if(dueDate&&!completionDate&&dueDate<today){
    return{
      key:"overdue",
      label:"Overdue",
      color:"#ef4444",
      glow:"#f87171"
    }
  }

  if(dueDate&&!completionDate){
    const ms=dueDate.getTime()-today.getTime()
    const days=Math.ceil(ms/86400000)
    if(days<=7){
      return{
        key:"risk",
        label:"At Risk",
        color:"#f59e0b",
        glow:"#fbbf24"
      }
    }
  }

  if(completionDate){
    return{
      key:"complete",
      label:"Implemented",
      color:"#22c55e",
      glow:"#4ade80"
    }
  }

  return{
    key:"track",
    label:"On Track",
    color:"#0ea5e9",
    glow:"#38bdf8"
  }
}

const getEffectivenessRate=(capa,evidenceCount=0)=>{
  let score=0

  if(String(capa?.owner||"").trim()) score+=10
  if(String(capa?.correctiveAction||"").trim().length>=20) score+=15
  if(String(capa?.preventiveAction||"").trim().length>=20) score+=15
  if(capa?.dueDate) score+=8
  if(capa?.completionDate) score+=8
  if(Boolean(capa?.effectivenessRequired)) score+=8
  if(capa?.effectivenessReviewDate) score+=8
  if(String(capa?.effectivenessCriteria||"").trim().length>=60) score+=20
  if(evidenceCount>0) score+=8

  const result=(capa?.effectivenessResult||"pending").toLowerCase()
  if(result==="yes") score+=10
  if(result==="no") score=Math.min(score,45)

  return Math.min(100,score)
}

const buildTaskList=(capa)=>{
  const tasks=[]

  if(String(capa?.correctiveAction||"").trim()){
    tasks.push({
      id:"corrective",
      title:"Execute corrective action",
      owner:getSafeText(capa?.owner,"CAPA Owner"),
      dueDate:formatDate(capa?.dueDate),
      status:capa?.completionDate?"Completed":"Open"
    })
  }

  if(String(capa?.preventiveAction||"").trim()){
    tasks.push({
      id:"preventive",
      title:"Implement preventive action",
      owner:getSafeText(capa?.owner,"CAPA Owner"),
      dueDate:formatDate(capa?.dueDate),
      status:capa?.completionDate?"Completed":"Open"
    })
  }

  if(Boolean(capa?.effectivenessRequired)){
    tasks.push({
      id:"effectiveness",
      title:"Verify effectiveness",
      owner:"QA Reviewer",
      dueDate:formatDate(capa?.effectivenessReviewDate),
      status:capa?.effectivenessReviewDate
        ?`Reviewed: ${(capa?.effectivenessResult||"pending").toUpperCase()}`
        :"Pending"
    })
  }

  if(tasks.length===0){
    tasks.push({
      id:"placeholder",
      title:"Create action plan tasks",
      owner:"Unassigned",
      dueDate:"—",
      status:"Awaiting plan"
    })
  }

  return tasks
}

const buildAuditTrail=(capa,summaryData)=>{
  const nodes=[
    {
      key:"opened",
      label:"Deviation Opened",
      at:summaryData?.openedAt||"—",
      position:[-7.5,-2.1,0]
    }
  ]

  if(String(capa?.owner||"").trim()){
    nodes.push({
      key:"owner",
      label:"Owner Assigned",
      at:formatDate(capa?.dueDate),
      position:[-2.8,-2.1,0]
    })
  }

  if(String(capa?.correctiveAction||"").trim()||String(capa?.preventiveAction||"").trim()){
    nodes.push({
      key:"plan",
      label:"Action Plan Defined",
      at:formatDate(capa?.dueDate),
      position:[0.4,-2.1,0]
    })
  }

  if(capa?.completionDate){
    nodes.push({
      key:"implemented",
      label:"Implementation Recorded",
      at:formatDate(capa?.completionDate),
      position:[4,-2.1,0]
    })
  }

  if(capa?.effectivenessReviewDate){
    nodes.push({
      key:"verified",
      label:"Effectiveness Reviewed",
      at:formatDate(capa?.effectivenessReviewDate),
      position:[7.2,-2.1,0]
    })
  }

  return nodes
}

function FloatingGrid(){
  const groupRef=useRef(null)

  useFrame(({clock})=>{
    if(!groupRef.current) return
    groupRef.current.position.y=Math.sin(clock.elapsedTime*0.35)*0.05
  })

  return(
    <group ref={groupRef} position={[0,-2.8,-1.6]}>
      {Array.from({length:13}).map((_,index)=>(
        <Line
          key={`grid-x-${index}`}
          points={[
            [-12+(index*2),0,-6],
            [-12+(index*2),0,6]
          ]}
          color="#dbeafe"
          lineWidth={0.6}
          transparent
          opacity={0.45}
        />
      ))}

      {Array.from({length:7}).map((_,index)=>(
        <Line
          key={`grid-z-${index}`}
          points={[
            [-12,0,-6+(index*2)],
            [12,0,-6+(index*2)]
          ]}
          color="#dbeafe"
          lineWidth={0.6}
          transparent
          opacity={0.45}
        />
      ))}
    </group>
  )
}

function StagePlatform({
  stage,
  active,
  visited,
  onSelect
}){
  const groupRef=useRef(null)

  useFrame(({clock})=>{
    if(!groupRef.current) return
    const pulse=active?1+Math.sin(clock.elapsedTime*3.6)*0.04:1
    groupRef.current.scale.set(pulse,pulse,pulse)
  })

  return(
    <group ref={groupRef} position={stage.position} onClick={()=>onSelect(stage.key)}>
      <mesh>
        <cylinderGeometry args={[0.95,1.2,0.34,32]}/>
        <meshStandardMaterial
          color={active?stage.color:visited?"#dbeafe":"#e2e8f0"}
          emissive={active?stage.color:"#000000"}
          emissiveIntensity={active?0.45:0}
          transparent
          opacity={0.96}
        />
      </mesh>

      <mesh position={[0,0.28,0]}>
        <cylinderGeometry args={[0.72,0.92,0.12,32]}/>
        <meshStandardMaterial
          color={active?"#ffffff":"#f8fafc"}
          transparent
          opacity={0.98}
        />
      </mesh>
    </group>
  )
}

function FlowConnector({from,to,color="#cbd5e1",active=false}){
  const motionRef=useRef(active?1:0)

  useFrame((_,delta)=>{
    motionRef.current=lerp(
      motionRef.current,
      active?1:0,
      clamp(delta*(active?6.8:4.1),0,1)
    )
  })

  const t=motionRef.current

  return(
    <Line
      points={[from,to]}
      color={active?color:"#cbd5e1"}
      lineWidth={lerp(1.2,2.8,t)}
      transparent
      opacity={lerp(0.7,1,t)}
    />
  )
}

function CapaPod({
  stageKey,
  podStatus
}){
  const targetStage=STAGES.find((item)=>item.key===stageKey)||STAGES[0]
  const groupRef=useRef(null)

  useFrame(({clock})=>{
    if(!groupRef.current) return
    const pulseSpeed=podStatus.key==="overdue"?7:podStatus.key==="risk"?4.4:2.5
    const scaleBoost=podStatus.key==="overdue"?0.08:podStatus.key==="risk"?0.05:0.03
    const wave=1+(Math.sin(clock.elapsedTime*pulseSpeed)*scaleBoost)

    groupRef.current.position.x=targetStage.position[0]
    groupRef.current.position.y=targetStage.position[1]+0.98
    groupRef.current.position.z=0.1
    groupRef.current.scale.set(wave,wave,wave)
  })

  return(
    <group ref={groupRef}>
      <mesh>
        <sphereGeometry args={[0.42,36,36]}/>
        <meshStandardMaterial
          color={podStatus.color}
          emissive={podStatus.glow}
          emissiveIntensity={0.72}
          transparent
          opacity={podStatus.key==="risk"?0.78:0.95}
          roughness={0.22}
          metalness={0.36}
        />
      </mesh>

      <mesh position={[0,0.62,0]}>
        <ringGeometry args={[0.12,0.23,28]}/>
        <meshStandardMaterial
          color={podStatus.key==="effectivenessPending"?"#ffffff":"#f8fafc"}
          emissive={podStatus.glow}
          emissiveIntensity={0.38}
          transparent
          opacity={0.96}
        />
      </mesh>
    </group>
  )
}

function AuditPath({nodes,active}){
  if(!active||nodes.length<2) return null

  return(
    <>
      {nodes.slice(1).map((node,index)=>(
        <Line
          key={`audit-line-${node.key}`}
          points={[nodes[index].position,node.position]}
          color="#22c55e"
          lineWidth={1.8}
          transparent
          opacity={0.86}
        />
      ))}

      {nodes.map((node)=>(
        <group key={node.key} position={node.position}>
          <mesh>
            <sphereGeometry args={[0.14,20,20]}/>
            <meshStandardMaterial
              color="#22c55e"
              emissive="#86efac"
              emissiveIntensity={0.6}
            />
          </mesh>
        </group>
      ))}
    </>
  )
}

function SceneHud({
  selectedStage,
  podStatus,
  capa,
  auditTrailMode,
  setAuditTrailMode,
  selectedCode,
  viewportType,
  onToggleFullscreen,
  isFullscreen
}){
  return(
    <div className="grid gap-3 lg:grid-cols-[1fr_330px]">
      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              CAPA Control Room
            </div>
            <div className="mt-1 text-xs leading-6 text-slate-600">
              Full Screen now keeps the lifecycle hub visible while allowing the rest of the CAPA action workspace to scroll naturally below it.
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {isFullscreen?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}
            {isFullscreen?"Exit Full Screen":"Full Screen"}
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Current Stage</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">{selectedStage}</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">CAPA Status</div>
            <div className="mt-1 text-sm font-semibold" style={{color:podStatus.color}}>
              {podStatus.label}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Owner</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">{getSafeText(capa?.owner,"Unassigned")}</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Viewport</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">{viewportType}</div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm">
        <div className="text-sm font-semibold text-slate-900">Control Toggles</div>

        <div className="mt-4 grid gap-3">
          <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <input
              type="checkbox"
              checked={Boolean(auditTrailMode)}
              onChange={(e)=>setAuditTrailMode(e.target.checked)}
            />
            <span className="text-sm text-slate-800">Audit Trail Path Mode</span>
          </label>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-600">
            <span className="font-semibold text-slate-800">Selected code filter:</span> {selectedCode}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-600">
            <span className="font-semibold text-slate-800">Effectiveness mode:</span>{" "}
            {Boolean(capa?.effectivenessRequired)?"Required":"Not Required"}
          </div>
        </div>
      </div>
    </div>
  )
}

function FullscreenStatusRibbon({
  selectedStage,
  podStatus,
  capa
}){
  const stageMeta=STAGES.find((item)=>item.key===selectedStage)||STAGES[0]
  const effectivenessResult=(capa?.effectivenessResult||"pending").toUpperCase()
  const owner=getSafeText(capa?.owner,"Unassigned")

  return(
    <div className="rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor:`${stageMeta.color}1a`,
            color:stageMeta.color
          }}
        >
          <Activity className="h-3.5 w-3.5"/>
          Stage: {stageMeta.label}
        </div>

        <div
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor:`${podStatus.color}1a`,
            color:podStatus.color
          }}
        >
          <AlertTriangle className="h-3.5 w-3.5"/>
          Status: {podStatus.label}
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
          <User className="h-3.5 w-3.5"/>
          Owner: {owner}
        </div>

        <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
          effectivenessResult==="YES"
            ?"bg-emerald-50 text-emerald-700"
            :effectivenessResult==="NO"
              ?"bg-red-50 text-red-700"
              :"bg-amber-50 text-amber-700"
        }`}>
          <Target className="h-3.5 w-3.5"/>
          Effectiveness: {effectivenessResult}
        </div>
      </div>
    </div>
  )
}

function QuickNav({onGoToScene,onGoToRail,onGoToRole,onGoToRca,onGoToDetail,isFullscreen=false}){
  return(
    <div className={`rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm ${isFullscreen?"sticky top-3 z-20":""
    }`}>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onGoToRail}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Stage Rail
        </button>

        <button
          type="button"
          onClick={onGoToScene}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          3D Scene
        </button>

        <button
          type="button"
          onClick={onGoToRole}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Role View
        </button>

        <button
          type="button"
          onClick={onGoToRca}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          RCA Tether
        </button>

        <button
          type="button"
          onClick={onGoToDetail}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          CAPA Detail
        </button>
      </div>
    </div>
  )
}

function StageRail({
  selectedStage,
  setSelectedStage,
  setCapa
}){
  return(
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {STAGES.map((stage)=>{
          const Icon=stage.icon
          const active=selectedStage===stage.key

          return(
            <button
              key={stage.key}
              type="button"
              onClick={()=>{
                setSelectedStage(stage.key)
                setCapa((prev)=>({
                  ...prev,
                  manualStage:stage.key
                }))
              }}
              className={`rounded-2xl border px-3 py-3 text-center shadow-sm transition ${
                active
                  ?"bg-white"
                  :"border-slate-200 bg-slate-50 hover:bg-white"
              }`}
              style={{
                borderColor:active?stage.color:"#e2e8f0",
                boxShadow:active?`0 0 0 1px ${stage.color}22`:""
              }}
            >
              <div
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl"
                style={{
                  backgroundColor:active?`${stage.color}22`:"#e2e8f0",
                  color:active?stage.color:"#64748b"
                }}
              >
                <Icon className="h-4 w-4"/>
              </div>

              <div className="mt-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                {stage.short}
              </div>

              <div className="mt-1 text-sm font-semibold text-slate-900">
                {stage.label}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function MiniRcaTether({
  rootCause,
  onOpenRca
}){
  const whyChain=[
    getSafeText(rootCause?.why1,"Why 1"),
    getSafeText(rootCause?.why2,"Why 2"),
    getSafeText(rootCause?.why3,"Why 3"),
    getSafeText(rootCause?.why4,"Why 4"),
    getSafeText(rootCause?.why5,"Why 5")
  ]

  const highlightedCause=getSafeText(
    rootCause?.why5||
    rootCause?.fishboneMethod||
    rootCause?.fishboneMachine||
    rootCause?.fishboneEnvironment,
    "Root cause node"
  )

  return(
    <div className="rounded-[28px] border border-violet-200 bg-white/95 p-5 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-violet-500">
            RCA Tether
          </div>
          <div className="mt-1 text-base font-semibold text-slate-900">
            Linked investigation origin
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenRca}
          className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-medium text-violet-700 hover:bg-violet-100"
        >
          <Link2 className="h-3.5 w-3.5"/>
          Open RCA
        </button>
      </div>

      <div className="mt-4 grid gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-violet-700">
          <GitBranch className="h-3.5 w-3.5"/>
          5 Whys path
        </div>

        <div className="grid gap-2">
          {whyChain.map((item,index)=>(
            <div
              key={`why-chain-${index}`}
              className={`rounded-xl border px-3 py-2 text-xs ${
                index===4
                  ?"border-violet-300 bg-violet-50 text-violet-800"
                  :"border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <span className="font-semibold">{`Why ${index+1}: `}</span>
              {item}
            </div>
          ))}
        </div>

        <div className="mt-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <span className="font-semibold">Highlighted cause node:</span> {highlightedCause}
        </div>
      </div>
    </div>
  )
}

function StrategicDashboard({
  capa,
  podStatus,
  selectedCode,
  setSelectedCode
}){
  const rateValue=getEffectivenessRate(capa,0)
  const recurrenceValue=selectedCode==="Equipment Failure"?4:selectedCode==="Training Issue"?2:1

  const ringClass=
    rateValue>=90
      ?"border-emerald-300"
      :rateValue>=75
        ?"border-amber-300"
        :"border-red-300"

  return(
    <div className="rounded-[28px] border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
            Strategic Dashboard
          </div>
          <div className="mt-1 text-base font-semibold text-slate-900">
            CAPA control signals
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          {podStatus.label}
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <BarChart3 className="h-3.5 w-3.5"/>
            CAPA Cycle Time
          </div>

          <div className="mt-3 grid grid-cols-4 items-end gap-2">
            {[7,10,6,12].map((value,index)=>(
              <div key={`cycle-${index}`} className="space-y-2">
                <div
                  className="rounded-t-xl bg-sky-400/80"
                  style={{height:`${value*8}px`}}
                />
                <div className="text-center text-[10px] font-medium text-slate-600">
                  {["QA","ENG","PRD","WH"][index]}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Target className="h-3.5 w-3.5"/>
              Effectiveness Rate
            </div>
            <div className="mt-3 flex items-center justify-center">
              <div className={`relative h-28 w-28 rounded-full border-[12px] ${ringClass}`}>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div>
                    <div className="text-lg font-semibold text-slate-900">{rateValue}%</div>
                    <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                      effective
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Network className="h-3.5 w-3.5"/>
              Recurrence Tracker
            </div>
            <div className="mt-3 grid place-items-center">
              <div className="relative h-28 w-full">
                <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500/85"/>
                <div className="absolute left-6 top-6 h-5 w-5 rounded-full bg-sky-400/85"/>
                <div className="absolute right-6 top-8 h-5 w-5 rounded-full bg-sky-400/85"/>
                <div className="absolute left-10 bottom-4 h-5 w-5 rounded-full bg-sky-400/85"/>
                <div className="absolute right-10 bottom-6 h-5 w-5 rounded-full bg-sky-400/85"/>

                <div className="absolute left-[50%] top-[50%] h-[2px] w-20 -translate-y-1/2 -rotate-[28deg] bg-red-300"/>
                <div className="absolute left-[50%] top-[50%] h-[2px] w-20 -translate-y-1/2 rotate-[18deg] bg-red-300"/>
                <div className="absolute left-[50%] top-[50%] h-[2px] w-16 -translate-y-1/2 -rotate-[145deg] bg-red-300"/>
                <div className="absolute left-[50%] top-[50%] h-[2px] w-16 -translate-y-1/2 rotate-[145deg] bg-red-300"/>
              </div>
            </div>
            <div className="mt-1 text-center text-xs text-red-600">
              {recurrenceValue} linked recurrence signal(s)
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Sparkles className="h-3.5 w-3.5"/>
            Global CAPA Code Filter
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {GLOBAL_CODES.map((code)=>(
              <button
                key={code}
                type="button"
                onClick={()=>setSelectedCode((prev)=>prev===code?"All":code)}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                  selectedCode===code
                    ?"border-sky-300 bg-sky-50 text-sky-700"
                    :"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {code}
              </button>
            ))}

            <button
              type="button"
              onClick={()=>setSelectedCode("All")}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                selectedCode==="All"
                  ?"border-slate-300 bg-slate-100 text-slate-800"
                  :"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              All
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function DetailPod({
  capa,
  setCapa,
  summaryData,
  investigation,
  selectedStage
}){
  const tasks=useMemo(()=>buildTaskList(capa),[capa])
  const effectivenessResult=(capa?.effectivenessResult||"pending").toLowerCase()
  const effectColor=
    effectivenessResult==="yes"
      ?"#22c55e"
      :effectivenessResult==="no"
        ?"#ef4444"
        :"#f59e0b"

  return(
    <div className="rounded-[28px] border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
            CAPA Detail View
          </div>
          <div className="mt-1 text-base font-semibold text-slate-900">
            {summaryData?.capaRef||"Pending CAPA Ref"} • {summaryData?.roomId||"Room"}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Stage: <span className="font-semibold text-slate-700">{selectedStage}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          {getSafeText(capa?.owner,"Unassigned")}
        </div>
      </div>

      <div className="mt-4 grid gap-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <ClipboardList className="h-3.5 w-3.5"/>
            Action Plan
          </div>

          <div className="mt-3 grid gap-2">
            {tasks.map((task)=>(
              <div
                key={task.id}
                className="rounded-xl border border-slate-200 bg-white px-3 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{task.title}</div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3.5 w-3.5"/>
                        {task.owner}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5"/>
                        {task.dueDate}
                      </span>
                    </div>
                  </div>

                  <div className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${
                    String(task.status).toLowerCase().includes("completed")||String(task.status).toLowerCase().includes("reviewed")
                      ?"bg-emerald-50 text-emerald-700"
                      :"bg-amber-50 text-amber-700"
                  }`}>
                    {task.status}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Target className="h-3.5 w-3.5"/>
            Effectiveness Verification
          </div>

          <div className="mt-2 text-sm font-medium text-slate-800">
            {getSafeText(
              capa?.effectivenessCriteria,
              "Define success criteria for recurrence prevention."
            )}
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex items-end gap-2">
              {[38,46,32,28,24,22,18,14,12,10,8,8].map((value,index)=>(
                <div
                  key={`trend-${index}`}
                  className="flex-1 rounded-t-xl bg-emerald-400/85"
                  style={{height:`${Math.max(12,value)}px`}}
                />
              ))}
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              Simulated recurrence trend stream for effectiveness review.
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {["pending","yes","no"].map((result)=>(
              <button
                key={result}
                type="button"
                onClick={()=>{
                  setCapa((prev)=>({
                    ...prev,
                    effectivenessResult:result
                  }))
                }}
                className={`rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-wide ${
                  (capa?.effectivenessResult||"pending")===result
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

          <div
            className="mt-4 inline-flex rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor:`${effectColor}1a`,
              color:effectColor
            }}
          >
            {(capa?.effectivenessResult||"Pending").toUpperCase()}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600">
          <span className="font-semibold text-slate-800">Linked area:</span> {summaryData?.roomId||"—"} •{" "}
          <span className="font-semibold text-slate-800">Department:</span> {getSafeText(investigation?.assignedDepartment,"—")} •{" "}
          <span className="font-semibold text-slate-800">Context:</span> {getSafeText(summaryData?.alertType,"Environmental deviation")}
        </div>
      </div>
    </div>
  )
}

function OperatorTaskBoard({capa}){
  const tasks=buildTaskList(capa)

  return(
    <div className="rounded-[28px] border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur">
      <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
        Operator Task Board
      </div>
      <div className="mt-1 text-base font-semibold text-slate-900">
        Assigned execution tasks
      </div>

      <div className="mt-4 grid gap-3">
        {tasks.map((task)=>(
          <div
            key={task.id}
            className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="text-sm font-semibold text-slate-900">{task.title}</div>
            <div className="mt-2 text-xs text-slate-500">Owner: {task.owner}</div>
            <div className="mt-1 text-xs text-slate-500">Due: {task.dueDate}</div>
            <div className="mt-3 rounded-full bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-700">
              {task.status}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ExecutivePanel({capa}){
  const status=getPodStatus(capa)

  return(
    <div className="rounded-[28px] border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur">
      <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
        Executive Quality Signal
      </div>
      <div className="mt-1 text-base font-semibold text-slate-900">
        Facility CAPA health snapshot
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current signal</div>
          <div className="mt-2 text-lg font-semibold" style={{color:status.color}}>
            {status.label}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Effectiveness gate</div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {(capa?.effectivenessResult||"Pending").toUpperCase()}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 md:col-span-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Quality culture pulse</div>
          <div className="mt-3 flex items-end gap-2">
            {[56,64,72,70,80,84,88].map((value,index)=>(
              <div
                key={`culture-${index}`}
                className="flex-1 rounded-t-xl bg-sky-400/85"
                style={{height:`${value}px`}}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function CapaControlRoom3D({
  capa,
  setCapa,
  rootCause,
  summaryData,
  investigation,
  onOpenRca
}){
  const containerRef=useRef(null)
  const scrollRef=useRef(null)
  const railRef=useRef(null)
  const sceneRef=useRef(null)
  const roleRef=useRef(null)
  const rcaRef=useRef(null)
  const detailRef=useRef(null)

  const[viewportType,setViewportType]=useState(getViewportType())
  const[selectedStage,setSelectedStage]=useState(getDerivedStage(capa))
  const[selectedCode,setSelectedCode]=useState("All")
  const[auditTrailMode,setAuditTrailMode]=useState(false)
  const[isFullscreen,setIsFullscreen]=useState(false)

  useEffect(()=>{
    const handleResize=()=>{
      setViewportType(getViewportType())
    }

    window.addEventListener("resize",handleResize)
    return()=>window.removeEventListener("resize",handleResize)
  },[])

  useEffect(()=>{
    const handleFullscreenChange=()=>{
      const nextIsFullscreen=Boolean(document.fullscreenElement)
      setIsFullscreen(nextIsFullscreen)

      if(nextIsFullscreen&&scrollRef.current){
        requestAnimationFrame(()=>{
          scrollRef.current.scrollTo({
            top:0,
            behavior:"smooth"
          })
        })
      }
    }

    document.addEventListener("fullscreenchange",handleFullscreenChange)
    return()=>document.removeEventListener("fullscreenchange",handleFullscreenChange)
  },[])

  useEffect(()=>{
    if(!capa?.roleView){
      setCapa((prev)=>({
        ...prev,
        roleView:"qaManager"
      }))
    }

    if(!capa?.effectivenessResult){
      setCapa((prev)=>({
        ...prev,
        effectivenessResult:"pending"
      }))
    }
  },[capa?.roleView,capa?.effectivenessResult,setCapa])

  useEffect(()=>{
    const derived=getDerivedStage(capa)
    setSelectedStage(derived)
  },[
    capa?.manualStage,
    capa?.correctiveAction,
    capa?.preventiveAction,
    capa?.owner,
    capa?.dueDate,
    capa?.completionDate,
    capa?.effectivenessRequired,
    capa?.effectivenessReviewDate,
    capa?.effectivenessResult
  ])

  const activeStageIndex=getStageIndex(selectedStage)
  const podStatus=useMemo(()=>getPodStatus(capa),[capa])
  const auditNodes=useMemo(()=>buildAuditTrail(capa,summaryData),[capa,summaryData])

  const cameraConfig=useMemo(()=>{
    if(viewportType==="mobile"){
      return{
        position:[0,2.8,24],
        fov:52,
        minDistance:16,
        maxDistance:34
      }
    }

    if(viewportType==="tablet"){
      return{
        position:[0,2.4,21],
        fov:46,
        minDistance:14,
        maxDistance:30
      }
    }

    return{
      position:[0,2.1,18],
      fov:42,
      minDistance:12,
      maxDistance:28
    }
  },[viewportType])

  const sceneHeight=isFullscreen
    ?"h-[70vh]"
    :viewportType==="mobile"
      ?"h-[460px]"
      :viewportType==="tablet"
        ?"h-[560px]"
        :"h-[640px]"

const scrollToRef=(targetRef)=>{
    if(!targetRef?.current||!scrollRef.current) return

    const topOffset=isFullscreen?88:16
    const top=Math.max(0,targetRef.current.offsetTop-topOffset)

    scrollRef.current.scrollTo({
      top,
      behavior:"smooth"
    })
  }

  const handleToggleFullscreen=async()=>{
    if(!containerRef.current) return

    try{
      if(!document.fullscreenElement){
        await containerRef.current.requestFullscreen()
      }else{
        await document.exitFullscreen()
      }
    }catch{
      // no-op
    }
  }

  const renderRolePanel=()=>{
    if((capa?.roleView||"qaManager")==="operator"){
      return <OperatorTaskBoard capa={capa}/>
    }

    if((capa?.roleView||"qaManager")==="executive"){
      return <ExecutivePanel capa={capa}/>
    }

    return(
      <StrategicDashboard
        capa={capa}
        podStatus={podStatus}
        selectedCode={selectedCode}
        setSelectedCode={setSelectedCode}
      />
    )
  }

  return(
    <div className="space-y-4">
      <SceneHud
        selectedStage={selectedStage}
        podStatus={podStatus}
        capa={capa}
        auditTrailMode={auditTrailMode}
        setAuditTrailMode={setAuditTrailMode}
        selectedCode={selectedCode}
        viewportType={viewportType}
        onToggleFullscreen={handleToggleFullscreen}
        isFullscreen={isFullscreen}
      />

      <div
        ref={containerRef}
        className={isFullscreen?"h-screen overflow-hidden bg-slate-100":"space-y-4"}
      >
        <div
          ref={scrollRef}
          className={isFullscreen?"h-screen overflow-y-auto overscroll-contain p-3 sm:p-4 xl:p-6 space-y-4":"space-y-4"}
        >
          <QuickNav
            isFullscreen={isFullscreen}
            onGoToRail={()=>scrollToRef(railRef)}
            onGoToScene={()=>scrollToRef(sceneRef)}
            onGoToRole={()=>scrollToRef(roleRef)}
            onGoToRca={()=>scrollToRef(rcaRef)}
            onGoToDetail={()=>scrollToRef(detailRef)}
          />

          <div ref={railRef}>
            <StageRail
              selectedStage={selectedStage}
              setSelectedStage={setSelectedStage}
              setCapa={setCapa}
            />
          </div>

          <div
            ref={sceneRef}
            className="space-y-3"
          >
            {isFullscreen&&(
              <FullscreenStatusRibbon
                selectedStage={selectedStage}
                podStatus={podStatus}
                capa={capa}
              />
            )}

            <div className={`relative z-0 ${sceneHeight} overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_top,_#f8fbff,_#eef4ff_45%,_#e2e8f0_100%)] shadow-sm`}>
              <Canvas camera={{position:cameraConfig.position,fov:cameraConfig.fov}}>
                <ambientLight intensity={1.08}/>
                <directionalLight position={[12,10,8]} intensity={1.15}/>
                <directionalLight position={[-8,5,4]} intensity={0.25}/>

                <FloatingGrid/>

                {STAGES.map((stage,index)=>(
                  <StagePlatform
                    key={stage.key}
                    stage={stage}
                    active={selectedStage===stage.key}
                    visited={index<=activeStageIndex}
                    onSelect={(stageKey)=>{
                      setSelectedStage(stageKey)
                      setCapa((prev)=>({
                        ...prev,
                        manualStage:stageKey
                      }))
                    }}
                  />
                ))}

                {STAGES.slice(1).map((stage,index)=>{
                  const isActive=index+1===activeStageIndex
                  return(
                    <FlowConnector
                      key={`flow-${stage.key}`}
                      from={STAGES[index].position}
                      to={stage.position}
                      color={stage.color}
                      active={isActive}
                    />
                  )
                })}

                <CapaPod
                  stageKey={selectedStage}
                  podStatus={podStatus}
                />

                <AuditPath nodes={auditNodes} active={auditTrailMode}/>

                <OrbitControls
                  enablePan
                  enableZoom
                  minDistance={cameraConfig.minDistance}
                  maxDistance={cameraConfig.maxDistance}
                  maxPolarAngle={Math.PI*0.47}
                  minPolarAngle={Math.PI*0.22}
                />
              </Canvas>
            </div>
          </div>

          <div className="relative z-10 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <div
                ref={roleRef}
                className="rounded-[28px] border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">
                      Role-Based View
                    </div>
                    <div className="mt-1 text-base font-semibold text-slate-900">
                      Visibility mode
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ROLE_VIEWS.map((view)=>(
                      <button
                        key={view.key}
                        type="button"
                        onClick={()=>{
                          setCapa((prev)=>({
                            ...prev,
                            roleView:view.key
                          }))
                        }}
                        className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                          (capa?.roleView||"qaManager")===view.key
                            ?"bg-slate-900 text-white"
                            :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {view.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  {renderRolePanel()}
                </div>
              </div>

              <div ref={rcaRef}>
                <MiniRcaTether
                  rootCause={rootCause}
                  onOpenRca={onOpenRca}
                />
              </div>
            </div>

            <div ref={detailRef}>
              <DetailPod
                capa={capa}
                setCapa={setCapa}
                summaryData={summaryData}
                investigation={investigation}
                selectedStage={selectedStage}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}