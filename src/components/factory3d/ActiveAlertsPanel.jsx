import React,{useEffect,useMemo,useState}from"react";
import {
  isRoomPaused,
  getRoomDPValue,
  getRoomDPUnit,
  getAlertSeverity,
  getDeviationText,
  getDerivedAlertType,
  getActualValueText,
  getLimitValueText
}from"../../utils/environmentStatusUtils";

const BREAKPOINTS={
  mobile:640,
  tablet:1024,
  desktop:1280
};

const formatTime=(value)=>{
  if(!value) return "—";
  try{
    const date=new Date(value);
    return date.toLocaleTimeString("en-US",{
      hour:"2-digit",
      minute:"2-digit",
      second:"2-digit",
      hour12:false
    });
  }catch{
    return "—";
  }
};

const formatDate=(value)=>{
  if(!value) return "—";
  try{
    const date=new Date(value);
    return date.toLocaleDateString("en-US",{
      month:"short",
      day:"numeric",
      year:"numeric"
    });
  }catch{
    return "—";
  }
};

const formatDisplayValue=(value,digits=1)=>{
  if(value==null||value==="") return "—";
  const num=Number(value);
  if(Number.isFinite(num)) return num.toFixed(digits);
  return value;
};

const hasWorkflowLinkage=(room)=>{
  return Boolean(
    room?.investigationRef||
    room?.deviationNo||
    room?.capaRef||
    room?.activeEvent?.investigationRef||
    room?.activeEvent?.deviationNo||
    room?.activeEvent?.capaRef
  );
};

const getAlertStyles=(severity)=>{
  switch(severity){
    case "critical":
      return{
        bg:"bg-red-50",
        text:"text-red-700",
        border:"border-red-200",
        dot:"bg-red-500",
        badge:"bg-red-100 text-red-800",
        icon:"text-red-600"
      };
    case "high":
      return{
        bg:"bg-red-50",
        text:"text-red-700",
        border:"border-red-200",
        dot:"bg-red-500",
        badge:"bg-red-100 text-red-800",
        icon:"text-red-600"
      };
    case "warning":
      return{
        bg:"bg-amber-50",
        text:"text-amber-700",
        border:"border-amber-200",
        dot:"bg-amber-500",
        badge:"bg-amber-100 text-amber-800",
        icon:"text-amber-600"
      };
    case "paused":
      return{
        bg:"bg-slate-50",
        text:"text-slate-700",
        border:"border-slate-200",
        dot:"bg-slate-400",
        badge:"bg-slate-200 text-slate-700",
        icon:"text-slate-600"
      };
    default:
      return{
        bg:"bg-emerald-50",
        text:"text-emerald-700",
        border:"border-emerald-200",
        dot:"bg-emerald-500",
        badge:"bg-emerald-100 text-emerald-800",
        icon:"text-emerald-600"
      };
  }
};

const getStateLabel=(room)=>{
  if(!room) return "Unknown";
  if(isRoomPaused(room)) return "Paused";
  if(room.status==="Alert") return "Deviation";
  if(room.status==="Warning") return "Near Limit";
  return "Normal";
};

const getFallbackActualValue=(room)=>{
  const alertType=getDerivedAlertType(room);
  const dpUnit=getRoomDPUnit(room);

  switch(alertType){
    case "temperature_high":
    case "temperature_low":
    case "temperature_near_high":
    case "temperature_near_low":
      return room?.temperature!=null ? `${formatDisplayValue(room.temperature,1)}°C` : "—";
    case "humidity_high":
    case "humidity_low":
    case "humidity_near_high":
    case "humidity_near_low":
      return room?.humidity!=null ? `${formatDisplayValue(room.humidity,1)}%` : "—";
    case "dp_high":
    case "dp_low":
    case "dp_near_high":
    case "dp_near_low":
      return getRoomDPValue(room)!=null ? `${formatDisplayValue(getRoomDPValue(room),2)} ${dpUnit}` : "—";
    default:
      if(room?.temperature!=null&&room?.humidity!=null&&getRoomDPValue(room)!=null){
        return `${formatDisplayValue(room.temperature,1)}°C / ${formatDisplayValue(room.humidity,1)}% / ${formatDisplayValue(getRoomDPValue(room),2)} ${dpUnit}`;
      }
      if(room?.temperature!=null&&room?.humidity!=null){
        return `${formatDisplayValue(room.temperature,1)}°C / ${formatDisplayValue(room.humidity,1)}%`;
      }
      if(room?.temperature!=null){
        return `${formatDisplayValue(room.temperature,1)}°C`;
      }
      if(room?.humidity!=null){
        return `${formatDisplayValue(room.humidity,1)}%`;
      }
      if(getRoomDPValue(room)!=null){
        return `${formatDisplayValue(getRoomDPValue(room),2)} ${dpUnit}`;
      }
      return "—";
  }
};

