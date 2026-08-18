import React,{Suspense,useCallback,useEffect,useMemo,useRef,useState,memo}from"react";
import {Canvas,useFrame,useThree}from"@react-three/fiber";
import {OrbitControls,Html,Environment}from"@react-three/drei";
import * as THREE from"three";
import {ENVIRONMENT_MONITOR_CONFIG} from "../../config/environmentMonitorConfig";
import {
  isRoomPaused,
  getRoomDPValue,
  getRoomDPUnit,
  getDerivedAlertType,
  getAlertSeverity,
  getTemperatureRuleText,
  getHumidityRuleText,
  getDPRuleText,
  formatEnvironmentSourceLabel
} from "../../utils/environmentStatusUtils";

const PHARMA_COLORS={
  primary:{
    main:"#0057a3",
    light:"#4d8bcb",
    dark:"#003366",
    contrast:"#ffffff"
  },
  secondary:{
    main:"#00a19c",
    light:"#4fc5c0",
    dark:"#00716b",
    contrast:"#ffffff"
  },
  alert:{
    critical:"#d32f2f",
    warning:"#ff9800",
    success:"#2e7d32",
    high:"#f97316",
    paused:"#94a3b8"
  },
  neutral:{
    white:"#ffffff",
    background:"#f8fafc",
    surface:"#f1f5f9",
    border:"#e2e8f0",
    text:{
      primary:"#1e293b",
      secondary:"#64748b",
      tertiary:"#94a3b8"
    }
  },
  zones:{
    production:"#93c5fd",
    packaging:"#86efac",
    warehouse:"#cbd5e1",
    dispatch:"#fcd34d",
    access:"#67e8f9",
    cleanroom:"#7dd3fc"
  }
};

const BREAKPOINTS={
  mobile:640,
  tablet:1024,
  desktop:1280
};

const FALLBACK_ROOM_POSITION=[0,1.4,0];
const FALLBACK_ROOM_SIZE=[4,2.8,3.2];

const getViewportConfig=()=>{
  if(typeof window==="undefined") return {type:"desktop",cols:12};

  const width=window.innerWidth;
  if(width<BREAKPOINTS.mobile) return {type:"mobile",cols:4};
  if(width<BREAKPOINTS.tablet) return {type:"tablet",cols:8};
  if(width<BREAKPOINTS.desktop) return {type:"desktop-small",cols:12};
  return {type:"desktop",cols:12};
};

const getCanvasDimensions=(isFullscreen)=>{
  if(isFullscreen) return "h-screen w-screen";

  const viewport=getViewportConfig();
  switch(viewport.type){
    case "mobile":
      return "h-[48vh] min-h-[320px] w-full";
    case "tablet":
      return "h-[58vh] min-h-[420px] w-full";
    case "desktop-small":
    case "desktop":
    default:
      return "h-[72vh] min-h-[540px] w-full";
  }
};

const hasWebGLSupport=()=>{
  try{
    if(typeof window==="undefined"||typeof document==="undefined") return false;

    const canvas=document.createElement("canvas");

    const gl2=canvas.getContext("webgl2",{
      antialias:false,
      alpha:true,
      stencil:false,
      depth:true,
      powerPreference:"high-performance",
      failIfMajorPerformanceCaveat:false
    });

    if(gl2) return true;

    const gl=
      canvas.getContext("webgl",{
        antialias:false,
        alpha:true,
        stencil:false,
        depth:true,
        powerPreference:"high-performance",
        failIfMajorPerformanceCaveat:false
      })||
      canvas.getContext("experimental-webgl",{
        antialias:false,
        alpha:true,
        stencil:false,
        depth:true,
        powerPreference:"high-performance",
        failIfMajorPerformanceCaveat:false
      });

    return Boolean(gl);
  }catch{
    return false;
  }
};

const isValidVector3=(value)=>{
  return Array.isArray(value)&&value.length===3&&value.every((item)=>Number.isFinite(Number(item)));
};

const sanitizeVector3=(value,fallback)=>{
  if(!isValidVector3(value)) return [...fallback];
  return value.map((item)=>Number(item));
};

const sanitizeRoom=(room,index=0)=>{
  const safePosition=sanitizeVector3(room?.position,FALLBACK_ROOM_POSITION);
  const safeSize=sanitizeVector3(room?.size,FALLBACK_ROOM_SIZE).map((value,idx)=>{
    const minimums=[1.8,1.8,1.8];
    return Math.max(minimums[idx],Number(value));
  });

  return{
    ...room,
    id:room?.id||room?.roomId||`room-${index}`,
    roomId:room?.roomId||room?.id||`ROOM-${index+1}`,
    name:room?.name||room?.room_name||`Room ${index+1}`,
    category:room?.category||"Production",
    status:room?.status||"Normal",
    position:safePosition,
    size:safeSize
  };
};

const normalizeRooms=(rooms)=>{
  if(!Array.isArray(rooms)) return [];
  return rooms
    .filter((room)=>room&&typeof room==="object")
    .map((room,index)=>sanitizeRoom(room,index));
};

const hasWorkflowLinkage=(room)=>{
  return Boolean(
    room?.eventUid||
    room?.investigationLinked||
    room?.deviationNo||
    room?.investigationRef||
    room?.capaRef
  );
};

const getRoomAlertType=(room)=>{
  return getDerivedAlertType(room);
};

const getRoomAlertSeverity=(room)=>{
  const direct=String(room?.alertSeverity||"").trim().toLowerCase();

  if(isRoomPaused(room)) return "paused";
  if(direct==="paused") return "paused";
  if(direct==="critical") return "critical";
  if(direct==="high") return "high";
  if(direct==="warning") return "warning";
  if(direct==="normal") return "normal";

  const shared=String(getAlertSeverity(room)||"normal").trim().toLowerCase();
  return shared==="paused" ? "paused" : shared;
};

const getStatusVisual=(roomOrStatus)=>{
  const isStringInput=typeof roomOrStatus==="string";
  const status=isStringInput ? roomOrStatus : roomOrStatus?.status;
  const severity=isStringInput ? null : getRoomAlertSeverity(roomOrStatus);
  const paused=isStringInput ? false : isRoomPaused(roomOrStatus);

  if(paused||severity==="paused"){
    return{
      color:PHARMA_COLORS.alert.paused,
      badgeClass:"bg-slate-200 text-slate-700",
      panelClass:"bg-slate-50/95 border-slate-300",
      textClass:"text-slate-700"
    };
  }

  if(severity==="critical"){
    return{
      color:PHARMA_COLORS.alert.critical,
      badgeClass:"bg-red-100 text-red-700",
      panelClass:"bg-red-50/95 border-red-200",
      textClass:"text-red-700"
    };
  }

  if(severity==="high"||status==="Alert"){
    return{
      color:PHARMA_COLORS.alert.high,
      badgeClass:"bg-orange-100 text-orange-700",
      panelClass:"bg-orange-50/95 border-orange-200",
      textClass:"text-orange-700"
    };
  }

  if(severity==="warning"||status==="Warning"){
    return{
      color:PHARMA_COLORS.alert.warning,
      badgeClass:"bg-amber-100 text-amber-700",
      panelClass:"bg-amber-50/95 border-amber-200",
      textClass:"text-amber-700"
    };
  }

  return{
    color:PHARMA_COLORS.alert.success,
    badgeClass:"bg-emerald-100 text-emerald-700",
    panelClass:"bg-white/95 border-slate-200",
    textClass:"text-slate-800"
  };
};

const getMonitoringVisual=(room)=>{
  const paused=isRoomPaused(room);

  if(paused){
    return{
      label:"Monitoring Paused",
      badgeClass:"bg-slate-200 text-slate-700",
      textClass:"text-slate-500"
    };
  }

  return{
    label:"Monitoring On",
    badgeClass:"bg-sky-100 text-sky-700",
    textClass:"text-sky-700"
  };
};

