import {useEffect,useMemo,useState,useCallback,useRef} from "react";
import {fetchEnvironmentEvents,fetchEnvironmentLatestStatus} from "../services/environmentApi";
import {buildRoomStatus} from "../utils/environmentStatusUtils";

const sortEventsDesc=(items=[])=>{
  return [...items].sort((a,b)=>{
    const aTime=new Date(a?.eventStartedAt||a?.createdAt||0).getTime();
    const bTime=new Date(b?.eventStartedAt||b?.createdAt||0).getTime();
    return bTime-aTime;
  });
};

const isValidVector3=(value)=>{
  return Array.isArray(value)&&value.length===3&&value.every((item)=>Number.isFinite(Number(item)));
};

const getSceneDefaultsByCategory=(category)=>{
  switch(category){
    case "Production":
      return {size:[8,3,4]};
    case "Packaging":
      return {size:[6,3,4]};
    case "Warehouse":
      return {size:[7,3,4]};
    case "Dispatch":
      return {size:[8,3,4]};
    case "Access Area":
    case "Change Area":
      return {size:[6,3,4]};
    default:
      return {size:[6,3,4]};
  }
};

const getFallbackPositionByIndex=(index=0)=>{
  const positions=[
    [-14,1.5,-9],
    [-6,1.5,-9],
    [1,1.5,-9],
    [10,1.5,-9],
    [-14,1.5,-2.5],
    [-6,1.5,-2.5],
    [1,1.5,-2.5],
    [10,1.5,-2.5],
    [-14,1.5,4],
    [-6,1.5,4],
    [1,1.5,4],
    [10,1.5,4]
  ];

  return positions[index]||[0,1.5,0];
};

const getSyntheticCategory=(item={})=>{
  const roomId=String(item?.roomId||"").toUpperCase();
  const roomName=String(item?.roomName||"").toUpperCase();

  if(roomId.includes("COAT")||roomId.includes("COMP")||roomId.includes("GRAN")) return "Production";
  if(roomId.includes("DISP")) return "Warehouse";
  if(roomId.includes("PACK")) return "Packaging";
  if(roomName.includes("DISPATCH")) return "Dispatch";
  if(roomName.includes("CHANGE")) return "Change Area";
  if(roomName.includes("ACCESS")) return "Access Area";

  return "Warehouse";
};

const buildSyntheticBaseRooms=(statusItems=[],monitoredRoomIds=[])=>{
  return statusItems.map((item,index)=>{
    const category=getSyntheticCategory(item);
    const defaults=getSceneDefaultsByCategory(category);
    const roomId=item?.roomId||item?.roomUid||`ROOM-${index+1}`;
    const monitored=monitoredRoomIds.length===0||monitoredRoomIds.includes(roomId);

    return{
      id:roomId,
      roomId,
      roomUid:item?.roomUid||null,
      roomName:item?.roomName||roomId,
      name:item?.roomName||roomId,
      category,
      position:getFallbackPositionByIndex(index),
      size:defaults.size,
      monitoringEnabled:monitored,
      sensorUid:item?.sensorUid||null,
      sensorId:item?.sensorId||null,
      sensorName:item?.sensorName||null,
      source:item?.source||"gateway"
    };
  });
};

