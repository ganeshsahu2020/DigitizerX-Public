import React,{useEffect,useMemo,useRef,useState}from"react"
import {Canvas,useFrame,useThree}from"@react-three/fiber"
import {Html,OrbitControls}from"@react-three/drei"
import {
  Activity,
  Maximize2,
  Minimize2,
  Network,
  GitBranch,
  Crosshair,
  FileText,
  Clock3
}from"lucide-react"
import FiveWhysScene from"./FiveWhysScene"
import FishboneScene from"./FishboneScene"
import EvidenceDrawer from"./EvidenceDrawer"
import RcaFocusToolbar from"./RcaFocusToolbar"

const FISHBONE_LAYOUT=[
  {key:"fishboneMan",label:"Man",position:[-5.8,2.4,0]},
  {key:"fishboneMachine",label:"Machine",position:[-3.3,1.15,1.2]},
  {key:"fishboneMethod",label:"Method",position:[0,2.4,0]},
  {key:"fishboneMaterial",label:"Material",position:[2.9,1.15,-1.2]},
  {key:"fishboneMeasurement",label:"Measurement",position:[5.6,2.4,0]},
  {key:"fishboneEnvironment",label:"Environment",position:[0,-2.5,0]}
]

const FIVE_WHYS_LAYOUT=[
  {key:"why1",label:"Why 1",position:[-4.8,1.2,0]},
  {key:"why2",label:"Why 2",position:[-2.4,0.35,0]},
  {key:"why3",label:"Why 3",position:[0,-0.5,0]},
  {key:"why4",label:"Why 4",position:[2.4,-1.35,0]},
  {key:"why5",label:"Why 5",position:[4.8,-2.2,0]}
]

