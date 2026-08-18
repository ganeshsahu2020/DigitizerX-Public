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

const getNodePalette=(nodeKey,fallback="#8b5cf6")=>{
  if(nodeKey==="effect"){
    return{
      solid:"#f43f5e",
      border:"border-rose-300",
      bg:"bg-rose-50/95",
      accentText:"text-rose-600",
      glow:"#f43f5e"
    }
  }

  if(nodeKey==="timelineNotes"){
    return{
      solid:"#0ea5e9",
      border:"border-sky-300",
      bg:"bg-sky-50/95",
      accentText:"text-sky-600",
      glow:"#0ea5e9"
    }
  }

  if(String(nodeKey||"").startsWith("why")){
    return{
      solid:"#8b5cf6",
      border:"border-violet-300",
      bg:"bg-violet-50/95",
      accentText:"text-violet-600",
      glow:"#8b5cf6"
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

function PulseHalo({active=false,color="#6366f1",radius=0.34}){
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

function AnimatedConnector({
  from,
  to,
  baseColor="#818cf8",
  activeColor="#8b5cf6",
  active=false,
  focusJumpToken=0,
  baseWidth=1.6,
  activeWidth=2.6,
  baseOpacity=0.9,
  activeOpacity=0.98,
  shimmerLength=0.22,
  shimmerSpeed=1.75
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
  isSelected=false,
  isPulsing=false,
  onSelect,
  pulseColor="#f43f5e"
}){
  const palette=getNodePalette("effect",pulseColor)
  const isActive=isSelected||isPulsing

  return(
    <group position={[0,2.6,0]} onClick={onSelect}>
      <PulseHalo active={isPulsing} color={pulseColor} radius={0.54}/>

      <mesh>
        <boxGeometry args={[3.2,0.95,0.18]}/>
        <meshStandardMaterial
          color="#ffffff"
          transparent
          opacity={0.97}
          emissive={isActive?palette.glow:"#000000"}
          emissiveIntensity={isPulsing?0.42:isSelected?0.18:0}
        />
      </mesh>

      <Html center distanceFactor={10}>
        <div className={`w-72 rounded-xl border px-4 py-3 text-center shadow-lg backdrop-blur transition ${
          isActive
            ?`${palette.border} ${palette.bg}`
            :"border-red-200 bg-white/95"
        }`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${
            isActive?palette.accentText:"text-red-600"
          }`}>
            Effect
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {title||"Deviation Effect"}
          </div>
        </div>
      </Html>
    </group>
  )
}

function WhyNode({
  nodeKey,
  label,
  text,
  position,
  isSelected,
  onSelect,
  isRoot=false,
  isPulsing=false,
  pulseColor="#8b5cf6"
}){
  const widthClass=getCardWidthClass(text,label)
  const palette=getNodePalette(nodeKey,pulseColor)
  const isActive=isSelected||isPulsing

  return(
    <group position={position} onClick={onSelect}>
      <PulseHalo
        active={isPulsing}
        color={pulseColor}
        radius={0.34}
      />

      <mesh>
        <sphereGeometry args={[0.22,32,32]}/>
        <meshStandardMaterial
          color={isRoot?"#f59e0b":"#818cf8"}
          emissive={isActive?palette.glow:"#000000"}
          emissiveIntensity={isPulsing?0.72:isSelected?0.4:0.14}
          transparent
          opacity={0.98}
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
            {text?.trim()||"Awaiting structured why statement"}
          </div>
        </div>
      </Html>
    </group>
  )
}

function TimelineNode({
  text,
  isSelected,
  onSelect,
  isPulsing=false,
  pulseColor="#0ea5e9"
}){
  const widthClass=getCardWidthClass(text,"Timeline Notes")
  const palette=getNodePalette("timelineNotes",pulseColor)
  const isActive=isSelected||isPulsing

  return(
    <group position={[0,-3.7,0]} onClick={onSelect}>
      <PulseHalo active={isPulsing} color={pulseColor} radius={0.42}/>

      <mesh>
        <boxGeometry args={[3.2,0.55,0.14]}/>
        <meshStandardMaterial
          color={isActive?pulseColor:"#e2e8f0"}
          emissive={isActive?pulseColor:"#000000"}
          emissiveIntensity={isPulsing?0.55:isSelected?0.24:0}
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
            Timeline Notes
          </div>
          <div className="mt-1 text-sm font-medium leading-7 text-slate-900">
            {text?.trim()||"Document sequence before, during, and after the event"}
          </div>
        </div>
      </Html>
    </group>
  )
}

export default function FiveWhysScene({
  rootCause,
  selectedNode,
  setSelectedNode,
  whyLayout,
  effectTitle,
  pulseNodeKey,
  pulseColorMap,
  getPulseColor,
  focusJumpToken
}){
  const effectPosition=[0,2.6,0]
  const timelinePosition=[0,-3.7,0]
  const effectPulseColor=pulseColorMap?.effect||getPulseColor?.("effect")||"#f43f5e"
  const timelinePulseColor=pulseColorMap?.timelineNotes||getPulseColor?.("timelineNotes")||"#0ea5e9"

  return(
    <group>
      <EffectNode
        title={effectTitle}
        isSelected={selectedNode==="effect"}
        isPulsing={pulseNodeKey==="effect"}
        onSelect={()=>setSelectedNode("effect")}
        pulseColor={effectPulseColor}
      />

      {whyLayout.map((item,index)=>{
        const isActiveConnector=selectedNode===item.key
        const defaultColor=item.key==="why5"?"#f59e0b":"#818cf8"
        const connectorColor=isActiveConnector
          ?(pulseColorMap?.[item.key]||getPulseColor?.(item.key)||"#8b5cf6")
          :defaultColor

        return(
          <AnimatedConnector
            key={`connector-${item.key}`}
            from={index===0?effectPosition:whyLayout[index-1].position}
            to={item.position}
            baseColor={defaultColor}
            activeColor={connectorColor}
            active={isActiveConnector}
            focusJumpToken={focusJumpToken}
            baseWidth={1.6}
            activeWidth={2.6}
            baseOpacity={0.9}
            activeOpacity={0.98}
            shimmerLength={0.2}
            shimmerSpeed={1.8}
          />
        )
      })}

      {whyLayout.map((item)=>{
        const pulseColor=pulseColorMap?.[item.key]||getPulseColor?.(item.key)||"#8b5cf6"

        return(
          <WhyNode
            key={item.key}
            nodeKey={item.key}
            label={item.label}
            text={rootCause?.[item.key]}
            position={item.position}
            isSelected={selectedNode===item.key}
            onSelect={()=>setSelectedNode(item.key)}
            isRoot={item.key==="why5"}
            isPulsing={pulseNodeKey===item.key}
            pulseColor={pulseColor}
          />
        )
      })}

      <AnimatedConnector
        from={whyLayout[whyLayout.length-1].position}
        to={timelinePosition}
        baseColor="#94a3b8"
        activeColor={selectedNode==="timelineNotes"?timelinePulseColor:"#94a3b8"}
        active={selectedNode==="timelineNotes"}
        focusJumpToken={focusJumpToken}
        baseWidth={1.2}
        activeWidth={2.5}
        baseOpacity={0.8}
        activeOpacity={0.98}
        shimmerLength={0.24}
        shimmerSpeed={1.6}
      />

      <TimelineNode
        text={rootCause?.timelineNotes}
        isSelected={selectedNode==="timelineNotes"}
        onSelect={()=>setSelectedNode("timelineNotes")}
        isPulsing={pulseNodeKey==="timelineNotes"}
        pulseColor={timelinePulseColor}
      />
    </group>
  )
}