const getFallbackLimitValue=(room)=>{
  const alertType=getDerivedAlertType(room);
  const limits=room?.limits||{};
  const dpUnit=getRoomDPUnit(room);

  switch(alertType){
    case "temperature_high":
    case "temperature_near_high":
      return limits?.temperatureMax!=null ? `${formatDisplayValue(limits.temperatureMax,1)}°C` : "—";
    case "temperature_low":
    case "temperature_near_low":
      return limits?.temperatureMin!=null ? `${formatDisplayValue(limits.temperatureMin,1)}°C` : "—";
    case "humidity_high":
    case "humidity_near_high":
      return limits?.humidityMax!=null ? `${formatDisplayValue(limits.humidityMax,1)}%` : "—";
    case "humidity_low":
    case "humidity_near_low":
      return limits?.humidityMin!=null ? `${formatDisplayValue(limits.humidityMin,1)}%` : "—";
    case "dp_high":
    case "dp_near_high":
      return limits?.dpMax!=null ? `${formatDisplayValue(limits.dpMax,2)} ${dpUnit}` : "—";
    case "dp_low":
    case "dp_near_low":
      return limits?.dpMin!=null ? `${formatDisplayValue(limits.dpMin,2)} ${dpUnit}` : "—";
    default:
      return "—";
  }
};

const getActualValue=(room)=>{
  const sharedValue=getActualValueText(room);
  if(sharedValue&&sharedValue!=="—") return sharedValue;
  return getFallbackActualValue(room);
};

const getLimitValue=(room)=>{
  const sharedValue=getLimitValueText(room);
  if(sharedValue&&sharedValue!=="—") return sharedValue;
  return getFallbackLimitValue(room);
};

function LegendPill({label,count,severity="normal"}){
  const styles=getAlertStyles(severity);

  return(
    <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium leading-none border ${styles.bg} ${styles.border}`}>
      <span className={`h-2 w-2 rounded-full ${styles.dot}`}/>
      <span className={styles.text}>{label}</span>
      {count!==undefined&&(
        <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] ${styles.badge}`}>
          {count}
        </span>
      )}
    </div>
  );
}

function SeverityIndicator({severity,size="sm"}){
  const styles=getAlertStyles(severity);
  const dimensions=size==="sm"?"h-2 w-2":"h-3 w-3";

  return(
    <div className={`relative ${dimensions}`}>
      <span className={`absolute inset-0 rounded-full ${styles.dot} animate-ping opacity-75`}/>
      <span className={`absolute inset-0 rounded-full ${styles.dot}`}/>
    </div>
  );
}

function MetricCard({label,value,subtitle,highlightClass=""}){
  return(
    <div className="bg-white rounded-lg p-3 border border-slate-100">
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className={`mt-1 text-sm font-semibold ${highlightClass||"text-slate-800"}`}>
        {value}
      </div>
      {subtitle&&(
        <div className="text-[9px] text-slate-400 mt-1 font-mono">
          {subtitle}
        </div>
      )}
    </div>
  );
}

function LinkedBadge({room,onClick}){
  if(!hasWorkflowLinkage(room)){
    return null;
  }

  return(
    <button
      type="button"
      onClick={(e)=>{
        e.stopPropagation();
        onClick?.();
      }}
      className="inline-flex items-center rounded-full bg-sky-100 px-2 py-1 text-[10px] font-semibold text-sky-700 hover:bg-sky-200"
      title="Open linked room detail"
    >
      Linked
    </button>
  );
}

