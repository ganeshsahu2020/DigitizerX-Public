import React,{useCallback,useEffect,useMemo,useRef,useState}from"react"
import {Canvas,useFrame,useThree}from"@react-three/fiber"
import {Html,Line,OrbitControls}from"@react-three/drei"
import {
  Sparkles,
  Loader2,
  RefreshCw,
  Download,
  ClipboardCheck,
  ShieldCheck,
  Search,
  GitBranch,
  Wrench,
  CheckCircle2,
  Activity,
  FileBadge2,
  GraduationCap,
  Crosshair,
  Maximize2,
  Minimize2,
  FileText,
  Image as ImageIcon,
  Video,
  ExternalLink,
  Paperclip
}from"lucide-react"
import {supabase}from"../../utils/supabaseClient"

const DIGITIZERX_LOGO_URL="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png"

const STORAGE_BUCKET="deviation-evidence"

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

const JOURNEY_LAYOUT=[
  {key:"containment",position:[-8.4,1.2,0],color:"#22c55e"},
  {key:"investigation",position:[-4.2,0.2,0],color:"#0ea5e9"},
  {key:"rootCause",position:[0,-0.9,0],color:"#8b5cf6"},
  {key:"capa",position:[4.4,0.2,0],color:"#14b8a6"},
  {key:"closure",position:[8.6,1.2,0],color:"#f59e0b"}
]

const getViewportType=()=>{
  if(typeof window==="undefined") return "desktop"
  const width=window.innerWidth
  if(width<768) return "mobile"
  if(width<1280) return "tablet"
  return "desktop"
}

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

const getStageCompletion=(value)=>{
  if(String(value||"").trim()) return true
  return false
}

const getStageSurfaceClasses=(key,done,active)=>{
  const map={
    containment:{
      chip:"text-emerald-700 bg-emerald-100",
      border:active?"border-emerald-300":"border-emerald-200",
      bg:active?"bg-emerald-50/95":"bg-white/95",
      accent:"text-emerald-700",
      button:"border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
    },
    investigation:{
      chip:"text-sky-700 bg-sky-100",
      border:active?"border-sky-300":"border-sky-200",
      bg:active?"bg-sky-50/95":"bg-white/95",
      accent:"text-sky-700",
      button:"border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
    },
    rootCause:{
      chip:"text-violet-700 bg-violet-100",
      border:active?"border-violet-300":"border-violet-200",
      bg:active?"bg-violet-50/95":"bg-white/95",
      accent:"text-violet-700",
      button:"border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
    },
    capa:{
      chip:"text-teal-700 bg-teal-100",
      border:active?"border-teal-300":"border-teal-200",
      bg:active?"bg-teal-50/95":"bg-white/95",
      accent:"text-teal-700",
      button:"border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100"
    },
    closure:{
      chip:"text-amber-700 bg-amber-100",
      border:active?"border-amber-300":"border-amber-200",
      bg:active?"bg-amber-50/95":"bg-white/95",
      accent:"text-amber-700",
      button:"border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
    }
  }

  const fallback={
    chip:done?"text-emerald-700 bg-emerald-100":"text-slate-600 bg-slate-100",
    border:active?"border-slate-300":"border-slate-200",
    bg:"bg-white/95",
    accent:"text-slate-700",
    button:"border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
  }

  return map[key]||fallback
}

const SectionCard=({title,icon:Icon,children,accent="text-slate-700",className=""})=>(
  <section className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
    <div className="flex items-center gap-2">
      <div className={`rounded-xl bg-slate-100 p-2 ${accent}`}>
        <Icon className="h-4 w-4"/>
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
    </div>
    <div className="mt-4">
      {children}
    </div>
  </section>
)

const MetricCard=({label,value,accent="text-slate-700"})=>(
  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      {label}
    </div>
    <div className={`mt-1 text-sm font-semibold break-words ${accent}`}>
      {value}
    </div>
  </div>
)

const NarrativeBlock=({label,text})=>(
  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      {label}
    </div>
    <div className="mt-2 text-sm leading-7 text-slate-800 whitespace-pre-line">
      {getSafeText(text,"Not yet drafted.")}
    </div>
  </div>
)

