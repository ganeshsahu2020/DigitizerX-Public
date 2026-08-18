import React,{useEffect,useRef,useState}from"react"
import {useFrame}from"@react-three/fiber"
import {Html,Line}from"@react-three/drei"

const getCardWidthClass=(text,label="")=>{
  const length=`${label} ${text||""}`.trim().length

  if(length>220) return "w-72"
  if(length>150) return "w-64"
  if(length>90) return "w-56"
  return "w-48"
}

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value))
const lerp=(start,end,t)=>start+((end-start)*t)

const hexToRgb=(hex)=>{
  const normalized=String(hex||"").replace("#","").trim()
  const safe=normalized.length===3
    ?normalized.split("").map((char)=>`${char}${char}`).join("")
    :normalized.padStart(6,"0").slice(0,6)

  const intValue=parseInt(safe,16)

  return{
    r:(intValue>>16)&255,
    g:(intValue>>8)&255,
    b:intValue&255
  }
}

const mixHexColors=(from,to,amount)=>{
  const t=clamp(amount,0,1)
  const start=hexToRgb(from)
  const end=hexToRgb(to)

  const r=Math.round(lerp(start.r,end.r,t))
  const g=Math.round(lerp(start.g,end.g,t))
  const b=Math.round(lerp(start.b,end.b,t))

  return `#${[r,g,b].map((value)=>value.toString(16).padStart(2,"0")).join("")}`
}

const lerpPoint=(from,to,t)=>[
  lerp(from[0],to[0],t),
  lerp(from[1],to[1],t),
  lerp(from[2],to[2],t)
]

const getSegmentPoints=(from,to,startT,endT)=>{
  const safeStart=clamp(startT,0,1)
  const safeEnd=clamp(endT,0,1)

  if(safeEnd<=safeStart){
    return null
  }

  return[
    lerpPoint(from,to,safeStart),
    lerpPoint(from,to,safeEnd)
  ]
}

const getNodePalette=(nodeKey,fallback="#06b6d4")=>{
  if(nodeKey==="effect"){
    return{
      solid:"#f43f5e",
      border:"border-rose-300",
      bg:"bg-rose-50/95",
      accentText:"text-rose-600",
      glow:"#f43f5e"
    }
  }

  if(nodeKey==="evidenceNotes"){
    return{
      solid:"#14b8a6",
      border:"border-teal-300",
      bg:"bg-teal-50/95",
      accentText:"text-teal-600",
      glow:"#14b8a6"
    }
  }

  if(String(nodeKey||"").startsWith("fishbone")){
    return{
      solid:"#06b6d4",
      border:"border-cyan-300",
      bg:"bg-cyan-50/95",
      accentText:"text-cyan-600",
      glow:"#06b6d4"
    }
  }

  return{
    solid:fallback,
    border:"border-slate-300",
    bg:"bg-slate-50/95",
    accentText:"text-slate-600",
    glow:fallback
  }
}

function PulseHalo({active=false,color="#38bdf8",radius=0.38}){
  const ref=useRef(null)

  useFrame(({clock})=>{
    if(!ref.current) return

    const t=clock.elapsedTime
    const pulse=active?(1+Math.sin(t*10)*0.18):1
    ref.current.scale.set(pulse,pulse,pulse)
    ref.current.material.opacity=active?0.14+((Math.sin(t*10)+1)/2)*0.16:0
  })

  return(
    <mesh ref={ref}>
      <sphereGeometry args={[radius,28,28]}/>
      <meshBasicMaterial color={color} transparent opacity={0}/>
    </mesh>
  )
}

function Spine(){
  return(
    <group>
      <mesh position={[0,0,0]}>
        <boxGeometry args={[9.6,0.09,0.09]}/>
        <meshStandardMaterial color="#94a3b8" transparent opacity={0.94}/>
      </mesh>

      <mesh position={[5.05,0,0]} rotation={[0,0,-Math.PI/2]}>
        <coneGeometry args={[0.2,0.52,24]}/>
        <meshStandardMaterial color="#ef4444"/>
      </mesh>
    </group>
  )
}