const getSourceVisual=(source)=>{
  const normalized=String(source||"seed").trim().toLowerCase();

  if(normalized.includes("gateway")||normalized.includes("python")||normalized.includes("raspberry")||normalized.includes("live")){
    return{
      label:"Live Source",
      badgeClass:"bg-violet-100 text-violet-700",
      textClass:"text-violet-700"
    };
  }

  if(normalized.includes("supabase")){
    return{
      label:"Supabase Source",
      badgeClass:"bg-indigo-100 text-indigo-700",
      textClass:"text-indigo-700"
    };
  }

  if(normalized.includes("manual_simulator")){
    return{
      label:"Manual Simulator",
      badgeClass:"bg-amber-100 text-amber-700",
      textClass:"text-amber-700"
    };
  }

  return{
    label:"Seed Source",
    badgeClass:"bg-teal-100 text-teal-700",
    textClass:"text-teal-700"
  };
};

const getRoomColor=(room,selectedRoomId)=>{
  const isSelected=room.id===selectedRoomId;
  const statusVisual=getStatusVisual(room);
  const paused=isRoomPaused(room);
  const severity=getRoomAlertSeverity(room);
  const elevated=severity==="critical"||severity==="high"||severity==="warning"||room.status==="Alert"||room.status==="Warning";

  if(paused&&isSelected) return PHARMA_COLORS.primary.main;
  if(paused) return "#cbd5e1";

  if(isSelected&&elevated) return statusVisual.color;
  if(isSelected) return PHARMA_COLORS.primary.main;
  if(elevated) return statusVisual.color;

  switch(room.category){
    case "Production": return PHARMA_COLORS.zones.production;
    case "Packaging": return PHARMA_COLORS.zones.packaging;
    case "Warehouse": return PHARMA_COLORS.zones.warehouse;
    case "Dispatch": return PHARMA_COLORS.zones.dispatch;
    case "Cleanroom": return PHARMA_COLORS.zones.cleanroom;
    case "Access Area":
    case "Change Area":
      return PHARMA_COLORS.zones.access;
    default:
      return PHARMA_COLORS.neutral.border;
  }
};

const MACHINE_COLORS={
  Production:"#64748b",
  Packaging:"#475569",
  Warehouse:"#7f8c8d",
  Dispatch:"#95a5a6",
  Cleanroom:"#5dade2",
  "Access Area":"#aab7b8",
  "Change Area":"#aab7b8"
};

const FLOOR_ACCENTS={
  Production:"#dbeafe",
  Packaging:"#dcfce7",
  Warehouse:"#e5e7eb",
  Dispatch:"#fef3c7",
  Cleanroom:"#e0f2fe",
  "Access Area":"#ccfbf1",
  "Change Area":"#ccfbf1"
};

const getRoomRuleSummary=(room)=>{
  const limits=room?.limits||{};
  return{
    temperatureRule:getTemperatureRuleText(limits),
    humidityRule:getHumidityRuleText(limits),
    dpRule:getDPRuleText(limits)
  };
};

const formatReading=(value,suffix="",digits=2)=>{
  if(value==null||Number.isNaN(Number(value))) return "—";
  return `${Number(value).toFixed(digits)}${suffix}`;
};

const formatSourceLabel=(source)=>{
  return formatEnvironmentSourceLabel(source);
};

const formatAlertTypeLabel=(alertType)=>{
  if(!alertType) return "Normal";

  switch(alertType){
    case "temperature_high": return "Temperature High";
    case "temperature_low": return "Temperature Low";
    case "humidity_high": return "Humidity High";
    case "humidity_low": return "Humidity Low";
    case "dp_high": return "DP High";
    case "dp_low": return "DP Low";
    case "environment_warning": return "Environmental Warning";
    case "environment_alert": return "Environmental Alert";
    case "environment_normal": return "Normal";
    default:
      return String(alertType)
        .split("_")
        .map((part)=>part.charAt(0).toUpperCase()+part.slice(1))
        .join(" ");
  }
};

const createAudioContext=()=>{
  if(typeof window==="undefined") return null;
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx) return null;
  return new Ctx();
};

const playStereoTone=({
  audioContext,
  frequency=880,
  durationMs=220,
  volume=0.05,
  pan=0
})=>{
  if(!audioContext) return;

  const now=audioContext.currentTime;
  const oscillator=audioContext.createOscillator();
  const gainNode=audioContext.createGain();

  oscillator.type="sine";
  oscillator.frequency.setValueAtTime(frequency,now);

  gainNode.gain.setValueAtTime(0.0001,now);
  gainNode.gain.exponentialRampToValueAtTime(volume,now+0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.0001,now+(durationMs/1000));

  if(typeof audioContext.createStereoPanner==="function"){
    const panner=audioContext.createStereoPanner();
    panner.pan.setValueAtTime(pan,now);
    oscillator.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(audioContext.destination);
  }else{
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
  }

  oscillator.start(now);
  oscillator.stop(now+(durationMs/1000)+0.02);
};

const playWarningBeep=(audioContext)=>{
  playStereoTone({
    audioContext,
    frequency:880,
    durationMs:180,
    volume:0.04,
    pan:-0.35
  });
};

const playAlertBeep=(audioContext)=>{
  playStereoTone({
    audioContext,
    frequency:1040,
    durationMs:240,
    volume:0.055,
    pan:0.35
  });

  window.setTimeout(()=>{
    playStereoTone({
      audioContext,
      frequency:1240,
      durationMs:240,
      volume:0.055,
      pan:-0.35
    });
  },180);
};

const playCriticalBeep=(audioContext)=>{
  playStereoTone({
    audioContext,
    frequency:980,
    durationMs:260,
    volume:0.06,
    pan:-0.5
  });

  window.setTimeout(()=>{
    playStereoTone({
      audioContext,
      frequency:880,
      durationMs:260,
      volume:0.06,
      pan:0.5
    });
  },160);

  window.setTimeout(()=>{
    playStereoTone({
      audioContext,
      frequency:1240,
      durationMs:320,
      volume:0.07,
      pan:0
    });
  },340);
};

const speakAnnouncement=(text,voiceEnabled=true)=>{
  if(!voiceEnabled) return;
  if(typeof window==="undefined"||!("speechSynthesis" in window)) return;

  try{
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.rate=1;
    utterance.pitch=0.95;
    utterance.volume=0.95;

    const voices=window.speechSynthesis.getVoices?.()||[];
    const preferredVoice=voices.find((voice)=>{
      const name=String(voice.name||"").toLowerCase();
      const lang=String(voice.lang||"").toLowerCase();
      return lang.startsWith("en")&&(name.includes("zira")||name.includes("david")||name.includes("google"));
    });

    if(preferredVoice){
      utterance.voice=preferredVoice;
    }

    window.speechSynthesis.speak(utterance);
  }catch{
    // no-op
  }
};

const getRoomNotificationState=(room)=>{
  const severity=getRoomAlertSeverity(room);

  if(isRoomPaused(room)) return "Normal";
  if(severity==="critical"||room?.deviationFlag) return "Critical";
  if(room?.status==="Alert") return "Alert";
  if(room?.status==="Warning") return "Warning";
  return "Normal";
};

class SceneErrorBoundary extends React.Component{
  constructor(props){
    super(props);
    this.state={hasError:false};
  }

  static getDerivedStateFromError(){
    return{hasError:true};
  }

  componentDidCatch(error){
    this.props.onError?.(error);
  }

  componentDidUpdate(prevProps){
    if(prevProps.resetKey!==this.props.resetKey&&this.state.hasError){
      this.setState({hasError:false});
    }
  }

  render(){
    if(this.state.hasError){
      return this.props.fallback||null;
    }

    return this.props.children;
  }
}