const ReportBadge=({children,className=""})=>(
  <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${className}`}>
    {children}
  </span>
)

const EvidenceFileCard=({file,onOpen})=>{
  const category=getFileCategory(file.name,file.metadata?.mimetype||"")
  const Icon=
    category==="image"
      ?ImageIcon
      :category==="video"
        ?Video
        :FileText

  return(
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-slate-500"/>
          <div className="truncate text-sm font-semibold text-slate-900">
            {file.name}
          </div>
        </div>

        <div className="mt-1 text-xs text-slate-500">
          {category.toUpperCase()} • {file.metadata?.size?`${Math.ceil(file.metadata.size/1024)} KB`:"Size unavailable"}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
      >
        <ExternalLink className="h-3.5 w-3.5"/>
        Open
      </button>
    </div>
  )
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

function FloatingGrid(){
  const groupRef=useRef(null)

  useFrame(({clock})=>{
    if(!groupRef.current) return
    groupRef.current.position.y=Math.sin(clock.elapsedTime*0.28)*0.04
  })

  return(
    <group ref={groupRef} position={[0,-2.8,-2.1]}>
      {Array.from({length:14}).map((_,index)=>(
        <Line
          key={`grid-x-${index}`}
          points={[
            [-14+(index*2.15),0,-6],
            [-14+(index*2.15),0,6]
          ]}
          color="#dbeafe"
          lineWidth={0.5}
          transparent
          opacity={0.42}
        />
      ))}

      {Array.from({length:7}).map((_,index)=>(
        <Line
          key={`grid-z-${index}`}
          points={[
            [-14,0,-6+(index*2)],
            [14,0,-6+(index*2)]
          ]}
          color="#dbeafe"
          lineWidth={0.5}
          transparent
          opacity={0.42}
        />
      ))}
    </group>
  )
}

function CameraDirector({selectedStage,positions,viewportType,fitRequest}){
  const{camera}=useThree()

  useEffect(()=>{
    const target=positions[selectedStage]

    if(!target){
      if(viewportType==="mobile"){
        camera.position.set(0,1.4,19.5)
      }else if(viewportType==="tablet"){
        camera.position.set(0,1.2,17)
      }else{
        camera.position.set(0,1.05,14.5)
      }
      camera.lookAt(0,0.3,0)
      return
    }

    if(viewportType==="mobile"){
      camera.position.set(target[0],target[1]+1.15,target[2]+7.5)
    }else if(viewportType==="tablet"){
      camera.position.set(target[0],target[1]+1.0,target[2]+6.4)
    }else{
      camera.position.set(target[0],target[1]+0.9,target[2]+5.2)
    }

    camera.lookAt(target[0],target[1],target[2])
  },[camera,selectedStage,positions,viewportType])

  useEffect(()=>{
    if(!fitRequest) return

    if(viewportType==="mobile"){
      camera.position.set(0,1.4,19.5)
    }else if(viewportType==="tablet"){
      camera.position.set(0,1.2,17)
    }else{
      camera.position.set(0,1.05,14.5)
    }
    camera.lookAt(0,0.3,0)
  },[camera,fitRequest,viewportType])

  return null
}

function JourneyConnector({from,to,color,active=false}){
  const glowRef=useRef(active?1:0)

  useFrame((_,delta)=>{
    glowRef.current=glowRef.current+((active?1:0)-glowRef.current)*Math.min(1,delta*6.5)
  })

  const t=glowRef.current

  return(
    <Line
      points={[from,to]}
      color={active?color:"#cbd5e1"}
      lineWidth={1.05+(t*1.55)}
      transparent
      opacity={0.56+(t*0.44)}
    />
  )
}

function DataBeam({from,color="#0ea5e9"}){
  const beamTo=[12.4,1.45,0]
  const pulseRef=useRef(null)
  const beamOpacityRef=useRef(0)

  useFrame(({clock},delta)=>{
    if(!pulseRef.current) return

    beamOpacityRef.current=beamOpacityRef.current+(1-beamOpacityRef.current)*Math.min(1,delta*5.2)

    const t=(clock.elapsedTime*0.65)%1
    const x=from[0]+((beamTo[0]-from[0])*t)
    const y=from[1]+((beamTo[1]-from[1])*t)
    const z=from[2]+((beamTo[2]-from[2])*t)

    pulseRef.current.position.set(x,y,z)
  })

  return(
    <>
      <Line
        points={[from,beamTo]}
        color={color}
        lineWidth={2.1}
        transparent
        opacity={0.38+((beamOpacityRef.current||0)*0.34)}
      />

      <Line
        points={[from,beamTo]}
        color="#ffffff"
        lineWidth={0.7}
        transparent
        opacity={0.2}
      />

      <group ref={pulseRef} position={from}>
        <mesh>
          <sphereGeometry args={[0.16,20,20]}/>
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.85}
            transparent
            opacity={0.95}
          />
        </mesh>

        <mesh>
          <sphereGeometry args={[0.28,20,20]}/>
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.45}
            transparent
            opacity={0.2}
          />
        </mesh>
      </group>
    </>
  )
}

function JourneyNode3D({
  item,
  position,
  active,
  done,
  onSelect
}){
  const groupRef=useRef(null)
  const accent=getStageSurfaceClasses(item.key,done,active)

  useFrame(({clock})=>{
    if(!groupRef.current) return
    const bob=active?Math.sin(clock.elapsedTime*2.8)*0.12:Math.sin(clock.elapsedTime*1.4)*0.05
    const scale=active?1.08+(Math.sin(clock.elapsedTime*3.2)*0.02):1
    groupRef.current.position.set(position[0],position[1]+bob,position[2])
    groupRef.current.scale.set(scale,scale,scale)
  })

  return(
    <group ref={groupRef} onClick={onSelect}>
      <mesh>
        <cylinderGeometry args={[1.02,1.24,0.3,32]}/>
        <meshStandardMaterial
          color={active?item.color:done?"#dff7ea":"#e2e8f0"}
          emissive={active?item.color:"#000000"}
          emissiveIntensity={active?0.48:0}
          transparent
          opacity={0.97}
        />
      </mesh>

      <mesh position={[0,0.3,0]}>
        <cylinderGeometry args={[0.8,0.98,0.12,32]}/>
        <meshStandardMaterial
          color={active?"#ffffff":"#f8fafc"}
          transparent
          opacity={0.99}
        />
      </mesh>

      <mesh position={[0,0.9,0]}>
        <sphereGeometry args={[0.23,28,28]}/>
        <meshStandardMaterial
          color={active?item.color:done?"#22c55e":"#94a3b8"}
          emissive={active?item.color:"#000000"}
          emissiveIntensity={active?0.55:0.1}
          transparent
          opacity={0.98}
        />
      </mesh>

      <Html center distanceFactor={11}>
        <div className="pointer-events-none translate-y-14">
          <div className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-md backdrop-blur ${accent.border} ${accent.bg} ${accent.accent}`}>
            {item.title}
          </div>
        </div>
      </Html>
    </group>
  )
}

