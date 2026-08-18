import React,{useEffect,useMemo,useState}from"react";
import {
  isRoomPaused,
  getRoomDPValue,
  getRoomDPUnit,
  getDerivedAlertType,
  getAlertSeverity
} from "../../utils/environmentStatusUtils";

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
  if(!Number.isFinite(num)) return "—";
  return num.toFixed(digits);
};

const getAlertTypeLabel=(alertType)=>{
  switch(alertType){
    case "temperature_high": return "Temperature High";
    case "temperature_low": return "Temperature Low";
    case "temperature_near_high": return "Temperature Near High";
    case "temperature_near_low": return "Temperature Near Low";
    case "humidity_high": return "Humidity High";
    case "humidity_low": return "Humidity Low";
    case "humidity_near_high": return "Humidity Near High";
    case "humidity_near_low": return "Humidity Near Low";
    case "dp_high": return "DP High";
    case "dp_low": return "DP Low";
    case "dp_near_high": return "DP Near High";
    case "dp_near_low": return "DP Near Low";
    case "environment_warning": return "Near Limit";
    case "environment_alert": return "Deviation";
    case "environment_normal": return "Within Limits";
    default:
      return alertType
        ?String(alertType)
          .split("_")
          .map((part)=>part.charAt(0).toUpperCase()+part.slice(1))
          .join(" ")
        :"Within Limits";
  }
};

const getStatusConfig=(status,deviationFlag=false,paused=false)=>{
  if(paused){
    return{
      bg:"bg-slate-50",
      text:"text-slate-700",
      border:"border-slate-200",
      dot:"bg-slate-500",
      icon:"text-slate-600",
      label:"Paused"
    };
  }

  const normalizedStatus=String(status||"").toLowerCase();

  if(deviationFlag){
    return{
      bg:"bg-red-50",
      text:"text-red-700",
      border:"border-red-200",
      dot:"bg-red-500",
      icon:"text-red-600",
      label:"Deviation"
    };
  }

  switch(normalizedStatus){
    case "alert":
    case "deviation":
      return{
        bg:"bg-red-50",
        text:"text-red-700",
        border:"border-red-200",
        dot:"bg-red-500",
        icon:"text-red-600",
        label:"Deviation"
      };
    case "warning":
    case "near_limit":
      return{
        bg:"bg-amber-50",
        text:"text-amber-700",
        border:"border-amber-200",
        dot:"bg-amber-500",
        icon:"text-amber-600",
        label:"Near Limit"
      };
    case "normal":
    case "operational":
      return{
        bg:"bg-emerald-50",
        text:"text-emerald-700",
        border:"border-emerald-200",
        dot:"bg-emerald-500",
        icon:"text-emerald-600",
        label:"Normal"
      };
    default:
      return{
        bg:"bg-slate-50",
        text:"text-slate-700",
        border:"border-slate-200",
        dot:"bg-slate-500",
        icon:"text-slate-600",
        label:status||"Unknown"
      };
  }
};

function StatusIndicator({status,deviationFlag=false,paused=false,size="sm",showPulse=true}){
  const config=getStatusConfig(status,deviationFlag,paused);
  const dimensions=size==="sm"?"h-2 w-2":"h-3 w-3";
  const normalizedStatus=String(status||"").toLowerCase();
  const shouldPulse=showPulse&&!paused&&(normalizedStatus==="alert"||normalizedStatus==="warning"||normalizedStatus==="deviation"||normalizedStatus==="near_limit"||deviationFlag);

  return(
    <div className={`relative ${dimensions}`}>
      {shouldPulse&&(
        <span className={`absolute inset-0 rounded-full ${config.dot} animate-ping opacity-75`}/>
      )}
      <span className={`absolute inset-0 rounded-full ${config.dot}`}/>
    </div>
  );
}