function AlertCard({room,isSelected,onSelectRoom,lastUpdated}){
  const severity=getAlertSeverity(room);
  const styles=getAlertStyles(severity);
  const actualValue=getActualValue(room);
  const limitValue=getLimitValue(room);
  const deviationText=getDeviationText(room);
  const stateLabel=getStateLabel(room);

  return(
    <div className={`rounded-xl border transition-all duration-200 overflow-hidden ${
      isSelected
        ?"border-sky-300 ring-2 ring-sky-200"
        :`border-slate-200 hover:border-sky-200`
    } ${styles.bg}`}>
      <div className="px-4 py-3 border-b border-slate-200/70">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <SeverityIndicator severity={severity} size="md"/>
            <div>
              <h4 className="font-semibold text-sm text-slate-800">{room.name||room.roomName||room.roomId||room.id}</h4>
              <p className="text-xs text-slate-500 mt-0.5">{room.category}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={()=>onSelectRoom(room.id,"overview")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              isSelected
                ?"bg-sky-600 text-white"
                :"bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:border-sky-200"
            }`}
          >
            {isSelected?"Selected":"View Room"}
          </button>
        </div>
      </div>

      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${styles.bg} ${styles.text} border ${styles.border}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`}/>
            {stateLabel}
            <span className="ml-1 font-mono">{deviationText}</span>
          </span>

          {room.deviationFlag&&(
            <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold text-red-700">
              Deviation
            </span>
          )}

          <LinkedBadge room={room} onClick={()=>onSelectRoom(room.id,"overview")}/>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <MetricCard
            label="Current"
            value={actualValue}
            highlightClass={styles.text}
          />
          <MetricCard
            label="Limit"
            value={limitValue}
          />
          <MetricCard
            label="Sensor"
            value={room.sensorId||"—"}
            subtitle={room.sensorName||"Environmental Sensor"}
          />
          <MetricCard
            label="Last Update"
            value={formatTime(room.lastReadingTime||room.updatedAt||lastUpdated)}
            subtitle={formatDate(room.lastReadingTime||room.updatedAt||lastUpdated)}
          />
        </div>

        <div className="mt-3 pt-3 border-t border-slate-200 flex justify-between items-center gap-3">
          <span className="text-xs text-slate-500">
            {room.roomId||room.id} • {room.cleanliness||"ISO 8"}
          </span>
          <span className="text-xs text-slate-400 text-right">
            {room.alertMessage||room?.activeEvent?.message||(room.status==="Warning"?"Near-limit guidance active":"Environmental deviation")}
          </span>
        </div>
      </div>
    </div>
  );
}