function SelectedStageOverlay({
  item,
  onOpenRootCause,
  onOpenCapa,
  onOpenClosure
}){
  if(!item) return null

  const accent=getStageSurfaceClasses(item.key,item.done,true)
  const canOpenRoot=item.key==="rootCause"
  const canOpenCapa=item.key==="capa"
  const canOpenClosure=item.key==="closure"

  return(
    <div className="rounded-3xl border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${accent.accent}`}>
            Live Journey Focus
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900">
            {item.title}
          </div>
        </div>

        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wide ${item.done?accent.chip:"bg-slate-100 text-slate-600"}`}>
          {item.done?"ready":"pending"}
        </span>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 text-slate-800">
        {item.description}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {canOpenRoot&&(
          <button
            type="button"
            onClick={onOpenRootCause}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium ${accent.button}`}
          >
            <GitBranch className="h-4 w-4"/>
            Open Root Cause
          </button>
        )}

        {canOpenCapa&&(
          <button
            type="button"
            onClick={onOpenCapa}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium ${accent.button}`}
          >
            <Wrench className="h-4 w-4"/>
            Open CAPA
          </button>
        )}

        {canOpenClosure&&(
          <button
            type="button"
            onClick={onOpenClosure}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium ${accent.button}`}
          >
            <CheckCircle2 className="h-4 w-4"/>
            Open Closure
          </button>
        )}
      </div>
    </div>
  )
}

