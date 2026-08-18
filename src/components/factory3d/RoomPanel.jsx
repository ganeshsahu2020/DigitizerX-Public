import React,{useEffect,useMemo,useState}from"react";
import {
  isRoomPaused,
  getRoomDPValue,
  getDerivedAlertType,
  getAlertSeverity,
  getActualValueText,
  getLimitValueText
}from"../../utils/environmentStatusUtils";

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

const normalizeLimits=(limits={})=>({
  temperatureTarget:limits.temperatureTarget ?? limits.temperature_target ?? 22,
  temperatureTolerancePlus:limits.temperatureTolerancePlus ?? limits.temperature_tolerance_plus ?? 3,
  temperatureToleranceMinus:limits.temperatureToleranceMinus ?? limits.temperature_tolerance_minus ?? 3,
  temperatureMin:limits.temperatureMin ?? limits.temperature_min ?? 19,
  temperatureMax:limits.temperatureMax ?? limits.temperature_max ?? 25,
  temperatureLimitMode:limits.temperatureLimitMode ?? limits.temperature_limit_mode ?? "range",
  humidityMin:limits.humidityMin ?? limits.humidity_min ?? 40,
  humidityMax:limits.humidityMax ?? limits.humidity_max ?? 55,
  humidityLimitMode:limits.humidityLimitMode ?? limits.humidity_limit_mode ?? "range",
  dpTarget:limits.dpTarget ?? limits.dp_target ?? 15,
  dpTolerancePlus:limits.dpTolerancePlus ?? limits.dp_tolerance_plus ?? 5,
  dpToleranceMinus:limits.dpToleranceMinus ?? limits.dp_tolerance_minus ?? 5,
  dpMin:limits.dpMin ?? limits.dp_min ?? 10,
  dpMax:limits.dpMax ?? limits.dp_max ?? 20,
  dpLimitMode:limits.dpLimitMode ?? limits.dp_limit_mode ?? "range",
  dpUnit:limits.dpUnit ?? limits.dp_unit ?? "Pa"
});

const getStatusConfig=(room)=>{
  if(!room){
    return{
      bg:"bg-slate-50",
      text:"text-slate-700",
      border:"border-slate-200",
      dot:"bg-slate-500",
      icon:"text-slate-600",
      label:"Unknown",
      gradient:"from-slate-50 to-transparent"
    };
  }

  if(isRoomPaused(room)){
    return{
      bg:"bg-slate-50",
      text:"text-slate-700",
      border:"border-slate-300",
      dot:"bg-slate-400",
      icon:"text-slate-600",
      label:"Monitoring Paused",
      gradient:"from-slate-50 to-transparent"
    };
  }

  const severity=getAlertSeverity(room);

  if(room.status==="Normal"){
    return{
      bg:"bg-emerald-50",
      text:"text-emerald-700",
      border:"border-emerald-200",
      dot:"bg-emerald-500",
      icon:"text-emerald-600",
      label:"Normal",
      gradient:"from-emerald-50 to-transparent"
    };
  }

  if(room.status==="Warning"){
    return{
      bg:"bg-amber-50",
      text:"text-amber-700",
      border:"border-amber-200",
      dot:"bg-amber-500",
      icon:"text-amber-600",
      label:"Near Limit",
      gradient:"from-amber-50 to-transparent"
    };
  }

  switch(severity){
    case "critical":
      return{
        bg:"bg-red-50",
        text:"text-red-700",
        border:"border-red-200",
        dot:"bg-red-500",
        icon:"text-red-600",
        label:"Critical Deviation",
        gradient:"from-red-50 to-transparent"
      };
    case "high":
    default:
      return{
        bg:"bg-red-50",
        text:"text-red-700",
        border:"border-red-200",
        dot:"bg-red-500",
        icon:"text-red-600",
        label:"Deviation",
        gradient:"from-red-50 to-transparent"
      };
  }
};

const getTemperatureRuleText=(limits)=>{
  if(limits.temperatureLimitMode==="range"){
    return `${limits.temperatureMin} to ${limits.temperatureMax}°C`;
  }
  if(limits.temperatureLimitMode==="max_only"){
    return `≤ ${limits.temperatureMax}°C`;
  }
  if(limits.temperatureLimitMode==="min_only"){
    return `≥ ${limits.temperatureMin}°C`;
  }
  return "—";
};

