import React,{useMemo,useState}from"react";
import {
  round1,
  round2,
  getRoomDPValue,
  getRoomDPUnit,
  formatEnvironmentSourceLabel,
  getPrimaryEvaluation,
  getAlertSeverity,
  isRoomPaused
} from "../../utils/environmentStatusUtils";

const formatNumber=(value,digits=1)=>{
  if(value==null||Number.isNaN(Number(value))) return "—";
  return Number(value).toFixed(digits);
};

const toTitleCase=(value="")=>{
  return String(value)
    .replaceAll("_"," ")
    .replace(/\b\w/g,(char)=>char.toUpperCase());
};

const getStatusTone=(room)=>{
  if(!room){
    return{
      badge:"border-slate-200 bg-white text-slate-700",
      panel:"border-slate-200 bg-slate-50",
      text:"text-slate-700",
      soft:"text-slate-500"
    };
  }

  if(isRoomPaused(room)){
    return{
      badge:"border-slate-300 bg-slate-100 text-slate-700",
      panel:"border-slate-200 bg-slate-50",
      text:"text-slate-700",
      soft:"text-slate-500"
    };
  }

  const severity=getAlertSeverity(room);

  if(severity==="critical"){
    return{
      badge:"border-red-200 bg-red-50 text-red-700",
      panel:"border-red-200 bg-red-50",
      text:"text-red-700",
      soft:"text-red-600"
    };
  }

  if(severity==="high"){
    return{
      badge:"border-orange-200 bg-orange-50 text-orange-700",
      panel:"border-orange-200 bg-orange-50",
      text:"text-orange-700",
      soft:"text-orange-600"
    };
  }

  if(severity==="warning"){
    return{
      badge:"border-amber-200 bg-amber-50 text-amber-700",
      panel:"border-amber-200 bg-amber-50",
      text:"text-amber-700",
      soft:"text-amber-600"
    };
  }

  return{
    badge:"border-emerald-200 bg-emerald-50 text-emerald-700",
    panel:"border-emerald-200 bg-emerald-50",
    text:"text-emerald-700",
    soft:"text-emerald-600"
  };
};

const getProjectedRoom=(room,temperatureDelta,humidityDelta,differentialPressureDelta,resetToNormal)=>{
  if(!room) return null;

  const limits=room.limits||{};
  const dpUnit=getRoomDPUnit(room);

  if(resetToNormal){
    const fallbackTemp=limits.temperatureTarget ?? 22;
    const fallbackHumidity=limits.humidityMax!=null
      ? Math.max(40,Number(limits.humidityMax)-5)
      : 45;

    let fallbackDP=null;

    if(limits.dpTarget!=null&&limits.dpTarget!==""){
      fallbackDP=Number(limits.dpTarget);
    }else if(limits.dpMin!=null&&limits.dpMax!=null){
      fallbackDP=(Number(limits.dpMin)+Number(limits.dpMax))/2;
    }else{
      fallbackDP=15;
    }

    return{
      ...room,
      temperature:round1(fallbackTemp),
      humidity:round1(fallbackHumidity),
      differentialPressure:round2(fallbackDP),
      dp:round2(fallbackDP),
      dpUnit,
      monitoringEnabled:true,
      monitoringPaused:false,
      source:"manual_simulator",
      alertType:null,
      alertSeverity:"normal",
      deviationFlag:false,
      alertMessage:"",
      message:""
    };
  }

  const currentTemperature=Number(room.temperature ?? room.temp);
  const currentHumidity=Number(room.humidity);
  const currentDP=Number(getRoomDPValue(room));

  const nextTemperature=(Number.isFinite(currentTemperature)?currentTemperature:22)+(Number(temperatureDelta)||0);
  const nextHumidity=(Number.isFinite(currentHumidity)?currentHumidity:45)+(Number(humidityDelta)||0);
  const nextDP=(Number.isFinite(currentDP)?currentDP:15)+(Number(differentialPressureDelta)||0);

  return{
    ...room,
    temperature:round1(nextTemperature),
    humidity:round1(nextHumidity),
    differentialPressure:round2(nextDP),
    dp:round2(nextDP),
    dpUnit,
    monitoringEnabled:true,
    monitoringPaused:false,
    source:"manual_simulator",
    alertType:null,
    alertSeverity:"normal",
    deviationFlag:false,
    alertMessage:"",
    message:""
  };
};

