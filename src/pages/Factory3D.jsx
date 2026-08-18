import React,{useEffect,useMemo,useState,useCallback,useRef}from"react";
import {useNavigate}from"react-router-dom";
import FactoryScene from"../components/factory3d/FactoryScene";
import RoomPanel from"../components/factory3d/RoomPanel";
import FactoryTopBar from"../components/factory3d/FactoryTopBar";
import ActiveAlertsPanel from"../components/factory3d/ActiveAlertsPanel";
import EnvironmentSimulatorPanel from"../components/factory3d/EnvironmentSimulatorPanel";
import VoiceGuidanceBanner from"../components/factory3d/VoiceGuidanceBanner";
import VoiceGuidanceDrawer from"../components/factory3d/VoiceGuidanceDrawer";
import VoiceGuidanceAcknowledgeModal from"../components/factory3d/VoiceGuidanceAcknowledgeModal";
import {factoryRooms as factoryRoomsSeed}from"../data/factoryRooms";
import useFactoryTelemetry from"../hooks/useFactoryTelemetry";
import {supabase}from"../utils/supabaseClient";
import {runEnvironmentSimulator}from"../utils/environmentSimulatorApi";
import {
  lookupEnvironmentVoiceGuidance,
  getGuidanceAudioUrl,
  playEnvironmentGuidanceAudio,
  stopEnvironmentGuidanceAudio,
  logEnvironmentGuidanceExecution,
  acknowledgeEnvironmentGuidanceExecution
}from"../utils/environmentVoiceGuidance";
import {getDerivedAlertType}from"../utils/environmentStatusUtils";

const GATEWAY_BASE=(import.meta.env.VITE_GATEWAY_BASE_URL||"").replace(/\/$/,"");

if(!GATEWAY_BASE){
  console.error("[Factory3D] Missing VITE_GATEWAY_BASE_URL");
}

const DEFAULT_INVESTIGATION_FORM={
  comment:"",
  assignedTo:"",
  assignedToEmployeeId:"",
  assignedToName:"",
  assignedDepartment:"",
  targetClosureDate:"",
  initialContainmentAction:"",
  impactAssessment:""
};

const getViewportType=()=>{
  if(typeof window==="undefined") return "desktop";
  const w=window.innerWidth;
  if(w<768) return "mobile";
  if(w<1280) return "tablet";
  return "desktop";
};

const formatNumber=(value,digits=1)=>{
  if(value==null||Number.isNaN(Number(value))) return "—";
  return Number(value).toFixed(digits);
};

const getEquipmentStatusFromRoomStatus=(status)=>{
  if(status==="Alert") return "Alert";
  if(status==="Warning") return "Warning";
  return "Normal";
};

const getSessionActorSnapshot=(session)=>{
  const user=session?.user||null;
  const meta=user?.user_metadata||{};
  const appMeta=user?.app_metadata||{};

  return{
    userId:user?.id||null,
    employeeId:
      meta.employee_id||
      meta.employeeId||
      appMeta.employee_id||
      appMeta.employeeId||
      user?.email||
      null,
    name:
      meta.full_name||
      meta.name||
      user?.email||
      "Unknown User"
  };
};