function PharmaFloor(){
  return(
    <>
      <mesh rotation={[-Math.PI/2,0,0]} receiveShadow position={[0,0,0]}>
        <planeGeometry args={[42,26]}/>
        <meshStandardMaterial color={PHARMA_COLORS.neutral.background}/>
      </mesh>

      <mesh rotation={[-Math.PI/2,0,0]} receiveShadow position={[0,0.001,0]}>
        <planeGeometry args={[41.5,25.5]}/>
        <meshStandardMaterial
          color={PHARMA_COLORS.neutral.white}
          emissive="#ffffff"
          emissiveIntensity={0.02}
          transparent
          opacity={0.32}
        />
      </mesh>

      {Array.from({length:8}).map((_,i)=>(
        <mesh key={`grid-x-${i}`} rotation={[-Math.PI/2,0,0]} position={[i*5-17.5,0.002,0]}>
          <planeGeometry args={[0.05,26]}/>
          <meshStandardMaterial color={PHARMA_COLORS.neutral.border} opacity={0.24} transparent/>
        </mesh>
      ))}

      {Array.from({length:5}).map((_,i)=>(
        <mesh key={`grid-z-${i}`} rotation={[-Math.PI/2,0,0]} position={[0,0.002,i*5-10]}>
          <planeGeometry args={[42,0.05]}/>
          <meshStandardMaterial color={PHARMA_COLORS.neutral.border} opacity={0.24} transparent/>
        </mesh>
      ))}
    </>
  );
}

function PharmaStatusIndicator({room,size=0.15}){
  const meshRef=useRef(null);
  const paused=isRoomPaused(room);
  const statusVisual=getStatusVisual(room);
  const status=room?.status||"Normal";
  const severity=getRoomAlertSeverity(room);

  useFrame(({clock})=>{
    if(!meshRef.current||status==="Normal"||paused) return;
    const speed=severity==="critical"?6:status==="Alert"?5:3;
    const amount=severity==="critical"?0.24:status==="Alert"?0.18:0.1;
    const pulse=1+Math.sin(clock.getElapsedTime()*speed)*amount;
    meshRef.current.scale.set(pulse,pulse,pulse);
  });

  return(
    <group>
      <mesh ref={meshRef}>
        <sphereGeometry args={[size,28,28]}/>
        <meshStandardMaterial
          color={statusVisual.color}
          emissive={statusVisual.color}
          emissiveIntensity={
            paused
              ?0.06
              :severity==="critical"
                ?0.36
                :status==="Alert"
                  ?0.25
                  :status==="Warning"
                    ?0.14
                    :0.08
          }
        />
      </mesh>

      <mesh>
        <sphereGeometry args={[size*1.8,16,16]}/>
        <meshStandardMaterial
          color={statusVisual.color}
          transparent
          opacity={
            paused
              ?0.04
              :severity==="critical"
                ?0.16
                :status==="Alert"
                  ?0.12
                  :status==="Warning"
                    ?0.08
                    :0.04
          }
          emissive={statusVisual.color}
          emissiveIntensity={0.08}
        />
      </mesh>
    </group>
  );
}

const PharmaEquipment=memo(function PharmaEquipment({room,interior=false}){
  const baseY=interior?0.02:-(room.size[1]/2)+0.08;
  const equipmentColor=MACHINE_COLORS[room.category]||"#4a5568";

  const stainlessSteel={
    color:"#d1d5db",
    metalness:0.88,
    roughness:0.22,
    emissive:"#000000"
  };

  if(room.category==="Production"||room.category==="Cleanroom"){
    return(
      <group>
        <group position={[-1.15,baseY+0.55,-0.35]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.38,0.38,1.05,28]}/>
            <meshStandardMaterial {...stainlessSteel}/>
          </mesh>
          <mesh castShadow receiveShadow position={[0,0.62,0]}>
            <sphereGeometry args={[0.2,22,22]}/>
            <meshStandardMaterial color="#e5e7eb" metalness={0.82} roughness={0.2}/>
          </mesh>
          <mesh castShadow receiveShadow position={[0.36,0.18,0]}>
            <boxGeometry args={[0.14,0.34,0.08]}/>
            <meshStandardMaterial color="#334155"/>
          </mesh>
        </group>

        <group position={[0.75,baseY+0.38,0.35]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.3,0.3,0.72,24]}/>
            <meshStandardMaterial color={equipmentColor} metalness={0.58} roughness={0.28}/>
          </mesh>
          <mesh castShadow receiveShadow position={[0,0.42,0]}>
            <cylinderGeometry args={[0.12,0.12,0.08,16]}/>
            <meshStandardMaterial color="#f59e0b" metalness={0.25} roughness={0.4}/>
          </mesh>
        </group>

        <mesh castShadow receiveShadow position={[0.05,baseY+0.08,0.85]}>
          <boxGeometry args={[0.28,0.14,1.4]}/>
          <meshStandardMaterial color="#e5e7eb"/>
        </mesh>
      </group>
    );
  }

  if(room.category==="Packaging"){
    return(
      <group>
        <mesh castShadow receiveShadow position={[-1.05,baseY+0.18,-0.1]}>
          <boxGeometry args={[2.2,0.28,0.46]}/>
          <meshStandardMaterial color="#94a3b8" metalness={0.52} roughness={0.3}/>
        </mesh>

        <mesh castShadow receiveShadow position={[-1.0,baseY+0.33,-0.1]}>
          <boxGeometry args={[2.0,0.08,0.3]}/>
          <meshStandardMaterial color="#334155"/>
        </mesh>

        <mesh castShadow receiveShadow position={[0.8,baseY+0.14,-0.45]}>
          <boxGeometry args={[0.58,0.24,0.34]}/>
          <meshStandardMaterial color="#cbd5e1"/>
        </mesh>

        <mesh castShadow receiveShadow position={[0.1,baseY+0.08,0.95]}>
          <boxGeometry args={[0.28,0.12,1.5]}/>
          <meshStandardMaterial color="#e5e7eb"/>
        </mesh>

        {[-1.5,-1.0,-0.5,0,0.5].map((x,i)=>(
          <mesh key={i} castShadow receiveShadow position={[x,baseY+0.42,-0.1]}>
            <boxGeometry args={[0.16,0.1,0.16]}/>
            <meshStandardMaterial color={i%2===0?"#60a5fa":"#f59e0b"}/>
          </mesh>
        ))}

        {[0.45,0.78].map((x,i)=>(
          <mesh key={`pallet-${i}`} castShadow receiveShadow position={[x,baseY+0.1,0.45+i*0.18]}>
            <boxGeometry args={[0.26,0.2,0.26]}/>
            <meshStandardMaterial color="#d97706"/>
          </mesh>
        ))}
      </group>
    );
  }

  if(room.category==="Warehouse"){
    return(
      <group>
        {[-1.3,0.55].map((x,rackIdx)=>(
          <group key={rackIdx} position={[x,baseY+0.6,-0.45]}>
            {[0,1,2].map((level)=>(
              <mesh key={level} castShadow receiveShadow position={[0,level*0.38,0]}>
                <boxGeometry args={[0.78,0.08,1.12]}/>
                <meshStandardMaterial color="#94a3b8" metalness={0.25} roughness={0.5}/>
              </mesh>
            ))}

            {[-0.35,0.35].map((xPos)=>(
              <mesh key={xPos} castShadow receiveShadow position={[xPos,0.4,0.45]}>
                <boxGeometry args={[0.08,1.1,0.08]}/>
                <meshStandardMaterial color="#64748b"/>
              </mesh>
            ))}

            {[0,1,2].map((level)=>(
              <mesh key={`box-${level}`} castShadow receiveShadow position={[0,level*0.38+0.12,0]}>
                <boxGeometry args={[0.46,0.16,0.5]}/>
                <meshStandardMaterial color={level%2===0?"#c08457":"#d6a46b"}/>
              </mesh>
            ))}
          </group>
        ))}

        {[0,0.8].map((x,i)=>(
          <mesh key={i} castShadow receiveShadow position={[x,baseY+0.1,0.82]}>
            <boxGeometry args={[0.58,0.18,0.58]}/>
            <meshStandardMaterial color="#8b5a2b"/>
          </mesh>
        ))}
      </group>
    );
  }

  if(room.category==="Dispatch"){
    return(
      <group>
        <mesh castShadow receiveShadow position={[-0.8,baseY+0.08,0.1]}>
          <boxGeometry args={[0.8,0.14,1.2]}/>
          <meshStandardMaterial color="#d97706"/>
        </mesh>
        <mesh castShadow receiveShadow position={[0.55,baseY+0.08,-0.15]}>
          <boxGeometry args={[1.05,0.14,0.65]}/>
          <meshStandardMaterial color="#f59e0b"/>
        </mesh>
      </group>
    );
  }

  if(room.category==="Access Area"||room.category==="Change Area"){
    return(
      <group>
        <mesh castShadow receiveShadow position={[-0.6,baseY+0.26,-0.3]}>
          <boxGeometry args={[0.34,0.52,0.34]}/>
          <meshStandardMaterial color="#94a3b8"/>
        </mesh>
        <mesh castShadow receiveShadow position={[0,baseY+0.12,0.35]}>
          <boxGeometry args={[0.95,0.16,0.32]}/>
          <meshStandardMaterial color="#cbd5e1"/>
        </mesh>
        <mesh castShadow receiveShadow position={[0.7,baseY+0.26,-0.3]}>
          <boxGeometry args={[0.34,0.52,0.34]}/>
          <meshStandardMaterial color="#94a3b8"/>
        </mesh>
      </group>
    );
  }

  return null;
});

