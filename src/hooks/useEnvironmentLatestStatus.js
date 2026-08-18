import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {fetchEnvironmentLatestStatus,getEnvironmentGatewayBaseUrl} from "../services/environmentApi";
import {
  round1,
  round2,
  getRoomDPValue,
  getRoomDPUnit,
  formatEnvironmentSourceLabel
} from "../utils/environmentStatusUtils";

const normalizeText=(value)=>{
  if(value==null) return "";
  return String(value).trim();
};

const normalizeLower=(value)=>{
  return normalizeText(value).toLowerCase();
};

const buildEventsUrl=()=>{
  const baseUrl=getEnvironmentGatewayBaseUrl().replace(/\/$/,"");
  return `${baseUrl}/api/environment/events?isActive=true`;
};

const parseJsonSafe=async(response)=>{
  try{
    return await response.json();
  }catch{
    return null;
  }
};

const normalizeEnvironmentItem=(item={})=>{
  const differentialPressure=round2(
    item?.differentialPressure ??
    item?.differential_pressure ??
    item?.dp ??
    null
  );

  const normalizedItem={
    ...item,
    roomUid:item?.roomUid||item?.room_uid||"",
    roomId:item?.roomId||item?.room_id||"",
    sensorUid:item?.sensorUid||item?.sensor_uid||"",
    sensorId:item?.sensorId||item?.sensor_id||"",
    sensorName:item?.sensorName||item?.sensor_name||"",
    roomName:item?.roomName||item?.room_name||"",
    readingTime:
      item?.readingTime||
      item?.reading_time||
      item?.createdAt||
      item?.created_at||
      null,
    readingUid:item?.readingUid||item?.reading_uid||null,
    temperature:round1(item?.temperature ?? null),
    humidity:round1(item?.humidity ?? null),
    differentialPressure,
    dp:differentialPressure,
    dpUnit:
      item?.dpUnit ??
      item?.dp_unit ??
      item?.differentialPressureUnit ??
      "Pa",
    source:item?.source||"gateway",
    sourceLabel:formatEnvironmentSourceLabel(item?.source||"gateway"),
    status:item?.status||item?.evaluatedStatus||item?.evaluated_status||"Normal",
    evaluatedStatus:item?.evaluatedStatus||item?.evaluated_status||item?.status||"Normal",
    warningFlag:Boolean(item?.warningFlag ?? item?.warning_flag ?? false),
    alertFlag:Boolean(item?.alertFlag ?? item?.alert_flag ?? false),
    alertType:item?.alertType||item?.alert_type||null,
    alertSeverity:item?.alertSeverity||item?.alert_severity||"normal",
    alertMessage:item?.alertMessage||item?.alert_message||item?.message||"",
    message:item?.message||item?.alertMessage||item?.alert_message||"",
    deviationFlag:Boolean(item?.deviationFlag ?? item?.deviation_flag ?? false),

    eventUid:item?.eventUid||item?.event_uid||null,
    eventType:item?.eventType||item?.event_type||null,
    eventStatus:item?.eventStatus||item?.event_status||null,
    workflowStatus:item?.workflowStatus||item?.workflow_status||null,
    eventMessage:item?.eventMessage||item?.event_message||item?.message||null,
    acknowledged:Boolean(item?.acknowledged ?? false),
    requiresAcknowledgement:Boolean(item?.requiresAcknowledgement ?? item?.requires_acknowledgement ?? false),
    deviationNo:item?.deviationNo||item?.deviation_no||null,
    investigationRef:item?.investigationRef||item?.investigation_ref||null,
    capaRef:item?.capaRef||item?.capa_ref||null
  };

  return{
    ...normalizedItem,
    differentialPressure:getRoomDPValue(normalizedItem),
    dp:getRoomDPValue(normalizedItem),
    dpUnit:getRoomDPUnit(normalizedItem,"Pa")
  };
};