export default function Factory3D(){
  const navigate=useNavigate();

  const[selectedRoomId,setSelectedRoomId]=useState("COMP-RM-001");
  const[sceneExpanded,setSceneExpanded]=useState(false);
  const[viewportType,setViewportType]=useState(getViewportType());
  const[globalMonitoringEnabled,setGlobalMonitoringEnabled]=useState(true);
  const[monitoredRoomIds,setMonitoredRoomIds]=useState([]);
  const[eventActionBusy,setEventActionBusy]=useState(false);
  const[eventActionError,setEventActionError]=useState("");
  const[eventActionInfo,setEventActionInfo]=useState("");
  const[investigationModalOpen,setInvestigationModalOpen]=useState(false);
  const[investigationEvent,setInvestigationEvent]=useState(null);
  const[investigationForm,setInvestigationForm]=useState(DEFAULT_INVESTIGATION_FORM);
  const[aiDraftBusy,setAiDraftBusy]=useState(false);
  const[aiDraftMeta,setAiDraftMeta]=useState(null);
  const[forcedRoomPanelTab,setForcedRoomPanelTab]=useState("overview");
  const[simulatorBusy,setSimulatorBusy]=useState(false);
  const[simulatorResult,setSimulatorResult]=useState(null);

  const[activeGuidance,setActiveGuidance]=useState(null);
  const[activeGuidanceLog,setActiveGuidanceLog]=useState(null);
  const[activeGuidanceRoom,setActiveGuidanceRoom]=useState(null);
  const[guidancePlayedAt,setGuidancePlayedAt]=useState(null);
  const[guidanceBusy,setGuidanceBusy]=useState(false);
  const[guidanceDrawerOpen,setGuidanceDrawerOpen]=useState(false);
  const[guidanceBannerVisible,setGuidanceBannerVisible]=useState(false);
  const[guidanceAckModalOpen,setGuidanceAckModalOpen]=useState(false);
  const[guidanceAckBusy,setGuidanceAckBusy]=useState(false);
  const[currentActor,setCurrentActor]=useState(null);

  const lastGuidanceSignatureRef=useRef("");
  const lastGuidanceAtRef=useRef(0);

  const allRoomIds=useMemo(()=>{
    return factoryRoomsSeed.map((room)=>room.id);
  },[]);

  const effectiveMonitoredRoomIds=useMemo(()=>{
    if(!globalMonitoringEnabled) return [];
    return monitoredRoomIds.length>0 ? monitoredRoomIds : allRoomIds;
  },[globalMonitoringEnabled,monitoredRoomIds,allRoomIds]);

  const telemetryOptions=useMemo(()=>{
    return{
      intervalMs:10000,
      enabled:globalMonitoringEnabled,
      monitoredRoomIds:effectiveMonitoredRoomIds,
      logLevel:"error"
    };
  },[globalMonitoringEnabled,effectiveMonitoredRoomIds]);

  const{
    rooms,
    activeAlerts,
    recentEvents,
    lastUpdated,
    statistics,
    isConnected,
    error,
    refreshTelemetry,
    resetTelemetry
  }=useFactoryTelemetry(factoryRoomsSeed,telemetryOptions);

  console.log("[Factory3D] BUILD MARKER 2026-03-21-factory3d");
  console.log("[Factory3D] rooms",rooms);
  console.log("[Factory3D] rooms count",Array.isArray(rooms)?rooms.length:0);
  console.log("[Factory3D] isConnected",isConnected);
  console.log("[Factory3D] error",error);
  console.log("[Factory3D] gateway env",import.meta.env.VITE_GATEWAY_BASE_URL);

  useEffect(()=>{
    const handleResize=()=>{
      setViewportType(getViewportType());
    };

    window.addEventListener("resize",handleResize);
    return()=>window.removeEventListener("resize",handleResize);
  },[]);

  useEffect(()=>{
    return()=>{
      stopEnvironmentGuidanceAudio();
    };
  },[]);

  useEffect(()=>{
    if(!selectedRoomId&&rooms.length>0){
      setSelectedRoomId(rooms[0].id);
      setForcedRoomPanelTab("overview");
    }
  },[rooms,selectedRoomId]);

  useEffect(()=>{
    if(selectedRoomId&&!rooms.some((room)=>room.id===selectedRoomId)&&rooms.length>0){
      setSelectedRoomId(rooms[0].id);
      setForcedRoomPanelTab("overview");
    }
  },[rooms,selectedRoomId]);

  const activeRoom=useMemo(()=>{
    return rooms.find((room)=>room.id===selectedRoomId)||null;
  },[rooms,selectedRoomId]);

  const activeRoomDisplay=useMemo(()=>{
    if(!activeRoom) return null;

    return{
      ...activeRoom,
      temperatureDisplay:formatNumber(activeRoom.temperature ?? activeRoom.temp,1),
      humidityDisplay:formatNumber(activeRoom.humidity,1),
      differentialPressureDisplay:formatNumber(activeRoom.differentialPressure ?? activeRoom.dp,2),
      dpUnit:activeRoom.dpUnit||activeRoom?.limits?.dpUnit||"Pa"
    };
  },[activeRoom]);

  const simulatorRoom=useMemo(()=>{
    if(activeRoomDisplay?.roomUid) return activeRoomDisplay;
    if(Array.isArray(rooms)&&rooms.length>0) return rooms[0];
    return null;
  },[activeRoomDisplay,rooms]);

  const guidanceRoomDisplay=activeGuidanceRoom||activeRoomDisplay;

  const handleSelectRoom=useCallback((roomId,tab="overview")=>{
    setSelectedRoomId((prev)=>prev===roomId ? prev : roomId);
    setForcedRoomPanelTab((prev)=>prev===tab ? prev : tab);
  },[]);

  const loadCurrentActor=useCallback(async()=>{
    const{
      data:{session}
    }=await supabase.auth.getSession();

    const actor=getSessionActorSnapshot(session);
    setCurrentActor(actor);
    return actor;
  },[]);

  const getRoomFromActionPayload=useCallback((payload)=>{
    if(!payload) return activeRoom||null;

    return rooms.find((room)=>{
      const roomId=room?.roomId||room?.id||"";
      const roomUid=room?.roomUid||room?.room_uid||"";
      const sensorId=room?.sensorId||"";
      const sensorUid=room?.sensorUid||"";

      return(
        (payload.roomId&&payload.roomId===roomId)||
        (payload.roomUid&&payload.roomUid===roomUid)||
        (payload.sensorId&&payload.sensorId===sensorId)||
        (payload.sensorUid&&payload.sensorUid===sensorUid)
      );
    })||activeRoom||null;
  },[rooms,activeRoom]);

  const buildRoomActionState=useCallback((payload,roomMatch=null)=>{
    const resolvedRoom=roomMatch||getRoomFromActionPayload(payload);

    return{
      source:"factory-3d",
      sourceScreen:"Factory 3D Monitoring",
      roomContext:{
        roomId:payload?.roomId||resolvedRoom?.roomId||resolvedRoom?.id||"",
        roomUid:payload?.roomUid||resolvedRoom?.roomUid||resolvedRoom?.room_uid||"",
        roomName:payload?.roomName||resolvedRoom?.name||resolvedRoom?.roomName||"",
        sensorId:payload?.sensorId||resolvedRoom?.sensorId||"",
        sensorUid:payload?.sensorUid||resolvedRoom?.sensorUid||"",
        activeTab:payload?.activeTab||"overview",
        eventUid:payload?.eventUid||resolvedRoom?.activeEvent?.eventUid||null,
        eventStatus:payload?.eventStatus||resolvedRoom?.activeEvent?.eventStatus||resolvedRoom?.status||"Normal",
        alertType:payload?.alertType||resolvedRoom?.activeEvent?.alertType||resolvedRoom?.alertType||null,
        alertSeverity:payload?.alertSeverity||resolvedRoom?.activeEvent?.alertSeverity||resolvedRoom?.alertSeverity||null,
        deviationNo:payload?.deviationNo||resolvedRoom?.activeEvent?.deviationNo||resolvedRoom?.deviationNo||null,
        investigationRef:payload?.investigationRef||resolvedRoom?.activeEvent?.investigationRef||resolvedRoom?.investigationRef||null,
        capaRef:payload?.capaRef||resolvedRoom?.activeEvent?.capaRef||resolvedRoom?.capaRef||null,
        acknowledged:Boolean(
          payload?.acknowledged||
          resolvedRoom?.activeEvent?.acknowledged||
          resolvedRoom?.eventAcknowledged||
          false
        ),
        source:payload?.source||resolvedRoom?.source||"gateway"
      }
    };
  },[getRoomFromActionPayload]);

  const getActiveEventForRoom=useCallback((room)=>{
    if(!room) return null;
    if(room.activeEvent?.eventUid) return room.activeEvent;

    const roomId=room.roomId||room.id;
    const sensorId=room.sensorId||null;

    return recentEvents.find((item)=>{
      if(item?.isActive!==true) return false;
      if(sensorId&&item.sensorId===sensorId) return true;
      if(roomId&&item.roomId===roomId) return true;
      return false;
    })||null;
  },[recentEvents]);

  const resetInvestigationWorkflow=useCallback(()=>{
    setInvestigationModalOpen(false);
    setInvestigationEvent(null);
    setInvestigationForm(DEFAULT_INVESTIGATION_FORM);
    setAiDraftBusy(false);
    setAiDraftMeta(null);
  },[]);

  const clearGuidanceUi=useCallback((stopAudio=false)=>{
    if(stopAudio){
      stopEnvironmentGuidanceAudio();
    }
    setActiveGuidance(null);
    setActiveGuidanceLog(null);
    setActiveGuidanceRoom(null);
    setGuidancePlayedAt(null);
    setGuidanceDrawerOpen(false);
    setGuidanceBannerVisible(false);
    setGuidanceAckModalOpen(false);
  },[]);

  const openInvestigateWorkflow=useCallback(async(room,payload=null)=>{
    if(!room?.roomId&&!room?.id) return;

    try{
      setEventActionBusy(true);
      setEventActionError("");
      setEventActionInfo("");

      const activeEvent=payload?.eventUid
        ?{
          ...getActiveEventForRoom(room),
          ...payload,
          eventUid:payload.eventUid
        }
        :getActiveEventForRoom(room);

      if(!activeEvent?.eventUid){
        throw new Error(`No active event found for ${room.roomId||room.id}.`);
      }

      setInvestigationEvent(activeEvent);
      setInvestigationForm({
        comment:"",
        assignedTo:"",
        assignedToEmployeeId:"",
        assignedToName:"",
        assignedDepartment:"QA",
        targetClosureDate:"",
        initialContainmentAction:"",
        impactAssessment:""
      });
      setAiDraftMeta(null);
      setInvestigationModalOpen(true);
    }catch(err){
      setEventActionError(err?.message||"Failed to open investigation workflow.");
    }finally{
      setEventActionBusy(false);
    }
  },[getActiveEventForRoom]);

  const handleInvestigationFieldChange=useCallback((key,value)=>{
    setInvestigationForm((prev)=>({
      ...prev,
      [key]:value
    }));
  },[]);

  const getParameterTypeFromEvent=useCallback((eventItem,room)=>{
    const rawAlertType=String(
      eventItem?.alertType||
      room?.alertType||
      room?.activeEvent?.alertType||
      ""
    ).toLowerCase();

    if(rawAlertType.startsWith("temperature_")) return "temperature";
    if(rawAlertType.startsWith("humidity_")) return "humidity";
    if(rawAlertType.startsWith("dp_")) return "dp";

    if(room?.temperature!=null||room?.temp!=null) return "temperature";
    if(room?.humidity!=null) return "humidity";
    if(room?.differentialPressure!=null||room?.dp!=null) return "dp";

    return "temperature";
  },[]);

  const buildAiDraftRequestPayload=useCallback((eventItem,room)=>{
    const parameterType=getParameterTypeFromEvent(eventItem,room);

    const actualValue=
      parameterType==="temperature"
        ?room?.temperature ?? room?.temp ?? eventItem?.actualValue ?? null
        :parameterType==="humidity"
          ?room?.humidity ?? eventItem?.actualValue ?? null
          :(room?.differentialPressure ?? room?.dp ?? eventItem?.actualValue ?? null);

    const actualUnit=
      parameterType==="temperature"
        ?"°C"
        :parameterType==="humidity"
          ?"%RH"
          :(room?.dpUnit||room?.limits?.dpUnit||"Pa");

    const limitValue=
      parameterType==="temperature"
        ?room?.limits?.temperatureMax ?? eventItem?.limitValue ?? null
        :parameterType==="humidity"
          ?room?.limits?.humidityMax ?? eventItem?.limitValue ?? null
          :(room?.limits?.dpMax ?? room?.limits?.dpMin ?? eventItem?.limitValue ?? null);

    const limitUnit=actualUnit;

    return{
      stage:"initial-investigation",
      eventUid:eventItem?.eventUid||null,
      deviationUid:eventItem?.deviationUid||null,
      roomId:eventItem?.roomId||room?.roomId||room?.id||"",
      roomName:room?.roomName||room?.name||"",
      roomCategory:room?.category||"",
      sensorId:eventItem?.sensorId||room?.sensorId||"",
      eventType:eventItem?.eventType||"",
      eventStatus:eventItem?.eventStatus||room?.status||"",
      alertType:eventItem?.alertType||room?.alertType||"",
      alertSeverity:eventItem?.alertSeverity||room?.alertSeverity||"",
      parameterType,
      actualValue:actualValue!=null?Number(actualValue):null,
      actualUnit,
      limitValue:limitValue!=null?Number(limitValue):null,
      limitUnit,
      eventStartedAt:eventItem?.eventStartedAt||eventItem?.createdAt||null,
      eventEndedAt:eventItem?.eventEndedAt||null,
      eventDurationMinutes:eventItem?.eventDurationMinutes||null,
      acknowledged:Boolean(eventItem?.acknowledged),
      acknowledgedByEmployeeId:eventItem?.acknowledgedByEmployeeId||null,
      source:"Factory3D",
      assignedDepartment:investigationForm.assignedDepartment.trim()||"QA",
      targetClosureDate:investigationForm.targetClosureDate||null,
      additionalContext:`Event opened from Factory 3D monitoring for ${eventItem?.roomId||room?.roomId||room?.id||"selected room"}.`
    };
  },[getParameterTypeFromEvent,investigationForm.assignedDepartment,investigationForm.targetClosureDate]);

  const handleGenerateInvestigationAiDraft=useCallback(async()=>{
    if(!investigationEvent?.eventUid){
      setEventActionError("No active event selected for AI draft generation.");
      return;
    }

    try{
      setAiDraftBusy(true);
      setEventActionError("");
      setEventActionInfo("");

      const roomMatch=getRoomFromActionPayload({
        roomId:investigationEvent.roomId,
        roomUid:investigationEvent.roomUid,
        sensorId:investigationEvent.sensorId,
        sensorUid:investigationEvent.sensorUid
      });

      const requestPayload=buildAiDraftRequestPayload(investigationEvent,roomMatch);

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/deviation-ai-draft/generate`,
        {
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            accept:"application/json"
          },
          body:JSON.stringify(requestPayload)
        }
      );

      const result=await response.json().catch(()=>null);

      if(!response.ok){
        throw new Error(result?.error||result?.message||"Failed to generate AI draft.");
      }

      const draft=result?.draft||{};

      setInvestigationForm((prev)=>({
        ...prev,
        comment:draft.openingComment||prev.comment,
        initialContainmentAction:draft.initialContainmentAction||prev.initialContainmentAction,
        impactAssessment:draft.impactAssessment||prev.impactAssessment
      }));

      setAiDraftMeta({
        generatedAt:result?.generatedAt||new Date().toISOString(),
        provider:result?.provider||"AI",
        model:result?.model||"draft-engine"
      });

      setEventActionInfo("AI draft generated. Please review and edit before submission.");
    }catch(err){
      setEventActionError(err?.message||"Failed to generate AI draft.");
    }finally{
      setAiDraftBusy(false);
    }
  },[investigationEvent,getRoomFromActionPayload,buildAiDraftRequestPayload]);

  const handleSubmitInvestigate=useCallback(async()=>{
    if(!investigationEvent?.eventUid){
      setEventActionError("No active event selected for investigation.");
      return;
    }

    try{
      setEventActionBusy(true);
      setEventActionError("");
      setEventActionInfo("");

      const{
        data:{session}
      }=await supabase.auth.getSession();

      const actor=getSessionActorSnapshot(session);

      const payload={
        comment:investigationForm.comment.trim()||null,
        assignedTo:null,
        assignedToEmployeeId:investigationForm.assignedToEmployeeId.trim()||null,
        assignedToName:investigationForm.assignedToName.trim()||null,
        assignedDepartment:investigationForm.assignedDepartment.trim()||null,
        targetClosureDate:investigationForm.targetClosureDate||null,
        initialContainmentAction:investigationForm.initialContainmentAction.trim()||null,
        impactAssessment:investigationForm.impactAssessment.trim()||null,
        performedBy:actor.userId,
        performedByEmployeeId:actor.employeeId,
        performedByName:actor.name,
        sourceModule:"Factory3D",
        sourceScreen:"Factory 3D Monitoring",
        sourceSystem:"DigitizerX UI"
      };

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/events/${investigationEvent.eventUid}/investigate`,
        {
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            accept:"*/*"
          },
          body:JSON.stringify(payload)
        }
      );

      const result=await response.json().catch(()=>null);

      if(!response.ok){
        throw new Error(result?.error||result?.message||"Failed to submit investigation.");
      }

      const item=result?.item||null;
      const resolvedDeviationUid=item?.deviationUid||item?.id||null;

      if(!resolvedDeviationUid){
        throw new Error("Investigation was created but deviation UID was not returned by backend.");
      }

      setEventActionInfo(
        `Investigation opened for ${investigationEvent.roomId||activeRoom?.roomId||"selected room"} • ${item?.deviationNo||"Deviation created"}`
      );

      resetInvestigationWorkflow();
      refreshTelemetry();

      navigate(`/dashboard/environment-investigation/${resolvedDeviationUid}`,{
        state:{
          eventUid:investigationEvent.eventUid,
          deviationUid:resolvedDeviationUid,
          deviationNo:item?.deviationNo||null,
          investigationRef:item?.investigationRef||null,
          capaRef:item?.capaRef||null,
          roomId:investigationEvent.roomId||null,
          sensorId:investigationEvent.sensorId||null,
          alertType:investigationEvent.alertType||null,
          alertSeverity:investigationEvent.alertSeverity||null,
          eventStatus:investigationEvent.eventStatus||null,
          source:"Factory3D"
        }
      });
    }catch(err){
      setEventActionError(err?.message||"Failed to submit investigation.");
    }finally{
      setEventActionBusy(false);
    }
  },[investigationEvent,investigationForm,activeRoom,resetInvestigationWorkflow,refreshTelemetry,navigate]);

  const handleAcknowledgeRoomEvent=useCallback(async(room,payload=null)=>{
    if(!room?.roomId&&!room?.id) return;

    try{
      setEventActionBusy(true);
      setEventActionError("");
      setEventActionInfo("");

      const activeEvent=payload?.eventUid
        ?{
          ...getActiveEventForRoom(room),
          ...payload,
          eventUid:payload.eventUid
        }
        :getActiveEventForRoom(room);

      if(!activeEvent?.eventUid){
        throw new Error(`No active acknowledgeable event found for ${room.roomId||room.id}.`);
      }

      if(activeEvent.acknowledged===true){
        setEventActionInfo(`Event already acknowledged for ${room.roomId||room.id}.`);
        return;
      }

      const{
        data:{session}
      }=await supabase.auth.getSession();

      const actor=getSessionActorSnapshot(session);

      const requestPayload={
        acknowledgedBy:actor.userId,
        acknowledgedByEmployeeId:actor.employeeId,
        acknowledgedByName:actor.name,
        comment:`Acknowledged from Factory3D for ${room.roomId||room.id}.`,
        sourceModule:"Factory3D",
        sourceScreen:"Factory 3D Monitoring",
        sourceSystem:"DigitizerX UI"
      };

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/events/${activeEvent.eventUid}/acknowledge`,
        {
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            accept:"*/*"
          },
          body:JSON.stringify(requestPayload)
        }
      );

      const result=await response.json().catch(()=>null);

      if(!response.ok){
        throw new Error(result?.error||result?.message||"Failed to acknowledge event.");
      }

      setEventActionInfo(`Event acknowledged for ${room.roomId||room.id}.`);
      refreshTelemetry();
    }catch(err){
      setEventActionError(err?.message||"Failed to acknowledge event.");
    }finally{
      setEventActionBusy(false);
    }
  },[getActiveEventForRoom,refreshTelemetry]);

  const getConditionFromRange=useCallback(({
    value,
    min=null,
    max=null,
    nearRatio=0.15,
    allowNearLow=true,
    allowNearHigh=true
  })=>{
    const numericValue=value==null?null:Number(value);
    const numericMin=min==null?null:Number(min);
    const numericMax=max==null?null:Number(max);

    if(numericValue==null||Number.isNaN(numericValue)) return null;

    if(numericMax!=null&&!Number.isNaN(numericMax)&&numericValue>numericMax){
      return "high";
    }

    if(numericMin!=null&&!Number.isNaN(numericMin)&&numericValue<numericMin){
      return "low";
    }

    if(
      numericMin!=null&&
      !Number.isNaN(numericMin)&&
      numericMax!=null&&
      !Number.isNaN(numericMax)&&
      numericMax>numericMin
    ){
      const band=numericMax-numericMin;
      const nearBand=band*nearRatio;

      if(allowNearHigh&&numericValue>=numericMax-nearBand&&numericValue<=numericMax){
        return "near_high";
      }

      if(allowNearLow&&numericValue<=numericMin+nearBand&&numericValue>=numericMin){
        return "near_low";
      }
    }

    return null;
  },[]);

  const resolveRoomGuidanceState=useCallback((roomCandidate)=>{
    if(!roomCandidate) return null;

    const limits=roomCandidate?.limits||{};

    const temperatureValue=roomCandidate?.temperature ?? roomCandidate?.temp ?? null;
    const humidityValue=roomCandidate?.humidity ?? null;
    const dpValue=roomCandidate?.differentialPressure ?? roomCandidate?.dp ?? null;

    const temperatureCondition=getConditionFromRange({
      value:temperatureValue,
      min:limits.temperatureMin,
      max:limits.temperatureMax,
      nearRatio:0.15,
      allowNearLow:true,
      allowNearHigh:true
    });

    const humidityCondition=getConditionFromRange({
      value:humidityValue,
      min:limits.humidityMin ?? null,
      max:limits.humidityMax,
      nearRatio:0.12,
      allowNearLow:false,
      allowNearHigh:true
    });

    const dpCondition=getConditionFromRange({
      value:dpValue,
      min:limits.dpMin,
      max:limits.dpMax,
      nearRatio:0.12,
      allowNearLow:false,
      allowNearHigh:false
    });

    const preferredAlertType=String(
      roomCandidate?.alertType||
      roomCandidate?.activeEvent?.alertType||
      getDerivedAlertType(roomCandidate)||
      ""
    ).trim().toLowerCase();

    const candidates=[
      {
        parameterType:"temperature",
        conditionType:temperatureCondition,
        actualValue:temperatureValue,
        actualUnit:"°C",
        limitValue:
          temperatureCondition==="low"||temperatureCondition==="near_low"
            ?limits.temperatureMin
            :limits.temperatureMax,
        alertType:temperatureCondition?`temperature_${temperatureCondition}`:""
      },
      {
        parameterType:"humidity",
        conditionType:humidityCondition,
        actualValue:humidityValue,
        actualUnit:"%",
        limitValue:
          humidityCondition==="low"||humidityCondition==="near_low"
            ?limits.humidityMin
            :limits.humidityMax,
        alertType:humidityCondition?`humidity_${humidityCondition}`:""
      },
      {
        parameterType:"dp",
        conditionType:dpCondition,
        actualValue:dpValue,
        actualUnit:roomCandidate?.dpUnit||limits.dpUnit||"Pa",
        limitValue:
          dpCondition==="low"
            ?limits.dpMin
            :limits.dpMax,
        alertType:dpCondition?`dp_${dpCondition}`:""
      }
    ].filter((item)=>item.conditionType);

    if(candidates.length===0) return null;

    const exactMatch=candidates.find((item)=>preferredAlertType===item.alertType);
    if(exactMatch) return exactMatch;

    const priorityOrder={
      high:4,
      low:4,
      near_high:3,
      near_low:3
    };

    const sorted=[...candidates].sort((a,b)=>{
      return (priorityOrder[b.conditionType]||0)-(priorityOrder[a.conditionType]||0);
    });

    return sorted[0]||null;
  },[getConditionFromRange]);

  const getRoomVisualState=useCallback((roomCandidate)=>{
    if(!roomCandidate) return "normal";

    const guidanceState=resolveRoomGuidanceState(roomCandidate);

    if(guidanceState?.conditionType==="high"||guidanceState?.conditionType==="low"){
      return "deviation";
    }

    if(guidanceState?.conditionType==="near_high"||guidanceState?.conditionType==="near_low"){
      return "near_limit";
    }

    return "normal";
  },[resolveRoomGuidanceState]);

  const activeRoomVisualState=useMemo(()=>{
    return getRoomVisualState(activeRoomDisplay);
  },[activeRoomDisplay,getRoomVisualState]);

  const activeRoomVisualMeta=useMemo(()=>{
    if(activeRoomVisualState==="deviation"){
      return{
        label:"Deviation",
        shortLabel:"DEV",
        dotClass:"bg-red-500",
        cardClass:"border-red-200 bg-red-50 text-red-700",
        hint:"Out of limit. Escalation and deviation workflow required."
      };
    }

    if(activeRoomVisualState==="near_limit"){
      return{
        label:"Near Limit",
        shortLabel:"GUIDE",
        dotClass:"bg-amber-400",
        cardClass:"border-amber-200 bg-amber-50 text-amber-700",
        hint:"Guidance mode active. Operator action may prevent deviation."
      };
    }

    return{
      label:"Normal",
      shortLabel:"OK",
      dotClass:"bg-emerald-500",
      cardClass:"border-emerald-200 bg-emerald-50 text-emerald-700",
      hint:"Room is operating within configured environmental limits."
    };
  },[activeRoomVisualState]);

  const triggerRoomVoiceGuidance=useCallback(async(roomCandidate,eventUid=null)=>{
    if(!roomCandidate) return;

    const guidanceState=resolveRoomGuidanceState(roomCandidate);

    if(import.meta?.env?.DEV){
      console.log("[triggerRoomVoiceGuidance] roomCandidate",roomCandidate);
      console.log("[triggerRoomVoiceGuidance] guidanceState",guidanceState);
    }

    if(!guidanceState?.parameterType||!guidanceState?.conditionType){
      return;
    }

    try{
      setGuidanceBusy(true);
      setEventActionError("");

      stopEnvironmentGuidanceAudio();

      const guidance=await lookupEnvironmentVoiceGuidance({
        roomId:roomCandidate?.roomId||roomCandidate?.id||"",
        roomCategory:roomCandidate?.category||"",
        parameterType:guidanceState.parameterType,
        conditionType:guidanceState.conditionType
      });

      if(!guidance){
        setEventActionInfo(
          `No matching voice guidance found for ${guidanceState.parameterType} ${guidanceState.conditionType}.`
        );
        return;
      }

      const playbackStartedAt=new Date().toISOString();

      setActiveGuidance(guidance);
      setActiveGuidanceRoom({
        ...roomCandidate,
        actualValue:guidanceState.actualValue,
        limitValue:guidanceState.limitValue,
        actualUnit:guidanceState.actualUnit,
        alertType:guidanceState.alertType
      });
      setGuidancePlayedAt(playbackStartedAt);
      setGuidanceBannerVisible(true);
      setGuidanceDrawerOpen(false);
      setGuidanceAckModalOpen(false);

      const audioUrl=await getGuidanceAudioUrl(guidance.audio_file_path);

      let audioPlayed=false;
      if(audioUrl){
        await playEnvironmentGuidanceAudio(audioUrl);
        audioPlayed=true;
      }

      const playbackCompletedAt=new Date().toISOString();

      const insertedLog=await logEnvironmentGuidanceExecution({
        eventUid,
        room:{
          ...roomCandidate,
          actualValue:guidanceState.actualValue,
          limitValue:guidanceState.limitValue,
          actualUnit:guidanceState.actualUnit,
          alertType:guidanceState.alertType
        },
        guidance,
        audioPlayed,
        transcriptDisplayed:true,
        playbackStartedAt,
        playbackCompletedAt,
        sourceModule:"Factory3D",
        sourceScreen:"Factory 3D Monitoring",
        sourceSystem:"DigitizerX UI"
      });

      setActiveGuidanceLog(insertedLog);
      setEventActionInfo(
        `Voice guidance triggered for ${roomCandidate?.roomId||roomCandidate?.id||"selected room"} • ${guidanceState.parameterType} • ${guidanceState.conditionType}.`
      );
    }catch(err){
      setEventActionError(err?.message||"Failed to trigger voice guidance.");
    }finally{
      setGuidanceBusy(false);
    }
  },[resolveRoomGuidanceState]);

  useEffect(()=>{
    if(!globalMonitoringEnabled||!activeRoomDisplay) return;

    const guidanceState=resolveRoomGuidanceState(activeRoomDisplay);

    if(!guidanceState?.conditionType){
      lastGuidanceSignatureRef.current="";
      return;
    }

    const numericActual=Number(guidanceState.actualValue);
    const actualKey=Number.isNaN(numericActual)
      ?"na"
      :numericActual.toFixed(2);

    const signature=[
      activeRoomDisplay?.roomId||activeRoomDisplay?.id||"",
      guidanceState.parameterType,
      guidanceState.conditionType,
      actualKey
    ].join("|");

    const now=Date.now();
    const cooldownMs=20000;

    if(
      signature===lastGuidanceSignatureRef.current&&
      now-lastGuidanceAtRef.current<cooldownMs
    ){
      return;
    }

    const activeEvent=getActiveEventForRoom(activeRoomDisplay);

    const timer=window.setTimeout(()=>{
      lastGuidanceSignatureRef.current=signature;
      lastGuidanceAtRef.current=Date.now();
      triggerRoomVoiceGuidance(activeRoomDisplay,activeEvent?.eventUid||null);
    },500);

    return()=>window.clearTimeout(timer);
  },[
    globalMonitoringEnabled,
    activeRoomDisplay,
    getActiveEventForRoom,
    triggerRoomVoiceGuidance,
    resolveRoomGuidanceState
  ]);

  const handleAcknowledgeGuidance=useCallback(async(comment)=>{
    if(!activeGuidanceLog?.id){
      setEventActionError("No active guidance log found for acknowledgement.");
      return;
    }

    try{
      setGuidanceAckBusy(true);
      setEventActionError("");
      setEventActionInfo("");

      const{
        data:{session}
      }=await supabase.auth.getSession();

      const actor=getSessionActorSnapshot(session);
      setCurrentActor(actor);

      const updatedLog=await acknowledgeEnvironmentGuidanceExecution({
        logId:activeGuidanceLog.id,
        acknowledgedBy:actor.userId,
        acknowledgedByEmployeeId:actor.employeeId,
        acknowledgedByName:actor.name,
        acknowledgementComment:comment
      });

      setActiveGuidanceLog(updatedLog);
      setGuidanceAckModalOpen(false);
      setEventActionInfo("Voice guidance acknowledged successfully.");
    }catch(err){
      setEventActionError(err?.message||"Failed to acknowledge voice guidance.");
    }finally{
      setGuidanceAckBusy(false);
    }
  },[activeGuidanceLog]);

  const layoutLabel=viewportType==="desktop"
    ?"Desktop grid"
    :viewportType==="tablet"
      ?"Tablet stack"
      :"Mobile stack";

  const handleToggleSceneExpanded=useCallback(()=>{
    setSceneExpanded((prev)=>!prev);
  },[]);

  const handleStartAllMonitoring=useCallback(()=>{
    setGlobalMonitoringEnabled(true);
    setMonitoredRoomIds((prev)=>{
      if(prev.length===allRoomIds.length&&allRoomIds.every((id)=>prev.includes(id))){
        return prev;
      }
      return [...allRoomIds];
    });
  },[allRoomIds]);

  const handleStopAllMonitoring=useCallback(()=>{
    setGlobalMonitoringEnabled(false);
    setMonitoredRoomIds((prev)=>prev.length===0 ? prev : []);
  },[]);

  const handleStartSelectedRoomMonitoring=useCallback(()=>{
    if(!selectedRoomId) return;

    const currentIds=monitoredRoomIds.length>0 ? monitoredRoomIds : [];
    const nextRoomIds=currentIds.includes(selectedRoomId)
      ? currentIds
      : [...currentIds,selectedRoomId];

    setGlobalMonitoringEnabled(true);
    setMonitoredRoomIds(nextRoomIds);
  },[selectedRoomId,monitoredRoomIds]);

  const handleStopSelectedRoomMonitoring=useCallback(()=>{
    if(!selectedRoomId) return;

    const currentIds=monitoredRoomIds.length>0 ? monitoredRoomIds : allRoomIds;
    const nextRoomIds=currentIds.filter((id)=>id!==selectedRoomId);

    setMonitoredRoomIds(nextRoomIds);

    if(nextRoomIds.length===0){
      setGlobalMonitoringEnabled(false);
    }
  },[selectedRoomId,allRoomIds,monitoredRoomIds]);

  const handleQuickAction=useCallback((action)=>{
    switch(action){
      case "alerts":
        if(activeAlerts.length>0&&activeAlerts[0]?.id){
          handleSelectRoom(activeAlerts[0].id,"overview");
        }
        break;

      case "reports":
        navigate("/dashboard/environment-event-logbook");
        break;

      case "settings":
        navigate("/dashboard/environment-monitor-audit");
        break;

      default:
        break;
    }
  },[activeAlerts,handleSelectRoom,navigate]);

  const handleRoomAction=useCallback((action,payload=null)=>{
    const targetRoom=getRoomFromActionPayload(payload);

    if(targetRoom?.id&&targetRoom.id!==selectedRoomId){
      setSelectedRoomId(targetRoom.id);
    }

    switch(action){
      case "history":
        setForcedRoomPanelTab("history");
        navigate(
          "/dashboard/environment-event-logbook",
          {
            state:buildRoomActionState(payload,targetRoom)
          }
        );
        break;

      case "configure":
        navigate(
          "/dashboard/environment-monitor-audit",
          {
            state:buildRoomActionState(payload,targetRoom)
          }
        );
        break;

      case "acknowledge":
        setForcedRoomPanelTab("overview");
        handleAcknowledgeRoomEvent(targetRoom,payload);
        break;

      case "investigate":
        setForcedRoomPanelTab("overview");
        openInvestigateWorkflow(targetRoom,payload);
        break;

      default:
        break;
    }
  },[
    buildRoomActionState,
    getRoomFromActionPayload,
    selectedRoomId,
    navigate,
    handleAcknowledgeRoomEvent,
    openInvestigateWorkflow
  ]);

  const handleRefreshAll=useCallback(()=>{
    setEventActionError("");
    setEventActionInfo("");
    refreshTelemetry();
  },[refreshTelemetry]);

  const handleRunEnvironmentSimulation=useCallback(async(payload)=>{
    try{
      setSimulatorBusy(true);
      setEventActionError("");
      setEventActionInfo("");
      setSimulatorResult(null);

      stopEnvironmentGuidanceAudio();
      clearGuidanceUi(false);

      const result=await runEnvironmentSimulator(payload);
      setSimulatorResult(result);

      const simulatedRoomPreview={
        ...activeRoom,
        ...result,
        temperature:result?.temperature,
        humidity:result?.humidity,
        differentialPressure:result?.differentialPressure ?? result?.dp,
        dp:result?.differentialPressure ?? result?.dp,
        dpUnit:result?.dpUnit||result?.differentialPressureUnit||activeRoom?.dpUnit||"Pa"
      };

      const simulatedVisualState=getRoomVisualState(simulatedRoomPreview);
      const simulatedVisualLabel=
        simulatedVisualState==="deviation"
          ?"Deviation"
          :simulatedVisualState==="near_limit"
            ?"Near Limit"
            :"Normal";

      setEventActionInfo(
        `Simulator write completed for ${activeRoom?.roomId||activeRoom?.id||"selected room"} • State: ${simulatedVisualLabel}`
      );

      refreshTelemetry();
      setForcedRoomPanelTab("overview");

      const simulatedRoom={
        ...activeRoom,
        ...result,
        roomId:activeRoom?.roomId||activeRoom?.id||"",
        id:activeRoom?.id||activeRoom?.roomId||"",
        category:activeRoom?.category||"",
        name:activeRoom?.name||activeRoom?.roomName||"",
        roomName:activeRoom?.roomName||activeRoom?.name||"",
        sensorId:activeRoom?.sensorId||"",
        sensorUid:activeRoom?.sensorUid||"",
        roomUid:activeRoom?.roomUid||activeRoom?.room_uid||"",
        status:result?.evaluatedStatus||activeRoom?.status||"Normal",
        temperature:result?.temperature,
        humidity:result?.humidity,
        differentialPressure:result?.differentialPressure ?? result?.dp,
        dp:result?.differentialPressure ?? result?.dp,
        dpUnit:result?.dpUnit||result?.differentialPressureUnit||activeRoom?.dpUnit||"Pa",
        source:result?.source||"manual_simulator"
      };

      await triggerRoomVoiceGuidance(simulatedRoom,null);
    }catch(err){
      setEventActionError(err?.message||"Failed to run environmental simulator.");
    }finally{
      setSimulatorBusy(false);
    }
  },[activeRoom,refreshTelemetry,triggerRoomVoiceGuidance,clearGuidanceUi,getRoomVisualState]);

  const panelEquipment=useMemo(()=>{
    if(!activeRoom) return [];

    return[
      {
        name:activeRoom.sensorName||`${activeRoom.category||"Room"} Sensor`,
        status:activeRoom.monitoringEnabled===false
          ?"Warning"
          :getEquipmentStatusFromRoomStatus(activeRoom.status)
      },
      {
        name:"Room Display Unit",
        status:"Normal"
      },
      {
        name:"Monitoring Gateway",
        status:globalMonitoringEnabled&&isConnected ? "Normal" : "Warning"
      },
      {
        name:"Data Logger",
        status:error ? "Alert" : "Normal"
      }
    ];
  },[activeRoom,isConnected,error,globalMonitoringEnabled]);

  const panelEvents=useMemo(()=>{
    if(!activeRoom) return [];

    const nextEvents=[];

    if(Array.isArray(activeRoom.recentEvents)&&activeRoom.recentEvents.length>0){
      activeRoom.recentEvents.slice(0,10).forEach((item)=>{
        nextEvents.push({
          timestamp:item.eventStartedAt||item.createdAt||item.updatedAt||lastUpdated,
          type:
            item.eventStatus==="alert"
              ?"alert"
              :item.eventStatus==="warning"
                ?"warning"
                :"info",
          message:item.message||`${item.eventType||"Event"} recorded`,
          user:item.acknowledgedByEmployeeId||item.sensorId||"Monitoring Engine"
        });
      });
    }

    if(activeRoom.monitoringEnabled===false){
      nextEvents.unshift({
        timestamp:lastUpdated||new Date().toISOString(),
        type:"warning",
        message:`Monitoring is paused for ${activeRoom.roomId||activeRoom.id}.`,
        user:"DigitizerX Monitor Control"
      });
    }

    if(nextEvents.length===0&&activeRoom.updatedAt){
      nextEvents.push({
        timestamp:activeRoom.updatedAt,
        type:"info",
        message:`Latest environmental reading captured for ${activeRoom.roomId||activeRoom.id}.`,
        user:activeRoom.sensorId||"System"
      });
    }

    return nextEvents;
  },[activeRoom,lastUpdated]);

  const simulatorVisualMeta=useMemo(()=>{
    if(!simulatorResult||!activeRoom) return null;

    const simulatedRoomForUi={
      ...activeRoom,
      ...simulatorResult,
      temperature:simulatorResult.temperature,
      humidity:simulatorResult.humidity,
      differentialPressure:simulatorResult.differentialPressure ?? simulatorResult.dp,
      dp:simulatorResult.differentialPressure ?? simulatorResult.dp,
      dpUnit:simulatorResult.dpUnit||simulatorResult.differentialPressureUnit||activeRoom?.dpUnit||"Pa"
    };

    const visualState=getRoomVisualState(simulatedRoomForUi);

    if(visualState==="deviation"){
      return{
        label:"Deviation",
        className:"border-red-200 bg-red-50 text-red-700"
      };
    }

    if(visualState==="near_limit"){
      return{
        label:"Near Limit",
        className:"border-amber-200 bg-amber-50 text-amber-700"
      };
    }

    return{
      label:"Normal",
      className:"border-emerald-200 bg-emerald-50 text-emerald-700"
    };
  },[simulatorResult,activeRoom,getRoomVisualState]);

  const topBarMetrics=useMemo(()=>{
    const monitoredRoomsList=rooms.filter((room)=>room.monitoringEnabled!==false);

    const visualBuckets=monitoredRoomsList.reduce((acc,room)=>{
      const visualState=getRoomVisualState(room);

      if(visualState==="deviation"){
        acc.deviationRooms+=1;
      }else if(visualState==="near_limit"){
        acc.nearLimitRooms+=1;
      }else{
        acc.normalRooms+=1;
      }

      return acc;
    },{
      normalRooms:0,
      nearLimitRooms:0,
      deviationRooms:0
    });

    return{
      totalRooms:statistics?.totalRooms ?? rooms.length,
      monitoredRooms:statistics?.monitoredRooms ?? monitoredRoomsList.length,
      pausedRooms:statistics?.pausedRooms ?? rooms.filter((room)=>room.monitoringEnabled===false).length,
      normalRooms:visualBuckets.normalRooms,
      warningRooms:visualBuckets.nearLimitRooms,
      alertRooms:visualBuckets.deviationRooms,
      averageTemperature:statistics?.averageTemperature ?? "—",
      averageHumidity:statistics?.averageHumidity ?? "—",
      averageDifferentialPressure:statistics?.averageDifferentialPressure ?? "—",
      activeSensors:statistics?.activeSensors ?? monitoredRoomsList.length,
      maintenanceCount:statistics?.maintenanceCount ?? 0
    };
  },[statistics,rooms,getRoomVisualState]);

  const dataSourceLabel=useMemo(()=>{
    if(!globalMonitoringEnabled) return "Monitoring Stopped";
    return isConnected ? "Live Gateway" : "Gateway Unavailable";
  },[globalMonitoringEnabled,isConnected]);

  const selectedRoomMonitored=useMemo(()=>{
    if(!selectedRoomId) return false;
    return globalMonitoringEnabled&&effectiveMonitoredRoomIds.includes(selectedRoomId);
  },[selectedRoomId,globalMonitoringEnabled,effectiveMonitoredRoomIds]);

  const sceneRooms=useMemo(()=>rooms,[rooms]);

  const sceneProps=useMemo(()=>{
    return{
      rooms:sceneRooms,
      selectedRoomId,
      onSelectRoom:handleSelectRoom,
      globalMonitoringEnabled
    };
  },[sceneRooms,selectedRoomId,handleSelectRoom,globalMonitoringEnabled]);

  const roomPanelProps=useMemo(()=>{
    return{
      room:activeRoomDisplay,
      lastUpdated,
      viewportType,
      equipment:panelEquipment,
      events:panelEvents,
      onAction:handleRoomAction,
      forcedTab:forcedRoomPanelTab,
      simulatorResult
    };
  },[
    activeRoomDisplay,
    lastUpdated,
    viewportType,
    panelEquipment,
    panelEvents,
    handleRoomAction,
    forcedRoomPanelTab,
    simulatorResult
  ]);

  return(
    <div className="min-h-screen bg-slate-100">
      <div className="space-y-4 p-3 sm:p-4 xl:p-6">
        <FactoryTopBar
          activeRoom={activeRoomDisplay}
          activeAlerts={activeAlerts}
          lastUpdated={lastUpdated}
          viewportType={viewportType}
          sceneExpanded={sceneExpanded}
          onToggleSceneExpanded={handleToggleSceneExpanded}
          layoutLabel={layoutLabel}
          metrics={topBarMetrics}
          onQuickAction={handleQuickAction}
        />

        {(error||(!isConnected&&globalMonitoringEnabled))&&(
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {error||"Telemetry connection is unstable."}
          </div>
        )}

        {eventActionError&&(
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {eventActionError}
          </div>
        )}

        {eventActionInfo&&(
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {eventActionInfo}
          </div>
        )}

        {eventActionBusy&&(
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            Processing room event action...
          </div>
        )}

        {simulatorResult&&simulatorVisualMeta&&(
          <div className={`rounded-2xl border px-4 py-3 text-sm ${simulatorVisualMeta.className}`}>
            Simulator Result • Room: {activeRoom?.roomId||activeRoom?.id||"—"} • Temp: {formatNumber(simulatorResult.temperature,1)} °C • Humidity: {formatNumber(simulatorResult.humidity,1)} % • DP: {formatNumber(simulatorResult.differentialPressure ?? simulatorResult.dp,2)} {simulatorResult.dpUnit||simulatorResult.differentialPressureUnit||activeRoomDisplay?.dpUnit||"Pa"} • State: {simulatorVisualMeta.label}
          </div>
        )}

        {!globalMonitoringEnabled&&(
          <div className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700">
            Monitoring is stopped for all rooms. Start monitoring to resume live updates.
          </div>
        )}

        {activeRoomDisplay&&(
          <div className={`rounded-2xl border px-4 py-3 ${activeRoomVisualMeta.cardClass}`}>
            <div className="flex flex-wrap items-center gap-3">
              <span className={`h-2.5 w-2.5 rounded-full ${activeRoomVisualMeta.dotClass}`}/>
              <span className="text-sm font-semibold">
                {activeRoomDisplay.roomId||activeRoomDisplay.id||"Selected Room"} • {activeRoomVisualMeta.label}
              </span>
              <span className="rounded-full border border-current/20 bg-white/60 px-2 py-1 text-[10px] font-bold tracking-wide">
                {activeRoomVisualMeta.shortLabel}
              </span>
            </div>

            <div className="mt-1 text-xs opacity-90">
              {activeRoomVisualMeta.hint}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={!globalMonitoringEnabled}
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              globalMonitoringEnabled
                ?"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                :"border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
            }`}
          >
            Refresh Telemetry
          </button>

          <button
            type="button"
            onClick={resetTelemetry}
            disabled={!globalMonitoringEnabled}
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              globalMonitoringEnabled
                ?"border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                :"border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
            }`}
          >
            Reset Telemetry
          </button>

          <div className="rounded-lg bg-slate-200/60 px-3 py-2 text-xs font-medium text-slate-600">
            Data Source: {dataSourceLabel}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={handleStartAllMonitoring}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Start All Monitoring
            </button>

            <button
              type="button"
              onClick={handleStopAllMonitoring}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Stop All Monitoring
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={handleStartSelectedRoomMonitoring}
              disabled={!selectedRoomId}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                selectedRoomId
                  ?"text-slate-700 hover:bg-slate-100"
                  :"text-slate-400 cursor-not-allowed"
              }`}
            >
              Start Selected Room
            </button>

            <button
              type="button"
              onClick={handleStopSelectedRoomMonitoring}
              disabled={!selectedRoomId}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                selectedRoomId
                  ?"text-slate-700 hover:bg-slate-100"
                  :"text-slate-400 cursor-not-allowed"
              }`}
            >
              Stop Selected Room
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600">
            Global: {globalMonitoringEnabled?"On":"Off"} | Selected Room: {selectedRoomMonitored?"Monitored":"Paused"}
          </div>
        </div>

        <div className="space-y-4">
          <div className={`grid items-start gap-4 ${
            sceneExpanded
              ?"grid-cols-1"
              :"grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px]"
          }`}>
            <div className="min-w-0 space-y-4">
              <FactoryScene {...sceneProps}/>

              <ActiveAlertsPanel
                rooms={rooms}
                activeAlerts={activeAlerts}
                selectedRoomId={selectedRoomId}
                onSelectRoom={handleSelectRoom}
                lastUpdated={lastUpdated}
              />

              <EnvironmentSimulatorPanel
                room={simulatorRoom}
                onRunSimulation={handleRunEnvironmentSimulation}
                busy={simulatorBusy}
              />
            </div>

            {!sceneExpanded&&(
              <RoomPanel {...roomPanelProps}/>
            )}
          </div>

          {sceneExpanded&&(
            <RoomPanel
              {...roomPanelProps}
              expanded
            />
          )}
        </div>

        {investigationModalOpen&&investigationEvent&&(
          <div className="fixed inset-0 z-[120] overflow-y-auto bg-slate-900/60 p-3 sm:p-4">
            <div className="flex min-h-full items-start justify-center py-4 sm:py-8">
              <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-4rem)]">
                <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Investigate Environmental Event</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {investigationEvent.roomId||"—"} / {investigationEvent.sensorId||"—"} / {investigationEvent.eventType||"—"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={resetInvestigationWorkflow}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <div className="space-y-4">
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Current Deviation No</div>
                        <div className="mt-1 text-sm font-medium text-slate-800">{investigationEvent.deviationNo||"Will be auto-generated"}</div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Current Investigation Ref</div>
                        <div className="mt-1 text-sm font-medium text-slate-800">{investigationEvent.investigationRef||"Will be auto-generated"}</div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Current CAPA Ref</div>
                        <div className="mt-1 text-sm font-medium text-slate-800">{investigationEvent.capaRef||"Will be auto-generated"}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-sky-900">AI Draft Assistant</div>
                        <div className="mt-1 text-xs text-sky-700">
                          Generate GMP-style draft text for opening comment, containment action, and impact assessment. Review before submitting.
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {aiDraftMeta&&(
                          <div className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs text-sky-700">
                            Draft ready • {aiDraftMeta.provider} • {aiDraftMeta.model}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleGenerateInvestigationAiDraft}
                          disabled={aiDraftBusy}
                          className={`rounded-lg px-4 py-2 text-sm font-medium ${
                            aiDraftBusy
                              ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                              :"bg-sky-700 text-white hover:bg-sky-800"
                          }`}
                        >
                          {aiDraftBusy ? "Generating AI Draft..." : "AI Prefill"}
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <label className="space-y-1 md:col-span-2">
                        <span className="text-xs font-medium text-slate-600">Opening Comment</span>
                        <textarea
                          value={investigationForm.comment}
                          onChange={(e)=>handleInvestigationFieldChange("comment",e.target.value)}
                          placeholder="Describe why the investigation is being opened."
                          rows={3}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-slate-600">Assigned Department</span>
                        <input
                          type="text"
                          value={investigationForm.assignedDepartment}
                          onChange={(e)=>handleInvestigationFieldChange("assignedDepartment",e.target.value)}
                          placeholder="QA / Engineering / Production"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-slate-600">Target Closure Date</span>
                        <input
                          type="date"
                          value={investigationForm.targetClosureDate}
                          onChange={(e)=>handleInvestigationFieldChange("targetClosureDate",e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-slate-600">Assigned To Employee ID</span>
                        <input
                          type="text"
                          value={investigationForm.assignedToEmployeeId}
                          onChange={(e)=>handleInvestigationFieldChange("assignedToEmployeeId",e.target.value)}
                          placeholder="EMP-QA-001"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-slate-600">Assigned To Name</span>
                        <input
                          type="text"
                          value={investigationForm.assignedToName}
                          onChange={(e)=>handleInvestigationFieldChange("assignedToName",e.target.value)}
                          placeholder="QA Reviewer Name"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>

                      <label className="space-y-1 md:col-span-2">
                        <span className="text-xs font-medium text-slate-600">Initial Containment Action</span>
                        <textarea
                          value={investigationForm.initialContainmentAction}
                          onChange={(e)=>handleInvestigationFieldChange("initialContainmentAction",e.target.value)}
                          placeholder="Door closure checked, AHU reviewed, room entry restricted, supervisor informed..."
                          rows={4}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>

                      <label className="space-y-1 md:col-span-2">
                        <span className="text-xs font-medium text-slate-600">Initial Impact Assessment</span>
                        <textarea
                          value={investigationForm.impactAssessment}
                          onChange={(e)=>handleInvestigationFieldChange("impactAssessment",e.target.value)}
                          placeholder="Assess potential impact on room status, material, batch, and operations."
                          rows={5}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">
                  <button
                    type="button"
                    onClick={resetInvestigationWorkflow}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleSubmitInvestigate}
                    disabled={eventActionBusy}
                    className={`rounded-lg px-4 py-2 text-sm font-medium ${
                      eventActionBusy
                        ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                        :"bg-red-700 text-white hover:bg-red-800"
                    }`}
                  >
                    {eventActionBusy ? "Submitting..." : "Submit Investigation"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <VoiceGuidanceBanner
          guidance={guidanceBannerVisible?activeGuidance:null}
          guidanceLog={activeGuidanceLog}
          room={guidanceRoomDisplay}
          playedAt={guidancePlayedAt}
          busy={guidanceBusy}
          onReplay={()=>triggerRoomVoiceGuidance(guidanceRoomDisplay,activeGuidanceLog?.event_uid||null)}
          onOpen={()=>{
            setGuidanceDrawerOpen(true);
          }}
          onAcknowledge={async()=>{
            await loadCurrentActor();
            setGuidanceAckModalOpen(true);
          }}
          onClose={()=>{
            clearGuidanceUi(true);
          }}
        />

        <VoiceGuidanceDrawer
          open={guidanceDrawerOpen}
          guidance={activeGuidance}
          guidanceLog={activeGuidanceLog}
          room={guidanceRoomDisplay}
          playedAt={guidancePlayedAt}
          busy={guidanceBusy}
          onReplay={()=>triggerRoomVoiceGuidance(guidanceRoomDisplay,activeGuidanceLog?.event_uid||null)}
          onAcknowledge={async()=>{
            await loadCurrentActor();
            setGuidanceAckModalOpen(true);
          }}
          onClose={()=>{
            setGuidanceDrawerOpen(false);
          }}
        />

        <VoiceGuidanceAcknowledgeModal
          open={guidanceAckModalOpen}
          guidance={activeGuidance}
          guidanceLog={activeGuidanceLog}
          room={guidanceRoomDisplay}
          actor={currentActor}
          busy={guidanceAckBusy}
          onClose={()=>setGuidanceAckModalOpen(false)}
          onConfirm={handleAcknowledgeGuidance}
        />
      </div>
    </div>
  );
}