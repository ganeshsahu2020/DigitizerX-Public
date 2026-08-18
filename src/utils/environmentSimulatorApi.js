const GATEWAY_BASE=(import.meta.env.VITE_GATEWAY_BASE_URL||"").replace(/\/$/,"");
const DEFAULT_TIMEOUT_MS=15000;

const parseJsonSafe=async(response)=>{
  try{
    return await response.json();
  }catch{
    return null;
  }
};

const fetchWithTimeout=async(url,options={},timeoutMs=DEFAULT_TIMEOUT_MS)=>{
  const controller=new AbortController();
  const timeoutId=window.setTimeout(()=>{
    controller.abort();
  },timeoutMs);

  try{
    return await fetch(url,{
      ...options,
      signal:controller.signal
    });
  }finally{
    window.clearTimeout(timeoutId);
  }
};

const getGatewayBase=()=>{
  if(!GATEWAY_BASE){
    throw new Error("Missing VITE_GATEWAY_BASE_URL. Configure your frontend environment variable.");
  }

  return GATEWAY_BASE;
};

const normalizeSimulatorPayload=(payload={})=>{
  const safePayload={...payload};

  const temperatureDelta=safePayload.temperatureDelta==null
    ? 0
    : Number(safePayload.temperatureDelta)||0;

  const humidityDelta=safePayload.humidityDelta==null
    ? 0
    : Number(safePayload.humidityDelta)||0;

  const differentialPressureDelta=safePayload.differentialPressureDelta==null
    ? safePayload.dpDelta==null
      ? 0
      : Number(safePayload.dpDelta)||0
    : Number(safePayload.differentialPressureDelta)||0;

  return{
    roomUid:safePayload.roomUid||null,
    temperatureDelta,
    humidityDelta,
    differentialPressureDelta,
    resetToNormal:Boolean(safePayload.resetToNormal),
    comment:safePayload.comment?.trim()||""
  };
};

const normalizeSimulatorResult=(result={})=>{
  const differentialPressure=
    result?.differentialPressure ??
    result?.differential_pressure ??
    null;

  const dpUnit=
    result?.dpUnit ||
    result?.dp_unit ||
    "Pa";

  const readingTime=
    result?.readingTime ||
    result?.reading_time ||
    result?.createdAt ||
    result?.created_at ||
    null;

  return{
    ...result,
    readingId:result?.readingId ?? result?.reading_id ?? null,
    roomUid:result?.roomUid||result?.room_uid||null,
    sensorUid:result?.sensorUid||result?.sensor_uid||null,
    sensorId:result?.sensorId||result?.sensor_id||null,
    readingTime,
    lastReadingTime:readingTime,
    createdAt:result?.createdAt||result?.created_at||null,
    temperature:result?.temperature ?? null,
    humidity:result?.humidity ?? null,
    differentialPressure,
    dp:differentialPressure,
    dpUnit,
    source:result?.source||"manual_simulator",
    evaluatedStatus:result?.evaluatedStatus||result?.evaluated_status||"Normal",
    deviationFlag:Boolean(result?.deviationFlag ?? result?.deviation_flag ?? false),
    warningFlag:Boolean(result?.warningFlag ?? result?.warning_flag ?? false),
    alertFlag:Boolean(result?.alertFlag ?? result?.alert_flag ?? false),
    alertType:result?.alertType||result?.alert_type||null,
    alertSeverity:result?.alertSeverity||result?.alert_severity||null,
    eventType:result?.eventType||result?.event_type||null,
    eventStatus:result?.eventStatus||result?.event_status||null,
    actualValue:result?.actualValue ?? result?.actual_value ?? null,
    actualUnit:result?.actualUnit || result?.actual_unit || null,
    limitValue:result?.limitValue ?? result?.limit_value ?? null,
    limitUnit:result?.limitUnit || result?.limit_unit || null,
    deviationPercent:result?.deviationPercent ?? result?.deviation_percent ?? null,
    alertMessage:result?.alertMessage||result?.alert_message||result?.message||"",
    message:result?.message||"Simulator write completed."
  };
};

export const runEnvironmentSimulator=async(payload,timeoutMs=DEFAULT_TIMEOUT_MS)=>{
  const normalizedPayload=normalizeSimulatorPayload(payload);

  if(!normalizedPayload.roomUid){
    throw new Error("RoomUid is required for simulator write.");
  }

  const gatewayBase=getGatewayBase();

  if(import.meta?.env?.DEV){
    console.log("[runEnvironmentSimulator] gatewayBase",gatewayBase);
    console.log("[runEnvironmentSimulator] request",normalizedPayload);
    console.log("[runEnvironmentSimulator] request_json",JSON.stringify(normalizedPayload,null,2));
  }

  let response;

  try{
    response=await fetchWithTimeout(
      `${gatewayBase}/api/environment/simulator/insert-reading-test`,
      {
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          accept:"application/json"
        },
        body:JSON.stringify(normalizedPayload)
      },
      timeoutMs
    );
  }catch(err){
    if(err?.name==="AbortError"){
      throw new Error("Environmental simulator request timed out.");
    }

    throw new Error(err?.message||"Failed to run environmental simulator.");
  }

  const result=await parseJsonSafe(response);

  if(import.meta?.env?.DEV){
    console.log("[runEnvironmentSimulator] status",response.status);
    console.log("[runEnvironmentSimulator] response",result);
    console.log("[runEnvironmentSimulator] response_json",JSON.stringify(result,null,2));
  }

  if(!response.ok){
    const backendMessage=
      result?.message||
      result?.error||
      result?.title||
      result?.detail||
      (typeof result==="string" ? result : null)||
      (Array.isArray(result?.errors)
        ? result.errors.join(", ")
        : typeof result?.errors==="object"&&result?.errors
          ? Object.entries(result.errors).map(([key,val])=>`${key}: ${Array.isArray(val)?val.join(", "):val}`).join(" | ")
          : null)||
      `Failed to run environmental simulator. Status ${response.status}`;

    throw new Error(backendMessage);
  }

  return normalizeSimulatorResult(result||{});
};

export const getEnvironmentSimulatorGatewayBaseUrl=()=>{
  return GATEWAY_BASE;
};