const getNodeTitle=(nodeKey)=>{
  if(!nodeKey) return "No node selected"

  const map={
    effect:"Effect",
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

  return map[nodeKey]||nodeKey
}

const getNodeHint=(nodeKey)=>{
  if(!nodeKey){
    return "Select any RCA node to inspect context."
  }

  if(nodeKey==="effect"){
    return "This is the primary deviation effect being investigated."
  }

  if(nodeKey.startsWith("why")){
    return "This node belongs to the 5 Whys chain and should move from symptom toward systemic cause."
  }

  if(nodeKey.startsWith("fishbone")){
    return "This node belongs to the Fishbone branch and captures category-based contributors."
  }

  if(nodeKey==="timelineNotes"){
    return "Timeline should describe before, during, and after the excursion."
  }

  if(nodeKey==="evidenceNotes"){
    return "Evidence should reference EMS/BMS trends, access logs, maintenance records, and verification notes."
  }

  return "Select any RCA node to inspect context."
}

const getNodeType=(nodeKey)=>{
  if(!nodeKey) return "default"
  if(nodeKey.startsWith("why")) return "why"
  if(nodeKey.startsWith("fishbone")) return "fishbone"
  if(nodeKey==="evidenceNotes") return "evidence"
  if(nodeKey==="timelineNotes") return "timeline"
  if(nodeKey==="effect") return "effect"
  return "default"
}

const getTrailPalette=(nodeKey)=>{
  const type=getNodeType(nodeKey)

  switch(type){
    case "why":
      return{
        border:"border-violet-200",
        bg:"bg-violet-50/80",
        text:"text-violet-700",
        icon:"text-violet-600",
        solid:"#8b5cf6"
      }
    case "fishbone":
      return{
        border:"border-cyan-200",
        bg:"bg-cyan-50/80",
        text:"text-cyan-700",
        icon:"text-cyan-600",
        solid:"#06b6d4"
      }
    case "evidence":
      return{
        border:"border-teal-200",
        bg:"bg-teal-50/80",
        text:"text-teal-700",
        icon:"text-teal-600",
        solid:"#14b8a6"
      }
    case "timeline":
      return{
        border:"border-sky-200",
        bg:"bg-sky-50/80",
        text:"text-sky-700",
        icon:"text-sky-600",
        solid:"#0ea5e9"
      }
    case "effect":
      return{
        border:"border-rose-200",
        bg:"bg-rose-50/80",
        text:"text-rose-700",
        icon:"text-rose-600",
        solid:"#f43f5e"
      }
    default:
      return{
        border:"border-slate-200",
        bg:"bg-slate-50/80",
        text:"text-slate-700",
        icon:"text-slate-600",
        solid:"#64748b"
      }
  }
}

const getTrailIcon=(nodeKey)=>{
  const type=getNodeType(nodeKey)

  switch(type){
    case "why":
      return GitBranch
    case "fishbone":
      return Network
    case "evidence":
      return FileText
    case "timeline":
      return Clock3
    case "effect":
      return Crosshair
    default:
      return Crosshair
  }
}

const getPulseColor=(nodeKey)=>{
  return getTrailPalette(nodeKey).solid
}

const getContentLengthScore=(nodeKey,rootCause,effectTitle)=>{
  if(nodeKey==="effect"){
    return String(effectTitle||"").trim().length
  }

  const text=rootCause?.[nodeKey]
  return String(text||"").trim().length
}

const getVerticalLiftByTextLength=(length)=>{
  if(length>260) return 1.55
  if(length>180) return 1.35
  if(length>110) return 1.15
  if(length>60) return 1.0
  return 0.82
}

function CameraDirector({targetPosition,cameraMode,sceneMode,fitRequest}){
  const{camera}=useThree()

  useEffect(()=>{
    if(cameraMode==="focus"&&targetPosition){
      camera.position.set(
        targetPosition[0],
        targetPosition[1]+0.6,
        targetPosition[2]+3.6
      )
      camera.lookAt(targetPosition[0],targetPosition[1],targetPosition[2])
      return
    }

    if(sceneMode==="fishbone"){
      camera.position.set(0,0,12.5)
      camera.lookAt(0,0,0)
      return
    }

    camera.position.set(0,0,11.5)
    camera.lookAt(0,0,0)
  },[camera,targetPosition,cameraMode,sceneMode])

  useEffect(()=>{
    if(!fitRequest) return

    if(sceneMode==="fishbone"){
      camera.position.set(0,0,13.8)
      camera.lookAt(0,0,0)
      return
    }

    camera.position.set(0,0,12.4)
    camera.lookAt(0,-0.4,0)
  },[fitRequest,camera,sceneMode])

  return null
}

const getToastOffset=(nodeKey,sceneMode,rootCause,effectTitle)=>{
  const contentLength=getContentLengthScore(nodeKey,rootCause,effectTitle)
  const verticalLift=getVerticalLiftByTextLength(contentLength)

  switch(nodeKey){
    case "effect":
      return {x:0,y:verticalLift+0.18,z:0}
    case "why1":
      return {x:-1.25,y:verticalLift,z:0}
    case "why2":
      return {x:-1.15,y:verticalLift,z:0}
    case "why3":
      return {x:0,y:verticalLift+0.06,z:0}
    case "why4":
      return {x:1.15,y:verticalLift,z:0}
    case "why5":
      return {x:1.25,y:verticalLift,z:0}
    case "fishboneMan":
      return {x:-1.15,y:verticalLift,z:0}
    case "fishboneMachine":
      return {x:-1.05,y:verticalLift,z:0}
    case "fishboneMethod":
      return {x:0,y:verticalLift+0.08,z:0}
    case "fishboneMaterial":
      return {x:1.05,y:verticalLift,z:0}
    case "fishboneMeasurement":
      return {x:1.15,y:verticalLift,z:0}
    case "fishboneEnvironment":
      return {x:0,y:verticalLift+0.08,z:0}
    case "timelineNotes":
      return {x:1.25,y:verticalLift,z:0}
    case "evidenceNotes":
      return sceneMode==="fishbone"
        ?{x:1.2,y:verticalLift,z:0}
        :{x:1.25,y:verticalLift,z:0}
    default:
      return {x:0,y:verticalLift,z:0}
  }
}

const getToastAnchorClass=(nodeKey)=>{
  if(!nodeKey) return "translate-x-0"

  if([
    "why1",
    "why2",
    "fishboneMan",
    "fishboneMachine"
  ].includes(nodeKey)){
    return "-translate-x-1/2"
  }

  if([
    "why4",
    "why5",
    "fishboneMaterial",
    "fishboneMeasurement",
    "timelineNotes",
    "evidenceNotes"
  ].includes(nodeKey)){
    return "translate-x-1/2"
  }

  return "translate-x-0"
}

function FocusToast3D({
  toastState,
  sceneMode,
  rootCause,
  effectTitle
}){
  const groupRef=useRef(null)
  const[displayState,setDisplayState]=useState(toastState)

  useEffect(()=>{
    if(toastState?.visible){
      setDisplayState(toastState)
    }
  },[toastState])

  useFrame(()=>{
    if(!groupRef.current||!displayState?.visible) return

    const target=displayState.currentPosition||[0,0,0]
    const previous=displayState.previousPosition||target
    const progress=displayState.progress ?? 1

    const blended=[
      previous[0]+((target[0]-previous[0])*progress),
      previous[1]+((target[1]-previous[1])*progress),
      previous[2]+((target[2]-previous[2])*progress)
    ]

    groupRef.current.position.set(blended[0],blended[1],blended[2])
  })

  if(!displayState?.visible||!displayState?.nodeKey||!displayState?.currentPosition){
    return null
  }

  const palette=getTrailPalette(displayState.nodeKey)
  const ToastIcon=getTrailIcon(displayState.nodeKey)

  const offset=getToastOffset(
    displayState.nodeKey,
    sceneMode,
    rootCause,
    effectTitle
  )

  const previousBase=displayState.previousPosition||displayState.currentPosition
  const previousNodeKey=displayState.previousNodeKey||displayState.nodeKey
  const previousOffset=getToastOffset(
    previousNodeKey,
    sceneMode,
    rootCause,
    effectTitle
  )

  const previousPosition=[
    previousBase[0]+previousOffset.x,
    previousBase[1]+previousOffset.y,
    previousBase[2]+previousOffset.z
  ]

  const progress=displayState.progress ?? 1
  const opacity=Math.max(0,Math.min(1,displayState.opacity ?? 1))
  const trailOpacity=Math.max(0,Math.min(0.5,(1-progress)*0.5))
  const trailStretch=1+((1-progress)*0.06)
  const anchorClass=getToastAnchorClass(displayState.nodeKey)

  return(
    <group ref={groupRef} position={previousPosition}>
      {progress<0.98&&(
        <Html center distanceFactor={10}>
          <div className={`pointer-events-none ${anchorClass}`}>
            <div
              className={`rounded-full border px-4 py-2 text-xs font-semibold shadow-md backdrop-blur ${palette.border} ${palette.bg} ${palette.text}`}
              style={{
                opacity:trailOpacity,
                transform:`scale(${trailStretch})`
              }}
            >
              <div className="inline-flex items-center gap-2 whitespace-nowrap">
                <ToastIcon className={`h-3.5 w-3.5 ${palette.icon}`}/>
                {displayState.message}
              </div>
            </div>
          </div>
        </Html>
      )}

      <Html center distanceFactor={10}>
        <div className={`pointer-events-none ${anchorClass}`}>
          <div
            className={`rounded-full border px-4 py-2 text-xs font-semibold shadow-lg backdrop-blur transition-transform duration-150 ${palette.border} bg-white/95 ${palette.text}`}
            style={{
              opacity,
              transform:`scale(${0.96+(progress*0.04)})`
            }}
          >
            <div className="inline-flex items-center gap-2 whitespace-nowrap">
              <ToastIcon className={`h-3.5 w-3.5 ${palette.icon}`}/>
              {displayState.message}
            </div>
          </div>
        </div>
      </Html>
    </group>
  )
}

function WorkspaceHud({
  selectedNode,
  selectedNodeText,
  effectTitle,
  sceneMode
}){
  return(
    <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          3D Investigation Workspace
        </div>

        <div className="mt-2 text-xs leading-6 text-slate-600">
          Use the workspace to inspect root-cause logic without mixing RCA methods. Fishbone and 5 Whys render as separate visual modes for cleaner review and easier deviation traceability.
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Current Effect
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {effectTitle}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Scene Mode
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {sceneMode==="fishbone"?"Fishbone Workspace":"5 Whys Workspace"}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm">
        <div className="text-sm font-semibold text-slate-900">
          Selected Node
        </div>

        <div className="mt-3 text-xs text-slate-500">
          {getNodeTitle(selectedNode)}
        </div>

        <div className="mt-2 text-sm text-slate-800">
          {selectedNodeText?.trim()||"Click a node to inspect the current RCA content."}
        </div>

        <div className="mt-3 text-xs leading-6 text-slate-500">
          {getNodeHint(selectedNode)}
        </div>
      </div>
    </div>
  )
}

function SceneModeButton({active,onClick,icon:Icon,label}){
  return(
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
        active
          ?"bg-slate-900 text-white"
          :"border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      <Icon className="h-4 w-4"/>
      {label}
    </button>
  )
}

export default function RootCauseWorkspace3D({
  rootCause,
  setRootCause,
  aiTeachingMode,
  selectedNode,
  setSelectedNode,
  auditTrailOpen,
  selectedNodeText=""
}){
  const orbitRef=useRef(null)
  const containerRef=useRef(null)

  const[cameraMode,setCameraMode]=useState("home")
  const[internalAuditOpen,setInternalAuditOpen]=useState(Boolean(auditTrailOpen))
  const[sceneMode,setSceneMode]=useState("fishbone")
  const[isFullscreen,setIsFullscreen]=useState(false)
  const[fitRequest,setFitRequest]=useState(0)
  const[pulseNodeKey,setPulseNodeKey]=useState(null)
  const[focusJumpToken,setFocusJumpToken]=useState(0)
  const[toastState,setToastState]=useState({
    visible:false,
    message:"",
    nodeKey:null,
    previousNodeKey:null,
    currentPosition:null,
    previousPosition:null,
    progress:1,
    opacity:1
  })

  useEffect(()=>{
    setInternalAuditOpen(Boolean(auditTrailOpen))
  },[auditTrailOpen])

  useEffect(()=>{
    if(selectedNode){
      setInternalAuditOpen(true)
    }
  },[selectedNode])

  useEffect(()=>{
    const handleFullscreenChange=()=>{
      setIsFullscreen(Boolean(document.fullscreenElement))
    }

    document.addEventListener("fullscreenchange",handleFullscreenChange)
    return()=>document.removeEventListener("fullscreenchange",handleFullscreenChange)
  },[])

  useEffect(()=>{
    if(selectedNode&&selectedNode.startsWith("fishbone")){
      setSceneMode("fishbone")
      return
    }

    if(selectedNode&&(
      selectedNode.startsWith("why")||
      selectedNode==="timelineNotes"||
      selectedNode==="evidenceNotes"
    )){
      setSceneMode("fivewhys")
    }
  },[selectedNode])

  const effectTitle=useMemo(()=>{
    return rootCause?.why1?.trim()||"Environmental deviation under investigation"
  },[rootCause])

  const nodePositions=useMemo(()=>{
    const map={
      effect:sceneMode==="fishbone"?[6.2,0,0]:[0,2.6,0],
      timelineNotes:[0,-3.7,0],
      evidenceNotes:[0,-3.7,0]
    }

    FISHBONE_LAYOUT.forEach((item)=>{
      map[item.key]=item.position
    })

    FIVE_WHYS_LAYOUT.forEach((item)=>{
      map[item.key]=item.position
    })

    return map
  },[sceneMode])

  const pulseColorMap=useMemo(()=>{
    const map={}
    Object.keys(nodePositions).forEach((nodeKey)=>{
      map[nodeKey]=getPulseColor(nodeKey)
    })
    return map
  },[nodePositions])

  const targetPosition=useMemo(()=>{
    if(cameraMode==="focus"&&selectedNode&&nodePositions[selectedNode]){
      return nodePositions[selectedNode]
    }

    return [0,0,0]
  },[cameraMode,selectedNode,nodePositions])

  useEffect(()=>{
    if(!selectedNode) return

    const currentPosition=nodePositions[selectedNode]||null
    if(!currentPosition) return

    setPulseNodeKey(selectedNode)
    setFocusJumpToken((prev)=>prev+1)

    setToastState((prev)=>({
      visible:true,
      message:`Focused: ${getNodeTitle(selectedNode)}`,
      nodeKey:selectedNode,
      previousNodeKey:prev.nodeKey||selectedNode,
      currentPosition,
      previousPosition:prev.currentPosition||currentPosition,
      progress:0,
      opacity:1
    }))

    const pulseTimer=setTimeout(()=>{
      setPulseNodeKey((prev)=>(prev===selectedNode?null:prev))
    },900)

    let frameId=null
    let startTime=null
    const motionDuration=260
    const fadeStart=1050
    const fadeDuration=320

    const animate=(timestamp)=>{
      if(startTime===null){
        startTime=timestamp
      }

      const elapsed=timestamp-startTime
      const motionProgress=Math.min(1,elapsed/motionDuration)

      setToastState((prev)=>{
        if(!prev.visible) return prev

        const nextOpacity=elapsed<fadeStart
          ?1
          :Math.max(0,1-((elapsed-fadeStart)/fadeDuration))

        return{
          ...prev,
          progress:motionProgress,
          opacity:nextOpacity
        }
      })

      if(elapsed<(fadeStart+fadeDuration)){
        frameId=requestAnimationFrame(animate)
      }else{
        setToastState((prev)=>({
          ...prev,
          visible:false,
          opacity:0,
          progress:1
        }))
      }
    }

    frameId=requestAnimationFrame(animate)

    return()=>{
      clearTimeout(pulseTimer)
      if(frameId){
        cancelAnimationFrame(frameId)
      }
    }
  },[selectedNode,nodePositions])

  const handleHome=()=>{
    setCameraMode("home")
    setSelectedNode(null)
    if(orbitRef.current){
      orbitRef.current.reset()
    }
  }

  const handleResetCamera=()=>{
    setCameraMode("home")
    if(orbitRef.current){
      orbitRef.current.reset()
    }
  }

  const handleFitScene=()=>{
    setCameraMode("home")
    setSelectedNode(null)
    setFitRequest((prev)=>prev+1)
    if(orbitRef.current){
      orbitRef.current.reset()
    }
  }

  const handleToggleAudit=()=>{
    setInternalAuditOpen((prev)=>!prev)
  }

  const handleSelectNode=(nodeKey)=>{
    setSelectedNode(nodeKey)
    setInternalAuditOpen(true)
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

  const workspaceHeight=isFullscreen?"h-[calc(100vh-220px)]":"h-[820px]"

  return(
    <div className="space-y-4">
      <WorkspaceHud
        selectedNode={selectedNode}
        selectedNodeText={selectedNodeText}
        effectTitle={effectTitle}
        sceneMode={sceneMode}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <RcaFocusToolbar
            focusMode={cameraMode==="focus"}
            setFocusMode={(updater)=>{
              const next=typeof updater==="function"
                ?updater(cameraMode==="focus")
                :updater
              setCameraMode(next?"focus":"home")
            }}
            onHome={handleHome}
            onResetCamera={handleResetCamera}
            onFitScene={handleFitScene}
            auditTrailOpen={internalAuditOpen}
            onToggleAudit={handleToggleAudit}
          />

          <SceneModeButton
            active={sceneMode==="fishbone"}
            onClick={()=>{
              setSceneMode("fishbone")
              handleFitScene()
            }}
            icon={Network}
            label="Fishbone View"
          />

          <SceneModeButton
            active={sceneMode==="fivewhys"}
            onClick={()=>{
              setSceneMode("fivewhys")
              handleFitScene()
            }}
            icon={GitBranch}
            label="5 Whys View"
          />

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {isFullscreen?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}
            {isFullscreen?"Exit Full Screen":"Full Screen"}
          </button>
        </div>

        {aiTeachingMode&&(
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            <Activity className="h-4 w-4"/>
            Teaching mode active in workspace
          </div>
        )}
      </div>

      <div
        ref={containerRef}
        className={`grid gap-4 ${internalAuditOpen?"xl:grid-cols-[minmax(0,1fr)_360px]":"grid-cols-1"}`}
      >
        <div className={`${workspaceHeight} overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_top,_#f8fbff,_#eef4ff_45%,_#e2e8f0_100%)] shadow-sm`}>
          <Canvas camera={{position:[0,0,12.5],fov:42}}>
            <ambientLight intensity={1.1}/>
            <directionalLight position={[10,8,6]} intensity={1.2}/>
            <directionalLight position={[-8,-5,4]} intensity={0.28}/>

            <CameraDirector
              targetPosition={targetPosition}
              cameraMode={cameraMode}
              sceneMode={sceneMode}
              fitRequest={fitRequest}
            />

            <FocusToast3D
              toastState={toastState}
              sceneMode={sceneMode}
              rootCause={rootCause}
              effectTitle={effectTitle}
            />

            {sceneMode==="fishbone"&&(
              <FishboneScene
                rootCause={rootCause}
                selectedNode={selectedNode}
                setSelectedNode={handleSelectNode}
                effectTitle={effectTitle}
                categoryLayout={FISHBONE_LAYOUT}
                pulseNodeKey={pulseNodeKey}
                pulseColorMap={pulseColorMap}
                getPulseColor={getPulseColor}
                focusJumpToken={focusJumpToken}
              />
            )}

            {sceneMode==="fivewhys"&&(
              <FiveWhysScene
                rootCause={rootCause}
                selectedNode={selectedNode}
                setSelectedNode={handleSelectNode}
                whyLayout={FIVE_WHYS_LAYOUT}
                effectTitle={effectTitle}
                pulseNodeKey={pulseNodeKey}
                pulseColorMap={pulseColorMap}
                getPulseColor={getPulseColor}
                focusJumpToken={focusJumpToken}
              />
            )}

            <OrbitControls
              ref={orbitRef}
              enablePan
              enableZoom
              minDistance={6}
              maxDistance={22}
              maxPolarAngle={Math.PI*0.88}
            />
          </Canvas>
        </div>

        <EvidenceDrawer
          auditTrailOpen={internalAuditOpen}
          selectedNode={selectedNode}
          selectedNodeText={selectedNodeText}
          rootCause={rootCause}
          setRootCause={setRootCause}
        />
      </div>
    </div>
  )
}