export default function useFactoryTelemetry(baseRooms,options={}){
  const{
    intervalMs=10000,
    enabled=true,
    monitoredRoomIds=[],
    logLevel="error"
  }=options;

  const[rooms,setRooms]=useState([]);
  const[lastUpdated,setLastUpdated]=useState(null);
  const[isConnected,setIsConnected]=useState(false);
  const[error,setError]=useState(null);
  const[activeEvents,setActiveEvents]=useState([]);
  const[recentEvents,setRecentEvents]=useState([]);

  const previousRoomsRef=useRef({});

  const safeBaseRooms=useMemo(()=>{
    return Array.isArray(baseRooms)?baseRooms:[];
  },[baseRooms]);

  const baseRoomUids=useMemo(()=>{
    return safeBaseRooms
      .map((room)=>room?.roomUid||room?.room_uid||null)
      .filter(Boolean);
  },[safeBaseRooms]);

  const mergeGatewayDataIntoRooms=useCallback((inputRooms=[],statusItems=[],eventItems=[])=>{
    const statusByRoomId=new Map();
    const statusByRoomUid=new Map();

    statusItems.forEach((item)=>{
      if(item?.roomId) statusByRoomId.set(item.roomId,item);
      if(item?.roomUid) statusByRoomUid.set(item.roomUid,item);
    });

    const activeEventsByRoomId=new Map();
    const recentEventsByRoomId=new Map();

    const sortedEvents=sortEventsDesc(eventItems);

    sortedEvents.forEach((event)=>{
      const roomId=event?.roomId;
      if(!roomId) return;

      if(!recentEventsByRoomId.has(roomId)){
        recentEventsByRoomId.set(roomId,[]);
      }

      recentEventsByRoomId.get(roomId).push(event);

      if(event?.isActive&&!activeEventsByRoomId.has(roomId)){
        activeEventsByRoomId.set(roomId,event);
      }
    });

    return inputRooms.map((room,index)=>{
      const roomId=room?.roomId||room?.id||null;
      const roomUid=room?.roomUid||room?.room_uid||null;
      const monitored=monitoredRoomIds.length===0||monitoredRoomIds.includes(roomId);

      const latestStatus=
        statusByRoomUid.get(roomUid)||
        statusByRoomId.get(roomId)||
        null;

      const activeEvent=roomId ? activeEventsByRoomId.get(roomId)||null : null;
      const roomEvents=roomId ? recentEventsByRoomId.get(roomId)||[] : [];

      const defaults=getSceneDefaultsByCategory(
        room?.category||
        latestStatus?.category||
        getSyntheticCategory(latestStatus||room)||
        "Warehouse"
      );

      const position=isValidVector3(room?.position)
        ? room.position.map((item)=>Number(item))
        : getFallbackPositionByIndex(index);

      const size=isValidVector3(room?.size)
        ? room.size.map((item)=>Math.max(1,Number(item)))
        : defaults.size;

      const mergedRoom=buildRoomStatus(
        {
          ...room,
          position,
          size,
          id:room?.id||roomId||roomUid||`ROOM-${index+1}`,
          roomId:roomId||room?.id||roomUid||`ROOM-${index+1}`,
          roomUid,
          roomName:latestStatus?.roomName||room?.roomName||room?.name||roomId||roomUid,
          name:latestStatus?.roomName||room?.name||room?.roomName||roomId||roomUid,
          category:latestStatus?.category||room?.category||getSyntheticCategory(latestStatus||room)||"Warehouse",
          sensorUid:latestStatus?.sensorUid||room?.sensorUid||null,
          sensorId:latestStatus?.sensorId||room?.sensorId||null,
          sensorName:latestStatus?.sensorName||room?.sensorName||null,
          temperature:latestStatus?.temperature ?? room?.temperature ?? null,
          humidity:latestStatus?.humidity ?? room?.humidity ?? null,
          differentialPressure:latestStatus?.differentialPressure ?? room?.differentialPressure ?? room?.dp ?? null,
          dp:latestStatus?.differentialPressure ?? room?.differentialPressure ?? room?.dp ?? null,
          dpUnit:latestStatus?.dpUnit||room?.dpUnit||"Pa",
          source:latestStatus?.source||room?.source||"gateway",
          lastReadingTime:latestStatus?.readingTime||latestStatus?.lastReadingTime||room?.lastReadingTime||null,
          updatedAt:latestStatus?.updatedAt||latestStatus?.readingTime||latestStatus?.createdAt||room?.updatedAt||new Date().toISOString(),
          evaluatedStatus:latestStatus?.evaluatedStatus||room?.evaluatedStatus||"Normal",
          deviationFlag:Boolean(
            activeEvent?.deviationFlag ??
            latestStatus?.deviationFlag ??
            room?.deviationFlag ??
            false
          ),
          warningFlag:Boolean(
            activeEvent?.warningFlag ??
            latestStatus?.warningFlag ??
            room?.warningFlag ??
            false
          ),
          alertFlag:Boolean(
            activeEvent?.alertFlag ??
            latestStatus?.alertFlag ??
            room?.alertFlag ??
            false
          ),
          alertType:
            activeEvent?.alertType||
            latestStatus?.alertType||
            room?.alertType||
            null,
          alertSeverity:
            activeEvent?.alertSeverity||
            latestStatus?.alertSeverity||
            room?.alertSeverity||
            "normal",
          alertMessage:
            activeEvent?.message||
            latestStatus?.alertMessage||
            room?.alertMessage||
            "",
          activeEvent,
          recentEvents:roomEvents.slice(0,10),
          eventUid:activeEvent?.eventUid||latestStatus?.eventUid||null,
          eventAcknowledged:Boolean(activeEvent?.acknowledged ?? latestStatus?.acknowledged ?? false),
          requiresAcknowledgement:Boolean(activeEvent?.requiresAcknowledgement ?? latestStatus?.requiresAcknowledgement ?? false),
          deviationNo:activeEvent?.deviationNo||latestStatus?.deviationNo||null,
          investigationRef:activeEvent?.investigationRef||latestStatus?.investigationRef||null,
          capaRef:activeEvent?.capaRef||latestStatus?.capaRef||null,
          workflowStatus:activeEvent?.workflowStatus||latestStatus?.workflowStatus||null,
          monitoringEnabled:room?.monitoringEnabled!==false&&monitored
        },
        previousRoomsRef.current[roomId||roomUid],
        monitored
      );

      if(roomId||roomUid){
        previousRoomsRef.current[roomId||roomUid]=mergedRoom;
      }

      return mergedRoom;
    });
  },[monitoredRoomIds]);

  const loadTelemetry=useCallback(async()=>{
    if(!enabled){
      setRooms([]);
      setActiveEvents([]);
      setRecentEvents([]);
      setLastUpdated(null);
      setError(null);
      setIsConnected(false);
      previousRoomsRef.current={};
      return;
    }

    try{
      const [statusResult,eventResult]=await Promise.all([
        fetchEnvironmentLatestStatus({
          roomUids:baseRoomUids
        }),
        fetchEnvironmentEvents({
          isActive:null
        })
      ]);

      const liveStatusItems=statusResult?.items||[];

      const effectiveBaseRooms=safeBaseRooms.length>0
        ? safeBaseRooms
        : buildSyntheticBaseRooms(liveStatusItems,monitoredRoomIds);

      const effectiveRoomIdSet=new Set(
        effectiveBaseRooms
          .map((room)=>room?.roomId||room?.id||null)
          .filter(Boolean)
      );

      const relevantEvents=(eventResult?.items||[]).filter((event)=>{
        return Boolean(event?.roomId&&effectiveRoomIdSet.has(event.roomId));
      });

      const nextRooms=mergeGatewayDataIntoRooms(
        effectiveBaseRooms,
        liveStatusItems,
        relevantEvents
      );

      setRooms(nextRooms);
      setActiveEvents(relevantEvents.filter((item)=>item?.isActive));
      setRecentEvents(relevantEvents);
      setLastUpdated(new Date().toISOString());
      setError(null);
      setIsConnected(true);

      if(logLevel==="debug"){
        console.log("[useFactoryTelemetry] baseRooms",safeBaseRooms);
        console.log("[useFactoryTelemetry] effectiveBaseRooms",effectiveBaseRooms);
        console.log("[useFactoryTelemetry] liveStatusItems",liveStatusItems);
        console.log("[useFactoryTelemetry] merged room count",nextRooms.length);
      }
    }catch(err){
      setError(err?.message||"Failed to load environment telemetry.");
      setIsConnected(false);

      if(logLevel==="debug"){
        console.error("[useFactoryTelemetry] load failed:",err);
      }
    }
  },[enabled,baseRoomUids,safeBaseRooms,monitoredRoomIds,mergeGatewayDataIntoRooms,logLevel]);

  useEffect(()=>{
    loadTelemetry();
  },[loadTelemetry]);

  useEffect(()=>{
    if(!enabled) return;

    const timer=setInterval(()=>{
      loadTelemetry();
    },intervalMs);

    return()=>{
      clearInterval(timer);
    };
  },[enabled,intervalMs,loadTelemetry]);

  const activeAlerts=useMemo(()=>{
    return rooms.filter((room)=>room.monitoringEnabled!==false&&(room.status==="Alert"||room.status==="Warning"));
  },[rooms]);

  const alertsByType=useMemo(()=>{
    return activeAlerts.reduce((acc,room)=>{
      const key=room?.alertType||"environment_alert";
      if(!acc[key]) acc[key]=[];
      acc[key].push(room);
      return acc;
    },{});
  },[activeAlerts]);

  const roomsByCategory=useMemo(()=>{
    return rooms.reduce((acc,room)=>{
      const category=room.category||"Other";
      if(!acc[category]) acc[category]=[];
      acc[category].push(room);
      return acc;
    },{});
  },[rooms]);

  const statistics=useMemo(()=>{
    if(!rooms.length){
      return{
        totalRooms:0,
        monitoredRooms:0,
        pausedRooms:0,
        alertRooms:0,
        warningRooms:0,
        normalRooms:0,
        averageTemperature:"—",
        averageHumidity:"—",
        averageDifferentialPressure:"—",
        activeSensors:0,
        maintenanceCount:0
      };
    }

    const activeRooms=rooms.filter((room)=>room.monitoringEnabled);
    const totalRooms=rooms.length;
    const monitoredRooms=activeRooms.length;
    const pausedRooms=totalRooms-monitoredRooms;
    const alertRooms=activeRooms.filter((room)=>room.status==="Alert").length;
    const warningRooms=activeRooms.filter((room)=>room.status==="Warning").length;
    const normalRooms=activeRooms.filter((room)=>room.status==="Normal").length;

    const validTemperatures=activeRooms
      .map((room)=>room.temperature)
      .filter((value)=>value!=null&&!Number.isNaN(Number(value)))
      .map((value)=>Number(value));

    const validHumidities=activeRooms
      .map((room)=>room.humidity)
      .filter((value)=>value!=null&&!Number.isNaN(Number(value)))
      .map((value)=>Number(value));

    const validDifferentialPressures=activeRooms
      .map((room)=>room.differentialPressure ?? room.dp)
      .filter((value)=>value!=null&&!Number.isNaN(Number(value)))
      .map((value)=>Number(value));

    const averageTemperature=validTemperatures.length
      ? (validTemperatures.reduce((sum,value)=>sum+value,0)/validTemperatures.length).toFixed(1)
      : "—";

    const averageHumidity=validHumidities.length
      ? (validHumidities.reduce((sum,value)=>sum+value,0)/validHumidities.length).toFixed(1)
      : "—";

    const averageDifferentialPressure=validDifferentialPressures.length
      ? (validDifferentialPressures.reduce((sum,value)=>sum+value,0)/validDifferentialPressures.length).toFixed(2)
      : "—";

    return{
      totalRooms,
      monitoredRooms,
      pausedRooms,
      alertRooms,
      warningRooms,
      normalRooms,
      averageTemperature,
      averageHumidity,
      averageDifferentialPressure,
      activeSensors:activeRooms.filter((room)=>room.sensorId).length,
      maintenanceCount:0
    };
  },[rooms]);

  const refreshTelemetry=useCallback(()=>{
    loadTelemetry();
  },[loadTelemetry]);

  return{
    rooms,
    lastUpdated,
    isConnected,
    error,
    activeEvents,
    recentEvents,
    activeAlerts,
    alertsByType,
    roomsByCategory,
    statistics,
    refreshTelemetry
  };
}