const getHumidityRuleText=(limits)=>{
  if(limits.humidityLimitMode==="range"){
    return `${limits.humidityMin} to ${limits.humidityMax}%`;
  }
  if(limits.humidityLimitMode==="max_only"){
    return `≤ ${limits.humidityMax}%`;
  }
  if(limits.humidityLimitMode==="min_only"){
    return `≥ ${limits.humidityMin}%`;
  }
  return "—";
};

const getDPRuleText=(limits)=>{
  const unit=limits.dpUnit||"Pa";

  if(limits.dpLimitMode==="range"){
    return `${limits.dpMin ?? "—"} to ${limits.dpMax ?? "—"} ${unit}`;
  }

  if(limits.dpLimitMode==="max_only"){
    return `≤ ${limits.dpMax ?? "—"} ${unit}`;
  }

  if(limits.dpLimitMode==="min_only"){
    return `≥ ${limits.dpMin ?? "—"} ${unit}`;
  }

  return "—";
};

const getMonitoringLabel=(room)=>{
  return isRoomPaused(room) ? "Paused" : "On";
};

const getSourceLabel=(room)=>{
  const source=String(room?.source||"gateway").toLowerCase();

  if(source==="gateway") return "Live Gateway";
  if(source==="supabase") return "Live Database";
  if(source==="manual_simulator") return "Manual Simulator";
  if(source==="seed") return "Seed Simulation";

  return room?.source||"Live Gateway";
};

const getFallbackActualValue=(room)=>{
  const alertType=getDerivedAlertType(room);
  const dpUnit=room?.dpUnit||room?.limits?.dpUnit||"Pa";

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
      if(room?.temperature!=null) return `${formatDisplayValue(room.temperature,1)}°C`;
      if(room?.humidity!=null) return `${formatDisplayValue(room.humidity,1)}%`;
      if(getRoomDPValue(room)!=null) return `${formatDisplayValue(getRoomDPValue(room),2)} ${dpUnit}`;
      return "—";
  }
};