const getOutcomeLabel=(status,severity)=>{
  if(status==="Alert"&&severity==="critical") return "Critical Deviation";
  if(status==="Alert"&&severity==="high") return "High Alert";
  if(status==="Warning") return "Warning";
  return "Within Limits";
};

function DeltaButton({label,onClick,disabled=false,variant="default"}){
  const variantClass=variant==="danger"
    ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
    : variant==="success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50";

  return(
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
        disabled
          ?"cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
          :variantClass
      }`}
    >
      {label}
    </button>
  );
}

export default function EnvironmentSimulatorPanel({
  room,
  onRunSimulation,
  busy=false
}){
  const[temperatureDelta,setTemperatureDelta]=useState(0);
  const[humidityDelta,setHumidityDelta]=useState(0);
  const[differentialPressureDelta,setDifferentialPressureDelta]=useState(0);
  const[comment,setComment]=useState("");
  const[resetToNormal,setResetToNormal]=useState(false);

  const disabled=!room?.roomUid||!room?.sensorUid||busy;
  const dpUnit=getRoomDPUnit(room);

  const sourceLabel=useMemo(()=>{
    return formatEnvironmentSourceLabel(room?.source);
  },[room]);

  const statusTone=useMemo(()=>{
    return getStatusTone(room);
  },[room]);

  const projectedRoom=useMemo(()=>{
    return getProjectedRoom(
      room,
      temperatureDelta,
      humidityDelta,
      differentialPressureDelta,
      resetToNormal
    );
  },[room,temperatureDelta,humidityDelta,differentialPressureDelta,resetToNormal]);

  const projectedPrimary=useMemo(()=>{
    return projectedRoom ? getPrimaryEvaluation(projectedRoom) : null;
  },[projectedRoom]);

  const projectedStatus=projectedPrimary?.status||"Normal";

  const projectedPreviewRoom=useMemo(()=>{
    if(!projectedRoom){
      return null;
    }

    return{
      ...projectedRoom,
      status:projectedStatus,
      evaluatedStatus:projectedStatus,
      alertType:projectedPrimary?.alertType||null,
      alertMessage:projectedPrimary?.message||"",
      message:projectedPrimary?.message||"",
      actualValue:projectedPrimary?.actualValue ?? null,
      actualUnit:projectedPrimary?.actualUnit ?? null,
      limitValue:projectedPrimary?.limitValue ?? null,
      limitUnit:projectedPrimary?.limitUnit ?? null,
      deviationFlag:projectedStatus==="Alert",
      alertSeverity:projectedStatus==="Alert" ? undefined : projectedStatus==="Warning" ? "warning" : "normal"
    };
  },[projectedRoom,projectedPrimary,projectedStatus]);

  const projectedSeverity=useMemo(()=>{
    return projectedPreviewRoom ? getAlertSeverity(projectedPreviewRoom) : "normal";
  },[projectedPreviewRoom]);

  const projectedTone=useMemo(()=>{
    return getStatusTone(projectedPreviewRoom);
  },[projectedPreviewRoom]);

  const projectedTemperature=projectedRoom?.temperature ?? null;
  const projectedHumidity=projectedRoom?.humidity ?? null;
  const projectedDP=getRoomDPValue(projectedRoom);

  const projectedDriverLabel=projectedPrimary?.alertType
    ? toTitleCase(projectedPrimary.alertType)
    : "Within Limits";

  const dpDeltaDisplay=useMemo(()=>{
    const delta=Number(differentialPressureDelta)||0;
    return `${delta>=0?"+":""}${delta.toFixed(2)} ${dpUnit}`;
  },[differentialPressureDelta,dpUnit]);

  const hasAnyChange=useMemo(()=>{
    return resetToNormal||
      Number(temperatureDelta)!==0||
      Number(humidityDelta)!==0||
      Number(differentialPressureDelta)!==0||
      Boolean(comment.trim());
  },[temperatureDelta,humidityDelta,differentialPressureDelta,comment,resetToNormal]);

  const handleTemperatureAdjust=(delta)=>{
    setResetToNormal(false);
    setTemperatureDelta((prev)=>Number((prev+delta).toFixed(1)));
  };

  const handleHumidityAdjust=(delta)=>{
    setResetToNormal(false);
    setHumidityDelta((prev)=>Number((prev+delta).toFixed(1)));
  };

  const handleDPAdjust=(delta)=>{
    setResetToNormal(false);
    setDifferentialPressureDelta((prev)=>Number((prev+delta).toFixed(2)));
  };

  const handleResetPreset=()=>{
    setResetToNormal(true);
    setTemperatureDelta(0);
    setHumidityDelta(0);
    setDifferentialPressureDelta(0);
    setComment((prev)=>prev||"Reset to normal");
  };

  const handleClear=()=>{
    setResetToNormal(false);
    setTemperatureDelta(0);
    setHumidityDelta(0);
    setDifferentialPressureDelta(0);
    setComment("");
  };

  const handleSubmit=()=>{
    if(!room?.roomUid||!room?.sensorUid) return;

    onRunSimulation?.({
      roomUid:room.roomUid,
      sensorUid:room.sensorUid,
      temperatureDelta:Number(temperatureDelta)||0,
      humidityDelta:Number(humidityDelta)||0,
      differentialPressureDelta:Number(differentialPressureDelta)||0,
      dpDelta:Number(differentialPressureDelta)||0,
      dpUnit,
      resetToNormal,
      comment:comment.trim()||null
    });
  };

  return(
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Environmental Simulator</h3>
            <p className="mt-1 text-xs text-slate-500">
              Manual room adjustment for deviation lifecycle testing.
            </p>
          </div>

          <div className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${statusTone.badge}`}>
            {room?.status||"No room"}
          </div>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4">
        {!room?.roomUid&&(
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
            Select a room with linked environmental monitoring to run simulator actions.
          </div>
        )}

        {room?.roomUid&&(
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Selected Context
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Room ID
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {room.roomId||room.id||"—"}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Sensor ID
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {room.sensorId||"—"}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Current Source
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {sourceLabel}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Current Temperature</div>
                <div className="mt-1 text-lg font-semibold text-slate-800">
                  {formatNumber(room.temperature ?? room.temp,1)} °C
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Current Humidity</div>
                <div className="mt-1 text-lg font-semibold text-slate-800">
                  {formatNumber(room.humidity,1)} %
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Current Differential Pressure</div>
                <div className="mt-1 text-lg font-semibold text-slate-800">
                  {formatNumber(getRoomDPValue(room),2)} {dpUnit}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <div className="text-xs font-medium text-slate-600">Temperature Delta</div>
                <div className="flex flex-wrap gap-2">
                  <DeltaButton label="-5" onClick={()=>handleTemperatureAdjust(-5)} disabled={busy}/>
                  <DeltaButton label="-1" onClick={()=>handleTemperatureAdjust(-1)} disabled={busy}/>
                  <DeltaButton label="+1" onClick={()=>handleTemperatureAdjust(1)} disabled={busy}/>
                  <DeltaButton label="+5" onClick={()=>handleTemperatureAdjust(5)} disabled={busy}/>
                </div>
                <div className="text-sm text-slate-500">Selected: {temperatureDelta.toFixed(1)} °C</div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <div className="text-xs font-medium text-slate-600">Humidity Delta</div>
                <div className="flex flex-wrap gap-2">
                  <DeltaButton label="-10" onClick={()=>handleHumidityAdjust(-10)} disabled={busy}/>
                  <DeltaButton label="-5" onClick={()=>handleHumidityAdjust(-5)} disabled={busy}/>
                  <DeltaButton label="+5" onClick={()=>handleHumidityAdjust(5)} disabled={busy}/>
                  <DeltaButton label="+10" onClick={()=>handleHumidityAdjust(10)} disabled={busy}/>
                </div>
                <div className="text-sm text-slate-500">Selected: {humidityDelta.toFixed(1)} %</div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <div className="text-xs font-medium text-slate-600">Differential Pressure Delta</div>
                <div className="flex flex-wrap gap-2">
                  <DeltaButton label="-10" onClick={()=>handleDPAdjust(-10)} disabled={busy}/>
                  <DeltaButton label="-5" onClick={()=>handleDPAdjust(-5)} disabled={busy}/>
                  <DeltaButton label="+5" onClick={()=>handleDPAdjust(5)} disabled={busy}/>
                  <DeltaButton label="+10" onClick={()=>handleDPAdjust(10)} disabled={busy}/>
                </div>
                <div className="text-sm text-slate-500">Selected: {differentialPressureDelta.toFixed(2)} {dpUnit}</div>
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${projectedTone.panel}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className={`text-sm font-semibold ${projectedTone.text}`}>
                    Expected Outcome
                  </div>
                  <div className={`mt-1 text-xs ${projectedTone.soft}`}>
                    Preview of the evaluated room condition before simulator write.
                  </div>
                </div>

                <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${projectedTone.badge}`}>
                  {getOutcomeLabel(projectedStatus,projectedSeverity)}
                </span>
              </div>

              <div className="mt-3 grid gap-3 grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500 break-words">
                    Projected Temp
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {formatNumber(projectedTemperature,1)} <span className="text-xs text-slate-400">°C</span>
                  </div>
                </div>

                <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500 break-words">
                    Projected RH
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {formatNumber(projectedHumidity,1)} <span className="text-xs text-slate-400">%</span>
                  </div>
                </div>

                <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500 break-words">
                    Projected DP
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {formatNumber(projectedDP,2)} <span className="text-xs text-slate-400">{dpUnit}</span>
                  </div>
                </div>

                <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2 min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500 break-words">
                    DP Delta
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800 break-words">
                    {dpDeltaDisplay}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Expected Driver
                  </div>
                  <div className={`mt-1 text-sm font-semibold ${projectedTone.text}`}>
                    {projectedDriverLabel}
                  </div>
                </div>

                <div className="rounded-lg border border-white/60 bg-white/70 px-3 py-2">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Expected Message
                  </div>
                  <div className="mt-1 text-xs text-slate-700">
                    {projectedPrimary?.message||"No excursion expected. Room should remain within configured limits."}
                  </div>
                </div>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Comment</span>
              <textarea
                value={comment}
                onChange={(e)=>setComment(e.target.value)}
                rows={3}
                placeholder="Enter simulator reason or test note"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <DeltaButton
                label={busy&&resetToNormal?"Resetting...":"Reset to Normal"}
                onClick={handleResetPreset}
                disabled={busy||!room?.roomUid}
                variant="success"
              />

              <DeltaButton
                label="Clear"
                onClick={handleClear}
                disabled={busy}
              />

              <button
                type="button"
                onClick={handleSubmit}
                disabled={disabled||(!resetToNormal&&!hasAnyChange)}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                  disabled||(!resetToNormal&&!hasAnyChange)
                    ?"cursor-not-allowed bg-slate-200 text-slate-500"
                    :"bg-sky-600 text-white hover:bg-sky-700"
                }`}
              >
                {busy?"Running...":"Run Simulator Write"}
              </button>

              <div className="text-xs text-slate-500">
                {busy
                  ?"Simulator write in progress..."
                  :resetToNormal
                    ?"Preset selected: Reset room to expected normal band"
                    :hasAnyChange
                      ?"Ready to submit simulator write"
                      :"Adjust one or more values to test a condition"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-600">
              This action uses the backend simulator write endpoint and should refresh latest room status and active alerts after completion.
            </div>
          </>
        )}
      </div>
    </div>
  );
}