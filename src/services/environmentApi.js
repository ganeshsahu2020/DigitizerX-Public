const GATEWAY_BASE=(import.meta.env.VITE_GATEWAY_BASE_URL||"").replace(/\/$/,"");
const DEFAULT_TIMEOUT_MS=15000;

const getGatewayBase=()=>{
  if(!GATEWAY_BASE){
    throw new Error("Missing VITE_GATEWAY_BASE_URL. Configure your frontend environment variable.");
  }

  return GATEWAY_BASE;
};

const buildEnvironmentQueryString=({
  sensorId="",
  roomUid="",
  roomIds=[],
  roomUids=[],
  eventType="",
  eventStatus="",
  isActive=null,
  acknowledged=null,
  from="",
  to=""
}={})=>{
  const params=new URLSearchParams();

  if(sensorId) params.append("sensorId",String(sensorId).trim());
  if(roomUid) params.append("roomUid",String(roomUid).trim());
  if(eventType) params.append("eventType",String(eventType).trim());
  if(eventStatus) params.append("eventStatus",String(eventStatus).trim());
  if(typeof isActive==="boolean") params.append("isActive",String(isActive));
  if(typeof acknowledged==="boolean") params.append("acknowledged",String(acknowledged));
  if(from) params.append("from",String(from).trim());
  if(to) params.append("to",String(to).trim());

  if(Array.isArray(roomIds)&&roomIds.length>0){
    roomIds
      .filter(Boolean)
      .map((id)=>String(id).trim())
      .filter(Boolean)
      .forEach((id)=>{
        params.append("roomId",id);
      });
  }

  if(Array.isArray(roomUids)&&roomUids.length>0){
    roomUids
      .filter(Boolean)
      .map((id)=>String(id).trim())
      .filter(Boolean)
      .forEach((id)=>{
        params.append("roomUid",id);
      });
  }

  const query=params.toString();
  return query ? `?${query}` : "";
};

const fetchWithTimeout=async(url,options={},timeoutMs=DEFAULT_TIMEOUT_MS)=>{
  const controller=new AbortController();
  const timeoutId=window.setTimeout(()=>{
    controller.abort();
  },timeoutMs);

  try{
    const response=await fetch(url,{
      ...options,
      signal:controller.signal
    });

    return response;
  }finally{
    window.clearTimeout(timeoutId);
  }
};

const parseErrorResponse=async(response)=>{
  try{
    const contentType=response.headers.get("content-type")||"";

    if(contentType.includes("application/json")){
      const json=await response.json();
      return json?.error||json?.message||JSON.stringify(json);
    }

    const text=await response.text();
    return text||`Request failed with status ${response.status}`;
  }catch{
    return `Request failed with status ${response.status}`;
  }
};

const normalizeEnvironmentItem=(item={})=>{
  const dpValue=
    item?.differentialPressure ??
    item?.differential_pressure ??
    item?.dp ??
    null;

  const dpUnit=
    item?.dpUnit ||
    item?.dp_unit ||
    item?.differentialPressureUnit ||
    "Pa";

  const readingTime=
    item?.readingTime ||
    item?.reading_time ||
    item?.createdAt ||
    item?.created_at ||
    null;

  return{
    ...item,
    roomUid:item?.roomUid||item?.room_uid||null,
    roomId:item?.roomId||item?.room_id||null,
    roomName:item?.roomName||item?.room_name||null,
    sensorUid:item?.sensorUid||item?.sensor_uid||null,
    sensorId:item?.sensorId||item?.sensor_id||null,
    sensorName:item?.sensorName||item?.sensor_name||null,
    readingUid:item?.readingUid||item?.reading_uid||null,
    readingTime,
    lastReadingTime:readingTime,
    createdAt:item?.createdAt||item?.created_at||null,
    updatedAt:item?.updatedAt||item?.updated_at||null,
    temperature:item?.temperature ?? null,
    humidity:item?.humidity ?? null,
    differentialPressure:dpValue,
    dp:dpValue,
    dpUnit,
    source:item?.source||"gateway",
    status:item?.status||null,
    evaluatedStatus:item?.evaluatedStatus||item?.evaluated_status||item?.status||"Normal",
    deviationFlag:Boolean(item?.deviationFlag ?? item?.deviation_flag ?? false),
    warningFlag:Boolean(item?.warningFlag ?? item?.warning_flag ?? false),
    alertFlag:Boolean(item?.alertFlag ?? item?.alert_flag ?? false),
    alertType:item?.alertType||item?.alert_type||null,
    alertSeverity:item?.alertSeverity||item?.alert_severity||"normal",
    alertMessage:item?.alertMessage||item?.alert_message||"",
    limits:item?.limits||{}
  };
};