function AnimatedConnector({
  from,
  to,
  baseColor="#94a3b8",
  activeColor="#06b6d4",
  active=false,
  focusJumpToken=0,
  baseWidth=1.2,
  activeWidth=2.4,
  baseOpacity=0.8,
  activeOpacity=0.98,
  shimmerLength=0.22,
  shimmerSpeed=1.6
}){
  const motionRef=useRef(active?1:0)
  const shimmerRef=useRef(0)
  const prevTokenRef=useRef(focusJumpToken)
  const[renderState,setRenderState]=useState({
    lineColor:active?activeColor:baseColor,
    lineWidth:active?activeWidth:baseWidth,
    lineOpacity:active?activeOpacity:baseOpacity,
    shimmerPoints:null,
    shimmerColor:mixHexColors(activeColor,"#ffffff",0.45),
    shimmerWidth:activeWidth+0.8,
    shimmerOpacity:0
  })

  useEffect(()=>{
    if(active&&focusJumpToken!==prevTokenRef.current){
      shimmerRef.current=0.02
      prevTokenRef.current=focusJumpToken
    }else{
      prevTokenRef.current=focusJumpToken
    }
  },[active,focusJumpToken])

  useFrame((_,delta)=>{
    const nextMotion=lerp(
      motionRef.current,
      active?1:0,
      clamp(delta*(active?7:4.2),0,1)
    )

    motionRef.current=nextMotion

    let nextShimmerPoints=null
    let nextShimmerOpacity=0

    if(nextMotion>0.03){
      shimmerRef.current=(shimmerRef.current+(delta*shimmerSpeed))%1.24
      const head=clamp(shimmerRef.current,0,1)
      const tail=clamp(head-shimmerLength,0,1)
      nextShimmerPoints=getSegmentPoints(from,to,tail,head)
      nextShimmerOpacity=nextMotion*Math.max(0,1-(Math.abs(head-0.5)*0.95))
    }

    setRenderState({
      lineColor:mixHexColors(baseColor,activeColor,nextMotion),
      lineWidth:lerp(baseWidth,activeWidth,nextMotion),
      lineOpacity:lerp(baseOpacity,activeOpacity,nextMotion),
      shimmerPoints:nextShimmerPoints,
      shimmerColor:mixHexColors(activeColor,"#ffffff",0.5),
      shimmerWidth:lerp(baseWidth+0.2,activeWidth+0.9,nextMotion),
      shimmerOpacity:nextShimmerOpacity
    })
  })

  return(
    <>
      <Line
        points={[from,to]}
        color={renderState.lineColor}
        lineWidth={renderState.lineWidth}
        transparent
        opacity={renderState.lineOpacity}
      />

      {renderState.shimmerPoints&&renderState.shimmerOpacity>0.02&&(
        <Line
          points={renderState.shimmerPoints}
          color={renderState.shimmerColor}
          lineWidth={renderState.shimmerWidth}
          transparent
          opacity={renderState.shimmerOpacity}
        />
      )}
    </>
  )
}

function EffectNode({
  title,
  onSelect,
  isSelected,
  isPulsing=false,
  pulseColor="#f43f5e"
}){
  const palette=getNodePalette("effect",pulseColor)
  const isActive=isSelected||isPulsing

  return(
    <group position={[6.2,0,0]} onClick={onSelect}>
      <PulseHalo active={isPulsing} color={pulseColor} radius={0.52}/>

      <mesh>
        <boxGeometry args={[2.6,1.05,0.2]}/>
        <meshStandardMaterial
          color="#ffffff"
          transparent
          opacity={0.97}
          emissive={isActive?palette.glow:"#000000"}
          emissiveIntensity={isPulsing?0.45:isSelected?0.2:0}
        />
      </mesh>

      <Html center distanceFactor={10}>
        <div className={`w-72 rounded-xl border px-3 py-3 text-center shadow-lg backdrop-blur transition ${
          isActive
            ?`${palette.border} ${palette.bg}`
            :"border-red-200 bg-white/95"
        }`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${
            isActive?palette.accentText:"text-red-600"
          }`}>
            Effect
          </div>
          <div className="mt-1 text-sm font-semibold leading-7 text-slate-900">
            {title||"Deviation Effect"}
          </div>
        </div>
      </Html>
    </group>
  )
}

function CategoryNode({
  nodeKey,
  label,
  text,
  position,
  isSelected,
  onSelect,
  isPulsing=false,
  pulseColor="#06b6d4"
}){
  const hasText=Boolean(text?.trim())
  const widthClass=getCardWidthClass(text,label)
  const palette=getNodePalette(nodeKey,pulseColor)
  const isActive=isSelected||isPulsing

  return(
    <group position={position} onClick={onSelect}>
      <PulseHalo
        active={isPulsing}
        color={pulseColor}
        radius={0.38}
      />

      <mesh>
        <sphereGeometry args={[0.24,32,32]}/>
        <meshStandardMaterial
          color={hasText?(isActive?pulseColor:"#38bdf8"):"#cbd5e1"}
          emissive={isActive?palette.glow:"#000000"}
          emissiveIntensity={isPulsing?0.72:isSelected?0.42:0}
          transparent
          opacity={0.97}
        />
      </mesh>

      <Html distanceFactor={10}>
        <div className={`${widthClass} rounded-xl border px-3 py-3 shadow-lg backdrop-blur transition ${
          isActive
            ?`${palette.border} ${palette.bg}`
            :"border-slate-200 bg-white/95"
        }`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${
            isActive?palette.accentText:"text-slate-500"
          }`}>
            {label}
          </div>
          <div className="mt-1 text-sm font-medium leading-7 text-slate-900">
            {text?.trim()||"No cause documented"}
          </div>
        </div>
      </Html>
    </group>
  )
}

