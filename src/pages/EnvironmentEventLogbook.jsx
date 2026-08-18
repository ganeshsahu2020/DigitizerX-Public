import React,{useCallback,useEffect,useMemo,useState}from"react";
import {useLocation,useNavigate}from"react-router-dom";
import {supabase}from"../utils/supabaseClient";

const GATEWAY_BASE=(import.meta.env.VITE_GATEWAY_BASE_URL||"http://localhost:5132").replace(/\/$/,"");

const DEFAULT_FILTERS={
  fromDate:"",
  toDate:"",
  roomId:"",
  sensorId:"",
  eventType:"",
  eventStatus:"",
  source:"",
  acknowledged:"",
  isActive:"",
  deviationFlag:"",
  searchText:""
};

const DEFAULT_INVESTIGATION_FORM={
  deviationNo:"",
  investigationRef:"",
  capaRef:"",
  comment:""
};

const formatDateTime=(value)=>{
  if(!value) return "—";
  const date=new Date(value);
  if(Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
};

const formatNumber=(value,digits=2)=>{
  if(value==null||value==="") return "—";
  const num=Number(value);
  if(Number.isNaN(num)) return "—";
  return num.toFixed(digits);
};

const formatText=(value)=>{
  if(value==null||value==="") return "—";
  return String(value);
};

const formatBooleanText=(value,trueText="Yes",falseText="No")=>{
  if(value===true) return trueText;
  if(value===false) return falseText;
  return "—";
};

const formatValueWithUnit=(value,unit,digits=2)=>{
  const formatted=formatNumber(value,digits);
  if(formatted==="—") return "—";
  return `${formatted}${unit?` ${unit}`:""}`;
};

const getStatusBadgeClass=(status)=>{
  const normalized=String(status||"").toLowerCase();

  if(
    normalized==="alert"||
    normalized==="critical"
  ){
    return "bg-red-100 text-red-700 border-red-200";
  }

  if(
    normalized==="warning"||
    normalized==="qa review"||
    normalized==="closure pending"
  ){
    return "bg-amber-100 text-amber-700 border-amber-200";
  }

  if(
    normalized==="normal"||
    normalized==="cleared"||
    normalized==="resumed"||
    normalized==="closed"
  ){
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  }

  if(
    normalized==="under investigation"||
    normalized==="capa in progress"||
    normalized==="acknowledged"||
    normalized==="open"
  ){
    return "bg-sky-100 text-sky-700 border-sky-200";
  }

  if(normalized==="paused"){
    return "bg-slate-100 text-slate-700 border-slate-200";
  }

  return "bg-slate-100 text-slate-700 border-slate-200";
};

const getSeverityScore=(row)=>{
  const status=String(row.event_status||"").toLowerCase();
  const workflow=String(row.workflow_status||"").toLowerCase();
  const type=String(row.event_type||"").toLowerCase();

  if(workflow==="under investigation"||workflow==="capa in progress"||workflow==="closure pending") return 5;
  if(status==="critical"||type==="deviation_confirmed") return 4;
  if(status==="alert") return 3;
  if(status==="warning") return 2;
  return 1;
};

const buildCsv=(rows)=>{
  const headers=[
    "Event Started At",
    "Room ID",
    "Room Name",
    "Sensor ID",
    "Sensor Name",
    "Event Type",
    "Event Status",
    "Workflow Status",
    "Alert Type",
    "Alert Severity",
    "Differential Pressure",
    "Actual Value",
    "Actual Unit",
    "Limit Value",
    "Limit Unit",
    "Deviation Percent",
    "Source",
    "Acknowledged",
    "Acknowledged By Employee ID",
    "Acknowledged At",
    "Deviation Flag",
    "Deviation No",
    "Deviation UID",
    "Investigation Ref",
    "CAPA Ref",
    "Message"
  ];

  const escapeCsv=(value)=>{
    const safe=value==null ? "" : String(value);
    return `"${safe.replace(/"/g,'""')}"`;
  };

  const lines=[
    headers.join(","),
    ...rows.map((row)=>[
      row.event_started_at,
      row.room_id,
      row.room_name,
      row.sensor_id,
      row.sensor_name,
      row.event_type,
      row.event_status,
      row.workflow_status,
      row.alert_type,
      row.alert_severity,
      row.differential_pressure,
      row.actual_value,
      row.actual_unit,
      row.limit_value,
      row.limit_unit,
      row.deviation_percent,
      row.source,
      row.acknowledged,
      row.acknowledged_by_employee_id,
      row.acknowledged_at,
      row.deviation_flag,
      row.deviation_no,
      row.deviation_uid,
      row.investigation_ref,
      row.capa_ref,
      row.message
    ].map((item)=>escapeCsv(item)).join(","))
  ];

  return lines.join("\n");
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

const buildPrefilledFiltersFromRoomContext=(roomContext)=>{
  if(!roomContext){
    return DEFAULT_FILTERS;
  }

  return{
    ...DEFAULT_FILTERS,
    roomId:roomContext.roomId||"",
    sensorId:roomContext.sensorId||"",
    eventStatus:roomContext.eventStatus||"",
    source:roomContext.source||"",
    acknowledged:roomContext.acknowledged===true ? "true" : roomContext.acknowledged===false ? "false" : "",
    isActive:roomContext.eventUid ? "true" : "",
    searchText:
      roomContext.deviationNo||
      roomContext.investigationRef||
      roomContext.capaRef||
      ""
  };
};

const getInvestigationStatusText=(row)=>{
  const workflow=String(row?.workflow_status||"").toLowerCase();
  const eventStatus=String(row?.event_status||"").toLowerCase();

  if(workflow==="closed"||eventStatus==="closed") return "Closed";
  if(workflow==="closure pending") return "Closure Pending";
  if(workflow==="capa in progress") return "CAPA In Progress";
  if(workflow==="under investigation") return "Under Investigation";
  if(row?.deviation_uid) return "Deviation Workspace Ready";
  if(row?.deviation_no||row?.investigation_ref||row?.capa_ref) return "Linked";
  if(row?.deviation_flag||row?.investigation_required) return "Required";
  return "Not linked";
};

const getInvestigationBadgeClass=(row)=>{
  const text=getInvestigationStatusText(row).toLowerCase();

  if(text==="closed") return "bg-emerald-100 text-emerald-700 border-emerald-200";
  if(text==="closure pending") return "bg-amber-100 text-amber-700 border-amber-200";
  if(text==="capa in progress"||text==="under investigation"||text==="deviation workspace ready") return "bg-sky-100 text-sky-700 border-sky-200";
  if(text==="linked") return "bg-violet-100 text-violet-700 border-violet-200";
  if(text==="required") return "bg-red-100 text-red-700 border-red-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
};

const getWorkflowTimeline=(row={})=>{
  const hasOpened=Boolean(row?.event_started_at);
  const hasAcknowledged=Boolean(row?.acknowledged||row?.acknowledged_at);
  const hasInvestigation=Boolean(
    row?.deviation_uid||
    row?.deviation_no||
    row?.investigation_ref||
    row?.investigation_required||
    row?.deviation_flag
  );
  const hasCapa=Boolean(row?.capa_ref);
  const workflow=String(row?.workflow_status||row?.event_status||"").toLowerCase();
  const hasClosure=Boolean(
    workflow==="closure pending"||
    workflow==="closed"||
    row?.event_cleared_at||
    row?.event_ended_at
  );

  return[
    {
      key:"opened",
      label:"Event Opened",
      done:hasOpened,
      active:hasOpened&&!hasAcknowledged
    },
    {
      key:"acknowledged",
      label:"Acknowledged",
      done:hasAcknowledged,
      active:hasAcknowledged&&!hasInvestigation
    },
    {
      key:"investigation",
      label:"Investigation",
      done:hasInvestigation,
      active:hasInvestigation&&!hasCapa&&!hasClosure
    },
    {
      key:"capa",
      label:"CAPA",
      done:hasCapa,
      active:hasCapa&&!hasClosure
    },
    {
      key:"closure",
      label:"Closure",
      done:hasClosure,
      active:hasClosure
    }
  ];
};

export default function EnvironmentEventLogbook(){
  const location=useLocation();
  const navigate=useNavigate();

  const roomContext=location.state?.roomContext||null;
  const navigationSource=location.state?.source||"";

  const[filters,setFilters]=useState(()=>{
    return buildPrefilledFiltersFromRoomContext(roomContext);
  });
  const[rows,setRows]=useState([]);
  const[loading,setLoading]=useState(false);
  const[error,setError]=useState("");
  const[infoMessage,setInfoMessage]=useState("");
  const[selectedEvent,setSelectedEvent]=useState(null);
  const[roomOptions,setRoomOptions]=useState([]);
  const[sensorOptions,setSensorOptions]=useState([]);
  const[ackComment,setAckComment]=useState("");
  const[acknowledgingId,setAcknowledgingId]=useState(null);
  const[investigatingId,setInvestigatingId]=useState(null);
  const[investigationForm,setInvestigationForm]=useState(DEFAULT_INVESTIGATION_FORM);
  const[contextApplied,setContextApplied]=useState(false);

  const handleFilterChange=useCallback((key,value)=>{
    setFilters((prev)=>({
      ...prev,
      [key]:value
    }));
  },[]);

  const handleResetFilters=useCallback(()=>{
    setFilters(DEFAULT_FILTERS);
    setError("");
    setInfoMessage("");
    setSelectedEvent(null);
  },[]);

  const handleInvestigationFieldChange=useCallback((key,value)=>{
    setInvestigationForm((prev)=>({
      ...prev,
      [key]:value
    }));
  },[]);

  const resetInvestigationForm=useCallback(()=>{
    setInvestigationForm(DEFAULT_INVESTIGATION_FORM);
  },[]);

  const loadMasterOptions=useCallback(async()=>{
    const[{data:roomsData,error:roomsError},{data:sensorsData,error:sensorsError}]=await Promise.all([
      supabase
        .from("room_master")
        .select("id,room_id,room_name")
        .order("room_id",{ascending:true}),
      supabase
        .from("sensor_master")
        .select("id,sensor_id,sensor_name")
        .order("sensor_id",{ascending:true})
    ]);

    if(roomsError){
      console.error("[EnvironmentEventLogbook] room options error",roomsError);
    }else{
      setRoomOptions(roomsData||[]);
    }

    if(sensorsError){
      console.error("[EnvironmentEventLogbook] sensor options error",sensorsError);
    }else{
      setSensorOptions(sensorsData||[]);
    }
  },[]);

  const loadRows=useCallback(async()=>{
    setLoading(true);
    setError("");

    let query=supabase
      .from("environment_event_log")
      .select(`
        id,
        event_uid,
        room_uid,
        room_id,
        room_name,
        sensor_uid,
        sensor_id,
        sensor_name,
        event_type,
        event_status,
        alert_type,
        alert_severity,
        monitoring_state,
        workflow_status,
        source,
        temperature,
        humidity,
        differential_pressure,
        actual_value,
        actual_unit,
        limit_value,
        limit_unit,
        deviation_percent,
        message,
        event_started_at,
        event_ended_at,
        event_cleared_at,
        is_active,
        requires_acknowledgement,
        acknowledged,
        acknowledged_by,
        acknowledged_by_employee_id,
        acknowledged_at,
        acknowledgement_comment,
        deviation_required,
        deviation_flag,
        deviation_uid,
        deviation_no,
        investigation_required,
        investigation_ref,
        capa_ref,
        created_at,
        updated_at
      `)
      .order("event_started_at",{ascending:false})
      .limit(500);

    if(filters.fromDate){
      query=query.gte("event_started_at",`${filters.fromDate}T00:00:00`);
    }

    if(filters.toDate){
      query=query.lte("event_started_at",`${filters.toDate}T23:59:59`);
    }

    if(filters.roomId){
      query=query.eq("room_id",filters.roomId);
    }

    if(filters.sensorId){
      query=query.eq("sensor_id",filters.sensorId);
    }

    if(filters.eventType){
      query=query.eq("event_type",filters.eventType);
    }

    if(filters.eventStatus){
      query=query.eq("event_status",filters.eventStatus);
    }

    if(filters.source){
      query=query.eq("source",filters.source);
    }

    if(filters.acknowledged!==""){
      query=query.eq("acknowledged",filters.acknowledged==="true");
    }

    if(filters.isActive!==""){
      query=query.eq("is_active",filters.isActive==="true");
    }

    if(filters.deviationFlag!==""){
      query=query.eq("deviation_flag",filters.deviationFlag==="true");
    }

    if(filters.searchText.trim()){
      const search=filters.searchText.trim();
      query=query.or([
        `message.ilike.%${search}%`,
        `deviation_no.ilike.%${search}%`,
        `investigation_ref.ilike.%${search}%`,
        `capa_ref.ilike.%${search}%`,
        `room_name.ilike.%${search}%`,
        `sensor_name.ilike.%${search}%`,
        `sensor_id.ilike.%${search}%`,
        `room_id.ilike.%${search}%`
      ].join(","));
    }

    const{data,error:queryError}=await query;

    if(queryError){
      console.error("[EnvironmentEventLogbook] loadRows error",queryError);
      setError(queryError.message||"Failed to load event logbook.");
      setRows([]);
      setLoading(false);
      return;
    }

    const nextRows=data||[];
    setRows(nextRows);

    setSelectedEvent((prev)=>{
      if(!prev) return prev;
      const refreshed=nextRows.find((row)=>row.id===prev.id);
      return refreshed||null;
    });

    setLoading(false);
  },[filters]);

  useEffect(()=>{
    loadMasterOptions();
  },[loadMasterOptions]);

  useEffect(()=>{
    if(roomContext&&!contextApplied){
      setFilters(buildPrefilledFiltersFromRoomContext(roomContext));
      setContextApplied(true);

      const contextParts=[
        roomContext.roomId||roomContext.roomName||"",
        roomContext.sensorId||"",
        roomContext.eventUid ? "active event context loaded" : ""
      ].filter(Boolean);

      if(contextParts.length>0){
        setInfoMessage(`Prefiltered from Factory 3D: ${contextParts.join(" • ")}`);
      }
    }
  },[roomContext,contextApplied]);

  useEffect(()=>{
    loadRows();
  },[loadRows]);

  useEffect(()=>{
    if(selectedEvent){
      setAckComment(selectedEvent.acknowledgement_comment||"");
      setInvestigationForm({
        deviationNo:selectedEvent.deviation_no||"",
        investigationRef:selectedEvent.investigation_ref||"",
        capaRef:selectedEvent.capa_ref||"",
        comment:""
      });
    }else{
      setAckComment("");
      resetInvestigationForm();
    }
  },[selectedEvent,resetInvestigationForm]);

  useEffect(()=>{
    if(!roomContext||rows.length===0) return;

    const matchedRow=roomContext.eventUid
      ?rows.find((row)=>row.event_uid===roomContext.eventUid)
      :rows.find((row)=>{
        return(
          (roomContext.roomId&&row.room_id===roomContext.roomId)||
          (roomContext.sensorId&&row.sensor_id===roomContext.sensorId)
        );
      });

    if(matchedRow){
      setSelectedEvent((prev)=>{
        if(prev?.id===matchedRow.id) return prev;
        return matchedRow;
      });
    }
  },[roomContext,rows]);

  const analytics=useMemo(()=>{
    const total=rows.length;
    const active=rows.filter((row)=>row.is_active).length;
    const unacknowledged=rows.filter((row)=>row.requires_acknowledgement&&!row.acknowledged).length;
    const deviations=rows.filter((row)=>row.deviation_flag).length;
    const warnings=rows.filter((row)=>String(row.event_status).toLowerCase()==="warning").length;
    const alerts=rows.filter((row)=>{
      const s=String(row.event_status||"").toLowerCase();
      return s==="alert"||s==="critical";
    }).length;
    const cleared=rows.filter((row)=>{
      const s=String(row.event_status||"").toLowerCase();
      return s==="cleared"||s==="normal";
    }).length;

    const roomCountMap=rows.reduce((acc,row)=>{
      const key=row.room_id||row.room_name||"Unknown";
      acc[key]=(acc[key]||0)+1;
      return acc;
    },{});

    const mostAffectedRoom=Object.entries(roomCountMap).sort((a,b)=>b[1]-a[1])[0]?.[0]||"—";

    const typeCountMap=rows.reduce((acc,row)=>{
      const key=row.event_type||"unknown";
      acc[key]=(acc[key]||0)+1;
      return acc;
    },{});

    const topEventTypes=Object.entries(typeCountMap)
      .sort((a,b)=>b[1]-a[1])
      .slice(0,5)
      .map(([name,count])=>({name,count}));

    const roomTrend=Object.entries(roomCountMap)
      .sort((a,b)=>b[1]-a[1])
      .slice(0,5)
      .map(([name,count])=>({name,count}));

    return{
      total,
      active,
      unacknowledged,
      deviations,
      warnings,
      alerts,
      cleared,
      mostAffectedRoom,
      topEventTypes,
      roomTrend
    };
  },[rows]);

  const distinctEventTypes=useMemo(()=>{
    return Array.from(new Set(rows.map((row)=>row.event_type).filter(Boolean))).sort();
  },[rows]);

  const distinctEventStatuses=useMemo(()=>{
    return Array.from(new Set(rows.map((row)=>row.event_status).filter(Boolean))).sort();
  },[rows]);

  const distinctSources=useMemo(()=>{
    return Array.from(new Set(rows.map((row)=>row.source).filter(Boolean))).sort();
  },[rows]);

  const sortedRows=useMemo(()=>{
    return [...rows].sort((a,b)=>{
      const severityDiff=getSeverityScore(b)-getSeverityScore(a);
      if(severityDiff!==0) return severityDiff;
      return new Date(b.event_started_at).getTime()-new Date(a.event_started_at).getTime();
    });
  },[rows]);

  const handleExportCsv=useCallback(()=>{
    const csv=buildCsv(sortedRows);
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;
    link.download=`environment-event-logbook-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },[sortedRows]);

  const handleOpenDeviationWorkspace=useCallback((row)=>{
    if(!row?.deviation_uid) return;

    navigate(`/dashboard/environment-investigation/${row.deviation_uid}`,{
      state:{
        deviationUid:row.deviation_uid,
        deviationNo:row.deviation_no||null,
        investigationRef:row.investigation_ref||null,
        capaRef:row.capa_ref||null,
        eventUid:row.event_uid||null,
        roomId:row.room_id||null,
        sensorId:row.sensor_id||null,
        eventStatus:row.event_status||null,
        alertType:row.alert_type||null,
        alertSeverity:row.alert_severity||null,
        openedAt:row.event_started_at||null,
        source:"EnvironmentEventLogbook"
      }
    });
  },[navigate]);

  const handleAcknowledge=useCallback(async(row)=>{
    if(!row?.event_uid||acknowledgingId===row.id) return;

    setAcknowledgingId(row.id);
    setError("");
    setInfoMessage("");

    try{
      const{
        data:{session}
      }=await supabase.auth.getSession();

      const actor=getSessionActorSnapshot(session);

      const payload={
        acknowledgedBy:actor.userId,
        acknowledgedByEmployeeId:actor.employeeId,
        acknowledgedByName:actor.name,
        comment:ackComment.trim()||row.acknowledgement_comment||"",
        sourceModule:"EnvironmentEventLogbook",
        sourceScreen:"Environment Event Logbook",
        sourceSystem:"DigitizerX UI"
      };

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/events/${row.event_uid}/acknowledge`,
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
        throw new Error(result?.error||result?.message||"Failed to acknowledge event.");
      }

      setAckComment("");
      setInfoMessage("Event acknowledged successfully.");
      await loadRows();
    }catch(err){
      console.error("[EnvironmentEventLogbook] acknowledge error",err);
      setError(err?.message||"Failed to acknowledge event.");
    }finally{
      setAcknowledgingId(null);
    }
  },[ackComment,acknowledgingId,loadRows]);

  const handleInvestigate=useCallback(async(row)=>{
    if(!row?.event_uid||investigatingId===row.id) return;

    setInvestigatingId(row.id);
    setError("");
    setInfoMessage("");

    try{
      const{
        data:{session}
      }=await supabase.auth.getSession();

      const actor=getSessionActorSnapshot(session);

      const payload={
        deviationNo:investigationForm.deviationNo.trim()||null,
        investigationRef:investigationForm.investigationRef.trim()||null,
        capaRef:investigationForm.capaRef.trim()||null,
        comment:investigationForm.comment.trim()||null,
        performedBy:actor.userId,
        performedByEmployeeId:actor.employeeId,
        performedByName:actor.name,
        sourceModule:"EnvironmentEventLogbook",
        sourceScreen:"Environment Event Logbook",
        sourceSystem:"DigitizerX UI"
      };

      const response=await fetch(
        `${GATEWAY_BASE}/api/environment/events/${row.event_uid}/investigate`,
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
        throw new Error(result?.error||result?.message||"Failed to submit investigation linkage.");
      }

      const item=result?.item||null;

      setInfoMessage("Investigation workflow started successfully.");
      await loadRows();

      if(item?.deviationUid){
        navigate(`/dashboard/environment-investigation/${item.deviationUid}`,{
          state:{
            deviationUid:item.deviationUid,
            deviationNo:item.deviationNo||row.deviation_no||null,
            investigationRef:item.investigationRef||row.investigation_ref||null,
            capaRef:item.capaRef||row.capa_ref||null,
            eventUid:row.event_uid||null,
            roomId:row.room_id||null,
            sensorId:row.sensor_id||null,
            eventStatus:row.event_status||null,
            alertType:row.alert_type||null,
            alertSeverity:row.alert_severity||null,
            openedAt:row.event_started_at||null,
            source:"EnvironmentEventLogbook"
          }
        });
        return;
      }

      resetInvestigationForm();
    }catch(err){
      console.error("[EnvironmentEventLogbook] investigate error",err);
      setError(err?.message||"Failed to submit investigation linkage.");
    }finally{
      setInvestigatingId(null);
    }
  },[investigationForm,investigatingId,loadRows,resetInvestigationForm,navigate]);

  return(
    <div className="min-h-screen bg-slate-100">
      <div className="space-y-4 p-3 sm:p-4 xl:p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Environment Event Logbook</h1>
              <p className="mt-1 text-sm text-slate-600">
                Search, review, acknowledge, start investigation, and open the linked deviation workspace.
              </p>
              {roomContext&&(
                <div className="mt-2 flex flex-wrap gap-2">
                  {navigationSource&&(
                    <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-700">
                      Source: {navigationSource}
                    </span>
                  )}
                  {(roomContext.roomId||roomContext.roomName)&&(
                    <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700">
                      Room: {roomContext.roomId||roomContext.roomName}
                    </span>
                  )}
                  {roomContext.sensorId&&(
                    <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700">
                      Sensor: {roomContext.sensorId}
                    </span>
                  )}
                  {roomContext.eventUid&&(
                    <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700">
                      Event Context Loaded
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadRows}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Refresh
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Export CSV
              </button>

              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Search Filters</h2>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">From Date</span>
              <input
                type="date"
                value={filters.fromDate}
                onChange={(e)=>handleFilterChange("fromDate",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">To Date</span>
              <input
                type="date"
                value={filters.toDate}
                onChange={(e)=>handleFilterChange("toDate",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Room</span>
              <select
                value={filters.roomId}
                onChange={(e)=>handleFilterChange("roomId",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Rooms</option>
                {roomOptions.map((room)=>(
                  <option key={room.id} value={room.room_id}>
                    {room.room_id} - {room.room_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Sensor</span>
              <select
                value={filters.sensorId}
                onChange={(e)=>handleFilterChange("sensorId",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Sensors</option>
                {sensorOptions.map((sensor)=>(
                  <option key={sensor.id} value={sensor.sensor_id}>
                    {sensor.sensor_id} - {sensor.sensor_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Event Type</span>
              <select
                value={filters.eventType}
                onChange={(e)=>handleFilterChange("eventType",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Types</option>
                {distinctEventTypes.map((value)=>(
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Event Status</span>
              <select
                value={filters.eventStatus}
                onChange={(e)=>handleFilterChange("eventStatus",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Statuses</option>
                {distinctEventStatuses.map((value)=>(
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Source</span>
              <select
                value={filters.source}
                onChange={(e)=>handleFilterChange("source",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Sources</option>
                {distinctSources.map((value)=>(
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Acknowledged</span>
              <select
                value={filters.acknowledged}
                onChange={(e)=>handleFilterChange("acknowledged",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All</option>
                <option value="true">Acknowledged</option>
                <option value="false">Pending</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Active</span>
              <select
                value={filters.isActive}
                onChange={(e)=>handleFilterChange("isActive",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Deviation Flag</span>
              <select
                value={filters.deviationFlag}
                onChange={(e)=>handleFilterChange("deviationFlag",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All</option>
                <option value="true">Deviation Flagged</option>
                <option value="false">No Deviation</option>
              </select>
            </label>

            <label className="space-y-1 md:col-span-2 xl:col-span-2">
              <span className="text-xs font-medium text-slate-600">Search Text</span>
              <input
                type="text"
                value={filters.searchText}
                onChange={(e)=>handleFilterChange("searchText",e.target.value)}
                placeholder="Search message, deviation no, investigation ref, CAPA ref, room, sensor"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>
          </div>
        </div>

        {infoMessage&&(
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {infoMessage}
          </div>
        )}

        {error&&(
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="Total Events" value={analytics.total}/>
          <MetricCard title="Active Events" value={analytics.active}/>
          <MetricCard title="Unacknowledged" value={analytics.unacknowledged}/>
          <MetricCard title="Deviation Flagged" value={analytics.deviations}/>
          <MetricCard title="Warnings" value={analytics.warnings}/>
          <MetricCard title="Alerts / Critical" value={analytics.alerts}/>
          <MetricCard title="Cleared / Normal" value={analytics.cleared}/>
          <MetricCard title="Most Affected Room" value={analytics.mostAffectedRoom}/>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Top Event Types</h2>

            <div className="space-y-3">
              {analytics.topEventTypes.length===0&&(
                <div className="text-sm text-slate-500">No data available.</div>
              )}

              {analytics.topEventTypes.map((item)=>(
                <TrendBar
                  key={item.name}
                  label={item.name}
                  count={item.count}
                  max={analytics.topEventTypes[0]?.count||1}
                />
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Most Affected Rooms</h2>

            <div className="space-y-3">
              {analytics.roomTrend.length===0&&(
                <div className="text-sm text-slate-500">No data available.</div>
              )}

              {analytics.roomTrend.map((item)=>(
                <TrendBar
                  key={item.name}
                  label={item.name}
                  count={item.count}
                  max={analytics.roomTrend[0]?.count||1}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Event Log Results</h2>
          </div>

          {loading&&(
            <div className="px-4 py-8 text-sm text-slate-500">
              Loading event logbook...
            </div>
          )}

          {!loading&&sortedRows.length===0&&(
            <div className="px-4 py-8 text-sm text-slate-500">
              No event log records found for the current filters.
            </div>
          )}

          {!loading&&sortedRows.length>0&&(
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Started</th>
                    <th className="px-4 py-3 font-medium">Room</th>
                    <th className="px-4 py-3 font-medium">Sensor</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Actual / Limit</th>
                    <th className="px-4 py-3 font-medium">Deviation %</th>
                    <th className="px-4 py-3 font-medium">Acknowledged</th>
                    <th className="px-4 py-3 font-medium">Investigation</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {sortedRows.map((row)=>(
                    <tr
                      key={row.id}
                      className={`border-t border-slate-100 align-top ${
                        selectedEvent?.id===row.id ? "bg-sky-50/60" : ""
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        {formatDateTime(row.event_started_at)}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{formatText(row.room_id)}</div>
                        <div className="text-slate-500">{formatText(row.room_name)}</div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{formatText(row.sensor_id)}</div>
                        <div className="text-slate-500">{formatText(row.sensor_name)}</div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div>{formatText(row.event_type)}</div>
                        <div className="text-slate-500">{formatText(row.source)}</div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2">
                          <span className={`inline-flex w-fit rounded-full border px-2 py-1 text-xs font-medium ${getStatusBadgeClass(row.event_status)}`}>
                            {formatText(row.event_status)}
                          </span>
                          <span className="text-xs text-slate-500">{formatText(row.workflow_status)}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div>{formatValueWithUnit(row.actual_value,row.actual_unit,2)}</div>
                        <div className="text-slate-500">
                          Limit: {formatValueWithUnit(row.limit_value,row.limit_unit,2)}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {formatNumber(row.deviation_percent)}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div>{row.acknowledged ? "Yes" : "No"}</div>
                        <div className="text-slate-500">{formatText(row.acknowledged_by_employee_id)}</div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div className="flex flex-col gap-2">
                          <span className={`inline-flex w-fit rounded-full border px-2 py-1 text-xs font-medium ${getInvestigationBadgeClass(row)}`}>
                            {getInvestigationStatusText(row)}
                          </span>
                          <div className="text-slate-500">Deviation: {row.deviation_no||"—"}</div>
                          <div className="text-slate-500">INV: {row.investigation_ref||"—"}</div>
                          <div className="text-slate-500">CAPA: {row.capa_ref||"—"}</div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={()=>setSelectedEvent(row)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View Details
                          </button>

                          {row.deviation_uid&&(
                            <button
                              type="button"
                              onClick={()=>handleOpenDeviationWorkspace(row)}
                              className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-100"
                            >
                              Open Workspace
                            </button>
                          )}

                          {!row.acknowledged&&row.requires_acknowledgement&&(
                            <button
                              type="button"
                              onClick={()=>setSelectedEvent(row)}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700 hover:bg-amber-100"
                            >
                              Acknowledge
                            </button>
                          )}

                          {(row.deviation_flag||row.investigation_required)&&!row.deviation_uid&&(
                            <button
                              type="button"
                              onClick={()=>setSelectedEvent(row)}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                            >
                              Start Investigation
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedEvent&&(
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Event Detail</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {selectedEvent.room_id||"—"} / {selectedEvent.sensor_id||"—"} / {selectedEvent.event_type||"—"}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {selectedEvent.deviation_uid&&(
                  <button
                    type="button"
                    onClick={()=>handleOpenDeviationWorkspace(selectedEvent)}
                    className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-medium text-sky-700 hover:bg-sky-100"
                  >
                    Open Deviation Workspace
                  </button>
                )}

                <button
                  type="button"
                  onClick={()=>setSelectedEvent(null)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 text-sm text-slate-700">
                <DetailRow label="Event UID" value={selectedEvent.event_uid}/>
                <DetailRow label="Room" value={`${selectedEvent.room_id||"—"} / ${selectedEvent.room_name||"—"}`}/>
                <DetailRow label="Sensor" value={`${selectedEvent.sensor_id||"—"} / ${selectedEvent.sensor_name||"—"}`}/>
                <DetailRow label="Event Type" value={selectedEvent.event_type}/>
                <DetailRow label="Event Status" value={selectedEvent.event_status}/>
                <DetailRow label="Workflow Status" value={selectedEvent.workflow_status}/>
                <DetailRow label="Alert Type" value={selectedEvent.alert_type}/>
                <DetailRow label="Alert Severity" value={selectedEvent.alert_severity}/>
                <DetailRow label="Source" value={selectedEvent.source}/>
                <DetailRow label="Monitoring State" value={selectedEvent.monitoring_state}/>
                <DetailRow label="Started At" value={formatDateTime(selectedEvent.event_started_at)}/>
                <DetailRow label="Ended At" value={formatDateTime(selectedEvent.event_ended_at)}/>
                <DetailRow label="Cleared At" value={formatDateTime(selectedEvent.event_cleared_at)}/>
                <DetailRow label="Updated At" value={formatDateTime(selectedEvent.updated_at)}/>
              </div>

              <div className="space-y-2 text-sm text-slate-700">
                <DetailRow label="Actual Value" value={formatValueWithUnit(selectedEvent.actual_value,selectedEvent.actual_unit,2)}/>
                <DetailRow label="Limit Value" value={formatValueWithUnit(selectedEvent.limit_value,selectedEvent.limit_unit,2)}/>
                <DetailRow label="Deviation %" value={formatNumber(selectedEvent.deviation_percent)}/>
                <DetailRow label="Temperature" value={formatNumber(selectedEvent.temperature)}/>
                <DetailRow label="Humidity" value={formatNumber(selectedEvent.humidity)}/>
                <DetailRow label="Differential Pressure" value={formatValueWithUnit(selectedEvent.differential_pressure,"Pa",2)}/>
                <DetailRow label="Acknowledged" value={formatBooleanText(selectedEvent.acknowledged)}/>
                <DetailRow label="Acknowledged By" value={selectedEvent.acknowledged_by_employee_id}/>
                <DetailRow label="Acknowledged At" value={formatDateTime(selectedEvent.acknowledged_at)}/>
                <DetailRow label="Deviation Required" value={formatBooleanText(selectedEvent.deviation_required)}/>
                <DetailRow label="Deviation Flag" value={formatBooleanText(selectedEvent.deviation_flag)}/>
                <DetailRow label="Investigation Required" value={formatBooleanText(selectedEvent.investigation_required)}/>
                <DetailRow label="Deviation UID" value={selectedEvent.deviation_uid}/>
                <DetailRow label="Deviation No" value={selectedEvent.deviation_no}/>
                <DetailRow label="Investigation Ref" value={selectedEvent.investigation_ref}/>
                <DetailRow label="CAPA Ref" value={selectedEvent.capa_ref}/>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <WorkflowTimeline row={selectedEvent}/>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Message</div>
                <div className="mt-2 text-sm text-slate-700">{selectedEvent.message||"—"}</div>
              </div>

              {!selectedEvent.acknowledged&&selectedEvent.requires_acknowledgement&&(
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="mb-2 text-sm font-semibold text-amber-800">Acknowledge Event</div>

                  <textarea
                    value={ackComment}
                    onChange={(e)=>setAckComment(e.target.value)}
                    placeholder="Enter acknowledgement comment"
                    rows={3}
                    className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400"
                  />

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={()=>handleAcknowledge(selectedEvent)}
                      disabled={acknowledgingId===selectedEvent.id}
                      className={`rounded-lg px-4 py-2 text-sm font-medium ${
                        acknowledgingId===selectedEvent.id
                          ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                          :"bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      {acknowledgingId===selectedEvent.id ? "Acknowledging..." : "Confirm Acknowledge"}
                    </button>
                  </div>
                </div>
              )}

              {(selectedEvent.deviation_flag||selectedEvent.investigation_required)&&!selectedEvent.deviation_uid&&(
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <div className="mb-2 text-sm font-semibold text-red-800">Start Investigation / Create Deviation Linkage</div>

                  <div className="mb-4 grid gap-3 md:grid-cols-3">
                    <div className="rounded-lg border border-red-100 bg-white px-3 py-2">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Investigation State</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {getInvestigationStatusText(selectedEvent)}
                      </div>
                    </div>

                    <div className="rounded-lg border border-red-100 bg-white px-3 py-2">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Deviation No</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {selectedEvent.deviation_no||"—"}
                      </div>
                    </div>

                    <div className="rounded-lg border border-red-100 bg-white px-3 py-2">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">CAPA Ref</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {selectedEvent.capa_ref||"—"}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-slate-600">Deviation No</span>
                      <input
                        type="text"
                        value={investigationForm.deviationNo}
                        onChange={(e)=>handleInvestigationFieldChange("deviationNo",e.target.value)}
                        placeholder="DEV-2026-0001"
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-xs font-medium text-slate-600">Investigation Ref</span>
                      <input
                        type="text"
                        value={investigationForm.investigationRef}
                        onChange={(e)=>handleInvestigationFieldChange("investigationRef",e.target.value)}
                        placeholder="INV-2026-0001"
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                      />
                    </label>

                    <label className="space-y-1 md:col-span-2">
                      <span className="text-xs font-medium text-slate-600">CAPA Ref</span>
                      <input
                        type="text"
                        value={investigationForm.capaRef}
                        onChange={(e)=>handleInvestigationFieldChange("capaRef",e.target.value)}
                        placeholder="CAPA-2026-0001"
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                      />
                    </label>

                    <label className="space-y-1 md:col-span-2">
                      <span className="text-xs font-medium text-slate-600">Comment</span>
                      <textarea
                        value={investigationForm.comment}
                        onChange={(e)=>handleInvestigationFieldChange("comment",e.target.value)}
                        placeholder="Enter investigation linkage remark"
                        rows={3}
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                      />
                    </label>
                  </div>

                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={resetInvestigationForm}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Reset
                    </button>

                    <button
                      type="button"
                      onClick={()=>handleInvestigate(selectedEvent)}
                      disabled={investigatingId===selectedEvent.id}
                      className={`rounded-lg px-4 py-2 text-sm font-medium ${
                        investigatingId===selectedEvent.id
                          ?"bg-slate-300 text-slate-600 cursor-not-allowed"
                          :"bg-red-700 text-white hover:bg-red-800"
                      }`}
                    >
                      {investigatingId===selectedEvent.id ? "Starting..." : "Start Investigation"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({title,value}){
  return(
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function TrendBar({label,count,max}){
  const widthPercent=max>0 ? Math.max(8,Math.round((count/max)*100)) : 8;

  return(
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="truncate text-slate-700">{label}</div>
        <div className="font-medium text-slate-900">{count}</div>
      </div>

      <div className="h-2 rounded-full bg-slate-100">
        <div
          className="h-2 rounded-full bg-slate-800"
          style={{width:`${widthPercent}%`}}
        />
      </div>
    </div>
  );
}

function WorkflowTimeline({row}){
  const steps=getWorkflowTimeline(row);

  return(
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Investigation Workflow
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {steps.map((step,index)=>(
          <React.Fragment key={step.key}>
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                step.done
                  ?"border-emerald-200 bg-emerald-50 text-emerald-700"
                  :step.active
                    ?"border-sky-200 bg-sky-50 text-sky-700"
                    :"border-slate-200 bg-white text-slate-500"
              }`}
            >
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  step.done
                    ?"bg-emerald-500"
                    :step.active
                      ?"bg-sky-500"
                      :"bg-slate-300"
                }`}
              />
              {step.label}
            </div>

            {index<steps.length-1&&(
              <div className="text-slate-300">→</div>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function DetailRow({label,value}){
  const displayValue=value==null||value==="" ? "—" : value;

  return(
    <div className="grid grid-cols-[160px_minmax(0,1fr)] gap-3 border-b border-slate-100 pb-2">
      <div className="font-medium text-slate-500">{label}</div>
      <div className="break-words text-slate-800">{displayValue}</div>
    </div>
  );
}