const RoomFloorAccent=memo(function RoomFloorAccent({room,isSelected}){
  const accentColor=FLOOR_ACCENTS[room.category]||"#e2e8f0";
  const paused=isRoomPaused(room);

  return(
    <mesh rotation={[-Math.PI/2,0,0]} receiveShadow position={[0,-(room.size[1]/2)+0.015,0]}>
      <planeGeometry args={[Math.max(1.1,room.size[0]-0.5),Math.max(1.1,room.size[2]-0.5)]}/>
      <meshStandardMaterial
        color={paused?"#f1f5f9":accentColor}
        emissive={isSelected?"#60a5fa":"#000000"}
        emissiveIntensity={isSelected?0.06:0}
      />
    </mesh>
  );
});

const PharmaRoom=memo(function PharmaRoom({
  room,
  selectedRoomId,
  onSelectRoom,
  onEnterRoom,
  viewport
}){
  const color=getRoomColor(room,selectedRoomId);
  const isSelected=room.id===selectedRoomId;
  const statusVisual=getStatusVisual(room);
  const monitoringVisual=getMonitoringVisual(room);
  const sourceVisual=getSourceVisual(room.source);
  const isElevated=room.status==="Alert"||room.status==="Warning";
  const paused=isRoomPaused(room);
  const severity=getRoomAlertSeverity(room);
  const hasLinkedEvent=hasWorkflowLinkage(room);
  const[isHovered,setIsHovered]=useState(false);

  const labelDistanceFactor=viewport.type==="mobile"?26:viewport.type==="tablet"?22:18;
  const labelClass=viewport.type==="mobile"
    ?"text-[10px] px-2.5 py-2"
    :"text-[11px] px-3 py-2";

  const ruleSummary=getRoomRuleSummary(room);
  const dpUnit=getRoomDPUnit(room);
  const alertTypeLabel=formatAlertTypeLabel(getRoomAlertType(room));

  const handleSelectOverview=(e)=>{
    e.stopPropagation();
    onSelectRoom?.(room.id,"overview");
  };

  const handleOpenHistory=(e)=>{
    e.stopPropagation();
    onSelectRoom?.(room.id,"history");
  };

  return(
    <group position={room.position}>
      <mesh
        castShadow
        receiveShadow
        onClick={(e)=>{
          e.stopPropagation();
          onSelectRoom?.(room.id,"overview");
        }}
        onDoubleClick={(e)=>{
          e.stopPropagation();
          onSelectRoom?.(room.id,"overview");
          onEnterRoom?.(room.id);
        }}
        onPointerOver={(e)=>{
          e.stopPropagation();
          setIsHovered(true);
          document.body.style.cursor="pointer";
        }}
        onPointerOut={()=>{
          setIsHovered(false);
          document.body.style.cursor="default";
        }}
      >
        <boxGeometry args={room.size}/>
        <meshStandardMaterial
          color={color}
          emissive={
            severity==="critical"
              ?PHARMA_COLORS.alert.critical
              :isSelected
                ?PHARMA_COLORS.primary.light
                :isHovered
                  ?"#60a5fa"
                  :"#000000"
          }
          emissiveIntensity={
            severity==="critical"
              ?0.22
              :isSelected
                ?0.18
                :isHovered
                  ?0.08
                  :0
          }
          roughness={0.3}
          metalness={0.12}
          transparent={false}
          opacity={1}
        />
      </mesh>

      {(isSelected||isHovered)&&(
        <mesh>
          <boxGeometry args={room.size.map((s)=>s+0.05)}/>
          <meshStandardMaterial
            color={isSelected?PHARMA_COLORS.primary.main:"#93c5fd"}
            wireframe
            transparent
            opacity={isSelected?0.32:0.18}
          />
        </mesh>
      )}

      <RoomFloorAccent room={room} isSelected={isSelected}/>

      <mesh position={[0,room.size[1]/2+0.01,0]}>
        <boxGeometry args={[room.size[0]+0.02,0.04,room.size[2]+0.02]}/>
        <meshStandardMaterial
          color={isSelected?"#1d4ed8":"#94a3b8"}
          emissive={isSelected?"#60a5fa":"#000000"}
          emissiveIntensity={isSelected?0.12:0}
        />
      </mesh>

      <group position={[0,-(room.size[1]/2)+0.95,room.size[2]/2+0.06]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.08,1.98,0.1]}/>
          <meshStandardMaterial color="#334155" metalness={0.18} roughness={0.7}/>
        </mesh>

        <mesh position={[0,0,0.025]} castShadow receiveShadow>
          <boxGeometry args={[0.9,1.75,0.05]}/>
          <meshStandardMaterial
            color={isSelected?"#60a5fa":"#e2e8f0"}
            metalness={0.12}
            roughness={0.45}
          />
        </mesh>

        <mesh position={[0.32,0,0.06]}>
          <sphereGeometry args={[0.045,16,16]}/>
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.2}/>
        </mesh>
      </group>

      <group position={[room.size[0]/2-0.3,room.size[1]/2+0.2,room.size[2]/2-0.3]}>
        <PharmaStatusIndicator room={room}/>
      </group>

      <PharmaEquipment room={room}/>

      {(isSelected||isHovered)&&(
        <Html
          position={[0,room.size[1]/2+0.48,0]}
          center
          occlude
          distanceFactor={labelDistanceFactor}
          zIndexRange={[80,0]}
          sprite
        >
          <div
            onClick={handleSelectOverview}
            className={`rounded-xl border shadow-lg backdrop-blur-md min-w-[172px] max-w-[240px] ${labelClass} ${
              paused
                ?"bg-slate-50/95 border-slate-300"
                :isElevated
                  ?statusVisual.panelClass
                  :isSelected
                    ?"bg-sky-50/95 border-sky-200"
                    :"bg-white/95 border-slate-200"
            } cursor-pointer`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className={`font-semibold leading-tight tracking-normal ${paused?"text-slate-700":statusVisual.textClass}`}>
                {room.roomId||room.id}
              </div>

              <div className="flex items-center gap-1">
                {hasLinkedEvent&&(
                  <button
                    type="button"
                    onClick={handleOpenHistory}
                    className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-semibold leading-none text-sky-700 hover:bg-sky-200"
                    title="Open room event history"
                  >
                    Linked
                  </button>
                )}

                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none tracking-normal ${
                  paused?"bg-slate-200 text-slate-700":statusVisual.badgeClass
                }`}>
                  {paused?"Paused":room.status}
                </span>
              </div>
            </div>

            <div className="mt-1 text-[10px] font-medium text-slate-600 tracking-normal">
              {room.name}
            </div>

            <div className="mt-1 text-[9px] text-slate-500 tracking-normal">
              Alert Type: {alertTypeLabel}
            </div>

            <div className="mt-1 text-[9px] text-slate-500 tracking-normal">
              Severity: {severity==="normal" ? "Normal" : severity.charAt(0).toUpperCase()+severity.slice(1)}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className={`text-[9px] font-semibold tracking-normal ${monitoringVisual.textClass}`}>
                {monitoringVisual.label}
              </div>
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium leading-none ${monitoringVisual.badgeClass}`}>
                {paused?"Off":"On"}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between gap-2">
              <div className={`text-[9px] font-semibold tracking-normal ${sourceVisual.textClass}`}>
                {sourceVisual.label}
              </div>
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium leading-none ${sourceVisual.badgeClass}`}>
                {formatSourceLabel(room.source)}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2 text-[10px]">
              <div className="rounded-md bg-white/70 px-2 py-1 text-slate-600">
                <span className="block text-[9px] text-slate-400">Temp</span>
                <span className="font-semibold tracking-normal">{formatReading(room.temperature,"°C",1)}</span>
              </div>
              <div className="rounded-md bg-white/70 px-2 py-1 text-slate-600">
                <span className="block text-[9px] text-slate-400">Humidity</span>
                <span className="font-semibold tracking-normal">{formatReading(room.humidity,"%",1)}</span>
              </div>
              <div className="rounded-md bg-white/70 px-2 py-1 text-slate-600">
                <span className="block text-[9px] text-slate-400">DP</span>
                <span className="font-semibold tracking-normal">{formatReading(getRoomDPValue(room),dpUnit,2)}</span>
              </div>
            </div>

            <div className="mt-2 text-[9px] text-slate-500 tracking-normal">
              Sensor: {room.sensorId||"—"}
            </div>

            <div className="mt-1 text-[9px] text-slate-400 tracking-normal">
              Temp Rule: {ruleSummary.temperatureRule}
            </div>

            <div className="mt-1 text-[9px] text-slate-400 tracking-normal">
              RH Rule: {ruleSummary.humidityRule}
            </div>

            <div className="mt-1 text-[9px] text-slate-400 tracking-normal">
              DP Rule: {ruleSummary.dpRule}
            </div>

            {hasLinkedEvent&&(
              <div className="mt-2 border-t border-slate-200/70 pt-2 text-[9px] font-medium text-sky-700">
                Click Linked to open history with active event context
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
});

function PharmaWalls(){
  return(
    <>
      {[
        {position:[0,1.5,-13],size:[42,3,0.2]},
        {position:[0,1.5,13],size:[42,3,0.2]},
        {position:[-21,1.5,0],size:[0.2,3,26]},
        {position:[21,1.5,0],size:[0.2,3,26]}
      ].map((wall,idx)=>(
        <mesh key={idx} position={wall.position} receiveShadow castShadow>
          <boxGeometry args={wall.size}/>
          <meshStandardMaterial color="#e5e7eb" roughness={0.78}/>
        </mesh>
      ))}

      <mesh position={[0,3.0,0]} receiveShadow>
        <boxGeometry args={[42,0.08,26]}/>
        <meshStandardMaterial color="#cbd5e1" transparent opacity={0.1}/>
      </mesh>

      {[-15,-5,5,15].map((x)=>(
        <mesh key={x} position={[x,2.95,-8]} receiveShadow>
          <boxGeometry args={[3,0.05,1.5]}/>
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.38}/>
        </mesh>
      ))}
    </>
  );
}

function PharmaCameraRig({rooms,selectedRoomId,controlsRef,cameraMode,viewport}){
  const {camera}=useThree();
  const targetRef=useRef(new THREE.Vector3(0,1.2,0));
  const positionRef=useRef(new THREE.Vector3(18,16,20));
  const initializedRef=useRef(false);

  const getOverviewPose=useCallback(()=>{
    if(!rooms.length){
      return{
        target:new THREE.Vector3(0,1.15,0),
        position:new THREE.Vector3(18,16,20)
      };
    }

    const box=new THREE.Box3();

    rooms.forEach((room)=>{
      const [x,y,z]=sanitizeVector3(room.position,FALLBACK_ROOM_POSITION);
      const [sx,sy,sz]=sanitizeVector3(room.size,FALLBACK_ROOM_SIZE);
      box.expandByPoint(new THREE.Vector3(x-(sx/2),y-(sy/2),z-(sz/2)));
      box.expandByPoint(new THREE.Vector3(x+(sx/2),y+(sy/2),z+(sz/2)));
    });

    const center=box.getCenter(new THREE.Vector3());
    const size=box.getSize(new THREE.Vector3());
    const maxDim=Math.max(size.x,size.z,18);

    const distance=viewport.type==="mobile"
      ?maxDim*1.15
      :viewport.type==="tablet"
        ?maxDim*1.0
        :maxDim*0.9;

    const target=new THREE.Vector3(center.x,Math.max(1.15,center.y),center.z);
    const position=new THREE.Vector3(
      center.x+distance*0.68,
      center.y+Math.max(10,distance*0.42),
      center.z+distance
    );

    return{target,position};
  },[rooms,viewport]);

  const getFocusPose=useCallback((room)=>{
    const [x,y,z]=sanitizeVector3(room?.position,FALLBACK_ROOM_POSITION);
    const [sx,sy,sz]=sanitizeVector3(room?.size,FALLBACK_ROOM_SIZE);

    const distance=viewport.type==="mobile"?13.5:11.5;
    const target=new THREE.Vector3(x,y+0.8,z);
    const position=new THREE.Vector3(
      x+Math.max(7.5,sx*1.8),
      y+Math.max(4.2,sy*2.2),
      z+Math.max(distance,sz*2.4)
    );

    return{target,position};
  },[viewport]);

  useEffect(()=>{
    const fallbackRoom=rooms[0]||{position:FALLBACK_ROOM_POSITION,size:FALLBACK_ROOM_SIZE};
    const selectedRoom=rooms.find((room)=>room.id===selectedRoomId)||fallbackRoom;

    const pose=cameraMode==="focus"&&selectedRoomId
      ?getFocusPose(selectedRoom)
      :getOverviewPose();

    targetRef.current.copy(pose.target);
    positionRef.current.copy(pose.position);

    if(!initializedRef.current){
      camera.position.copy(pose.position);
      camera.lookAt(pose.target);
      if(controlsRef.current){
        controlsRef.current.target.copy(pose.target);
        controlsRef.current.update();
      }
      initializedRef.current=true;
    }
  },[camera,cameraMode,controlsRef,getFocusPose,getOverviewPose,rooms,selectedRoomId]);

  useFrame(()=>{
    camera.position.lerp(positionRef.current,0.06);
    if(controlsRef.current){
      controlsRef.current.target.lerp(targetRef.current,0.08);
      controlsRef.current.update();
    }else{
      camera.lookAt(targetRef.current);
    }
  });

  return null;
}

function FactorySceneCanvas({
  rooms,
  selectedRoomId,
  onSelectRoom,
  viewport,
  cameraMode,
  controlsRef,
  onCreated,
  onError
}){
  const normalizedRooms=useMemo(()=>{
    return normalizeRooms(rooms);
  },[rooms]);

  useEffect(()=>{
    console.log("[FactorySceneCanvas] rooms",rooms);
    console.log("[FactorySceneCanvas] roomCount",Array.isArray(rooms)?rooms.length:0);
    console.log(
      "[FactorySceneCanvas] normalizedRoomPreview",
      normalizedRooms.map((room)=>({
        id:room?.id,
        roomId:room?.roomId,
        name:room?.name,
        position:room?.position,
        size:room?.size,
        status:room?.status
      }))
    );
  },[rooms,normalizedRooms]);

  return(
    <Canvas
      shadows
      dpr={1}
      gl={{
        antialias:false,
        alpha:true,
        stencil:false,
        depth:true,
        powerPreference:"high-performance",
        preserveDrawingBuffer:false,
        failIfMajorPerformanceCaveat:false
      }}
      camera={{position:[18,16,20],fov:viewport.type==="mobile"?52:44,near:0.1,far:200}}
      onCreated={({gl})=>{
        try{
          const context=gl?.getContext?.();
          if(!context) throw new Error("WebGL context not available after Canvas creation.");
          onCreated?.();
        }catch(error){
          onError?.(error);
        }
      }}
      onPointerMissed={()=>{
        document.body.style.cursor="default";
      }}
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.62}/>
        <hemisphereLight skyColor="#ffffff" groundColor="#dbe4ea" intensity={0.45}/>
        <directionalLight
          position={[10,15,10]}
          intensity={1.18}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight position={[0,5,0]} intensity={0.24}/>

        <Environment preset="warehouse"/>

        <PharmaFloor/>
        <PharmaWalls/>

        <mesh position={[0,1.2,0]} castShadow receiveShadow>
          <boxGeometry args={[2,2,2]}/>
          <meshStandardMaterial color="#2563eb"/>
        </mesh>

        {normalizedRooms
          .filter((room)=>room&&room.id)
          .map((room,index)=>{
            const safePosition=isValidVector3(room.position)
              ? room.position
              : [...FALLBACK_ROOM_POSITION];

            const safeSize=isValidVector3(room.size)
              ? room.size
              : [...FALLBACK_ROOM_SIZE];

            return(
              <PharmaRoom
                key={room.id}
                room={{
                  ...room,
                  position:safePosition,
                  size:safeSize
                }}
                selectedRoomId={selectedRoomId}
                onSelectRoom={onSelectRoom}
                onEnterRoom={(id)=>onSelectRoom?.(id,"overview")}
                viewport={viewport}
              />
            );
          })}

        <PharmaCameraRig
          rooms={normalizedRooms}
          selectedRoomId={selectedRoomId}
          controlsRef={controlsRef}
          cameraMode={cameraMode}
          viewport={viewport}
        />

        <OrbitControls
          ref={controlsRef}
          enablePan
          enableZoom
          enableRotate
          minDistance={viewport.type==="mobile"?15:10}
          maxDistance={viewport.type==="mobile"?40:52}
          maxPolarAngle={Math.PI/2.15}
          target={[0,1.2,0]}
        />
      </Suspense>
    </Canvas>
  );
}

function HeaderButton({active=false,children,onClick}){
  return(
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium tracking-normal transition ${
        active
          ?"bg-white text-blue-900"
          :"bg-blue-700 text-white hover:bg-blue-600"
      }`}
    >
      {children}
    </button>
  );
}