const normalizeEventItem=(item={})=>{
  return{
    ...item,
    eventUid:item?.eventUid||item?.event_uid||null,
    roomUid:item?.roomUid||item?.room_uid||"",
    roomId:item?.roomId||item?.room_id||"",
    roomName:item?.roomName||item?.room_name||"",
    sensorUid:item?.sensorUid||item?.sensor_uid||"",
    sensorId:item?.sensorId||item?.sensor_id||"",
    sensorName:item?.sensorName||item?.sensor_name||"",
    eventType:item?.eventType||item?.event_type||null,
    eventStatus:item?.eventStatus||item?.event_status||null,
    workflowStatus:item?.workflowStatus||item?.workflow_status||null,
    message:item?.message||item?.eventMessage||item?.event_message||"",
    acknowledged:Boolean(item?.acknowledged ?? false),
    requiresAcknowledgement:Boolean(item?.requiresAcknowledgement ?? item?.requires_acknowledgement ?? false),
    deviationFlag:Boolean(item?.deviationFlag ?? item?.deviation_flag ?? false),
    deviationNo:item?.deviationNo||item?.deviation_no||null,
    investigationRef:item?.investigationRef||item?.investigation_ref||null,
    capaRef:item?.capaRef||item?.capa_ref||null,
    alertType:item?.alertType||item?.alert_type||null,
    alertSeverity:item?.alertSeverity||item?.alert_severity||null,
    isActive:Boolean(item?.isActive ?? item?.is_active ?? false),
    eventStartedAt:item?.eventStartedAt||item?.event_started_at||null,
    updatedAt:item?.updatedAt||item?.updated_at||null
  };
};

const getEventSortTime=(item={})=>{
  return normalizeText(
    item?.updatedAt||
    item?.eventStartedAt||
    item?.createdAt||
    item?.created_at||
    ""
  );
};

const pickBestEventMatch=(environmentItem,eventItems)=>{
  if(!Array.isArray(eventItems)||eventItems.length===0) return null;

  const envSensorUid=normalizeLower(environmentItem?.sensorUid);
  const envSensorId=normalizeLower(environmentItem?.sensorId);
  const envRoomUid=normalizeLower(environmentItem?.roomUid);
  const envRoomId=normalizeLower(environmentItem?.roomId);

  const ranked=[...eventItems]
    .filter((item)=>item?.isActive===true)
    .map((item)=>{
      let score=0;

      if(envSensorUid&&normalizeLower(item?.sensorUid)===envSensorUid) score+=100;
      if(envSensorId&&normalizeLower(item?.sensorId)===envSensorId) score+=80;
      if(envRoomUid&&normalizeLower(item?.roomUid)===envRoomUid) score+=60;
      if(envRoomId&&normalizeLower(item?.roomId)===envRoomId) score+=40;

      return{
        item,
        score,
        sortTime:getEventSortTime(item)
      };
    })
    .filter((entry)=>entry.score>0)
    .sort((a,b)=>{
      if(b.score!==a.score) return b.score-a.score;
      return b.sortTime.localeCompare(a.sortTime);
    });

  return ranked[0]?.item||null;
};

const mergeEnvironmentWithEvent=(environmentItem,eventItem)=>{
  if(!eventItem){
    return environmentItem;
  }

  return normalizeEnvironmentItem({
    ...environmentItem,
    eventUid:eventItem.eventUid,
    eventType:eventItem.eventType,
    eventStatus:eventItem.eventStatus,
    workflowStatus:eventItem.workflowStatus,
    eventMessage:eventItem.message,
    message:environmentItem.message||eventItem.message||"",
    acknowledged:eventItem.acknowledged,
    requiresAcknowledgement:eventItem.requiresAcknowledgement,
    deviationNo:eventItem.deviationNo,
    investigationRef:eventItem.investigationRef,
    capaRef:eventItem.capaRef,
    alertType:environmentItem.alertType||eventItem.alertType||null,
    alertSeverity:
      environmentItem.alertSeverity&&normalizeLower(environmentItem.alertSeverity)!=="normal"
        ? environmentItem.alertSeverity
        : eventItem.alertSeverity||environmentItem.alertSeverity||"normal",
    deviationFlag:Boolean(environmentItem.deviationFlag||eventItem.deviationFlag)
  });
};