function StatPill({
  icon,
  label,
  value,
  status,
  deviationFlag=false,
  paused=false,
  trend,
  subtitle,
  className="",
  onClick
}){
  const config=status||paused?getStatusConfig(status,deviationFlag,paused):null;
  const trendIcon=trend==="up"?"↑":trend==="down"?"↓":null;
  const trendColor=trend==="up"?"text-red-600":trend==="down"?"text-emerald-600":"";

  return(
    <div
      onClick={onClick}
      className={`
        relative overflow-hidden rounded-xl border bg-white p-3
        transition-all duration-200 hover:shadow-md
        ${onClick?"cursor-pointer hover:border-sky-300":""}
        ${config?config.border:"border-slate-200"}
        ${className}
      `}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-transparent to-slate-50/50 pointer-events-none"/>

      <div className="relative flex items-start gap-3">
        {icon&&(
          <div className={`flex-shrink-0 p-2 rounded-lg ${config?config.bg:"bg-slate-50"}`}>
            <span className={config?config.icon:"text-slate-600"}>{icon}</span>
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              {label}
            </span>
            {(status||paused)&&(
              <StatusIndicator
                status={status}
                deviationFlag={deviationFlag}
                paused={paused}
                size="sm"
                showPulse={false}
              />
            )}
          </div>

          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-lg font-semibold truncate ${config?config.text:"text-slate-800"}`}>
              {value}
            </span>
            {trendIcon&&(
              <span className={`text-sm font-medium ${trendColor}`}>
                {trendIcon}
              </span>
            )}
          </div>

          {subtitle&&(
            <div className="mt-1 text-xs text-slate-400 font-mono break-words">
              {subtitle}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function QuickActionButton({icon,label,onClick,variant="primary"}){
  const variantClass=variant==="outline"
    ?"bg-white hover:bg-slate-50 text-slate-800 border border-slate-200"
    :variant==="secondary"
      ?"bg-slate-100 hover:bg-slate-200 text-slate-800"
      :"bg-sky-600 hover:bg-sky-700 text-white";

  return(
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all hover:shadow-md active:scale-95 ${variantClass}`}
    >
      <span className="text-base">{icon}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function MetricTile({label,value,unit,range,status,deviationFlag=false,paused=false}){
  const config=getStatusConfig(status,deviationFlag,paused);

  return(
    <div className="bg-slate-50 rounded-lg p-2 min-w-0">
      <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wider break-words">
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className={`text-base font-semibold break-words ${config.text}`}>
          {value}
        </span>
        {unit&&<span className="text-[10px] text-slate-400">{unit}</span>}
      </div>
      {range&&(
        <div className="mt-1 text-[8px] text-slate-400 font-mono break-words">
          {range}
        </div>
      )}
    </div>
  );
}

function FacilityMetrics({metrics}){
  const avgTempNumber=Number(metrics?.averageTemperature);
  const avgHumidityNumber=Number(metrics?.averageHumidity);
  const avgDPNumber=Number(metrics?.averageDifferentialPressure);

  return(
    <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7 gap-3">
      <MetricTile
        label="Avg Temperature"
        value={metrics?.averageTemperature ?? "—"}
        unit="°C"
        range="Target around 22"
        status={Number.isFinite(avgTempNumber)&&avgTempNumber>25?"alert":"normal"}
      />
      <MetricTile
        label="Avg Humidity"
        value={metrics?.averageHumidity ?? "—"}
        unit="%"
        range="Configured room average"
        status={Number.isFinite(avgHumidityNumber)&&avgHumidityNumber>60?"alert":"normal"}
      />
      <MetricTile
        label="Avg DP"
        value={metrics?.averageDifferentialPressure ?? "—"}
        unit={metrics?.dpUnit||"Pa"}
        range="Configured room average"
        status={Number.isFinite(avgDPNumber)&&(avgDPNumber<10||avgDPNumber>20)?"alert":"normal"}
      />
      <MetricTile
        label="Deviation Rooms"
        value={metrics?.alertRooms ?? 0}
        unit=""
        range="Out-of-limit count"
        status={(metrics?.alertRooms ?? 0)>0?"alert":"normal"}
        deviationFlag={(metrics?.alertRooms ?? 0)>0}
      />
      <MetricTile
        label="Near Limit Rooms"
        value={metrics?.warningRooms ?? 0}
        unit=""
        range="Guidance mode count"
        status={(metrics?.warningRooms ?? 0)>0?"near_limit":"normal"}
      />
      <MetricTile
        label="Normal Rooms"
        value={metrics?.normalRooms ?? 0}
        unit=""
        range="Rooms within limits"
        status="normal"
      />
      <MetricTile
        label="Paused Rooms"
        value={metrics?.pausedRooms ?? 0}
        unit=""
        range="Monitoring paused count"
        paused={(metrics?.pausedRooms ?? 0)>0}
        status="normal"
      />
    </div>
  );
}

function QuickStat({label,value,icon,trend,status,deviationFlag=false,paused=false}){
  const config=status||paused?getStatusConfig(status,deviationFlag,paused):null;
  const trendIcon=trend==="up"?"↑":trend==="down"?"↓":null;
  const trendColor=trend==="up"?"text-red-600":trend==="down"?"text-emerald-600":"";

  return(
    <div className="bg-slate-50 rounded-lg p-2 flex items-center gap-2 min-w-0">
      <div className={`p-1.5 rounded-lg ${config?config.bg:"bg-white"}`}>
        <span className="text-sm">{icon}</span>
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-medium text-slate-500 uppercase break-words">
          {label}
        </div>
        <div className="flex items-center gap-1">
          <span className={`text-xs font-semibold break-words ${config?config.text:"text-slate-800"}`}>
            {value}
          </span>
          {trendIcon&&(
            <span className={`text-[10px] ${trendColor}`}>{trendIcon}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FactoryTopBar({
  activeRoom,
  activeAlerts=[],
  lastUpdated,
  viewportType="desktop",
  sceneExpanded,
  onToggleSceneExpanded,
  layoutLabel="Standard",
  facilityName="DigitizerX Factory 3D",
  facilityGrade="GMP • ISO 8",
  onQuickAction,
  metrics
}){
  const[currentTime,setCurrentTime]=useState(new Date());

  useEffect(()=>{
    const timer=setInterval(()=>setCurrentTime(new Date()),1000);
    return()=>clearInterval(timer);
  },[]);

  const criticalAlerts=useMemo(()=>{
    return activeAlerts.filter((room)=>getAlertSeverity(room)==="critical").length;
  },[activeAlerts]);

  const highAlerts=useMemo(()=>{
    return activeAlerts.filter((room)=>getAlertSeverity(room)==="high").length;
  },[activeAlerts]);

  const nearLimitAlerts=useMemo(()=>{
    return activeAlerts.filter((room)=>getAlertSeverity(room)==="warning").length;
  },[activeAlerts]);

  const deviationCount=useMemo(()=>{
    return activeAlerts.filter((room)=>!isRoomPaused(room)&&String(room.status||"").toLowerCase()==="alert").length;
  },[activeAlerts]);

  const activeRoomPaused=isRoomPaused(activeRoom);
  const activeRoomStatus=activeRoomPaused ? "normal" : activeRoom?.status||"normal";
  const activeRoomDeviation=!activeRoomPaused&&Boolean(activeRoom?.deviationFlag);
  const activeRoomAlertType=getDerivedAlertType(activeRoom);
  const activeRoomAlertLabel=getAlertTypeLabel(activeRoomAlertType);
  const activeRoomDPValue=getRoomDPValue(activeRoom);
  const activeRoomDPUnit=getRoomDPUnit(activeRoom);

  const derivedMetrics=useMemo(()=>{
    return{
      totalRooms:metrics?.totalRooms ?? 0,
      monitoredRooms:metrics?.monitoredRooms ?? 0,
      pausedRooms:metrics?.pausedRooms ?? 0,
      normalRooms:metrics?.normalRooms ?? 0,
      warningRooms:metrics?.warningRooms ?? nearLimitAlerts,
      alertRooms:metrics?.alertRooms ?? deviationCount,
      averageTemperature:metrics?.averageTemperature ?? "—",
      averageHumidity:metrics?.averageHumidity ?? "—",
      averageDifferentialPressure:metrics?.averageDifferentialPressure ?? "—",
      dpUnit:metrics?.dpUnit ?? activeRoomDPUnit,
      activeSensors:metrics?.activeSensors ?? 0,
      maintenanceCount:metrics?.maintenanceCount ?? 0
    };
  },[metrics,nearLimitAlerts,deviationCount,activeRoomDPUnit]);

  const environmentalSummary=useMemo(()=>{
    if(criticalAlerts>0){
      return{
        status:"deviation",
        deviationFlag:true,
        paused:false,
        label:"Deviation Confirmed"
      };
    }

    if(deviationCount>0){
      return{
        status:"deviation",
        deviationFlag:false,
        paused:false,
        label:"Deviation Active"
      };
    }

    if(nearLimitAlerts>0){
      return{
        status:"near_limit",
        deviationFlag:false,
        paused:false,
        label:"Near Limit Guidance Active"
      };
    }

    if((derivedMetrics.monitoredRooms ?? 0)===0&&(derivedMetrics.pausedRooms ?? 0)>0){
      return{
        status:"normal",
        deviationFlag:false,
        paused:true,
        label:"Monitoring Paused"
      };
    }

    return{
      status:"normal",
      deviationFlag:false,
      paused:false,
      label:"Within Limits"
    };
  },[criticalAlerts,deviationCount,nearLimitAlerts,derivedMetrics]);

  const avgDPQuickStatValue=useMemo(()=>{
    const avgValue=derivedMetrics.averageDifferentialPressure;
    if(avgValue==="—"||avgValue==null||avgValue==="") return "—";
    return `${avgValue} ${derivedMetrics.dpUnit}`;
  },[derivedMetrics]);

  return(
    <div className="space-y-3">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-all duration-300">
        <div className="px-4 py-3 bg-gradient-to-r from-blue-900 to-blue-800">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/10 rounded-xl">
                <svg className="w-6 h-6 text-blue-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                </svg>
              </div>

              <div>
                <h1 className="text-xl font-semibold text-white flex items-center gap-2 flex-wrap">
                  {facilityName}
                  <span className="text-[10px] font-mono bg-white/20 px-2 py-0.5 rounded-full text-blue-100">
                    {facilityGrade}
                  </span>
                </h1>
                <p className="text-xs text-blue-200 mt-0.5">
                  Real-time room, sensor, and environmental condition monitoring
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <QuickActionButton
                icon="🔔"
                label="Alerts"
                onClick={()=>onQuickAction?.("alerts")}
                variant="outline"
              />
              <QuickActionButton
                icon="📊"
                label="Reports"
                onClick={()=>onQuickAction?.("reports")}
                variant="outline"
              />
              <QuickActionButton
                icon="⚙️"
                label="Settings"
                onClick={()=>onQuickAction?.("settings")}
                variant="outline"
              />
            </div>
          </div>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div className="flex flex-wrap gap-3">
              <StatPill
                icon="🏭"
                label="Active Room"
                value={activeRoom?.name||"No Room Selected"}
                status={activeRoomDeviation?"deviation":activeRoomStatus==="warning"?"near_limit":activeRoomStatus}
                deviationFlag={activeRoomDeviation}
                paused={activeRoomPaused}
                subtitle={
                  activeRoomPaused
                    ?`${activeRoom?.roomId||activeRoom?.category||"—"} • paused`
                    :`${activeRoom?.roomId||activeRoom?.category||"—"} • ${activeRoomAlertLabel}`
                }
              />

              <StatPill
                icon="⚠️"
                label="Active Conditions"
                value={activeAlerts.length}
                status={
                  criticalAlerts>0
                    ?"deviation"
                    :deviationCount>0
                      ?"deviation"
                      :nearLimitAlerts>0
                        ?"near_limit"
                        :"normal"
                }
                deviationFlag={criticalAlerts>0}
                subtitle={`${criticalAlerts} critical • ${highAlerts} high • ${nearLimitAlerts} near limit`}
                onClick={()=>onQuickAction?.("alerts")}
              />

              <StatPill
                icon="⏸️"
                label="Paused Rooms"
                value={derivedMetrics.pausedRooms}
                paused={(derivedMetrics.pausedRooms ?? 0)>0}
                status="normal"
                subtitle={`${derivedMetrics.monitoredRooms ?? 0} monitored`}
              />

              <StatPill
                icon="🕒"
                label="Last Update"
                value={formatTime(lastUpdated)}
                subtitle={formatDate(lastUpdated)}
              />

              <StatPill
                icon="📅"
                label="System Time"
                value={currentTime.toLocaleTimeString("en-US",{
                  hour:"2-digit",
                  minute:"2-digit",
                  second:"2-digit",
                  hour12:false
                })}
                subtitle={currentTime.toLocaleDateString()}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onToggleSceneExpanded}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:shadow-md active:scale-95 ${
                  sceneExpanded
                    ?"bg-slate-100 text-slate-700 hover:bg-slate-200"
                    :"bg-sky-600 text-white hover:bg-sky-700"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {sceneExpanded?(
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A2 2 0 013 15.382V5.618a2 2 0 011.106-1.788l5-2.5a2 2 0 011.788 0l5 2.5A2 2 0 0117 5.618v9.764a2 2 0 01-1.106 1.788L9 20z"/>
                  ):(
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/>
                  )}
                </svg>
                <span className="hidden sm:inline">
                  {sceneExpanded?"Restore Panel":"Expand View"}
                </span>
              </button>

              <div className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                <span className="capitalize">{viewportType}</span>
                <span className="ml-2 text-slate-400">•</span>
                <span className="ml-2">{layoutLabel}</span>
              </div>
            </div>
          </div>

          <FacilityMetrics metrics={derivedMetrics}/>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-9 gap-2">
            <QuickStat
              label="Total Rooms"
              value={derivedMetrics.totalRooms}
              icon="🏢"
            />
            <QuickStat
              label="Monitored"
              value={derivedMetrics.monitoredRooms}
              icon="🟢"
              status="normal"
            />
            <QuickStat
              label="Paused"
              value={derivedMetrics.pausedRooms}
              icon="⏸️"
              paused={(derivedMetrics.pausedRooms ?? 0)>0}
              status="normal"
            />
            <QuickStat
              label="Critical"
              value={criticalAlerts}
              icon="🚨"
              status={criticalAlerts>0?"deviation":"normal"}
              deviationFlag={criticalAlerts>0}
            />
            <QuickStat
              label="Deviation"
              value={derivedMetrics.alertRooms}
              icon="🟥"
              status={derivedMetrics.alertRooms>0?"deviation":"normal"}
              deviationFlag={derivedMetrics.alertRooms>0}
            />
            <QuickStat
              label="Near Limit"
              value={derivedMetrics.warningRooms}
              icon="🟠"
              status={derivedMetrics.warningRooms>0?"near_limit":"normal"}
            />
            <QuickStat
              label="Normal"
              value={derivedMetrics.normalRooms}
              icon="✅"
              status="normal"
            />
            <QuickStat
              label="Active Sensors"
              value={derivedMetrics.activeSensors}
              icon="📡"
            />
            <QuickStat
              label="Avg DP"
              value={avgDPQuickStatValue}
              icon="📏"
              status={
                Number.isFinite(Number(derivedMetrics.averageDifferentialPressure))&&
                (Number(derivedMetrics.averageDifferentialPressure)<10||Number(derivedMetrics.averageDifferentialPressure)>20)
                  ?"deviation"
                  :"normal"
              }
            />
          </div>
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="text-slate-500">Environmental Status:</span>
            <span className="flex items-center gap-1">
              <StatusIndicator
                status={environmentalSummary.status}
                deviationFlag={environmentalSummary.deviationFlag}
                paused={environmentalSummary.paused}
                size="sm"
                showPulse={criticalAlerts>0||deviationCount>0||nearLimitAlerts>0}
              />
              <span className={
                environmentalSummary.paused
                  ?"text-slate-700"
                  :environmentalSummary.deviationFlag
                    ?"text-red-700"
                    :environmentalSummary.status==="deviation"
                      ?"text-red-700"
                      :environmentalSummary.status==="near_limit"
                        ?"text-amber-700"
                        :"text-emerald-700"
              }>
                {environmentalSummary.label}
              </span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-400">
              Sensor: {activeRoom?.sensorId||"—"}
            </span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-slate-400">
              Room: {activeRoom?.roomId||"—"}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-slate-400">
              Category: {activeRoom?.category||"—"}
            </span>
            <span className="text-slate-300">•</span>
            <span className={activeRoomPaused?"text-slate-600":"text-slate-400"}>
              Monitoring: {activeRoomPaused?"Paused":"On"}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-slate-400">
              Alert Type: {activeRoomAlertLabel}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-slate-400">
              DP: {activeRoom?.differentialPressureDisplay||formatDisplayValue(activeRoomDPValue,2)} {activeRoomDPUnit}
            </span>
          </div>
        </div>
      </div>

      {criticalAlerts>0&&(
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-red-100 rounded-lg">
              <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
              </svg>
            </div>
            <div>
              <span className="text-sm font-medium text-red-800">
                {criticalAlerts} critical room deviation{criticalAlerts>1?"s":""} require immediate review
              </span>
              <p className="text-xs text-red-600 mt-0.5">
                Review affected rooms, sensor readings, and investigation workflow.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={()=>onQuickAction?.("alerts")}
            className="px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700"
          >
            Review Deviations
          </button>
        </div>
      )}

      {criticalAlerts===0&&deviationCount===0&&nearLimitAlerts>0&&(
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-amber-100 rounded-lg">
              <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
            </div>
            <div>
              <span className="text-sm font-medium text-amber-800">
                {nearLimitAlerts} room near-limit condition{nearLimitAlerts>1?"s":""} detected before deviation
              </span>
              <p className="text-xs text-amber-600 mt-0.5">
                Early intervention recommended before persistence becomes a confirmed deviation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={()=>onQuickAction?.("alerts")}
            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-medium rounded-lg hover:bg-amber-700"
          >
            Review Near Limits
          </button>
        </div>
      )}

      {criticalAlerts===0&&deviationCount===0&&nearLimitAlerts===0&&(derivedMetrics.pausedRooms ?? 0)>0&&(derivedMetrics.monitoredRooms ?? 0)===0&&(
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-slate-200 rounded-lg">
              <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6M5 5h14v14H5z"/>
              </svg>
            </div>
            <div>
              <span className="text-sm font-medium text-slate-800">
                Plant monitoring is currently paused
              </span>
              <p className="text-xs text-slate-500 mt-0.5">
                Resume monitoring to restart room status evaluation and live alert tracking.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={()=>onQuickAction?.("settings")}
            className="px-3 py-1.5 bg-slate-700 text-white text-xs font-medium rounded-lg hover:bg-slate-800"
          >
            Review Settings
          </button>
        </div>
      )}
    </div>
  );
}