function EvidenceAnchor({
  text,
  isSelected,
  onSelect,
  isPulsing=false,
  pulseColor="#14b8a6"
}){
  const widthClass=getCardWidthClass(text,"Evidence Notes")
  const palette=getNodePalette("evidenceNotes",pulseColor)
  const isActive=isSelected||isPulsing

  return(
    <group position={[0,-3.7,0]} onClick={onSelect}>
      <PulseHalo active={isPulsing} color={pulseColor} radius={0.42}/>

      <mesh>
        <octahedronGeometry args={[0.3,0]}/>
        <meshStandardMaterial
          color={isActive?pulseColor:"#14b8a6"}
          emissive={isActive?pulseColor:"#0f766e"}
          emissiveIntensity={isPulsing?0.72:isSelected?0.34:0.2}
        />
      </mesh>

      <Html center distanceFactor={10}>
        <div className={`${widthClass} rounded-xl border px-3 py-3 shadow-lg backdrop-blur transition ${
          isActive
            ?`${palette.border} ${palette.bg}`
            :"border-slate-200 bg-white/95"
        }`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${
            isActive?palette.accentText:"text-slate-500"
          }`}>
            Evidence Notes
          </div>
          <div className="mt-1 text-sm font-medium leading-7 text-slate-900">
            {text?.trim()||"Reference EMS/BMS trends, access logs, maintenance, calibration, and engineering observations"}
          </div>
        </div>
      </Html>
    </group>
  )
}

export default function FishboneScene({
  rootCause,
  selectedNode,
  setSelectedNode,
  effectTitle,
  categoryLayout,
  pulseNodeKey,
  pulseColorMap,
  getPulseColor,
  focusJumpToken
}){
  const effectPulseColor=pulseColorMap?.effect||getPulseColor?.("effect")||"#f43f5e"
  const evidencePulseColor=pulseColorMap?.evidenceNotes||getPulseColor?.("evidenceNotes")||"#14b8a6"

  return(
    <group>
      <Spine/>

      {categoryLayout.map((item)=>{
        const branchColor=selectedNode===item.key
          ?(pulseColorMap?.[item.key]||getPulseColor?.(item.key)||"#06b6d4")
          :"#94a3b8"

        return(
          <AnimatedConnector
            key={`branch-${item.key}`}
            from={[0,0,0]}
            to={item.position}
            baseColor="#94a3b8"
            activeColor={branchColor}
            active={selectedNode===item.key}
            focusJumpToken={focusJumpToken}
            baseWidth={1.2}
            activeWidth={2.4}
            baseOpacity={0.8}
            activeOpacity={0.98}
            shimmerLength={0.2}
            shimmerSpeed={1.7}
          />
        )
      })}

      <AnimatedConnector
        from={[0,-2.5,0]}
        to={[0,-3.7,0]}
        baseColor="#94a3b8"
        activeColor={selectedNode==="evidenceNotes"?evidencePulseColor:"#94a3b8"}
        active={selectedNode==="evidenceNotes"}
        focusJumpToken={focusJumpToken}
        baseWidth={1.2}
        activeWidth={2.4}
        baseOpacity={0.8}
        activeOpacity={0.98}
        shimmerLength={0.24}
        shimmerSpeed={1.55}
      />

      <EffectNode
        title={effectTitle}
        onSelect={()=>setSelectedNode("effect")}
        isSelected={selectedNode==="effect"}
        isPulsing={pulseNodeKey==="effect"}
        pulseColor={effectPulseColor}
      />

      {categoryLayout.map((item)=>{
        const pulseColor=pulseColorMap?.[item.key]||getPulseColor?.(item.key)||"#06b6d4"

        return(
          <CategoryNode
            key={item.key}
            nodeKey={item.key}
            label={item.label}
            text={rootCause?.[item.key]}
            position={item.position}
            isSelected={selectedNode===item.key}
            onSelect={()=>setSelectedNode(item.key)}
            isPulsing={pulseNodeKey===item.key}
            pulseColor={pulseColor}
          />
        )
      })}

      <EvidenceAnchor
        text={rootCause?.evidenceNotes}
        isSelected={selectedNode==="evidenceNotes"}
        onSelect={()=>setSelectedNode("evidenceNotes")}
        isPulsing={pulseNodeKey==="evidenceNotes"}
        pulseColor={evidencePulseColor}
      />
    </group>
  )
}