export default function useEnvironmentLatestStatus({
  sensorId="",
  roomUid="",
  pollMs=5000,
  enabled=true,
  monitoredRoomIds=[],
  monitoredRoomUids=[]
}={}){
  const[data,setData]=useState([]);
  const[loading,setLoading]=useState(true);
  const[error,setError]=useState("");
  const timerRef=useRef(null);

  const normalizedSensorId=useMemo(()=>{
    return normalizeText(sensorId);
  },[sensorId]);

  const normalizedRoomUid=useMemo(()=>{
    return normalizeText(roomUid);
  },[roomUid]);

  const normalizedMonitoredRoomIds=useMemo(()=>{
    return Array.isArray(monitoredRoomIds)
      ? monitoredRoomIds.map((id)=>normalizeText(id)).filter(Boolean)
      : [];
  },[monitoredRoomIds]);

  const normalizedMonitoredRoomUids=useMemo(()=>{
    return Array.isArray(monitoredRoomUids)
      ? monitoredRoomUids.map((id)=>normalizeText(id)).filter(Boolean)
      : [];
  },[monitoredRoomUids]);

  const shouldPoll=useMemo(()=>{
    return Boolean(enabled);
  },[enabled]);

  const clearPollTimer=useCallback(()=>{
    if(timerRef.current){
      window.clearInterval(timerRef.current);
      timerRef.current=null;
    }
  },[]);

  const fetchActiveEvents=useCallback(async()=>{
    try{
      const response=await fetch(buildEventsUrl(),{
        method:"GET",
        headers:{
          Accept:"application/json"
        }
      });

      const result=await parseJsonSafe(response);

      if(!response.ok){
        return [];
      }

      const items=Array.isArray(result?.items) ? result.items : [];
      return items.map((item)=>normalizeEventItem(item));
    }catch{
      return [];
    }
  },[]);

  const load=useCallback(async()=>{
    if(!shouldPoll){
      setData([]);
      setError("");
      setLoading(false);
      return [];
    }

    try{
      setError("");

      const[result,activeEvents]=await Promise.all([
        fetchEnvironmentLatestStatus({
          sensorId:normalizedSensorId,
          roomUid:normalizedRoomUid,
          roomIds:normalizedMonitoredRoomIds,
          roomUids:normalizedMonitoredRoomUids
        }),
        fetchActiveEvents()
      ]);

      const items=Array.isArray(result?.items) ? result.items : [];
      const normalizedItems=items.map((item)=>normalizeEnvironmentItem(item));

      const hasRoomUidFilter=normalizedMonitoredRoomUids.length>0;
      const hasRoomIdFilter=normalizedMonitoredRoomIds.length>0;

      const filteredItems=normalizedItems.filter((item)=>{
        if(hasRoomUidFilter){
          const itemRoomUid=normalizeText(item?.roomUid||"");
          if(itemRoomUid&&normalizedMonitoredRoomUids.includes(itemRoomUid)) return true;
        }

        if(hasRoomIdFilter){
          const itemRoomId=normalizeText(item?.roomId||"");
          if(itemRoomId&&normalizedMonitoredRoomIds.includes(itemRoomId)) return true;
        }

        if(!hasRoomUidFilter&&!hasRoomIdFilter){
          return true;
        }

        return false;
      });

      const mergedItems=filteredItems.map((item)=>{
        const matchedEvent=pickBestEventMatch(item,activeEvents);
        return mergeEnvironmentWithEvent(item,matchedEvent);
      });

      setData(mergedItems);
      return mergedItems;
    }catch(err){
      const message=err?.message||"Failed to load environment data.";
      setError(message);
      setData([]);
      return [];
    }finally{
      setLoading(false);
    }
  },[
    normalizedSensorId,
    normalizedRoomUid,
    normalizedMonitoredRoomIds,
    normalizedMonitoredRoomUids,
    shouldPoll,
    fetchActiveEvents
  ]);

  useEffect(()=>{
    clearPollTimer();

    if(!shouldPoll){
      setLoading(false);
      setData([]);
      setError("");
      return undefined;
    }

    setLoading(true);
    load();

    timerRef.current=window.setInterval(()=>{
      load();
    },pollMs);

    return()=>{
      clearPollTimer();
    };
  },[shouldPoll,load,pollMs,clearPollTimer]);

  return{
    data,
    loading,
    error,
    reload:load
  };
}