const normalizeEnvironmentEvent=(item={})=>{
  return{
    ...item,
    id:item?.id ?? null,
    eventUid:item?.eventUid||item?.event_uid||null,
    roomUid:item?.roomUid||item?.room_uid||null,
    roomId:item?.roomId||item?.room_id||null,
    roomName:item?.roomName||item?.room_name||null,
    sensorUid:item?.sensorUid||item?.sensor_uid||null,
    sensorId:item?.sensorId||item?.sensor_id||null,
    sensorName:item?.sensorName||item?.sensor_name||null,
    eventType:item?.eventType||item?.event_type||null,
    eventStatus:item?.eventStatus||item?.event_status||null,
    workflowStatus:item?.workflowStatus||item?.workflow_status||null,
    alertType:item?.alertType||item?.alert_type||null,
    alertSeverity:item?.alertSeverity||item?.alert_severity||"normal",
    monitoringState:item?.monitoringState||item?.monitoring_state||null,
    source:item?.source||"gateway",
    temperature:item?.temperature ?? null,
    humidity:item?.humidity ?? null,
    differentialPressure:item?.differentialPressure ?? item?.differential_pressure ?? null,
    actualValue:item?.actualValue ?? item?.actual_value ?? null,
    actualUnit:item?.actualUnit || item?.actual_unit || null,
    limitValue:item?.limitValue ?? item?.limit_value ?? null,
    limitUnit:item?.limitUnit || item?.limit_unit || null,
    deviationPercent:item?.deviationPercent ?? item?.deviation_percent ?? null,
    message:item?.message||"",
    eventStartedAt:item?.eventStartedAt||item?.event_started_at||null,
    eventEndedAt:item?.eventEndedAt||item?.event_ended_at||null,
    eventClearedAt:item?.eventClearedAt||item?.event_cleared_at||null,
    normalizedAt:item?.normalizedAt||item?.normalized_at||null,
    isActive:Boolean(item?.isActive ?? item?.is_active ?? false),
    requiresAcknowledgement:Boolean(item?.requiresAcknowledgement ?? item?.requires_acknowledgement ?? false),
    acknowledged:Boolean(item?.acknowledged ?? false),
    acknowledgedAt:item?.acknowledgedAt||item?.acknowledged_at||null,
    acknowledgedBy:item?.acknowledgedBy||item?.acknowledged_by||null,
    acknowledgedByEmployeeId:item?.acknowledgedByEmployeeId||item?.acknowledged_by_employee_id||null,
    acknowledgementComment:item?.acknowledgementComment||item?.acknowledgement_comment||"",
    deviationRequired:Boolean(item?.deviationRequired ?? item?.deviation_required ?? false),
    deviationFlag:Boolean(item?.deviationFlag ?? item?.deviation_flag ?? false),
    deviationNo:item?.deviationNo||item?.deviation_no||null,
    investigationRequired:Boolean(item?.investigationRequired ?? item?.investigation_required ?? false),
    investigationRef:item?.investigationRef||item?.investigation_ref||null,
    capaRef:item?.capaRef||item?.capa_ref||null,
    createdAt:item?.createdAt||item?.created_at||null,
    updatedAt:item?.updatedAt||item?.updated_at||null
  };
};

export const fetchEnvironmentLatestStatus=async({
  sensorId="",
  roomUid="",
  roomIds=[],
  roomUids=[],
  timeoutMs=DEFAULT_TIMEOUT_MS
}={})=>{
  const gatewayBase=getGatewayBase();

  const queryString=buildEnvironmentQueryString({
    sensorId,
    roomUid,
    roomIds,
    roomUids
  });

  const url=`${gatewayBase}/api/environment/latest-status${queryString}`;

  let response;

  try{
    response=await fetchWithTimeout(url,{
      method:"GET",
      headers:{
        Accept:"application/json"
      }
    },timeoutMs);
  }catch(err){
    if(err?.name==="AbortError"){
      throw new Error("Environment status request timed out.");
    }

    throw new Error(err?.message||"Failed to fetch environment latest status.");
  }

  if(!response.ok){
    const message=await parseErrorResponse(response);
    throw new Error(message||"Failed to fetch environment latest status.");
  }

  const result=await response.json();
  const items=Array.isArray(result?.items)
    ? result.items.map((item)=>normalizeEnvironmentItem(item))
    : [];

  return{
    status:result?.status||"OK",
    count:items.length,
    items
  };
};

export const fetchEnvironmentEvents=async({
  roomId="",
  sensorId="",
  eventType="",
  eventStatus="",
  isActive=null,
  acknowledged=null,
  from="",
  to="",
  timeoutMs=DEFAULT_TIMEOUT_MS
}={})=>{
  const gatewayBase=getGatewayBase();

  const queryString=buildEnvironmentQueryString({
    roomIds:roomId ? [roomId] : [],
    sensorId,
    eventType,
    eventStatus,
    isActive,
    acknowledged,
    from,
    to
  });

  const url=`${gatewayBase}/api/environment/events${queryString}`;

  let response;

  try{
    response=await fetchWithTimeout(url,{
      method:"GET",
      headers:{
        Accept:"application/json"
      }
    },timeoutMs);
  }catch(err){
    if(err?.name==="AbortError"){
      throw new Error("Environment events request timed out.");
    }

    throw new Error(err?.message||"Failed to fetch environment events.");
  }

  if(!response.ok){
    const message=await parseErrorResponse(response);
    throw new Error(message||"Failed to fetch environment events.");
  }

  const result=await response.json();
  const items=Array.isArray(result?.items)
    ? result.items.map((item)=>normalizeEnvironmentEvent(item))
    : [];

  return{
    status:result?.status||"OK",
    count:items.length,
    items
  };
};

export const getEnvironmentGatewayBaseUrl=()=>{
  return GATEWAY_BASE;
};