function ReportJourney3D({
  stageMap,
  onOpenRootCause,
  onOpenCapa,
  onOpenClosure
}){
  const containerRef=useRef(null)
  const[viewportType,setViewportType]=useState(getViewportType())
  const[selectedStageKey,setSelectedStageKey]=useState(stageMap?.[0]?.key||null)
  const[isFullscreen,setIsFullscreen]=useState(false)
  const[fitRequest,setFitRequest]=useState(0)

  useEffect(()=>{
    const handleResize=()=>{
      setViewportType(getViewportType())
    }

    const handleFullscreenChange=()=>{
      setIsFullscreen(Boolean(document.fullscreenElement))
    }

    window.addEventListener("resize",handleResize)
    document.addEventListener("fullscreenchange",handleFullscreenChange)

    return()=>{
      window.removeEventListener("resize",handleResize)
      document.removeEventListener("fullscreenchange",handleFullscreenChange)
    }
  },[])

  useEffect(()=>{
    if(!stageMap?.length) return
    if(!selectedStageKey||!stageMap.some((item)=>item.key===selectedStageKey)){
      setSelectedStageKey(stageMap[0].key)
    }
  },[stageMap,selectedStageKey])

  const positions=useMemo(()=>{
    return JOURNEY_LAYOUT.reduce((acc,item)=>{
      acc[item.key]=item.position
      return acc
    },{})
  },[])

  const selectedStage=useMemo(()=>{
    return stageMap.find((item)=>item.key===selectedStageKey)||stageMap?.[0]||null
  },[stageMap,selectedStageKey])

  const selectedStageLayout=useMemo(()=>{
    return JOURNEY_LAYOUT.find((item)=>item.key===selectedStageKey)||JOURNEY_LAYOUT[0]
  },[selectedStageKey])

  const sceneHeight=isFullscreen
    ?"h-[calc(100vh-250px)]"
    :viewportType==="mobile"
      ?"h-[460px]"
      :viewportType==="tablet"
        ?"h-[540px]"
        :"h-[620px]"

  const cameraMinDistance=viewportType==="mobile"?10:viewportType==="tablet"?9:8
  const cameraMaxDistance=viewportType==="mobile"?24:viewportType==="tablet"?22:20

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

  return(
    <div ref={containerRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm leading-6 text-slate-600">
          Click any report stage below to bring it forward in the 3D journey and inspect its summary like a live investigation cockpit.
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={()=>{
              setSelectedStageKey(stageMap?.[0]?.key||null)
              setFitRequest((prev)=>prev+1)
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Crosshair className="h-4 w-4"/>
            Fit Journey
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {isFullscreen?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}
            {isFullscreen?"Exit Full Screen":"Full Screen"}
          </button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_360px]">
        <div className={`${sceneHeight} overflow-hidden rounded-[28px] border border-slate-200 bg-[radial-gradient(circle_at_top,_#f8fbff,_#eef4ff_45%,_#e2e8f0_100%)] shadow-sm`}>
          <Canvas camera={{position:[0,1.05,14.5],fov:42}}>
            <ambientLight intensity={1.08}/>
            <directionalLight position={[12,10,8]} intensity={1.12}/>
            <directionalLight position={[-8,5,4]} intensity={0.24}/>

            <CameraDirector
              selectedStage={selectedStageKey}
              positions={positions}
              viewportType={viewportType}
              fitRequest={fitRequest}
            />

            <FloatingGrid/>

            {stageMap.map((stage,index)=>{
              const layout=JOURNEY_LAYOUT.find((item)=>item.key===stage.key)||JOURNEY_LAYOUT[index]
              return(
                <JourneyNode3D
                  key={stage.key}
                  item={{...stage,color:layout?.color||"#64748b"}}
                  position={layout?.position||[0,0,0]}
                  active={selectedStageKey===stage.key}
                  done={stage.done}
                  onSelect={()=>setSelectedStageKey(stage.key)}
                />
              )
            })}

            {stageMap.slice(1).map((stage,index)=>{
              const fromKey=stageMap[index]?.key
              const toKey=stage.key
              const active=selectedStageKey===fromKey||selectedStageKey===toKey
              const color=(JOURNEY_LAYOUT.find((item)=>item.key===toKey)||{}).color||"#94a3b8"

              return(
                <JourneyConnector
                  key={`connector-${toKey}`}
                  from={positions[fromKey]||[0,0,0]}
                  to={positions[toKey]||[0,0,0]}
                  color={color}
                  active={active}
                />
              )
            })}

            {selectedStageLayout&&(
              <DataBeam
                from={[
                  selectedStageLayout.position[0]+1.2,
                  selectedStageLayout.position[1]+0.68,
                  selectedStageLayout.position[2]
                ]}
                color={selectedStageLayout.color}
              />
            )}

            <OrbitControls
              enablePan
              enableZoom
              minDistance={cameraMinDistance}
              maxDistance={cameraMaxDistance}
              maxPolarAngle={Math.PI*0.46}
              minPolarAngle={Math.PI*0.2}
            />
          </Canvas>
        </div>

        <SelectedStageOverlay
          item={selectedStage}
          onOpenRootCause={onOpenRootCause}
          onOpenCapa={onOpenCapa}
          onOpenClosure={onOpenClosure}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stageMap.map((stage)=>{
          const accent=getStageSurfaceClasses(stage.key,stage.done,selectedStageKey===stage.key)
          return(
            <button
              key={`rail-${stage.key}`}
              type="button"
              onClick={()=>setSelectedStageKey(stage.key)}
              className={`rounded-2xl border px-4 py-3 text-left shadow-sm transition ${accent.border} ${selectedStageKey===stage.key?accent.bg:"bg-white hover:bg-slate-50"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`text-sm font-semibold ${accent.accent}`}>
                  {stage.title}
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${stage.done?accent.chip:"bg-slate-100 text-slate-600"}`}>
                  {stage.done?"ready":"pending"}
                </span>
              </div>
              <div className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">
                {stage.description}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function ReportPanel({
  summaryData,
  containment,
  investigation,
  rootCause,
  capa,
  closure,
  reportData,
  aiTeachingMode,
  aiGenerated,
  aiBusy,
  aiInfo,
  onGenerateAiDraft,
  onClearAiDraft,
  onDraftClosure,
  onExportPdf,
  exportPdfButton,
  onOpenRootCause,
  onOpenCapa,
  onOpenClosure
}){

  const[evidenceFiles,setEvidenceFiles]=useState([])
  const[evidenceBusy,setEvidenceBusy]=useState(false)
  const[evidenceError,setEvidenceError]=useState("")

  const stageMap=useMemo(()=>{
    return[
      {
        key:"containment",
        title:"Containment",
        icon:ShieldCheck,
        done:getStageCompletion(containment?.initialContainmentAction)||getStageCompletion(containment?.comment),
        description:getSafeText(containment?.initialContainmentAction||containment?.comment,"Immediate containment action pending.")
      },
      {
        key:"investigation",
        title:"Investigation",
        icon:Search,
        done:getStageCompletion(investigation?.problemStatement)&&getStageCompletion(investigation?.actualCause),
        description:getSafeText(investigation?.problemStatement||investigation?.openingComment,"Investigation narrative pending.")
      },
      {
        key:"rootCause",
        title:"Root Cause",
        icon:GitBranch,
        done:getStageCompletion(investigation?.actualCause)||getStageCompletion(rootCause?.why5)||getStageCompletion(rootCause?.fishboneMethod),
        description:getSafeText(investigation?.actualCause||rootCause?.why5||rootCause?.fishboneMethod,"Root cause conclusion pending.")
      },
      {
        key:"capa",
        title:"CAPA",
        icon:Wrench,
        done:getStageCompletion(capa?.correctiveAction)&&getStageCompletion(capa?.preventiveAction),
        description:getSafeText(capa?.correctiveAction||capa?.preventiveAction,"CAPA actions pending.")
      },
      {
        key:"closure",
        title:"Closure",
        icon:CheckCircle2,
        done:getStageCompletion(closure?.finalClosureNote)||getStageCompletion(closure?.closureComment),
        description:getSafeText(closure?.finalClosureNote||closure?.closureComment,"Closure narrative pending.")
      }
    ]
  },[containment,investigation,rootCause,capa,closure])

  const stageCompletionCount=stageMap.filter((item)=>item.done).length
  const stageCompletionPercent=Math.round((stageCompletionCount/stageMap.length)*100)

  const reportReadiness=useMemo(()=>{
    if(stageCompletionPercent===100){
      return{
        label:"Report Ready",
        className:"border-emerald-200 bg-emerald-50 text-emerald-700"
      }
    }

    if(stageCompletionPercent>=60){
      return{
        label:"Draft In Progress",
        className:"border-amber-200 bg-amber-50 text-amber-700"
      }
    }

    return{
      label:"Data Still Building",
      className:"border-sky-200 bg-sky-50 text-sky-700"
    }
  },[stageCompletionPercent])

  const effectTitle=useMemo(()=>{
    return getSafeText(
      investigation?.problemStatement||
      investigation?.openingComment||
      summaryData?.eventMessage,
      "Environmental deviation under investigation"
    )
  },[investigation,summaryData])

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
      setEvidenceError(err?.message||"Failed to load CAPA evidence.")
      setEvidenceFiles([])
    }finally{
      setEvidenceBusy(false)
    }
  },[evidenceFolder])

  useEffect(()=>{
    loadEvidenceFiles()
  },[loadEvidenceFiles])

  const handleOpenEvidenceFile=useCallback(async(fileName)=>{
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
      capa?.manualStage&&`Manual stage: ${formatLabel(capa.manualStage)}`,
      capa?.roleView&&`Role view: ${formatLabel(capa.roleView)}`,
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

  return(
    <div className="space-y-4">
      <div className="rounded-[32px] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ReportBadge className={reportReadiness.className}>
                {reportReadiness.label}
              </ReportBadge>

              {aiGenerated&&(
                <ReportBadge className="border-sky-200 bg-sky-50 text-sky-700">
                  AI Draft generated — review before export
                </ReportBadge>
              )}

              {aiTeachingMode&&(
                <ReportBadge className="border-amber-200 bg-amber-50 text-amber-800">
                  <GraduationCap className="mr-1 h-3.5 w-3.5"/>
                  Guided report mode
                </ReportBadge>
              )}
            </div>

            <div className="mt-4 flex items-start gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <img
                  src={DIGITIZERX_LOGO_URL}
                  alt="DigitizerX"
                  className="h-11 w-11 object-contain"
                />
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-600">
                  DigitizerX Investigation Report
                </div>
                <h2 className="mt-1 text-2xl font-semibold text-slate-900">
                  Professional Deviation Report Workspace
                </h2>
                <div className="mt-2 text-sm leading-7 text-slate-600">
                  A pharma-grade, executive-style report that consolidates event context, containment, investigation, root cause, CAPA, closure verification, and final conclusions into one structured narrative.
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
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
              {aiBusy?<Loader2 className="h-4 w-4 animate-spin"/>:<Sparkles className="h-4 w-4"/>}
              Generate AI Summary
            </button>

            <button
              type="button"
              onClick={onDraftClosure}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4"/>
              Draft Closure Note
            </button>

            {exportPdfButton||(
               <button
                type="button"
                onClick={onExportPdf}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4"/>
                Export PDF
              </button>
             )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Deviation No" value={getSafeText(summaryData?.deviationNo,"Pending generation")} accent="text-red-700"/>
          <MetricCard label="Investigation Ref" value={getSafeText(summaryData?.investigationRef,"Pending generation")} accent="text-sky-700"/>
          <MetricCard label="CAPA Ref" value={getSafeText(summaryData?.capaRef,"Pending generation")} accent="text-amber-700"/>
          <MetricCard label="Current Status" value={getSafeText(summaryData?.eventStatus,"Under Investigation")} accent="text-violet-700"/>
          <MetricCard label="Report Completion" value={`${stageCompletionPercent}%`} accent="text-emerald-700"/>
        </div>
      </div>

      <SectionCard title="3D Report Journey" icon={FileBadge2} accent="text-sky-700">
        <ReportJourney3D
          stageMap={stageMap}
          onOpenRootCause={onOpenRootCause}
          onOpenCapa={onOpenCapa}
          onOpenClosure={onOpenClosure}
        />
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <div className="space-y-4">
          <SectionCard title="Event & Technical Context" icon={Activity} accent="text-cyan-700">
            <div className="grid gap-4 md:grid-cols-2">
              <MetricCard label="Room ID" value={getSafeText(summaryData?.roomId)} accent="text-slate-900"/>
              <MetricCard label="Sensor ID" value={getSafeText(summaryData?.sensorId)} accent="text-slate-900"/>
              <MetricCard label="Event UID" value={getSafeText(summaryData?.eventUid)} accent="text-slate-900"/>
              <MetricCard label="Opened At" value={formatDateTime(summaryData?.openedAt)} accent="text-slate-900"/>
              <MetricCard label="Alert Type" value={formatLabel(summaryData?.alertType)} accent="text-red-700"/>
              <MetricCard label="Alert Severity" value={formatLabel(summaryData?.alertSeverity)} accent="text-red-700"/>
              <MetricCard label="Actual Value" value={formatValueWithUnit(summaryData?.actualValue,summaryData?.actualUnit)} accent="text-slate-900"/>
              <MetricCard label="Limit Value" value={formatValueWithUnit(summaryData?.limitValue,summaryData?.limitUnit)} accent="text-slate-900"/>
              <MetricCard label="Temperature" value={summaryData?.eventTemperature!=null?`${summaryData.eventTemperature} °C`:"—"} accent="text-slate-900"/>
              <MetricCard label="Humidity" value={summaryData?.eventHumidity!=null?`${summaryData.eventHumidity} %`:"—"} accent="text-slate-900"/>
              <MetricCard label="Differential Pressure" value={summaryData?.eventDifferentialPressure!=null?`${summaryData.eventDifferentialPressure} Pa`:"—"} accent="text-slate-900"/>
              <MetricCard label="Assigned Department" value={getSafeText(summaryData?.assignedDepartment||investigation?.assignedDepartment)} accent="text-slate-900"/>
            </div>
          </SectionCard>

          <SectionCard title="Event Message / Effect Statement" icon={FileText} accent="text-cyan-700">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-sm leading-7 text-slate-800">
                {effectTitle}
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Executive Report Narrative" icon={Sparkles} accent="text-violet-700">
            <div className="grid gap-3">
              <NarrativeBlock label="Executive Summary" text={derivedReportNarrative.executiveSummary}/>
              <NarrativeBlock label="Chronology" text={derivedReportNarrative.chronology}/>
              <NarrativeBlock label="Impact Conclusion" text={derivedReportNarrative.impactConclusion}/>
              <NarrativeBlock label="Root Cause Conclusion" text={derivedReportNarrative.rootCauseConclusion}/>
              <NarrativeBlock label="CAPA Summary" text={derivedReportNarrative.capaSummary}/>
              <NarrativeBlock label="Closure Summary" text={derivedReportNarrative.closureSummary}/>
            </div>

            {aiInfo&&(
              <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm leading-7 text-sky-800">
                {aiInfo}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Containment Summary" icon={ShieldCheck} accent="text-amber-700">
          <div className="grid gap-3">
            <NarrativeBlock label="Initial Containment Action" text={containment?.initialContainmentAction}/>
            <NarrativeBlock label="Containment Comment" text={containment?.comment}/>
            <div className="grid gap-2 sm:grid-cols-2">
              <MetricCard label="Door Closure Checked" value={containment?.doorClosureChecked?"Yes":"No"}/>
              <MetricCard label="AHU Checked" value={containment?.ahuChecked?"Yes":"No"}/>
              <MetricCard label="Pressure Cascade Checked" value={containment?.pressureCascadeChecked?"Yes":"No"}/>
              <MetricCard label="Supervisor Informed" value={containment?.supervisorInformed?"Yes":"No"}/>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Investigation Summary" icon={Search} accent="text-sky-700">
          <div className="grid gap-3">
            <NarrativeBlock label="Opening Comment" text={investigation?.openingComment}/>
            <NarrativeBlock label="Problem Statement" text={investigation?.problemStatement}/>
            <NarrativeBlock label="Impact Assessment" text={investigation?.impactAssessment}/>
            <NarrativeBlock
              label="Area / Product / Batch Impact"
              text={[
                getSafeText(investigation?.areaImpact,"No area impact noted."),
                getSafeText(investigation?.productImpact,"No product impact noted."),
                getSafeText(investigation?.batchImpact,"No batch impact noted.")
              ].join(" ")}
            />
          </div>
        </SectionCard>

        <SectionCard title="Root Cause Summary" icon={GitBranch} accent="text-violet-700">
          <div className="grid gap-3">
            <MetricCard label="Method Type" value={getSafeText(rootCause?.methodType,"5whys")} accent="text-violet-700"/>
            <NarrativeBlock label="Actual Cause" text={investigation?.actualCause}/>
            <NarrativeBlock label="5 Whys Root" text={rootCause?.why5}/>
            <NarrativeBlock label="Fishbone Pathway" text={rootCause?.fishboneMethod}/>
            <NarrativeBlock label="Evidence Notes" text={rootCause?.evidenceNotes}/>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={onOpenRootCause}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-700 hover:bg-violet-100"
            >
              <GitBranch className="h-4 w-4"/>
              Review Root Cause Room
            </button>
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="CAPA Summary" icon={Wrench} accent="text-teal-700">
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <MetricCard label="CAPA Owner" value={getSafeText(capa?.owner,"Unassigned")} accent="text-teal-700"/>
              <MetricCard label="Due Date" value={getSafeText(capa?.dueDate,"Pending")} accent="text-slate-900"/>
              <MetricCard label="Completion Date" value={getSafeText(capa?.completionDate,"Pending")} accent="text-slate-900"/>
              <MetricCard
                label="Effectiveness Required"
                value={capa?.effectivenessRequired?"Yes":"No"}
                accent={capa?.effectivenessRequired?"text-amber-700":"text-slate-700"}
              />
              <MetricCard label="Effectiveness Review Date" value={getSafeText(capa?.effectivenessReviewDate,"Pending")} accent="text-slate-900"/>
              <MetricCard label="Effectiveness Result" value={formatLabel(capa?.effectivenessResult||"pending")} accent="text-teal-700"/>
              <MetricCard label="Manual Stage" value={getSafeText(formatLabel(capa?.manualStage),"Not set")} accent="text-slate-900"/>
              <MetricCard label="Role View" value={getSafeText(formatLabel(capa?.roleView),"Not set")} accent="text-slate-900"/>
            </div>

            <NarrativeBlock label="Corrective Action" text={capa?.correctiveAction}/>
            <NarrativeBlock label="Preventive Action" text={capa?.preventiveAction}/>
            <NarrativeBlock label="Effectiveness Criteria" text={capa?.effectivenessCriteria}/>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4 text-teal-600"/>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    CAPA Evidence
                  </div>
                </div>

                <div className="text-xs font-medium text-slate-500">
                  {evidenceBusy?"Loading...":`${evidenceFiles.length} file(s)`}
                </div>
              </div>

              {evidenceError&&(
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {evidenceError}
                </div>
              )}

              <div className="mt-3 grid gap-3">
                {evidenceBusy?(
                  <div className="rounded-xl border border-slate-200 bg-white px-4 py-4 text-sm text-slate-500">
                    Loading CAPA evidence...
                  </div>
                ):evidenceFiles.length===0?(
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-4 text-sm text-slate-500">
                    No CAPA evidence uploaded yet.
                  </div>
                ):(
                  evidenceFiles.map((file)=>(
                    <EvidenceFileCard
                      key={file.id||file.name}
                      file={file}
                      onOpen={()=>handleOpenEvidenceFile(file.name)}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={onOpenCapa}
              className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
            >
              <Wrench className="h-4 w-4"/>
              Review CAPA Control Room
            </button>
          </div>
        </SectionCard>

        <SectionCard title="Closure Verification Summary" icon={CheckCircle2} accent="text-emerald-700">
          <div className="grid gap-3">
            <MetricCard label="Normalized At" value={getSafeText(closure?.normalizedAt,"Pending")} accent="text-slate-900"/>
            <MetricCard label="Normalized Value" value={getSafeText(closure?.normalizedValue,"Pending")} accent="text-emerald-700"/>
            <MetricCard label="Investigation Completed By" value={getSafeText(closure?.investigationCompletedBy,"Pending")} accent="text-slate-900"/>
            <MetricCard label="QA Approved By" value={getSafeText(closure?.qaApprovedBy,"Pending")} accent="text-violet-700"/>
            <MetricCard label="Closure Category" value={getSafeText(closure?.closureCategory,"Closed")} accent="text-emerald-700"/>
            <MetricCard label="Final Disposition" value={getSafeText(closure?.finalDisposition,"Accepted")} accent="text-emerald-700"/>
            <NarrativeBlock label="Final Closure Note" text={closure?.finalClosureNote}/>
            <NarrativeBlock label="Lesson Learned" text={closure?.lessonLearned}/>
            <NarrativeBlock label="Closure Comment" text={closure?.closureComment}/>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={onOpenClosure}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-4 w-4"/>
              Review Closure Verification Room
            </button>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Evidence Register" icon={Paperclip} accent="text-teal-700">
        <div className="grid gap-3">
          {evidenceError&&(
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {evidenceError}
            </div>
          )}

          {evidenceBusy?(
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-500">
              Loading CAPA evidence...
            </div>
          ):evidenceFiles.length===0?(
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-500">
              No evidence uploaded for this deviation.
            </div>
          ):(
            evidenceFiles.map((file)=>(
              <EvidenceFileCard
                key={file.id||file.name}
                file={file}
                onOpen={()=>handleOpenEvidenceFile(file.name)}
              />
            ))
          )}
        </div>
      </SectionCard>

      <SectionCard title="Report Certification Footer" icon={ClipboardCheck} accent="text-slate-700">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Prepared In" value="DigitizerX Investigation Workspace"/>
          <MetricCard label="Report Type" value="Pharma Deviation Investigation Report"/>
          <MetricCard label="Quality Style" value="GMP / CAPA / RCA Integrated"/>
          <MetricCard label="Branding" value="DigitizerX Professional Report"/>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 text-slate-700">
          This report consolidates event context, containment, investigation, root cause review, CAPA planning, closure verification, and final narrative into a single professional DigitizerX report layout suitable for QA review, management visibility, and PDF export preparation.
        </div>
      </SectionCard>
    </div>
  )
}