const getFallbackLimitValue=(room)=>{
  const alertType=getDerivedAlertType(room);
  const limits=room?.limits||{};
  const dpUnit=room?.dpUnit||room?.limits?.dpUnit||"Pa";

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

function StatusIndicator({room,size="sm",showPulse=true}){
  const config=getStatusConfig(room);
  const dimensions=size==="sm"?"h-2 w-2":"h-3 w-3";
  const shouldPulse=showPulse&&!isRoomPaused(room)&&(room?.status==="Alert"||room?.status==="Warning");

  return(
    <div className={`relative ${dimensions}`}>
      {shouldPulse&&(
        <span className={`absolute inset-0 rounded-full ${config.dot} animate-ping opacity-75`}/>
      )}
      <span className={`absolute inset-0 rounded-full ${config.dot}`}/>
    </div>
  );
}

function InfoCard({
  label,
  value,
  unit,
  room,
  trend,
  subtitle,
  icon,
  className=""
}){
  const config=room?getStatusConfig(room):null;
  const trendIcon=trend==="up"?"↑":trend==="down"?"↓":null;
  const trendColor=trend==="up"?"text-red-600":trend==="down"?"text-emerald-600":"";

  return(
    <div
      className={`
        relative overflow-hidden rounded-xl border bg-white p-4
        transition-all duration-200 hover:shadow-md
        ${config?config.border:"border-slate-200"}
        ${className}
      `}
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${config?.gradient||"from-transparent to-transparent"} opacity-50 pointer-events-none`}/>

      <div className="relative">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                {label}
              </span>
              {room&&<StatusIndicator room={room} size="sm" showPulse={false}/>}
            </div>

            <div className="mt-2 flex items-baseline gap-1">
              <span className={`text-2xl font-semibold ${config?config.text:"text-slate-800"}`}>
                {value}
              </span>
              {unit&&(
                <span className="text-sm text-slate-400 font-mono">{unit}</span>
              )}
              {trendIcon&&(
                <span className={`ml-2 text-sm font-medium ${trendColor}`}>
                  {trendIcon}
                </span>
              )}
            </div>
          </div>

          {icon&&(
            <div className={`p-2 rounded-lg ${config?config.bg:"bg-slate-50"}`}>
              <span className={config?config.icon:"text-slate-600"}>
                {icon}
              </span>
            </div>
          )}
        </div>

        {subtitle&&(
          <div className="mt-2 text-xs text-slate-400 font-mono">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

function GaugeChart({value,min,max,unit,label,severity="normal"}){
  const numericValue=Number(value);
  const safeMin=Number(min);
  const safeMax=Number(max);
  const percentage=safeMax>safeMin
    ?Math.max(0,Math.min(100,((numericValue-safeMin)/(safeMax-safeMin))*100))
    :0;

  const barClass=severity==="critical"
    ?"bg-red-500"
    :severity==="high"
      ?"bg-red-500"
      :severity==="warning"
        ?"bg-amber-500"
        :severity==="paused"
          ?"bg-slate-400"
          :"bg-emerald-500";

  const textClass=severity==="critical"
    ?"text-red-600"
    :severity==="high"
      ?"text-red-600"
      :severity==="warning"
        ?"text-amber-600"
        :severity==="paused"
          ?"text-slate-600"
          :"text-emerald-600";

  return(
    <div className="space-y-2">
      <div className="flex justify-between text-xs">
        <span className="text-slate-500">{label}</span>
        <span className={`font-mono font-semibold ${textClass}`}>
          {formatDisplayValue(value,label==="Differential Pressure"?2:1)} {unit}
        </span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
          style={{width:`${percentage}%`}}
        />
      </div>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{formatDisplayValue(min,label==="Differential Pressure"?2:1)} {unit}</span>
        <span>{formatDisplayValue(max,label==="Differential Pressure"?2:1)} {unit}</span>
      </div>
    </div>
  );
}

function LinkageStatus({room}){
  const hasLinkage=Boolean(
    room?.investigationLinked||
    room?.deviationNo||
    room?.investigationRef||
    room?.capaRef||
    room?.activeEvent?.deviationNo||
    room?.activeEvent?.investigationRef||
    room?.activeEvent?.capaRef
  );

  if(!hasLinkage){
    return null;
  }

  return(
    <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-sky-800">Investigation linked</div>
          <div className="mt-1 text-xs text-sky-700">
            Event workflow references are available for this room.
          </div>
        </div>
        <span className="rounded-full border border-sky-200 bg-white px-2 py-1 text-[10px] font-medium text-sky-700">
          Linked
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-sky-100 bg-white px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Deviation No</div>
          <div className="mt-1 text-sm font-medium text-slate-800">{room.deviationNo||room?.activeEvent?.deviationNo||"—"}</div>
        </div>

        <div className="rounded-lg border border-sky-100 bg-white px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Investigation Ref</div>
          <div className="mt-1 text-sm font-medium text-slate-800">{room.investigationRef||room?.activeEvent?.investigationRef||"—"}</div>
        </div>

        <div className="rounded-lg border border-sky-100 bg-white px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">CAPA Ref</div>
          <div className="mt-1 text-sm font-medium text-slate-800">{room.capaRef||room?.activeEvent?.capaRef||"—"}</div>
        </div>
      </div>
    </div>
  );
}

function AlertDetails({room,severity,onAcknowledge,onInvestigate}){
  const config=getStatusConfig(room);
  const limits=normalizeLimits(room.limits||{});
  const alertType=getDerivedAlertType(room);
  const dpUnit=limits.dpUnit||"Pa";

  const isTempAlert=alertType==="temperature_high"||alertType==="temperature_low"||alertType==="temperature_near_high"||alertType==="temperature_near_low";
  const isHumidityAlert=alertType==="humidity_high"||alertType==="humidity_low"||alertType==="humidity_near_high"||alertType==="humidity_near_low";
  const isDPAlert=alertType==="dp_high"||alertType==="dp_low"||alertType==="dp_near_high"||alertType==="dp_near_low";

  const isNearLimit=room.status==="Warning";

  const currentValue=isTempAlert
    ?Number(room.temperature)
    :isHumidityAlert
      ?Number(room.humidity)
      :Number(getRoomDPValue(room));

  const limitValue=isTempAlert
    ?(alertType==="temperature_high"||alertType==="temperature_near_high"
      ?Number(limits.temperatureMax)
      :Number(limits.temperatureMin))
    :isHumidityAlert
      ?(alertType==="humidity_high"||alertType==="humidity_near_high"
        ?Number(limits.humidityMax)
        :Number(limits.humidityMin))
      :(alertType==="dp_high"||alertType==="dp_near_high"
        ?Number(limits.dpMax)
        :Number(limits.dpMin));

  let deviationText="—";
  if(Number.isFinite(currentValue)&&Number.isFinite(limitValue)&&limitValue!==0){
    if(alertType==="temperature_high"||alertType==="humidity_high"||alertType==="dp_high"||alertType==="temperature_near_high"||alertType==="humidity_near_high"||alertType==="dp_near_high"){
      deviationText=`+${(((currentValue-limitValue)/Math.abs(limitValue))*100).toFixed(1)}%`;
    }else if(alertType==="temperature_low"||alertType==="humidity_low"||alertType==="dp_low"||alertType==="temperature_near_low"||alertType==="humidity_near_low"||alertType==="dp_near_low"){
      deviationText=`-${(((limitValue-currentValue)/(Math.abs(limitValue)||1))*100).toFixed(1)}%`;
    }
  }else if(isNearLimit){
    deviationText="approaching";
  }

  const title=room.deviationFlag
    ?"Critical Deviation"
    :room.status==="Alert"
      ?"Deviation"
      :"Near Limit Guidance";

  const acknowledgeDisabled=Boolean(room.eventAcknowledged||room?.activeEvent?.acknowledged);

  const labelShort=isTempAlert
    ?"TEMP"
    :isHumidityAlert
      ?"HUM"
      :isDPAlert
        ?"DP"
        :"ENV";

  const unitLabel=isTempAlert
    ?"°C"
    :isHumidityAlert
      ?"%"
      :dpUnit;

  const valueDigits=isDPAlert?2:1;

  return(
    <div className={`rounded-xl border p-4 space-y-3 ${config.bg} ${config.border}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-lg ${config.bg}`}>
            <svg className={`w-5 h-5 ${config.icon}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-7.938 4h15.876c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L2.33 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
          </div>
          <div>
            <h4 className={`font-semibold ${config.text}`}>
              {title}
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {room.status==="Warning"
                ?`Parameter is approaching configured deviation criteria${deviationText!=="—" ? ` • ${deviationText}` : ""}`
                :`Exceeds configured room specifications by ${deviationText}`}
            </p>
          </div>
        </div>
        <span className={`px-2 py-1 rounded-full text-[10px] font-mono ${config.bg} ${config.text}`}>
          {labelShort}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white/50 rounded-lg p-2">
          <div className="text-[10px] text-slate-500">Current</div>
          <div className={`text-base font-semibold ${config.text}`}>
            {Number.isFinite(currentValue)?formatDisplayValue(currentValue,valueDigits):"—"}
            <span className="text-xs ml-1 text-slate-400">
              {unitLabel}
            </span>
          </div>
        </div>
        <div className="bg-white/50 rounded-lg p-2">
          <div className="text-[10px] text-slate-500">Limit</div>
          <div className="text-base font-semibold text-slate-700">
            {Number.isFinite(limitValue)?formatDisplayValue(limitValue,valueDigits):"—"}
            <span className="text-xs ml-1 text-slate-400">
              {unitLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-white/60 bg-white/50 p-2 text-xs text-slate-600">
        <div className="font-medium text-slate-700">
          {room.status==="Warning"?"Recommended operator guidance":"Escalation guidance"}
        </div>
        <div className="mt-1">
          {room.alertMessage||(
            room.status==="Warning"
              ?"Check room door status, verify airflow/HVAC response, reduce traffic, and review the source before deviation occurs."
              :"Review room conditions, acknowledge the event, and begin investigation workflow."
          )}
        </div>
      </div>

      {room?.activeEvent?.workflowStatus&&(
        <div className="text-xs text-slate-600 bg-white/50 rounded-lg p-2">
          Workflow Status: <span className="font-medium">{room.activeEvent.workflowStatus}</span>
        </div>
      )}

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onAcknowledge}
          disabled={acknowledgeDisabled}
          className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-lg border ${
            acknowledgeDisabled
              ?"border-emerald-200 bg-emerald-100 text-emerald-700 cursor-not-allowed"
              :"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          {acknowledgeDisabled?"Acknowledged":"Acknowledge"}
        </button>
        <button
          type="button"
          onClick={onInvestigate}
          className={`flex-1 px-3 py-1.5 text-white text-xs font-medium rounded-lg ${
            room.status==="Warning"
              ?"bg-amber-600 hover:bg-amber-700"
              :"bg-red-600 hover:bg-red-700"
          }`}
        >
          {room.status==="Warning"?"Open Guidance":"Investigate"}
        </button>
      </div>
    </div>
  );
}

function EquipmentStatus({equipment=[]}){
  const getEquipmentRoom=(status)=>{
    if(status==="Alert"||status==="Deviation") return {status:"Alert",deviationFlag:false,monitoringEnabled:true,monitoringPaused:false};
    if(status==="Warning"||status==="Near Limit") return {status:"Warning",deviationFlag:false,monitoringEnabled:true,monitoringPaused:false};
    if(status==="Paused") return {status:"Normal",deviationFlag:false,monitoringEnabled:false,monitoringPaused:true};
    return {status:"Normal",deviationFlag:false,monitoringEnabled:true,monitoringPaused:false};
  };

  if(!equipment.length){
    return(
      <div className="space-y-2">
        <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider">
          Equipment Status
        </h4>
        <div className="text-xs text-slate-400">No linked equipment data.</div>
      </div>
    );
  }

  return(
    <div className="space-y-2">
      <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider">
        Equipment Status
      </h4>
      <div className="grid grid-cols-2 gap-2">
        {equipment.map((item,index)=>(
          <div key={index} className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg">
            <StatusIndicator room={getEquipmentRoom(item.status)} size="sm" showPulse={false}/>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-slate-700 truncate">
                {item.name}
              </div>
              <div className="text-[10px] text-slate-400">
                {item.status==="Warning"?"Near Limit":item.status==="Alert"?"Deviation":item.status}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GMPComplianceBadge({cleanliness="ISO 8",category=""}){
  const categoryTone=category==="Production"
    ?"bg-amber-100 text-amber-700 border-amber-200"
    :category==="Packaging"
      ?"bg-blue-100 text-blue-700 border-blue-200"
      :category==="Warehouse"
        ?"bg-slate-100 text-slate-700 border-slate-200"
        :"bg-emerald-100 text-emerald-700 border-emerald-200";

  return(
    <div className="flex items-center gap-2">
      <span className={`px-2 py-1 rounded-lg text-[10px] font-mono font-medium border ${categoryTone}`}>
        {category||"Room"}
      </span>
      <span className="px-2 py-1 rounded-lg text-[10px] font-mono font-medium bg-slate-100 text-slate-600 border border-slate-200">
        {cleanliness}
      </span>
    </div>
  );
}

function SimulatorStatusCard({room,simulatorResult}){
  if(!simulatorResult){
    return null;
  }

  const evaluatedStatus=simulatorResult.evaluatedStatus||"Normal";
  const dpUnit=simulatorResult.dpUnit||simulatorResult.differentialPressureUnit||"Pa";

  const tone=evaluatedStatus==="Alert"
    ?{
      border:"border-red-200",
      bg:"bg-red-50",
      text:"text-red-700",
      soft:"text-red-600",
      badge:"bg-red-100 border-red-200 text-red-700",
      label:"Deviation"
    }
    :evaluatedStatus==="Warning"
      ?{
        border:"border-amber-200",
        bg:"bg-amber-50",
        text:"text-amber-700",
        soft:"text-amber-600",
        badge:"bg-amber-100 border-amber-200 text-amber-700",
        label:"Near Limit"
      }
      :{
        border:"border-emerald-200",
        bg:"bg-emerald-50",
        text:"text-emerald-700",
        soft:"text-emerald-600",
        badge:"bg-emerald-100 border-emerald-200 text-emerald-700",
        label:"Normal"
      };

  return(
    <div className={`rounded-xl border p-4 ${tone.border} ${tone.bg}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className={`text-sm font-semibold ${tone.text}`}>
            Simulator status
          </div>
          <div className={`mt-1 text-xs ${tone.soft}`}>
            Latest manual environmental simulation result for {room?.roomId||room?.id||"selected room"}.
          </div>
        </div>

        <span className={`rounded-full border px-2 py-1 text-[10px] font-medium ${tone.badge}`}>
          {tone.label}
        </span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Temperature
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-800">
            {simulatorResult.temperature ?? "—"}<span className="ml-1 text-xs text-slate-400">°C</span>
          </div>
        </div>

        <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Humidity
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-800">
            {simulatorResult.humidity ?? "—"}<span className="ml-1 text-xs text-slate-400">%</span>
          </div>
        </div>

        <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Differential Pressure
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-800">
            {simulatorResult.differentialPressure ?? simulatorResult.dp ?? "—"}<span className="ml-1 text-xs text-slate-400">{dpUnit}</span>
          </div>
        </div>

        <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Source
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-800">
            {simulatorResult.source||"manual_simulator"}
          </div>
        </div>

        <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Reading Time
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-800">
            {formatTime(simulatorResult.readingTime)}
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-white/60 bg-white/70 px-3 py-2">
        <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
          Message
        </div>
        <div className="mt-1 text-xs text-slate-700">
          {simulatorResult.message||"No simulator message available."}
        </div>
      </div>
    </div>
  );
}

function Timeline({events=[]}){
  const getEventDotClass=(type)=>{
    if(type==="alert") return "bg-red-500";
    if(type==="warning") return "bg-amber-500";
    return "bg-emerald-500";
  };

  if(!events.length){
    return(
      <div className="space-y-3">
        <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider">
          Recent Events
        </h4>
        <div className="text-xs text-slate-400">No recent room event history.</div>
      </div>
    );
  }

  return(
    <div className="space-y-3">
      <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider">
        Recent Events
      </h4>
      <div className="space-y-2">
        {events.map((event,index)=>(
          <div key={index} className="flex items-start gap-3">
            <div className="flex-shrink-0 w-16 text-[10px] text-slate-400 font-mono">
              {formatTime(event.timestamp)}
            </div>
            <div className={`w-1.5 h-1.5 mt-1.5 rounded-full ${getEventDotClass(event.type)}`}/>
            <div className="flex-1">
              <div className="text-xs text-slate-700">{event.message}</div>
              <div className="text-[10px] text-slate-400">{event.user}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RoomPanel({
  room,
  lastUpdated,
  expanded=false,
  equipment=[],
  events=[],
  onAction,
  viewportType="desktop",
  forcedTab="overview",
  simulatorResult=null
}){
  const[activeTab,setActiveTab]=useState("overview");

  useEffect(()=>{
    if(forcedTab){
      setActiveTab(forcedTab);
    }
  },[forcedTab,room?.id]);

  const limits=useMemo(()=>{
    return normalizeLimits(room?.limits||{});
  },[room]);

  const roomActionContext=useMemo(()=>{
    return{
      roomId:room?.roomId||room?.id||"",
      roomUid:room?.roomUid||room?.room_uid||"",
      roomName:room?.name||room?.roomName||"",
      sensorId:room?.sensorId||"",
      sensorUid:room?.sensorUid||"",
      activeTab,
      eventUid:room?.activeEvent?.eventUid||room?.eventUid||null,
      eventStatus:room?.activeEvent?.eventStatus||room?.status||"Normal",
      alertType:room?.activeEvent?.alertType||room?.alertType||null,
      alertSeverity:room?.activeEvent?.alertSeverity||room?.alertSeverity||null,
      deviationNo:room?.activeEvent?.deviationNo||room?.deviationNo||null,
      investigationRef:room?.activeEvent?.investigationRef||room?.investigationRef||null,
      capaRef:room?.activeEvent?.capaRef||room?.capaRef||null,
      acknowledged:Boolean(room?.activeEvent?.acknowledged||room?.eventAcknowledged||false),
      source:room?.source||"gateway"
    };
  },[room,activeTab]);

  if(!room){
    return(
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-8">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-slate-100 rounded-full mb-4">
            <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/>
            </svg>
          </div>
          <h3 className="text-lg font-medium text-slate-800 mb-1">No Room Selected</h3>
          <p className="text-sm text-slate-500">
            Select a room from the 3D view to view detailed information
          </p>
        </div>
      </div>
    );
  }

  const paused=isRoomPaused(room);
  const isNearLimit=!paused&&room.status==="Warning";
  const isDeviation=!paused&&room.status==="Alert";
  const isElevated=isNearLimit||isDeviation;
  const severity=getAlertSeverity(room);
  const config=getStatusConfig(room);
  const alertType=getDerivedAlertType(room);
  const isTempAlert=alertType==="temperature_high"||alertType==="temperature_low"||alertType==="temperature_near_high"||alertType==="temperature_near_low";
  const isHumidityAlert=alertType==="humidity_high"||alertType==="humidity_low"||alertType==="humidity_near_high"||alertType==="humidity_near_low";
  const isDPAlert=alertType==="dp_high"||alertType==="dp_low"||alertType==="dp_near_high"||alertType==="dp_near_low";
  const sourceLabel=getSourceLabel(room);
  const dpValue=getRoomDPValue(room);
  const dpUnit=limits.dpUnit||room.dpUnit||"Pa";

  const tempRoomContext=paused
    ?room
    :isTempAlert&&isElevated
      ?room
      :{status:"Normal",deviationFlag:false};

  const humRoomContext=paused
    ?room
    :isHumidityAlert&&isElevated
      ?room
      :{status:"Normal",deviationFlag:false};

  const dpRoomContext=paused
    ?room
    :isDPAlert&&isElevated
      ?room
      :{status:"Normal",deviationFlag:false};

  const temperatureTrend=isTempAlert&&isElevated
    ? alertType==="temperature_low"||alertType==="temperature_near_low" ? "down" : "up"
    : null;

  const humidityTrend=isHumidityAlert&&isElevated
    ? alertType==="humidity_low"||alertType==="humidity_near_low" ? "down" : "up"
    : null;

  const dpTrend=isDPAlert&&isElevated
    ? alertType==="dp_low"||alertType==="dp_near_low" ? "down" : "up"
    : null;

  const getGridClass=()=>{
    if(!expanded) return "grid-cols-1";

    switch(viewportType){
      case "mobile": return "grid-cols-1";
      case "tablet": return "grid-cols-2";
      default: return "grid-cols-1 xl:grid-cols-7";
    }
  };

  const statusIcon=paused
    ?"⏸️"
    :room.status==="Alert"
      ?"🔴"
      :room.status==="Warning"
        ?"🟠"
        :"🟢";

  const statusValue=paused
    ?"Paused"
    :room.status==="Alert"
      ?"Deviation"
      :room.status==="Warning"
        ?"Near Limit"
        :"Normal";

  return(
    <div className={`rounded-2xl border border-slate-200 bg-white shadow-lg overflow-hidden transition-all duration-300 ${
      expanded?"":"xl:sticky xl:top-4"
    }`}>
      <div className="relative">
        <div className={`absolute inset-0 bg-gradient-to-r ${config.gradient} opacity-50`}/>
        <div className="relative px-4 py-4 border-b border-slate-200">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${config.bg}`}>
                <svg className={`w-5 h-5 ${config.icon}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                </svg>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-semibold text-slate-800">
                    {room.name||room.roomName||room.roomId||room.id}
                  </h2>
                  <StatusIndicator room={room} size="md" showPulse={isElevated}/>
                </div>
                <p className="text-sm text-slate-500 mt-0.5">
                  {room.roomId||room.id} • {room.category}
                </p>
              </div>
            </div>

            <GMPComplianceBadge cleanliness={room.cleanliness||"ISO 8"} category={room.category}/>
          </div>
        </div>
      </div>

      <div className="border-b border-slate-200 px-4">
        <div className="flex gap-4">
          <button
            type="button"
            onClick={()=>setActiveTab("overview")}
            className={`py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab==="overview"
                ?"border-sky-600 text-sky-600"
                :"border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={()=>setActiveTab("equipment")}
            className={`py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab==="equipment"
                ?"border-sky-600 text-sky-600"
                :"border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Equipment
          </button>
          <button
            type="button"
            onClick={()=>setActiveTab("history")}
            className={`py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab==="history"
                ?"border-sky-600 text-sky-600"
                :"border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            History
          </button>
        </div>
      </div>

      <div className="p-4">
        {activeTab==="overview"&&(
          <div className="space-y-4">
            <div className={`grid gap-3 ${getGridClass()}`}>
              <InfoCard
                label="Temperature"
                value={room.temperatureDisplay||formatDisplayValue(room.temperature,1)}
                unit="°C"
                room={tempRoomContext}
                trend={temperatureTrend}
                icon="🌡️"
                subtitle={`Rule: ${getTemperatureRuleText(limits)}`}
              />

              <InfoCard
                label="Humidity"
                value={room.humidityDisplay||formatDisplayValue(room.humidity,1)}
                unit="%"
                room={humRoomContext}
                trend={humidityTrend}
                icon="💧"
                subtitle={`Rule: ${getHumidityRuleText(limits)}`}
              />

              <InfoCard
                label="Differential Pressure"
                value={room.differentialPressureDisplay||formatDisplayValue(dpValue,2)}
                unit={dpUnit}
                room={dpRoomContext}
                trend={dpTrend}
                icon="📏"
                subtitle={`Rule: ${getDPRuleText(limits)}`}
              />

              <InfoCard
                label="Status"
                value={statusValue}
                room={room}
                icon={statusIcon}
                subtitle={config.label}
              />

              <InfoCard
                label="Monitoring"
                value={getMonitoringLabel(room)}
                room={room}
                icon="📟"
                subtitle={paused?"No active polling for this room":"Room monitoring is active"}
              />

              <InfoCard
                label="Source"
                value={sourceLabel}
                room={room}
                icon="🗂️"
                subtitle={room.sensorName||"Environmental Sensor"}
              />

              <InfoCard
                label="Last Update"
                value={formatTime(room.lastReadingTime||room.updatedAt||lastUpdated)}
                icon="🕒"
                subtitle={
                  paused
                    ?`Paused • ${formatDate(room.lastReadingTime||room.updatedAt||lastUpdated)}`
                    :formatDate(room.lastReadingTime||room.updatedAt||lastUpdated)
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <GaugeChart
                label="Temperature"
                value={room.temperature}
                min={limits.temperatureMin}
                max={limits.temperatureMax}
                unit="°C"
                severity={paused?"paused":isTempAlert&&isElevated?severity:"normal"}
              />
              <GaugeChart
                label="Humidity"
                value={room.humidity}
                min={limits.humidityMin ?? 0}
                max={limits.humidityMax}
                unit="%"
                severity={paused?"paused":isHumidityAlert&&isElevated?severity:"normal"}
              />
              <GaugeChart
                label="Differential Pressure"
                value={dpValue}
                min={limits.dpMin ?? 0}
                max={limits.dpMax ?? 0}
                unit={dpUnit}
                severity={paused?"paused":isDPAlert&&isElevated?severity:"normal"}
              />
            </div>

            <LinkageStatus room={room}/>
            <SimulatorStatusCard room={room} simulatorResult={simulatorResult}/>

            {paused&&(
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                Monitoring is paused for this room. Values shown are the last available room values or fallback values.
              </div>
            )}

            {!paused&&isElevated&&(
              <AlertDetails
                room={room}
                severity={severity}
                onAcknowledge={()=>onAction?.("acknowledge",roomActionContext)}
                onInvestigate={()=>onAction?.("investigate",roomActionContext)}
              />
            )}

            <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-200">
              <span>Last updated: {formatTime(room.lastReadingTime||room.updatedAt||lastUpdated)}</span>
              <span className="font-mono">{room.roomId||room.id}</span>
            </div>
          </div>
        )}

        {activeTab==="equipment"&&(
          <div className="space-y-4">
            <EquipmentStatus equipment={equipment}/>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className="px-3 py-2 bg-slate-50 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
              >
                Maintenance Log
              </button>
              <button
                type="button"
                className="px-3 py-2 bg-slate-50 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
              >
                Calibration History
              </button>
            </div>
          </div>
        )}

        {activeTab==="history"&&(
          <div className="space-y-4">
            <Timeline events={events}/>

            <button
              type="button"
              className="w-full px-3 py-2 bg-slate-50 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
            >
              View Full History
            </button>
          </div>
        )}
      </div>

      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex gap-2">
        <button
          type="button"
          onClick={()=>onAction?.("history",roomActionContext)}
          className="flex-1 px-3 py-2 bg-white text-slate-700 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50"
        >
          View History
        </button>

        <button
          type="button"
          onClick={()=>onAction?.("configure",roomActionContext)}
          className="flex-1 px-3 py-2 bg-white text-slate-700 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50"
        >
          Configure
        </button>

        {!paused&&isElevated&&(
          <button
            type="button"
            onClick={()=>onAction?.("investigate",roomActionContext)}
            className={`flex-1 px-3 py-2 text-white text-xs font-medium rounded-lg ${
              room.status==="Warning"
                ?"bg-amber-600 hover:bg-amber-700"
                :"bg-red-600 hover:bg-red-700"
            }`}
          >
            {room.status==="Warning"?"Open Guidance":"Investigate"}
          </button>
        )}
      </div>
    </div>
  );
}