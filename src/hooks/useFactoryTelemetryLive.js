import {useCallback,useEffect,useMemo,useState} from "react";
import {supabase} from "../utils/supabaseClient";
import {
  round1,
  round2,
  normalizeLimits,
  buildRoomStatus
} from "../utils/environmentStatusUtils";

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

const mapRowToSceneRoom=(row,index)=>{
  const limits=normalizeLimits(row);
  const defaults=getSceneDefaultsByCategory(row.room_type||row.category||"Warehouse");

  const temperature=round1(row.temperature);
  const humidity=round1(row.humidity);
  const differentialPressure=round2(
    row.differential_pressure ??
    row.differentialPressure ??
    row.dp
  );

  return buildRoomStatus(
    {
      id:row.room_id,
      roomId:row.room_id,
      roomUid:row.room_uid,
      roomName:row.room_name,
      name:row.room_name,
      category:row.room_type||"Warehouse",
      sensorId:row.sensor_id||null,
      sensorUid:row.sensor_uid||null,
      sensorName:row.sensor_name||null,
      temperature,
      humidity,
      differentialPressure,
      dp:differentialPressure,
      dpUnit:limits.dpUnit||"Pa",
      deviationFlag:Boolean(row.deviation_flag),
      alertSeverity:row.alert_severity||"normal",
      alertType:row.alert_type||null,
      alertMessage:row.message||"",
      message:row.message||"",
      evaluatedStatus:row.evaluated_status||"Normal",
      cleanliness:row.cleanroom_class||"ISO 8",
      limits,
      source:row.source||"supabase",
      readingUid:row.reading_uid||null,
      updatedAt:row.reading_time||row.updated_at||row.created_at||null,
      lastReadingTime:row.reading_time||row.updated_at||row.created_at||null,
      position:getFallbackPositionByIndex(index),
      size:defaults.size
    },
    null,
    true
  );
};

const getLatestReadingTime=(items=[])=>{
  return items.reduce((latest,row)=>{
    const current=row?.reading_time||row?.updated_at||row?.created_at||null;
    if(!current) return latest;
    if(!latest) return current;
    return current>latest ? current : latest;
  },null);
};

export default function useFactoryTelemetryLive(options={}){
  const{
    pollIntervalMs=5000,
    enabled=true,
    monitoredRoomIds=[]
  }=options;

  const[rows,setRows]=useState([]);
  const[rooms,setRooms]=useState([]);
  const[lastUpdated,setLastUpdated]=useState(null);
  const[isConnected,setIsConnected]=useState(true);
  const[error,setError]=useState(null);
  const[loading,setLoading]=useState(true);

  const loadRooms=useCallback(async()=>{
    if(!enabled){
      setRows([]);
      setRooms([]);
      setLastUpdated(null);
      setIsConnected(false);
      setError(null);
      setLoading(false);
      return;
    }

    try{
      setLoading(true);

      const {data,error:queryError}=await supabase
        .from("vw_room_environment_status")
        .select("*")
        .order("room_name",{ascending:true});

      if(queryError) throw new Error(queryError.message);

      const safeRows=(data||[]).filter((row)=>{
        if(!Array.isArray(monitoredRoomIds)||monitoredRoomIds.length===0) return true;
        return monitoredRoomIds.includes(row.room_id);
      });

      const mappedRooms=safeRows.map((row,index)=>mapRowToSceneRoom(row,index));
      const latestReadingTime=getLatestReadingTime(safeRows);

      setRows(safeRows);
      setRooms(mappedRooms);
      setLastUpdated(latestReadingTime||new Date().toISOString());
      setIsConnected(true);
      setError(null);
    }catch(err){
      setError(err?.message||"Failed to load live telemetry");
      setIsConnected(false);
      setRows([]);
      setRooms([]);
    }finally{
      setLoading(false);
    }
  },[enabled,monitoredRoomIds]);

  useEffect(()=>{
    loadRooms();
  },[loadRooms]);

  useEffect(()=>{
    if(!enabled) return;

    const timer=setInterval(()=>{
      loadRooms();
    },pollIntervalMs);

    return()=>clearInterval(timer);
  },[enabled,pollIntervalMs,loadRooms]);

  const activeAlerts=useMemo(()=>{
    return rooms.filter((room)=>room.status==="Alert"||room.status==="Warning");
  },[rooms]);

  const statistics=useMemo(()=>{
    const totalRooms=rooms.length;
    const monitoredRooms=rooms.filter((room)=>room.monitoringEnabled!==false).length;
    const pausedRooms=rooms.filter((room)=>room.monitoringEnabled===false||room.monitoringPaused===true).length;
    const alertRooms=rooms.filter((room)=>room.status==="Alert").length;
    const warningRooms=rooms.filter((room)=>room.status==="Warning").length;
    const normalRooms=rooms.filter((room)=>room.status==="Normal").length;

    const validTemps=rooms
      .filter((room)=>Number.isFinite(Number(room.temperature)))
      .map((room)=>Number(room.temperature));

    const validHumidity=rooms
      .filter((room)=>Number.isFinite(Number(room.humidity)))
      .map((room)=>Number(room.humidity));

    const validDP=rooms
      .filter((room)=>Number.isFinite(Number(room.differentialPressure ?? room.dp)))
      .map((room)=>Number(room.differentialPressure ?? room.dp));

    const averageTemperature=validTemps.length
      ? round1(validTemps.reduce((sum,value)=>sum+value,0)/validTemps.length)
      : "—";

    const averageHumidity=validHumidity.length
      ? round1(validHumidity.reduce((sum,value)=>sum+value,0)/validHumidity.length)
      : "—";

    const averageDifferentialPressure=validDP.length
      ? round2(validDP.reduce((sum,value)=>sum+value,0)/validDP.length)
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
      activeSensors:rooms.filter((room)=>room.sensorId).length,
      maintenanceCount:0
    };
  },[rooms]);

  const refreshTelemetry=useCallback(()=>{
    loadRooms();
  },[loadRooms]);

  const resetTelemetry=useCallback(()=>{
    loadRooms();
  },[loadRooms]);

  return{
    rows,
    rooms,
    activeAlerts,
    lastUpdated,
    statistics,
    isConnected,
    error,
    loading,
    refreshTelemetry,
    resetTelemetry
  };
}