function AlertTableRow({room,isSelected,onSelectRoom,lastUpdated}){
  const severity=getAlertSeverity(room);
  const styles=getAlertStyles(severity);
  const actualValue=getActualValue(room);
  const limitValue=getLimitValue(room);
  const deviationText=getDeviationText(room);
  const stateLabel=getStateLabel(room);

  return(
    <tr className={`border-b border-slate-200 transition-colors ${
      isSelected?styles.bg:"hover:bg-slate-50"
    }`}>
      <td className="px-4 py-4">
        <div className="flex items-center gap-3">
          <SeverityIndicator severity={severity}/>
          <div>
            <div className="font-medium text-slate-800">{room.name||room.roomName||room.roomId||room.id}</div>
            <div className="text-xs text-slate-500">{room.roomId||room.id}</div>
          </div>
        </div>
      </td>

      <td className="px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${styles.bg} ${styles.text}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`}/>
            {stateLabel}
            <span className="ml-1 text-[10px] opacity-80">{deviationText}</span>
          </span>

          {room.deviationFlag&&(
            <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-1 text-[10px] font-semibold text-red-700">
              Deviation
            </span>
          )}

          <LinkedBadge room={room} onClick={()=>onSelectRoom(room.id,"overview")}/>
        </div>
      </td>

      <td className={`px-4 py-4 font-semibold ${styles.text}`}>
        {actualValue}
      </td>

      <td className="px-4 py-4 text-slate-700">
        {limitValue}
      </td>

      <td className="px-4 py-4">
        <div className="font-mono text-xs text-slate-700">{room.sensorId||"—"}</div>
        <div className="text-[10px] text-slate-500">{room.sensorName||"Environmental Sensor"}</div>
      </td>

      <td className="px-4 py-4">
        <div className="text-xs text-slate-500">
          <div>{formatTime(room.lastReadingTime||room.updatedAt||lastUpdated)}</div>
          <div className="text-[10px]">{formatDate(room.lastReadingTime||room.updatedAt||lastUpdated)}</div>
        </div>
      </td>

      <td className="px-4 py-4">
        <button
          type="button"
          onClick={()=>onSelectRoom(room.id,"overview")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
            isSelected
              ?"bg-sky-600 text-white"
              :"bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:border-sky-200"
          }`}
        >
          {isSelected?"Selected":"View Room"}
        </button>
      </td>
    </tr>
  );
}

function StatCard({label,value,severity="normal",icon}){
  const styles=getAlertStyles(severity);

  return(
    <div className="bg-white rounded-xl border border-slate-200 p-3">
      <div className="flex items-center gap-2">
        <div className={`p-2 rounded-lg ${styles.bg}`}>
          {icon}
        </div>
        <div>
          <div className="text-xs text-slate-500">{label}</div>
          <div className="text-xl font-semibold text-slate-800">{value}</div>
        </div>
      </div>
    </div>
  );
}

function StatisticsBar({totalRooms,criticalCount,deviationCount,nearLimitCount,normalCount,pausedCount}){
  return(
    <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
      <StatCard
        label="Total Rooms"
        value={totalRooms}
        icon={
          <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7h18M6 3h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/>
          </svg>
        }
      />

      <StatCard
        label="Critical"
        value={criticalCount}
        severity="critical"
        icon={
          <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-7.938 4h15.876c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L2.33 16c-.77 1.333.192 3 1.732 3z"/>
          </svg>
        }
      />

      <StatCard
        label="Deviation"
        value={deviationCount}
        severity="high"
        icon={
          <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z"/>
          </svg>
        }
      />

      <StatCard
        label="Near Limit"
        value={nearLimitCount}
        severity="warning"
        icon={
          <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
        }
      />

      <StatCard
        label="Normal"
        value={normalCount}
        severity="normal"
        icon={
          <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 0A9 9 0 113 12a9 9 0 0118 0z"/>
          </svg>
        }
      />

      <StatCard
        label="Paused"
        value={pausedCount}
        severity="paused"
        icon={
          <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6M5 5h14v14H5z"/>
          </svg>
        }
      />
    </div>
  );
}

function FilterBar({activeFilter,onFilterChange}){
  const filters=[
    {id:"all",label:"All Active"},
    {id:"critical",label:"Critical"},
    {id:"deviation",label:"Deviation"},
    {id:"near_limit",label:"Near Limit"}
  ];

  return(
    <div className="flex flex-wrap gap-2">
      {filters.map((filter)=>{
        const severity=
          filter.id==="critical"
            ?"critical"
            :filter.id==="deviation"
              ?"high"
              :filter.id==="near_limit"
                ?"warning"
                :"normal";

        const styles=getAlertStyles(severity);

        return(
          <button
            key={filter.id}
            type="button"
            onClick={()=>onFilterChange(filter.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeFilter===filter.id
                ? `${styles.bg} ${styles.text} border ${styles.border}`
                : "bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            {filter.label}
          </button>
        );
      })}
    </div>
  );
}

export default function ActiveAlertsPanel({
  rooms=[],
  activeAlerts=[],
  selectedRoomId,
  onSelectRoom,
  lastUpdated
}){
  const[viewport,setViewport]=useState({type:"desktop",cols:12});
  const[filter,setFilter]=useState("all");
  const[expanded,setExpanded]=useState(true);

  useEffect(()=>{
    const handleResize=()=>{
      const width=window.innerWidth;
      if(width<BREAKPOINTS.mobile){
        setViewport({type:"mobile",cols:4});
      }else if(width<BREAKPOINTS.tablet){
        setViewport({type:"tablet",cols:8});
      }else{
        setViewport({type:"desktop",cols:12});
      }
    };

    handleResize();
    window.addEventListener("resize",handleResize);
    return()=>window.removeEventListener("resize",handleResize);
  },[]);

  const pausedRooms=useMemo(()=>{
    return rooms.filter((room)=>isRoomPaused(room));
  },[rooms]);

  const monitoredRooms=useMemo(()=>{
    return rooms.filter((room)=>!isRoomPaused(room));
  },[rooms]);

  const safeActiveAlerts=useMemo(()=>{
    const baseAlerts=Array.isArray(activeAlerts) ? activeAlerts : [];

    return baseAlerts.filter((room)=>{
      if(isRoomPaused(room)) return false;
      return room.status==="Warning"||room.status==="Alert";
    });
  },[activeAlerts]);

  const totalRooms=rooms.length||0;

  const criticalCount=useMemo(()=>{
    return safeActiveAlerts.filter((room)=>getAlertSeverity(room)==="critical").length;
  },[safeActiveAlerts]);

  const deviationCount=useMemo(()=>{
    return safeActiveAlerts.filter((room)=>room.status==="Alert").length;
  },[safeActiveAlerts]);

  const nearLimitCount=useMemo(()=>{
    return safeActiveAlerts.filter((room)=>room.status==="Warning").length;
  },[safeActiveAlerts]);

  const normalCount=useMemo(()=>{
    return monitoredRooms.filter((room)=>room.status==="Normal").length;
  },[monitoredRooms]);

  const filteredAlerts=useMemo(()=>{
    if(filter==="all") return safeActiveAlerts;
    if(filter==="critical"){
      return safeActiveAlerts.filter((room)=>getAlertSeverity(room)==="critical");
    }
    if(filter==="deviation"){
      return safeActiveAlerts.filter((room)=>room.status==="Alert");
    }
    if(filter==="near_limit"){
      return safeActiveAlerts.filter((room)=>room.status==="Warning");
    }
    return safeActiveAlerts;
  },[safeActiveAlerts,filter]);

  const emptyTitle=pausedRooms.length===totalRooms&&totalRooms>0
    ?"Monitoring Paused"
    :"All Systems Normal";

  const emptyMessage=pausedRooms.length===totalRooms&&totalRooms>0
    ?"All room monitoring is currently paused. Start monitoring to resume live near-limit and deviation tracking."
    :"No active near-limit or deviation conditions at this time. All monitored parameters are within configured room limits.";

  return(
    <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden transition-all duration-300">
      <div className="px-4 py-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-xl">
              <svg className="w-5 h-5 text-blue-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
              </svg>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">Active Conditions</h3>
              <p className="text-sm text-slate-500">
                Live near-limit guidance, deviations, and confirmed critical deviations
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={()=>setExpanded((prev)=>!prev)}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors lg:hidden"
          >
            <svg className={`w-5 h-5 text-slate-600 transform transition-transform ${expanded?"rotate-180":""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/>
            </svg>
          </button>
        </div>

        <StatisticsBar
          totalRooms={totalRooms}
          criticalCount={criticalCount}
          deviationCount={deviationCount}
          nearLimitCount={nearLimitCount}
          normalCount={normalCount}
          pausedCount={pausedRooms.length}
        />

        <div className="mt-4">
          <FilterBar activeFilter={filter} onFilterChange={setFilter}/>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <LegendPill label="Normal" count={normalCount} severity="normal"/>
          <LegendPill label="Critical" count={criticalCount} severity="critical"/>
          <LegendPill label="Deviation" count={deviationCount} severity="high"/>
          <LegendPill label="Near Limit" count={nearLimitCount} severity="warning"/>
          <LegendPill label="Paused" count={pausedRooms.length} severity="paused"/>

          <div className="inline-flex items-center rounded-full bg-slate-50 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700">
            <svg className="w-3 h-3 text-slate-500 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            Last Update: {formatTime(lastUpdated)}
          </div>
        </div>
      </div>

      {expanded&&(
        <>
          {filteredAlerts.length===0?(
            <div className="px-4 py-12 text-center">
              <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-4 ${
                pausedRooms.length===totalRooms&&totalRooms>0 ? "bg-slate-100" : "bg-emerald-50"
              }`}>
                <svg className={`w-8 h-8 ${
                  pausedRooms.length===totalRooms&&totalRooms>0 ? "text-slate-500" : "text-emerald-500"
                }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {pausedRooms.length===totalRooms&&totalRooms>0 ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6M5 5h14v14H5z"/>
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 0A9 9 0 113 12a9 9 0 0118 0z"/>
                  )}
                </svg>
              </div>
              <h3 className="text-lg font-medium text-slate-800 mb-1">{emptyTitle}</h3>
              <p className="text-sm text-slate-500">
                {emptyMessage}
              </p>
            </div>
          ):(
            <>
              {viewport.type==="desktop"&&(
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium">Room</th>
                        <th className="px-4 py-3 text-left font-medium">State</th>
                        <th className="px-4 py-3 text-left font-medium">Current</th>
                        <th className="px-4 py-3 text-left font-medium">Limit</th>
                        <th className="px-4 py-3 text-left font-medium">Sensor</th>
                        <th className="px-4 py-3 text-left font-medium">Last Updated</th>
                        <th className="px-4 py-3 text-left font-medium">Action</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredAlerts.map((room)=>(
                        <AlertTableRow
                          key={room.id}
                          room={room}
                          isSelected={room.id===selectedRoomId}
                          onSelectRoom={onSelectRoom}
                          lastUpdated={lastUpdated}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(viewport.type==="mobile"||viewport.type==="tablet")&&(
                <div className="p-4 space-y-4">
                  {filteredAlerts.map((room)=>(
                    <AlertCard
                      key={room.id}
                      room={room}
                      isSelected={room.id===selectedRoomId}
                      onSelectRoom={onSelectRoom}
                      lastUpdated={lastUpdated}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
        <span className="text-xs text-slate-500">
          Showing {filteredAlerts.length} of {safeActiveAlerts.length} active near-limit/deviation rooms
        </span>
        <span className="text-xs font-mono text-slate-400">
          DigitizerX • Environmental Monitoring
        </span>
      </div>
    </div>
  );
}