function SelectedRoomDetails({selectedRoom,onSelectRoom}){
  if(!selectedRoom) return null;

  const selectedStatusVisual=getStatusVisual(selectedRoom);
  const selectedSourceVisual=getSourceVisual(selectedRoom?.source);
  const selectedRoomPaused=isRoomPaused(selectedRoom);
  const selectedRuleSummary=getRoomRuleSummary(selectedRoom||{});
  const selectedDPUnit=getRoomDPUnit(selectedRoom);
  const selectedAlertTypeLabel=formatAlertTypeLabel(getRoomAlertType(selectedRoom));
  const selectedSeverity=getRoomAlertSeverity(selectedRoom);

  return(
    <div className="border-t border-gray-200 bg-white p-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Selected Room Details
              </h3>

              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  selectedRoomPaused ? "bg-slate-200 text-slate-700" : selectedStatusVisual.badgeClass
                }`}
              >
                {selectedRoomPaused ? "Paused" : selectedRoom.status}
              </span>

              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${selectedSourceVisual.badgeClass}`}
              >
                {formatSourceLabel(selectedRoom.source)}
              </span>
            </div>

            <div className="mt-3 text-lg font-semibold text-slate-900">
              {selectedRoom.roomId||selectedRoom.id}
            </div>

            <div className="text-sm text-slate-600">
              {selectedRoom.name||"—"} • {selectedRoom.category||"—"}
            </div>

            <div className="mt-3 text-sm text-slate-700">
              <span className="font-semibold">Sensor:</span> {selectedRoom.sensorId||"—"}
            </div>

            <div className="mt-1 text-sm text-slate-700">
              <span className="font-semibold">Alert Type:</span> {selectedAlertTypeLabel}
            </div>

            <div className="mt-1 text-sm text-slate-700">
              <span className="font-semibold">Severity:</span>{" "}
              {selectedSeverity==="normal"
                ? "Normal"
                : selectedSeverity.charAt(0).toUpperCase()+selectedSeverity.slice(1)}
            </div>

            <div className="mt-3 text-sm text-slate-600">
              {selectedRoom.alertMessage||"Within configured room limits"}
            </div>

            {selectedRoom.deviationFlag&&selectedRoomPaused!==true&&(
              <div className="mt-2 text-sm font-semibold text-red-600">
                Deviation confirmed
              </div>
            )}

            {hasWorkflowLinkage(selectedRoom)&&(
              <button
                type="button"
                onClick={()=>onSelectRoom?.(selectedRoom.id,"history")}
                className="mt-3 rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-200"
              >
                Open Linked History
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:min-w-[360px]">
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-3">
              <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Temperature
              </div>
              <div className="mt-1 text-lg font-semibold text-slate-900">
                {formatReading(selectedRoom.temperature,"°C",1)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Rule: {selectedRuleSummary.temperatureRule}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3 py-3">
              <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Humidity
              </div>
              <div className="mt-1 text-lg font-semibold text-slate-900">
                {formatReading(selectedRoom.humidity,"%",1)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Rule: {selectedRuleSummary.humidityRule}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3 py-3">
              <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Differential Pressure
              </div>
              <div className="mt-1 text-lg font-semibold text-slate-900">
                {formatReading(getRoomDPValue(selectedRoom),selectedDPUnit,2)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Rule: {selectedRuleSummary.dpRule}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FactorySceneFallback({
  rooms,
  selectedRoomId,
  onSelectRoom,
  onRetry,
  reason="3D renderer unavailable"
}){
  const normalizedRooms=normalizeRooms(rooms);

  return(
    <div className="rounded-b-2xl border-t border-amber-200 bg-amber-50 p-4">
      <div className="rounded-2xl border border-amber-200 bg-white/80 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-amber-800">
              3D scene unavailable
            </div>
            <p className="mt-1 text-sm text-amber-700">
              {reason}. Use the room tiles below to continue monitoring and investigation flow.
            </p>
          </div>

          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-amber-300 bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-200"
          >
            Retry 3D
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {normalizedRooms.map((room)=>{
            const isSelected=room.id===selectedRoomId;
            const paused=isRoomPaused(room);
            const statusVisual=getStatusVisual(room);
            const monitoringVisual=getMonitoringVisual(room);
            const sourceVisual=getSourceVisual(room.source);
            const dpUnit=getRoomDPUnit(room);
            const ruleSummary=getRoomRuleSummary(room);
            const severity=getRoomAlertSeverity(room);

            return(
              <button
                key={room.id}
                type="button"
                onClick={()=>onSelectRoom?.(room.id,"overview")}
                className={`rounded-2xl border p-4 text-left shadow-sm transition ${
                  isSelected
                    ?"border-sky-400 bg-sky-50"
                    :"border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      {room.roomId||room.id}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {room.name||"—"}
                    </div>
                  </div>

                  <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                    paused ? "bg-slate-200 text-slate-700" : statusVisual.badgeClass
                  }`}>
                    {paused ? "Paused" : room.status||"Normal"}
                  </span>
                </div>

                <div className="mt-2 text-[11px] text-slate-500">
                  Category: {room.category||"—"}
                </div>

                <div className="mt-1 text-[11px] text-slate-500">
                  Alert Type: {formatAlertTypeLabel(getRoomAlertType(room))}
                </div>

                <div className="mt-1 text-[11px] text-slate-500">
                  Severity: {severity==="normal" ? "Normal" : severity.charAt(0).toUpperCase()+severity.slice(1)}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 px-2 py-2">
                    <div className="text-[10px] text-slate-400">Temp</div>
                    <div className="mt-1 font-semibold text-slate-800">
                      {formatReading(room.temperature,"°C",1)}
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-2 py-2">
                    <div className="text-[10px] text-slate-400">RH</div>
                    <div className="mt-1 font-semibold text-slate-800">
                      {formatReading(room.humidity,"%",1)}
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-2 py-2">
                    <div className="text-[10px] text-slate-400">DP</div>
                    <div className="mt-1 font-semibold text-slate-800">
                      {formatReading(getRoomDPValue(room),dpUnit,2)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className={`rounded-full px-2 py-1 text-[10px] font-medium ${monitoringVisual.badgeClass}`}>
                    {paused ? "Monitoring Off" : monitoringVisual.label}
                  </span>

                  <span className={`rounded-full px-2 py-1 text-[10px] font-medium ${sourceVisual.badgeClass}`}>
                    {formatSourceLabel(room.source)}
                  </span>

                  {hasWorkflowLinkage(room)&&(
                    <span className="rounded-full bg-sky-100 px-2 py-1 text-[10px] font-medium text-sky-700">
                      Linked
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1 text-[10px] text-slate-500">
                  <div>Sensor: {room.sensorId||"—"}</div>
                  <div>Temp Rule: {ruleSummary.temperatureRule}</div>
                  <div>RH Rule: {ruleSummary.humidityRule}</div>
                  <div>DP Rule: {ruleSummary.dpRule}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function FactoryScene({
  rooms,
  selectedRoomId,
  onSelectRoom,
  globalMonitoringEnabled=true
}){
  const containerRef=useRef(null);
  const controlsRef=useRef(null);
  const audioContextRef=useRef(null);
  const previousStatusMapRef=useRef(new Map());
  const notificationStateRef=useRef(new Map());
  const hasInitializedAlertsRef=useRef(false);

  const[isFullscreen,setIsFullscreen]=useState(false);
  const[viewport,setViewport]=useState(getViewportConfig());
  const[cameraMode,setCameraMode]=useState("overview");
  const[showStats,setShowStats]=useState(false);
  const[audioArmed,setAudioArmed]=useState(false);
  const[voiceEnabled,setVoiceEnabled]=useState(
    ENVIRONMENT_MONITOR_CONFIG.defaultVoiceEnabled ?? true
  );
  const[webglProbeDone,setWebglProbeDone]=useState(false);
  const[webglAvailable,setWebglAvailable]=useState(true);
  const[canvasFailed,setCanvasFailed]=useState(false);
  const[canvasResetKey,setCanvasResetKey]=useState(0);

  const normalizedRooms=useMemo(()=>{
    return normalizeRooms(rooms);
  },[rooms]);

  const selectedRoom=useMemo(()=>{
    return normalizedRooms.find((room)=>room.id===selectedRoomId)||null;
  },[normalizedRooms,selectedRoomId]);

  const monitoredRooms=useMemo(()=>{
    return normalizedRooms.filter((room)=>room.monitoringEnabled!==false);
  },[normalizedRooms]);

  const pausedRooms=useMemo(()=>{
    return normalizedRooms.filter((room)=>isRoomPaused(room));
  },[normalizedRooms]);

  const alertCount=useMemo(()=>{
    return monitoredRooms.filter((room)=>room.status==="Alert").length;
  },[monitoredRooms]);

  const warningCount=useMemo(()=>{
    return monitoredRooms.filter((room)=>room.status==="Warning").length;
  },[monitoredRooms]);

  const normalCount=useMemo(()=>{
    return monitoredRooms.filter((room)=>room.status==="Normal").length;
  },[monitoredRooms]);

  const avgTemperature=useMemo(()=>{
    if(!monitoredRooms.length) return "—";
    const values=monitoredRooms
      .map((room)=>room.temperature)
      .filter((value)=>value!=null&&!Number.isNaN(Number(value)))
      .map((value)=>Number(value));

    if(!values.length) return "—";
    const total=values.reduce((acc,value)=>acc+value,0);
    return `${Math.round((total/values.length)*10)/10}°C`;
  },[monitoredRooms]);

  const avgHumidity=useMemo(()=>{
    if(!monitoredRooms.length) return "—";
    const values=monitoredRooms
      .map((room)=>room.humidity)
      .filter((value)=>value!=null&&!Number.isNaN(Number(value)))
      .map((value)=>Number(value));

    if(!values.length) return "—";
    const total=values.reduce((acc,value)=>acc+value,0);
    return `${Math.round((total/values.length)*10)/10}%`;
  },[monitoredRooms]);

  const avgDP=useMemo(()=>{
    if(!monitoredRooms.length) return "—";
    const values=monitoredRooms
      .map((room)=>getRoomDPValue(room))
      .filter((value)=>value!=null&&!Number.isNaN(Number(value)))
      .map((value)=>Number(value));

    if(!values.length) return "—";

    const total=values.reduce((acc,value)=>acc+value,0);
    const roomWithUnit=monitoredRooms.find((room)=>getRoomDPUnit(room));
    const avgUnit=roomWithUnit ? getRoomDPUnit(roomWithUnit) : "Pa";
    return `${Math.round((total/values.length)*100)/100}${avgUnit}`;
  },[monitoredRooms]);

  useEffect(()=>{
    const supported=hasWebGLSupport();
    setWebglAvailable(supported);
    setWebglProbeDone(true);
  },[]);

  useEffect(()=>{
    const handleResize=()=>{
      setViewport(getViewportConfig());
    };

    const handleFullscreenChange=()=>{
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    window.addEventListener("resize",handleResize);
    document.addEventListener("fullscreenchange",handleFullscreenChange);

    return()=>{
      window.removeEventListener("resize",handleResize);
      document.removeEventListener("fullscreenchange",handleFullscreenChange);
      document.body.style.cursor="default";
    };
  },[]);

  useEffect(()=>{
    if(selectedRoomId){
      setCameraMode("focus");
    }else{
      setCameraMode("overview");
    }
  },[selectedRoomId]);

  useEffect(()=>{
  const currentMap=new Map();
  const now=Date.now();

  normalizedRooms.forEach((room)=>{
    currentMap.set(room.id,{
      status:room.status,
      deviationFlag:Boolean(room.deviationFlag),
      alertSeverity:getRoomAlertSeverity(room),
      monitoringEnabled:room.monitoringEnabled!==false,
      room
    });
  });

  if(!hasInitializedAlertsRef.current){
    previousStatusMapRef.current=currentMap;
    hasInitializedAlertsRef.current=true;
    return;
  }

  const getVoiceMessage=(room,currentState)=>{
    const roomName=room.name||room.roomId||room.id||"room";
    const alertTypeLabel=formatAlertTypeLabel(getRoomAlertType(room));

    const temperatureText=room.temperature!=null
      ?`${Number(room.temperature).toFixed(1)} degree Celsius`
      :"temperature unavailable";

    const humidityText=room.humidity!=null
      ?`${Number(room.humidity).toFixed(1)} percent relative humidity`
      :"humidity unavailable";

    const dpValue=getRoomDPValue(room);
    const dpUnit=getRoomDPUnit(room)||"Pa";
    const dpText=dpValue!=null
      ?`${Number(dpValue).toFixed(2)} ${dpUnit}`
      :"differential pressure unavailable";

    if(currentState==="Warning"){
      return `${roomName}. Near limit warning. ${alertTypeLabel}. Current values: temperature ${temperatureText}, humidity ${humidityText}, differential pressure ${dpText}. Please review the room.`;
    }

    if(currentState==="Alert"){
      return `${roomName}. Out of limit alert. ${alertTypeLabel}. Current values: temperature ${temperatureText}, humidity ${humidityText}, differential pressure ${dpText}. Operator attention required.`;
    }

    if(currentState==="Critical"){
      return `${roomName}. Critical deviation confirmed. ${alertTypeLabel}. Current values: temperature ${temperatureText}, humidity ${humidityText}, differential pressure ${dpText}. Immediate action required.`;
    }

    return `${roomName}. Environmental status update.`;
  };

  if(audioArmed&&globalMonitoringEnabled){
    normalizedRooms.forEach((room)=>{
      if(isRoomPaused(room)){
        notificationStateRef.current.delete(room.id);
        return;
      }

      const previous=previousStatusMapRef.current.get(room.id);
      const currentState=getRoomNotificationState(room);
      const previousState=previous ? getRoomNotificationState(previous.room) : "Normal";
      const stateChanged=currentState!==previousState;

      if(currentState==="Normal"){
        notificationStateRef.current.delete(room.id);
        return;
      }

      const cooldownMs=ENVIRONMENT_MONITOR_CONFIG.audioCooldownMs?.[currentState] ?? 60000;
      const previousNotification=notificationStateRef.current.get(room.id);
      const canRepeat=!previousNotification||now-previousNotification.lastNotifiedAt>=cooldownMs;
      const shouldNotify=stateChanged||canRepeat;

      if(!shouldNotify) return;

      if(currentState==="Warning"){
        playWarningBeep(audioContextRef.current);
        speakAnnouncement(getVoiceMessage(room,currentState),voiceEnabled);
      }

      if(currentState==="Alert"){
        playAlertBeep(audioContextRef.current);
        speakAnnouncement(getVoiceMessage(room,currentState),voiceEnabled);
      }

      if(currentState==="Critical"){
        playCriticalBeep(audioContextRef.current);
        speakAnnouncement(getVoiceMessage(room,currentState),voiceEnabled);
      }

      notificationStateRef.current.set(room.id,{
        state:currentState,
        lastNotifiedAt:now
      });
    });
  }

  previousStatusMapRef.current=currentMap;
},[normalizedRooms,audioArmed,voiceEnabled,globalMonitoringEnabled]);

  const handleOverview=useCallback(()=>{
    setCameraMode("overview");
    onSelectRoom?.(null,"overview");
  },[onSelectRoom]);

  const handleFocusSelected=useCallback(()=>{
    if(selectedRoomId){
      setCameraMode("focus");
    }
  },[selectedRoomId]);

  const handleToggleFullscreen=useCallback(async()=>{
    try{
      if(!document.fullscreenElement&&containerRef.current){
        await containerRef.current.requestFullscreen();
      }else if(document.fullscreenElement){
        await document.exitFullscreen();
      }
    }catch{
      // no-op
    }
  },[]);

  const handleToggleAudio=useCallback(async()=>{
    if(!audioContextRef.current){
      audioContextRef.current=createAudioContext();
    }

    if(audioContextRef.current?.state==="suspended"){
      try{
        await audioContextRef.current.resume();
      }catch{
        // no-op
      }
    }

    setAudioArmed((prev)=>!prev);
  },[]);

  const handleToggleVoice=useCallback(()=>{
    setVoiceEnabled((prev)=>!prev);
  },[]);

  const handleCanvasCreated=useCallback(()=>{
    setCanvasFailed(false);
  },[]);

  const handleCanvasError=useCallback((error)=>{
    console.error("[FactoryScene] Canvas failed to initialize",error);
    setCanvasFailed(true);
  },[]);

  const handleRetry3D=useCallback(()=>{
    setCanvasFailed(false);
    setCanvasResetKey((prev)=>prev+1);
  },[]);

  const canvasHeight=getCanvasDimensions(isFullscreen);

  return(
    <div
      ref={containerRef}
      className={`bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100 ${
        isFullscreen?"fixed inset-0 z-50 rounded-none":""
      }`}
    >
      <div className={`bg-gradient-to-r from-blue-900 to-blue-800 text-white px-4 py-3 flex items-center justify-between ${
        viewport.type==="mobile"?"flex-col gap-2":"flex-row"
      }`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-blue-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/>
            </svg>
          </div>

          <div className="min-w-0">
            <h1 className="font-semibold text-lg leading-tight tracking-normal truncate">
              DigitizerX • Live Environmental Monitoring
            </h1>
            <p className="text-xs text-blue-200 tracking-normal">
              Room, sensor, and GMP condition visualization
            </p>
          </div>
        </div>

        <div className={`flex gap-2 ${viewport.type==="mobile"?"w-full flex-wrap":"flex-nowrap"}`}>
          <HeaderButton active={cameraMode==="overview"} onClick={handleOverview}>
            Overview
          </HeaderButton>

          <HeaderButton active={cameraMode==="focus"} onClick={handleFocusSelected}>
            Focus Selected
          </HeaderButton>

          <HeaderButton onClick={()=>setShowStats((prev)=>!prev)}>
            {showStats?"Hide Stats":"Show Stats"}
          </HeaderButton>

          <HeaderButton active={audioArmed} onClick={handleToggleAudio}>
            {audioArmed?"Audio Armed":"Arm Audio"}
          </HeaderButton>

          <HeaderButton active={voiceEnabled} onClick={handleToggleVoice}>
            {voiceEnabled?"Voice On":"Voice Off"}
          </HeaderButton>

          <HeaderButton onClick={handleToggleFullscreen}>
            {isFullscreen?"Exit Fullscreen":"Fullscreen"}
          </HeaderButton>
        </div>
      </div>

      {showStats&&(
        <div className="bg-gray-50 border-b border-gray-200 px-4 py-3 grid grid-cols-2 md:grid-cols-7 gap-3 text-xs">
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Alert Rooms</div>
            <div className="mt-1 font-semibold text-red-600">{alertCount}</div>
          </div>

          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Warning Rooms</div>
            <div className="mt-1 font-semibold text-amber-600">{warningCount}</div>
          </div>

          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Normal Rooms</div>
            <div className="mt-1 font-semibold text-emerald-600">{normalCount}</div>
          </div>

          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Paused Rooms</div>
            <div className="mt-1 font-semibold text-slate-600">{pausedRooms.length}</div>
          </div>

          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Avg Temperature</div>
            <div className="mt-1 font-semibold text-slate-800">{avgTemperature}</div>
          </div>

          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Avg Humidity</div>
            <div className="mt-1 font-semibold text-slate-800">{avgHumidity}</div>
          </div>

          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Avg DP</div>
            <div className="mt-1 font-semibold text-slate-800">{avgDP}</div>
          </div>
        </div>
      )}

      {webglProbeDone&&(!webglAvailable||canvasFailed) ? (
        <FactorySceneFallback
          rooms={normalizedRooms}
          selectedRoomId={selectedRoomId}
          onSelectRoom={onSelectRoom}
          onRetry={handleRetry3D}
          reason={!webglAvailable
            ?"WebGL support probe failed in this session"
            :"Canvas initialization failed for this renderer session"}
        />
      ) : (
        <div className={canvasHeight}>
          <SceneErrorBoundary
            resetKey={canvasResetKey}
            onError={handleCanvasError}
            fallback={
              <FactorySceneFallback
                rooms={normalizedRooms}
                selectedRoomId={selectedRoomId}
                onSelectRoom={onSelectRoom}
                onRetry={handleRetry3D}
                reason="3D renderer crashed while mounting"
              />
            }
          >
            <FactorySceneCanvas
              key={canvasResetKey}
              rooms={normalizedRooms}
              selectedRoomId={selectedRoomId}
              onSelectRoom={onSelectRoom}
              viewport={viewport}
              cameraMode={cameraMode}
              controlsRef={controlsRef}
              onCreated={handleCanvasCreated}
              onError={handleCanvasError}
            />
          </SceneErrorBoundary>
        </div>
      )}

      <SelectedRoomDetails
        selectedRoom={selectedRoom}
        onSelectRoom={onSelectRoom}
      />
    </div>
  );
}