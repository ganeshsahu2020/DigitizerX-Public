import React,{useCallback,useEffect,useMemo,useState}from"react";
import {useLocation}from"react-router-dom";
import {supabase}from"../utils/supabaseClient";

const DEFAULT_FILTERS={
  fromDate:"",
  toDate:"",
  roomId:"",
  actionType:"",
  actionScope:"",
  performedByEmployeeId:"",
  sourceModule:"",
  sourceScreen:"",
  searchText:""
};

const formatDateTime=(value)=>{
  if(!value) return "—";
  const date=new Date(value);
  if(Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
};

const formatText=(value)=>{
  if(value==null||value==="") return "—";
  return String(value);
};

const formatJson=(value)=>{
  if(value==null) return "—";

  if(typeof value==="string"){
    try{
      const parsed=JSON.parse(value);
      return JSON.stringify(parsed,null,2);
    }catch{
      return value;
    }
  }

  try{
    return JSON.stringify(value,null,2);
  }catch{
    return String(value);
  }
};

const buildCsv=(rows)=>{
  const headers=[
    "Performed At",
    "Action Type",
    "Action Scope",
    "Room ID",
    "Room Name",
    "Sensor ID",
    "Performed By Employee ID",
    "Performed By Name",
    "Reason",
    "Comment",
    "Source Module",
    "Source Screen",
    "Source System"
  ];

  const escapeCsv=(value)=>{
    const safe=value==null ? "" : String(value);
    return `"${safe.replace(/"/g,'""')}"`;
  };

  const lines=[
    headers.join(","),
    ...rows.map((row)=>[
      row.performed_at,
      row.action_type,
      row.action_scope,
      row.room_id,
      row.room_name,
      row.sensor_id,
      row.performed_by_employee_id,
      row.performed_by_name,
      row.reason,
      row.comment,
      row.source_module,
      row.source_screen,
      row.source_system
    ].map((item)=>escapeCsv(item)).join(","))
  ];

  return lines.join("\n");
};

const normalizeLower=(value)=>{
  return String(value||"").trim().toLowerCase();
};

const buildPrefilledFiltersFromRoomContext=(roomContext)=>{
  if(!roomContext){
    return DEFAULT_FILTERS;
  }

  return{
    ...DEFAULT_FILTERS,
    roomId:roomContext.roomId||"",
    sourceModule:"Factory3D",
    sourceScreen:"Factory 3D Monitoring",
    searchText:
      roomContext.sensorId||
      roomContext.deviationNo||
      roomContext.investigationRef||
      roomContext.capaRef||
      roomContext.eventUid||
      ""
  };
};

const getRowContextMatchScore=(row,roomContext)=>{
  if(!row||!roomContext) return 0;

  let score=0;

  if(roomContext.roomId&&row.room_id===roomContext.roomId) score+=5;
  if(roomContext.roomUid&&row.room_uid===roomContext.roomUid) score+=5;
  if(roomContext.sensorId&&row.sensor_id===roomContext.sensorId) score+=4;
  if(roomContext.sensorUid&&row.sensor_uid===roomContext.sensorUid) score+=4;

  const reason=normalizeLower(row.reason);
  const comment=normalizeLower(row.comment);
  const actionType=normalizeLower(row.action_type);
  const sourceModule=normalizeLower(row.source_module);
  const sourceScreen=normalizeLower(row.source_screen);

  if(roomContext.eventUid){
    const eventUid=normalizeLower(roomContext.eventUid);
    if(reason.includes(eventUid)) score+=6;
    if(comment.includes(eventUid)) score+=6;
  }

  if(roomContext.deviationNo){
    const deviationNo=normalizeLower(roomContext.deviationNo);
    if(reason.includes(deviationNo)) score+=4;
    if(comment.includes(deviationNo)) score+=4;
  }

  if(roomContext.investigationRef){
    const investigationRef=normalizeLower(roomContext.investigationRef);
    if(reason.includes(investigationRef)) score+=4;
    if(comment.includes(investigationRef)) score+=4;
  }

  if(roomContext.capaRef){
    const capaRef=normalizeLower(roomContext.capaRef);
    if(reason.includes(capaRef)) score+=4;
    if(comment.includes(capaRef)) score+=4;
  }

  if(sourceModule.includes("factory3d")) score+=2;
  if(sourceScreen.includes("factory 3d")) score+=2;
  if(actionType.includes("history")) score+=1;

  return score;
};

const getActionBadgeClass=(actionType)=>{
  const normalized=normalizeLower(actionType);

  if(
    normalized.includes("start")||
    normalized.includes("resume")||
    normalized.includes("enable")
  ){
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  }

  if(
    normalized.includes("stop")||
    normalized.includes("pause")||
    normalized.includes("disable")
  ){
    return "bg-red-100 text-red-700 border-red-200";
  }

  if(
    normalized.includes("config")||
    normalized.includes("update")||
    normalized.includes("switch")||
    normalized.includes("change")
  ){
    return "bg-amber-100 text-amber-700 border-amber-200";
  }

  return "bg-sky-100 text-sky-700 border-sky-200";
};

export default function EnvironmentMonitorAuditTrail(){
  const location=useLocation();
  const roomContext=location.state?.roomContext||null;
  const navigationSource=location.state?.source||"";

  const[filters,setFilters]=useState(()=>{
    return buildPrefilledFiltersFromRoomContext(roomContext);
  });
  const[rows,setRows]=useState([]);
  const[loading,setLoading]=useState(false);
  const[error,setError]=useState("");
  const[infoMessage,setInfoMessage]=useState("");
  const[selectedRow,setSelectedRow]=useState(null);
  const[roomOptions,setRoomOptions]=useState([]);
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
    setSelectedRow(null);
  },[]);

  const loadRoomOptions=useCallback(async()=>{
    const{data,error}=await supabase
      .from("room_master")
      .select("id,room_id,room_name")
      .order("room_id",{ascending:true});

    if(error){
      console.error("[EnvironmentMonitorAuditTrail] room options error",error);
      return;
    }

    setRoomOptions(data||[]);
  },[]);

  const loadRows=useCallback(async()=>{
    setLoading(true);
    setError("");

    let query=supabase
      .from("environment_monitor_audit")
      .select(`
        id,
        audit_uid,
        action_type,
        action_scope,
        room_uid,
        room_id,
        room_name,
        sensor_uid,
        sensor_id,
        previous_value,
        new_value,
        reason,
        comment,
        performed_by,
        performed_by_employee_id,
        performed_by_name,
        source_module,
        source_screen,
        source_system,
        performed_at,
        created_at
      `)
      .order("performed_at",{ascending:false})
      .limit(500);

    if(filters.fromDate){
      query=query.gte("performed_at",`${filters.fromDate}T00:00:00`);
    }

    if(filters.toDate){
      query=query.lte("performed_at",`${filters.toDate}T23:59:59`);
    }

    if(filters.roomId){
      query=query.eq("room_id",filters.roomId);
    }

    if(filters.actionType){
      query=query.eq("action_type",filters.actionType);
    }

    if(filters.actionScope){
      query=query.eq("action_scope",filters.actionScope);
    }

    if(filters.performedByEmployeeId.trim()){
      query=query.ilike("performed_by_employee_id",`%${filters.performedByEmployeeId.trim()}%`);
    }

    if(filters.sourceModule.trim()){
      query=query.ilike("source_module",`%${filters.sourceModule.trim()}%`);
    }

    if(filters.sourceScreen.trim()){
      query=query.ilike("source_screen",`%${filters.sourceScreen.trim()}%`);
    }

    if(filters.searchText.trim()){
      const search=filters.searchText.trim();
      query=query.or([
        `reason.ilike.%${search}%`,
        `comment.ilike.%${search}%`,
        `performed_by_name.ilike.%${search}%`,
        `performed_by_employee_id.ilike.%${search}%`,
        `room_name.ilike.%${search}%`,
        `room_id.ilike.%${search}%`,
        `sensor_id.ilike.%${search}%`,
        `source_module.ilike.%${search}%`,
        `source_screen.ilike.%${search}%`
      ].join(","));
    }

    const{data,error:queryError}=await query;

    if(queryError){
      console.error("[EnvironmentMonitorAuditTrail] loadRows error",queryError);
      setError(queryError.message||"Failed to load monitor audit trail.");
      setRows([]);
      setLoading(false);
      return;
    }

    const nextRows=data||[];
    setRows(nextRows);

    setSelectedRow((prev)=>{
      if(!prev) return prev;
      const refreshed=nextRows.find((row)=>row.id===prev.id);
      return refreshed||null;
    });

    setLoading(false);
  },[filters]);

  useEffect(()=>{
    loadRoomOptions();
  },[loadRoomOptions]);

  useEffect(()=>{
    if(roomContext&&!contextApplied){
      setFilters(buildPrefilledFiltersFromRoomContext(roomContext));
      setContextApplied(true);

      const contextParts=[
        roomContext.roomId||roomContext.roomName||"",
        roomContext.sensorId||"",
        roomContext.eventUid ? "event-linked audit context loaded" : ""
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
    if(!selectedRow) return;

    const stillExists=rows.some((row)=>row.id===selectedRow.id);
    if(!stillExists){
      setSelectedRow(null);
    }
  },[rows,selectedRow]);

  useEffect(()=>{
    if(!roomContext||rows.length===0) return;

    const matchedRow=[...rows]
      .map((row)=>({
        row,
        score:getRowContextMatchScore(row,roomContext)
      }))
      .filter((item)=>item.score>0)
      .sort((a,b)=>{
        if(b.score!==a.score) return b.score-a.score;

        const aTime=new Date(a.row?.performed_at||a.row?.created_at||0).getTime();
        const bTime=new Date(b.row?.performed_at||b.row?.created_at||0).getTime();
        return bTime-aTime;
      })[0]?.row||null;

    if(matchedRow){
      setSelectedRow((prev)=>{
        if(prev?.id===matchedRow.id) return prev;
        return matchedRow;
      });
    }
  },[roomContext,rows]);

  const distinctActionTypes=useMemo(()=>{
    return Array.from(new Set(rows.map((row)=>row.action_type).filter(Boolean))).sort();
  },[rows]);

  const distinctActionScopes=useMemo(()=>{
    return Array.from(new Set(rows.map((row)=>row.action_scope).filter(Boolean))).sort();
  },[rows]);

  const analytics=useMemo(()=>{
    const total=rows.length;
    const startActions=rows.filter((row)=>normalizeLower(row.action_type).includes("start")).length;
    const stopActions=rows.filter((row)=>normalizeLower(row.action_type).includes("stop")).length;
    const roomActions=rows.filter((row)=>normalizeLower(row.action_scope)==="room").length;
    const globalActions=rows.filter((row)=>normalizeLower(row.action_scope)==="global").length;
    const configActions=rows.filter((row)=>{
      const action=normalizeLower(row.action_type);
      return action.includes("config")||action.includes("update")||action.includes("switch")||action.includes("change");
    }).length;

    const userMap=rows.reduce((acc,row)=>{
      const key=row.performed_by_employee_id||row.performed_by_name||"Unknown";
      acc[key]=(acc[key]||0)+1;
      return acc;
    },{});

    const topUsers=Object.entries(userMap)
      .sort((a,b)=>b[1]-a[1])
      .slice(0,5)
      .map(([name,count])=>({name,count}));

    return{
      total,
      startActions,
      stopActions,
      roomActions,
      globalActions,
      configActions,
      topUsers
    };
  },[rows]);

  const sortedRows=useMemo(()=>{
    return [...rows].sort((a,b)=>{
      const aTime=new Date(a?.performed_at||a?.created_at||0).getTime();
      const bTime=new Date(b?.performed_at||b?.created_at||0).getTime();
      return bTime-aTime;
    });
  },[rows]);

  const handleExportCsv=useCallback(()=>{
    const csv=buildCsv(sortedRows);
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;
    link.download=`environment-monitor-audit-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },[sortedRows]);

  return(
    <div className="min-h-screen bg-slate-100">
      <div className="space-y-4 p-3 sm:p-4 xl:p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Environment Monitor Audit Trail</h1>
              <p className="mt-1 text-sm text-slate-600">
                Search and review monitoring control actions written to the GMP audit trail.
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
              <span className="text-xs font-medium text-slate-600">Action Type</span>
              <select
                value={filters.actionType}
                onChange={(e)=>handleFilterChange("actionType",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Actions</option>
                {distinctActionTypes.map((value)=>(
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Action Scope</span>
              <select
                value={filters.actionScope}
                onChange={(e)=>handleFilterChange("actionScope",e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              >
                <option value="">All Scopes</option>
                {distinctActionScopes.map((value)=>(
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Performed By Employee ID</span>
              <input
                type="text"
                value={filters.performedByEmployeeId}
                onChange={(e)=>handleFilterChange("performedByEmployeeId",e.target.value)}
                placeholder="EMP1011"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Source Module</span>
              <input
                type="text"
                value={filters.sourceModule}
                onChange={(e)=>handleFilterChange("sourceModule",e.target.value)}
                placeholder="Factory3D"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Source Screen</span>
              <input
                type="text"
                value={filters.sourceScreen}
                onChange={(e)=>handleFilterChange("sourceScreen",e.target.value)}
                placeholder="Factory 3D Monitoring"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400"
              />
            </label>

            <label className="space-y-1 md:col-span-2 xl:col-span-4">
              <span className="text-xs font-medium text-slate-600">Search Text</span>
              <input
                type="text"
                value={filters.searchText}
                onChange={(e)=>handleFilterChange("searchText",e.target.value)}
                placeholder="Search reason, comment, performer, room, or sensor"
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

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <MetricCard title="Total Actions" value={analytics.total}/>
          <MetricCard title="Start Actions" value={analytics.startActions}/>
          <MetricCard title="Stop Actions" value={analytics.stopActions}/>
          <MetricCard title="Room Scope Actions" value={analytics.roomActions}/>
          <MetricCard title="Global Scope Actions" value={analytics.globalActions}/>
          <MetricCard title="Config / Mode Changes" value={analytics.configActions}/>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Top Users by Monitoring Actions</h2>

          <div className="space-y-3">
            {analytics.topUsers.length===0&&(
              <div className="text-sm text-slate-500">No audit activity found.</div>
            )}

            {analytics.topUsers.map((item)=>(
              <TrendBar
                key={item.name}
                label={item.name}
                count={item.count}
                max={analytics.topUsers[0]?.count||1}
              />
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Audit Trail Results</h2>
          </div>

          {loading&&(
            <div className="px-4 py-8 text-sm text-slate-500">
              Loading audit trail...
            </div>
          )}

          {!loading&&sortedRows.length===0&&(
            <div className="px-4 py-8 text-sm text-slate-500">
              No monitoring audit records found for the current filters.
            </div>
          )}

          {!loading&&sortedRows.length>0&&(
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Performed At</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Scope</th>
                    <th className="px-4 py-3 font-medium">Room</th>
                    <th className="px-4 py-3 font-medium">Performed By</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                    <th className="px-4 py-3 font-medium">Source</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {sortedRows.map((row)=>(
                    <tr
                      key={row.id}
                      className={`border-t border-slate-100 align-top ${
                        selectedRow?.id===row.id ? "bg-sky-50/60" : ""
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        {formatDateTime(row.performed_at)}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <span className={`inline-flex rounded-full border px-2 py-1 text-xs font-medium ${getActionBadgeClass(row.action_type)}`}>
                          {formatText(row.action_type)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {formatText(row.action_scope)}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium text-slate-900">{row.room_id||"Global"}</div>
                        <div className="text-slate-500">{formatText(row.room_name)}</div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium text-slate-900">{formatText(row.performed_by_employee_id)}</div>
                        <div className="text-slate-500">{formatText(row.performed_by_name)}</div>
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {formatText(row.reason)}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        <div>{formatText(row.source_module)}</div>
                        <div className="text-slate-500">{formatText(row.source_screen)}</div>
                      </td>

                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={()=>setSelectedRow(row)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedRow&&(
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Audit Detail</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {selectedRow.action_type||"—"} / {selectedRow.room_id||"Global"} / {selectedRow.performed_by_employee_id||"—"}
                </p>
              </div>

              <button
                type="button"
                onClick={()=>setSelectedRow(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 text-sm text-slate-700">
                <DetailRow label="Audit UID" value={selectedRow.audit_uid}/>
                <DetailRow label="Action Type" value={selectedRow.action_type}/>
                <DetailRow label="Action Scope" value={selectedRow.action_scope}/>
                <DetailRow label="Room" value={`${selectedRow.room_id||"Global"} / ${selectedRow.room_name||"—"}`}/>
                <DetailRow label="Sensor ID" value={selectedRow.sensor_id}/>
                <DetailRow label="Performed At" value={formatDateTime(selectedRow.performed_at)}/>
                <DetailRow label="Performed By Employee ID" value={selectedRow.performed_by_employee_id}/>
                <DetailRow label="Performed By Name" value={selectedRow.performed_by_name}/>
              </div>

              <div className="space-y-2 text-sm text-slate-700">
                <DetailRow label="Reason" value={selectedRow.reason}/>
                <DetailRow label="Comment" value={selectedRow.comment}/>
                <DetailRow label="Source Module" value={selectedRow.source_module}/>
                <DetailRow label="Source Screen" value={selectedRow.source_screen}/>
                <DetailRow label="Source System" value={selectedRow.source_system}/>
                <DetailRow label="Created At" value={formatDateTime(selectedRow.created_at)}/>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Previous Value</div>
                <pre className="overflow-x-auto whitespace-pre-wrap text-xs text-slate-700">{formatJson(selectedRow.previous_value)}</pre>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">New Value</div>
                <pre className="overflow-x-auto whitespace-pre-wrap text-xs text-slate-700">{formatJson(selectedRow.new_value)}</pre>
              </div>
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

function DetailRow({label,value}){
  const displayValue=value==null||value==="" ? "—" : value;

  return(
    <div className="grid grid-cols-[160px_minmax(0,1fr)] gap-3 border-b border-slate-100 pb-2">
      <div className="font-medium text-slate-500">{label}</div>
      <div className="break-words text-slate-800">{displayValue}</div>
    </div>
  );
}