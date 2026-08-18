// src/components/submodules/materialanalytics/MaterialIntelligence.jsx
import React,{useEffect,useMemo,useState}from "react";
import {
  Activity,
  BarChart3,
  Box,
  CalendarClock,
  ChevronRight,
  Filter,
  Loader2,
  MapPin,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  User,
  Users,
  Zap,
  Sparkles
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import Button from "../../ui/button";
import {Card}from "../../ui/card";
import {Skeleton}from "../../ui/skeleton";
import AgenticAssistantPanel from "../../ai/AgenticAssistantPanel";

const TIMEFRAMES=[
  {value:"7d",label:"Last 7 days"},
  {value:"30d",label:"Last 30 days"},
  {value:"90d",label:"Last 90 days"},
  {value:"lifetime",label:"Lifetime"}
];

const STATUS_OPTIONS=[
  {value:"",label:"All statuses"},
  {value:"RELEASED",label:"Released"},
  {value:"UNDER_TEST",label:"Under Test"},
  {value:"QUARANTINE",label:"Quarantine"},
  {value:"BLOCKED",label:"Blocked"},
  {value:"REJECTED",label:"Rejected"}
];

const MOVEMENT_BUCKETS=[
  {value:"inbound",label:"Inbound"},
  {value:"internal",label:"Internal Moves"},
  {value:"issue",label:"Issued To Production"},
  {value:"returns",label:"Returns/Scrap"}
];

const formatNumber=(n)=>{
  if(n==null||Number.isNaN(Number(n))) return "-";
  const v=Number(n);
  if(v>=1_000_000) return `${(v/1_000_000).toFixed(1)}M`;
  if(v>=1_000) return `${(v/1_000).toFixed(1)}k`;
  return v.toString();
};

const formatDateTime=(v)=>{
  if(!v) return "-";
  const d=new Date(v);
  if(Number.isNaN(d.getTime())) return String(v);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([],{
    hour:"2-digit",
    minute:"2-digit"
  })}`;
};

const badgeClassForStatus=(status)=>{
  const v=String(status||"").toUpperCase();
  if(v==="RELEASED"||v==="GOOD") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if(v==="UNDER_TEST") return "bg-sky-50 text-sky-700 border-sky-200";
  if(v==="QUARANTINE") return "bg-amber-50 text-amber-700 border-amber-200";
  if(v==="BLOCKED"||v==="REJECTED"||v==="DAMAGE") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-slate-50 text-slate-700 border-slate-200";
};

const MaterialIntelligence=()=>{
  const [timeframe,setTimeframe]=useState("30d");
  const [search,setSearch]=useState("");
  const [statusFilter,setStatusFilter]=useState("");
  const [movementFilter,setMovementFilter]=useState("");
  const [loadingSummary,setLoadingSummary]=useState(true);
  const [loadingGrid,setLoadingGrid]=useState(true);
  const [summary,setSummary]=useState(null);
  const [grid,setGrid]=useState([]);
  const [error,setError]=useState("");
  const [selectedMaterial,setSelectedMaterial]=useState(null);
  const [refreshKey,setRefreshKey]=useState(0);

  // location-level stock from vw_material_stock_by_location
  const [loadingLocationStock,setLoadingLocationStock]=useState(true);
  const [locationStock,setLocationStock]=useState([]);

  // material movement timeline
  const [timelineScope,setTimelineScope]=useState("ALL"); // ALL | SAMPLING | DISPENSING
  const [timelineRows,setTimelineRows]=useState([]);
  const [timelineLoading,setTimelineLoading]=useState(false);
  const [timelineError,setTimelineError]=useState("");

  // lifecycle metrics
  const [lifecycle,setLifecycle]=useState(null);
  const [lifecycleLoading,setLifecycleLoading]=useState(false);
  const [lifecycleError,setLifecycleError]=useState("");

  // helper: compute timeframe window for RPC + fallback
  const computeTimeWindow=()=>{
    if(timeframe==="lifetime"){
      return {fromTs:null,toTs:null};
    }
    const now=new Date();
    const from=new Date();
    if(timeframe==="7d"){
      from.setDate(from.getDate()-7);
    }else if(timeframe==="30d"){
      from.setDate(from.getDate()-30);
    }else if(timeframe==="90d"){
      from.setMonth(from.getMonth()-3);
    }
    return {
      fromTs:from.toISOString(),
      toTs:now.toISOString()
    };
  };

  // --- Load KPI summary (aggregate) ---
  useEffect(()=>{
    let dead=false;
    const run=async()=>{
      setLoadingSummary(true);
      setError("");
      try{
        const {data,error:err}=await supabase
          .rpc("dx_material_intelligence_summary",{p_timeframe:timeframe})
          .maybeSingle();

        if(err) throw err;
        if(!dead) setSummary(data||null);
      }catch(e){
        console.error("[MaterialIntelligence] summary error",e);
        if(!dead){
          setSummary(null);
          setError("Could not load analytics summary. Check Supabase RPC dx_material_intelligence_summary.");
        }
      }finally{
        if(!dead) setLoadingSummary(false);
      }
    };
    run();
    return ()=>{dead=true;};
  },[timeframe,refreshKey]);

  // --- Load grid of materials with last status + movement KPIs ---
  useEffect(()=>{
    let dead=false;
    const run=async()=>{
      setLoadingGrid(true);
      try{
        const {data,error:err}=await supabase
          .rpc("dx_material_intelligence_grid",{p_timeframe:timeframe});

        if(err) throw err;
        if(!dead){
          const rows=Array.isArray(data)?data:[];
          setGrid(rows);
          if(!selectedMaterial&&rows.length>0){
            setSelectedMaterial(rows[0]);
          }
        }
      }catch(e){
        console.error("[MaterialIntelligence] grid error",e);
        if(!dead){
          setGrid([]);
          setError((prev)=> prev||"Could not load material grid. Check Supabase RPC dx_material_intelligence_grid.");
        }
      }finally{
        if(!dead) setLoadingGrid(false);
      }
    };
    run();
    return ()=>{dead=true;};
  },[timeframe,refreshKey,selectedMaterial]);

  // --- Load location stock view (vw_material_stock_by_location) ---
  useEffect(()=>{
    let dead=false;
    const run=async()=>{
      setLoadingLocationStock(true);
      try{
        const {data,error:err}=await supabase
          .from("vw_material_stock_by_location")
          .select("*");

        if(err) throw err;
        if(!dead){
          setLocationStock(Array.isArray(data)?data:[]);
        }
      }catch(e){
        console.error("[MaterialIntelligence] location stock error",e);
        if(!dead){
          setLocationStock([]);
          setError((prev)=> prev||"Could not load location stock view. Check vw_material_stock_by_location.");
        }
      }finally{
        if(!dead) setLoadingLocationStock(false);
      }
    };
    run();
    return ()=>{dead=true;};
  },[refreshKey]);

    // --- Load movement timeline for selected material ---
  useEffect(()=>{
    if(!selectedMaterial){
      setTimelineRows([]);
      setTimelineError("");
      return;
    }

    let dead=false;

    const run=async()=>{
      setTimelineLoading(true);
      setTimelineError("");

      const {fromTs,toTs}=computeTimeWindow();

      try{
        // Primary: RPC
        const {data,error:err}=await supabase.rpc(
          "dx_material_intelligence_timeline",
          {
            p_material_code:selectedMaterial.material_code||null,
            p_item_batch_no:selectedMaterial.last_batch_no||null,
            p_from_ts:fromTs,
            p_to_ts:toTs,
            p_label_uid:null,
            p_scope:timelineScope
          }
        );

        if(err) throw err;

        if(!dead){
          setTimelineRows(Array.isArray(data)?data:[]);
        }
      }catch(e){
        console.error("[MaterialIntelligence] timeline RPC error, falling back to direct table query",e);

        // Fallback: direct select from dx_material_movement_ledger
        try{
          let query=supabase
            .from("dx_material_movement_ledger")
            .select("*")
            .eq("material_code",selectedMaterial.material_code||"")
            .eq("item_batch_no",selectedMaterial.last_batch_no||"");

          if(fromTs&&toTs){
            query=query.gte("event_at",fromTs).lte("event_at",toTs);
          }

          // 🔍 IMPORTANT: Filter by event_type instead of a scope column
          if(timelineScope==="SAMPLING"){
            // match any sampling-related events (e.g. QC_SAMPLING_PICK, SAMPLE_RETURN, etc.)
            query=query.or("event_type.ilike.%SAMP%,event_type.ilike.%SAMPLE%");
          }else if(timelineScope==="DISPENSING"){
            // match dispensing / issue-to-production events
            query=query.or("event_type.ilike.%DISP%,event_type.ilike.%ISSUE%");
          }

          const {data:fallbackData,error:fallbackErr}=await query.order("event_at",{ascending:true});

          if(fallbackErr) throw fallbackErr;

          if(!dead){
            console.log("[MaterialIntelligence] timeline fallback rows",fallbackData);
            setTimelineRows(Array.isArray(fallbackData)?fallbackData:[]);
            setTimelineError("");
          }
        }catch(e2){
          console.error("[MaterialIntelligence] timeline fallback error",e2);
          if(!dead){
            setTimelineRows([]);
            setTimelineError("Could not load movement timeline for this material. Check dx_material_intelligence_timeline RPC or table policies.");
          }
        }
      }finally{
        if(!dead) setTimelineLoading(false);
      }
    };

    run();

    return ()=>{dead=true;};
  },[selectedMaterial,timeframe,timelineScope,refreshKey]);

  // --- Load lifecycle metrics (dx_material_lifecycle) for selected material+batch ---
  useEffect(()=>{
    if(!selectedMaterial){
      setLifecycle(null);
      setLifecycleError("");
      return;
    }

    let dead=false;
    const run=async()=>{
      setLifecycleLoading(true);
      setLifecycleError("");
      try{
        const {data,error:err}=await supabase.rpc(
          "dx_material_lifecycle",
          {
            p_material_code:selectedMaterial.material_code||null,
            p_item_batch_no:selectedMaterial.last_batch_no||null
          }
        );
        if(err) throw err;
        if(!dead){
          const row=Array.isArray(data)&&data.length>0?data[0]:null;
          setLifecycle(row);
        }
      }catch(e){
        console.error("[MaterialIntelligence] lifecycle error",e);
        if(!dead){
          setLifecycle(null);
          setLifecycleError("Could not load lifecycle metrics for this material/batch. Check dx_material_lifecycle RPC.");
        }
      }finally{
        if(!dead) setLifecycleLoading(false);
      }
    };
    run();

    return ()=>{dead=true;};
  },[selectedMaterial,refreshKey]);

  const filteredGrid=useMemo(()=>{
    let rows=[...grid];
    if(search.trim()){
      const q=search.trim().toLowerCase();
      rows=rows.filter((r)=>{
        const code=String(r.material_code||"").toLowerCase();
        const name=String(r.material_name||"").toLowerCase();
        const batch=String(r.last_batch_no||"").toLowerCase();
        return code.includes(q)||name.includes(q)||batch.includes(q);
      });
    }
    if(statusFilter){
      const s=statusFilter.toUpperCase();
      rows=rows.filter((r)=>{
        const v=String(r.current_status||"").toUpperCase();
        if(s==="RELEASED"){ return v==="RELEASED"||v==="GOOD"; }
        return v===s;
      });
    }
    if(movementFilter){
      if(movementFilter==="inbound"){
        rows=rows.filter((r)=> (r.movements_inbound||0)>0);
      }else if(movementFilter==="internal"){
        rows=rows.filter((r)=> (r.movements_internal||0)>0);
      }else if(movementFilter==="issue"){
        rows=rows.filter((r)=> (r.movements_issue||0)>0);
      }else if(movementFilter==="returns"){
        rows=rows.filter((r)=> (r.movements_returns||0)>0);
      }
    }
    return rows;
  },[grid,search,statusFilter,movementFilter]);

  // Aggregate location-level “health” cards from vw_material_stock_by_location
  const locationAggregates=useMemo(()=>{
    if(!Array.isArray(locationStock)||locationStock.length===0) return [];
    const map=new Map();
    for(const row of locationStock){
      const key=row.location_code||row.location_uid||"__UNKNOWN__";
      let agg=map.get(key);
      if(!agg){
        agg={
          location_uid:row.location_uid,
          location_code:row.location_code,
          location_name:row.location_name,
          location_description:row.location_description,
          location_type:row.location_type,
          plant:row.plant,
          subplant:row.subplant,
          department:row.department,
          area:row.area,
          total_qty:0,
          total_containers:0,
          total_labels:0,
          last_movement_at:null,
          materialSet:new Set()
        };
      }
      const qty=Number(row.qty_on_hand||0);
      const cont=Number(row.container_count||0);
      const labels=Number(row.label_count||0);
      agg.total_qty+=qty;
      agg.total_containers+=cont;
      agg.total_labels+=labels;
      if(row.material_code){
        agg.materialSet.add(row.material_code);
      }
      const currentTs=row.last_movement_at?new Date(row.last_movement_at).getTime():0;
      const prevTs=agg.last_movement_at?new Date(agg.last_movement_at).getTime():0;
      if(currentTs>prevTs){
        agg.last_movement_at=row.last_movement_at;
      }
      map.set(key,agg);
    }
    const list=Array.from(map.values()).map((a)=>({
      ...a,
      material_count:a.materialSet.size
    }));
    list.sort((a,b)=> Number(b.total_qty||0)-Number(a.total_qty||0));
    return list;
  },[locationStock]);

  const filteredLocationAggregates=useMemo(()=>{
    let rows=[...locationAggregates];
    if(search.trim()){
      const q=search.trim().toLowerCase();
      rows=rows.filter((r)=>{
        const locCode=String(r.location_code||"").toLowerCase();
        const locName=String(r.location_name||"").toLowerCase();
        const plant=String(r.plant||"").toLowerCase();
        const area=String(r.area||"").toLowerCase();
        return locCode.includes(q)||locName.includes(q)||plant.includes(q)||area.includes(q);
      });
    }
    return rows;
  },[locationAggregates,search]);

  // sorted timeline rows by event_at ascending
  const sortedTimeline=useMemo(()=>{
    if(!Array.isArray(timelineRows)) return [];
    return [...timelineRows].sort((a,b)=>{
      const ta=new Date(a.event_at||a.created_at||0).getTime();
      const tb=new Date(b.event_at||b.created_at||0).getTime();
      return ta-tb;
    });
  },[timelineRows]);

  const activeTimeframeLabel=TIMEFRAMES.find((t)=> t.value===timeframe)?.label||"";

  const handleRowClick=(row)=>{
    setSelectedMaterial(row);
  };

  const handleRefresh=()=>{
    setRefreshKey((k)=>k+1);
  };

  return(
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs border border-blue-100">
            <BarChart3 size={14}/>
            <span>Material Intelligence &amp; Movements</span>
          </div>
          <h2 className="mt-2 text-xl md:text-2xl font-semibold text-slate-900 flex items-center gap-2">
            Material Analytics
            <span className="text-xs font-normal text-slate-500 border border-slate-200 rounded-full px-2 py-0.5">
              {activeTimeframeLabel||"Analytics window"}
            </span>
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            One screen to see material health, inventory distribution, movements, and who last touched each lot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-slate-50 rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-600">
            <CalendarClock size={14}className="mr-1"/>
            <span className="mr-1">Timeframe:</span>
            <select
              value={timeframe}
              onChange={(e)=>setTimeframe(e.target.value)}
              className="bg-transparent text-xs outline-none"
            >
              {TIMEFRAMES.map((t)=>(
                <option key={t.value}value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1 text-xs px-2 py-1"
          >
            <RefreshCw size={14}/>
            Refresh
          </Button>
        </div>
      </div>

      {/* Main layout: left analytics, right AI + details */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* LEFT: summary + table */}
        <div className="xl:col-span-2 space-y-4">
          {/* KPI Summary */}
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Activity size={18}className="text-emerald-600"/>
                <h3 className="text-sm font-semibold text-slate-900">
                  Fleet health overview
                </h3>
              </div>
              {loadingSummary&&(
                <div className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Loader2 size={14}className="animate-spin"/>
                  Loading…
                </div>
              )}
            </div>

            {loadingSummary&&!summary&&(
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Array.from({length:4}).map((_,i)=>(
                  <Skeleton key={i}className="h-16 rounded-xl"/>
                ))}
              </div>
            )}

            {!loadingSummary&&summary&&(
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Total materials</span>
                    <Box size={14}className="text-slate-400"/>
                  </div>
                  <div className="text-lg font-semibold text-slate-900">
                    {formatNumber(summary.total_materials)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatNumber(summary.active_materials)} active in this window
                  </div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs text-blue-700">
                    <span>Movements</span>
                    <ChevronRight size={14}className="text-blue-500"/>
                  </div>
                  <div className="text-lg font-semibold text-blue-900">
                    {formatNumber(summary.total_movements)}
                  </div>
                  <div className="text-[11px] text-blue-700/80">
                    Across {formatNumber(summary.unique_persons)} operators/teams
                  </div>
                </div>

                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs text-amber-700">
                    <span>Ageing risk</span>
                    <CalendarClock size={14}className="text-amber-500"/>
                  </div>
                  <div className="text-lg font-semibold text-amber-900">
                    {formatNumber(summary.ageing_gt_90)}
                  </div>
                  <div className="text-[11px] text-amber-700/80">
                    Items idle &gt; 90 days
                  </div>
                </div>

                <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs text-rose-700">
                    <span>At-risk / blocked</span>
                    <ShieldCheck size={14}className="text-rose-500"/>
                  </div>
                  <div className="text-lg font-semibold text-rose-900">
                    {formatNumber(summary.at_risk_items)}
                  </div>
                  <div className="text-[11px] text-rose-700/80">
                    Quarantine/blocked/rejected
                  </div>
                </div>
              </div>
            )}

            {!loadingSummary&&!summary&&(
              <div className="text-xs text-slate-500">
                No summary data available for this window.
              </div>
            )}
          </Card>

          {/* Location health cards */}
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <MapPin size={18}className="text-indigo-600"/>
                <h3 className="text-sm font-semibold text-slate-900">
                  Location health – on-hand by shelf/aisle
                </h3>
              </div>
              {loadingLocationStock&&(
                <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Loader2 size={14}className="animate-spin"/>
                  Loading…
                </div>
              )}
            </div>

            {loadingLocationStock&&(
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {Array.from({length:3}).map((_,i)=>(
                  <Skeleton key={i}className="h-20 rounded-xl"/>
                ))}
              </div>
            )}

            {!loadingLocationStock&&filteredLocationAggregates.length===0&&(
              <div className="text-xs text-slate-500 py-2">
                No on-hand stock by location found. Check vw_material_stock_by_location or filters/search text.
              </div>
            )}

            {!loadingLocationStock&&filteredLocationAggregates.length>0&&(
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs max-h-[260px] overflow-auto pr-1">
                {filteredLocationAggregates.slice(0,9).map((loc)=>(
                  <div
                    key={loc.location_code||loc.location_uid}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 flex flex-col gap-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-900">
                          <MapPin size={11}className="text-slate-400"/>
                          <span>{loc.location_code||"Unknown location"}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">
                          {loc.location_name||loc.location_description||"-"}
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full border border-slate-200 bg-white text-slate-600">
                        {loc.location_type||"Area"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <div>
                        <div className="text-[10px] text-slate-500">On hand</div>
                        <div className="text-sm font-semibold text-slate-900">
                          {formatNumber(loc.total_qty||0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Containers</div>
                        <div className="text-sm font-semibold text-slate-900">
                          {formatNumber(loc.total_containers||0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Materials</div>
                        <div className="text-sm font-semibold text-slate-900">
                          {formatNumber(loc.material_count||0)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <div className="text-[10px] text-slate-500 truncate">
                        {loc.plant||"-"}{loc.area?` • ${loc.area}`:""}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {loc.last_movement_at?formatDateTime(loc.last_movement_at):"No recent move"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Filters + table */}
          <Card className="p-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <PackageSearch size={18}className="text-slate-600"/>
                <h3 className="text-sm font-semibold text-slate-900">
                  Material movements by lot
                </h3>
                <span className="text-[11px] text-slate-500">
                  Click a row to inspect full timeline.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-xs text-slate-600">
                  <Filter size={14}/>
                  Filters
                </div>
                <input
                  value={search}
                  onChange={(e)=>setSearch(e.target.value)}
                  placeholder="Search code, name, batch…"
                  className="text-xs px-2 py-1 rounded border border-slate-200 bg-white min-w-[160px]"
                />
                <select
                  value={statusFilter}
                  onChange={(e)=>setStatusFilter(e.target.value)}
                  className="text-xs px-2 py-1 rounded border border-slate-200 bg-white"
                >
                  {STATUS_OPTIONS.map((s)=>(
                    <option key={s.value}value={s.value}>{s.label}</option>
                  ))}
                </select>
                <select
                  value={movementFilter}
                  onChange={(e)=>setMovementFilter(e.target.value)}
                  className="text-xs px-2 py-1 rounded border border-slate-200 bg-white"
                >
                  <option value="">All moves</option>
                  {MOVEMENT_BUCKETS.map((b)=>(
                    <option key={b.value}value={b.value}>{b.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {loadingGrid&&(
              <div className="space-y-2">
                {Array.from({length:5}).map((_,i)=>(
                  <Skeleton key={i}className="h-10 rounded-lg"/>
                ))}
              </div>
            )}

            {!loadingGrid&&filteredGrid.length===0&&(
              <div className="text-xs text-slate-500 py-4 text-center">
                No materials found for this combination of timeframe and filters.
              </div>
            )}

            {!loadingGrid&&filteredGrid.length>0&&(
              <div className="border border-slate-100 rounded-lg overflow-hidden">
                <div className="hidden md:grid md:grid-cols-10 text-[11px] font-medium uppercase tracking-wide bg-slate-50 border-b border-slate-100 px-3 py-2 text-slate-500">
                  <div className="col-span-2">Material</div>
                  <div className="col-span-1">UOM</div>
                  <div className="col-span-1">Batches</div>
                  <div className="col-span-1">Status</div>
                  <div className="col-span-1">On hand</div>
                  <div className="col-span-1">Quarantine</div>
                  <div className="col-span-1">Last location</div>
                  <div className="col-span-2">Last movement</div>
                </div>
                <div className="divide-y divide-slate-100 max-h-[420px] overflow-auto">
                  {filteredGrid.map((row)=>(
                    <button
                      key={`${row.material_code}-${row.last_batch_no||"__"}`}
                      type="button"
                      onClick={()=>handleRowClick(row)}
                      className={[
                        "w-full text-left text-xs px-3 py-2 md:grid md:grid-cols-10 gap-2 hover:bg-blue-50/60 transition",
                        selectedMaterial&&selectedMaterial.material_code===row.material_code&&selectedMaterial.last_batch_no===row.last_batch_no
                          ?"bg-blue-50/80"
                          :"bg-white"
                      ].join(" ")}
                    >
                      {/* Material */}
                      <div className="md:col-span-2 flex flex-col">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900">
                          <span>{row.material_code||"-"}</span>
                          <span className="hidden sm:inline text-[10px] text-slate-500">
                            {row.last_batch_no?`Batch ${row.last_batch_no}`:""}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">
                          {row.material_name||"-"}
                        </div>
                      </div>

                      {/* UOM */}
                      <div className="md:col-span-1 flex items-center md:justify-start text-slate-700">
                        {row.uom||"-"}
                      </div>

                      {/* Batches */}
                      <div className="md:col-span-1 flex items-center">
                        {formatNumber(row.batch_count||1)}
                      </div>

                      {/* Status */}
                      <div className="md:col-span-1 flex items-center">
                        <span
                          className={[
                            "inline-flex items-center px-2 py-0.5 rounded-full border text-[10px]",
                            badgeClassForStatus(row.current_status)
                          ].join(" ")}
                        >
                          {row.current_status||"N/A"}
                        </span>
                      </div>

                      {/* On hand */}
                      <div className="md:col-span-1 flex items-center">
                        <span className="font-medium text-slate-900">
                          {formatNumber(row.qty_on_hand||0)}
                        </span>
                      </div>

                      {/* Quarantine */}
                      <div className="md:col-span-1 flex items-center">
                        <span className="text-amber-700">
                          {formatNumber(row.qty_quarantine||0)}
                        </span>
                      </div>

                      {/* Last location */}
                      <div className="md:col-span-1 flex items-center text-slate-700">
                        <MapPin size={12}className="mr-1 text-slate-400"/>
                        <span className="truncate">
                          {row.last_location||"-"}
                        </span>
                      </div>

                      {/* Last movement */}
                      <div className="md:col-span-2 flex flex-col md:flex-row md:items-center md:justify-between gap-1">
                        <div className="text-slate-700 flex items-center gap-1">
                          <Users size={12}className="text-slate-400"/>
                          <span className="truncate">
                            {row.last_handled_by||"-"}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateTime(row.last_moved_at)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error&&(
              <div className="mt-3 text-[11px] text-rose-600">
                {error}
              </div>
            )}
          </Card>

          {/* Movement distribution mini-cards */}
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Zap size={18}className="text-purple-600"/>
                <h3 className="text-sm font-semibold text-slate-900">
                  Movement distribution snapshot
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                <div className="flex items-center justify-between text-emerald-700 mb-1">
                  <span>Inbound receipts</span>
                </div>
                <div className="text-lg font-semibold text-emerald-900">
                  {formatNumber(summary?.movements_inbound||0)}
                </div>
                <div className="text-[11px] text-emerald-700/80">
                  Gate entry → GRN Posting
                </div>
              </div>
              <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
                <div className="flex items-center justify-between text-sky-700 mb-1">
                  <span>Internal moves</span>
                </div>
                <div className="text-lg font-semibold text-sky-900">
                  {formatNumber(summary?.movements_internal||0)}
                </div>
                <div className="text-[11px] text-sky-700/80">
                  Put-away, bin-to-bin, relocations
                </div>
              </div>
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                <div className="flex items-center justify-between text-indigo-700 mb-1">
                  <span>Issued to production</span>
                </div>
                <div className="text-lg font-semibold text-indigo-900">
                  {formatNumber(summary?.movements_issue||0)}
                </div>
                <div className="text-[11px] text-indigo-700/80">
                  Dispensing → Issue to Production
                </div>
              </div>
              <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3">
                <div className="flex items-center justify-between text-rose-700 mb-1">
                  <span>Returns / scrap</span>
                </div>
                <div className="text-lg font-semibold text-rose-900">
                  {formatNumber(summary?.movements_returns||0)}
                </div>
                <div className="text-[11px] text-rose-700/80">
                  Returned, scrapped, or rejected
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* RIGHT: Selected material details + lifecycle + movement story + Agentic AI */}
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <PackageSearch size={18}className="text-slate-700"/>
                <h3 className="text-sm font-semibold text-slate-900">
                  Selected material focus
                </h3>
              </div>
              {selectedMaterial&&(
                <span className={[
                  "inline-flex items-center px-2 py-0.5 rounded-full border text-[10px]",
                  badgeClassForStatus(selectedMaterial.current_status)
                ].join(" ")}
                >
                  {selectedMaterial.current_status||"N/A"}
                </span>
              )}
            </div>

            {!selectedMaterial&&(
              <div className="text-xs text-slate-500">
                Select any row on the left to see its details, lifecycle metrics, movement story, and feed the Agentic AI panel.
              </div>
            )}

            {selectedMaterial&&(
              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500 mb-1">Material</div>
                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                    <span>{selectedMaterial.material_code}</span>
                    {selectedMaterial.last_batch_no&&(
                      <span className="text-[10px] text-slate-500 border border-slate-200 rounded-full px-2 py-0.5">
                        Batch {selectedMaterial.last_batch_no}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {selectedMaterial.material_name||"-"}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2">
                    <div className="text-[11px] text-slate-500">On hand (view)</div>
                    <div className="text-sm font-semibold text-slate-900">
                      {formatNumber(selectedMaterial.qty_on_hand||0)}{" "}
                      <span className="text-[10px] text-slate-500">{selectedMaterial.uom||""}</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-100 bg-amber-50/70 p-2">
                    <div className="text-[11px] text-amber-700">Quarantine (view)</div>
                    <div className="text-sm font-semibold text-amber-900">
                      {formatNumber(selectedMaterial.qty_quarantine||0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MapPin size={11}className="text-slate-400"/>
                      Last location
                    </div>
                    <div className="text-[11px] text-slate-800">
                      {selectedMaterial.last_location||"-"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <User size={11}className="text-slate-400"/>
                      Last handled by
                    </div>
                    <div className="text-[11px] text-slate-800">
                      {selectedMaterial.last_handled_by||"-"}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2">
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <CalendarClock size={11}className="text-slate-400"/>
                      Last movement
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {timeframe==="lifetime"?"Lifetime view":activeTimeframeLabel}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-800">
                    {formatDateTime(selectedMaterial.last_moved_at)}
                  </div>
                </div>

                {/* Lifecycle metrics card */}
                <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-2">
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-[11px] text-indigo-700 flex items-center gap-1">
                      <BarChart3 size={11}className="text-indigo-500"/>
                      <span>Lifecycle metrics (batch)</span>
                    </div>
                    <div className="text-[10px] text-indigo-500">
                      {lifecycleLoading?"Loading…":lifecycleError?"":""}
                    </div>
                  </div>

                  {lifecycleError&&(
                    <div className="text-[11px] text-rose-600">
                      {lifecycleError}
                    </div>
                  )}

                  {!lifecycleLoading&&!lifecycleError&&lifecycle&&(
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span>Received after GRN</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.received_after_grn_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Quarantine</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.quarantine_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Picked for sampling</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.picked_for_sampling_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Sampling qty</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.sampling_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Returned after sampling</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.returned_after_sampling_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Picked for dispensing</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.picked_for_dispensing_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Dispensed qty</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.dispensed_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Relocated after dispensing</span>
                        <span className="font-semibold">
                          {formatNumber(lifecycle.relocated_after_dispensing_qty)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 col-span-2 border-t border-indigo-100 pt-1 mt-1">
                        <span className="text-emerald-700">Live qty (movement-based)</span>
                        <span className="font-semibold text-emerald-700">
                          {formatNumber(lifecycle.live_qty)}
                          {selectedMaterial.uom?` ${selectedMaterial.uom}`:""}
                        </span>
                      </div>
                    </div>
                  )}

                  {!lifecycleLoading&&!lifecycleError&&!lifecycle&&(
                    <div className="text-[11px] text-slate-500">
                      No lifecycle metrics found for this material/batch.
                    </div>
                  )}
                </div>

                {/* Movement story timeline */}
                <div className="rounded-lg border border-slate-100 bg-white p-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1 text-[11px] text-slate-600">
                      <Sparkles size={11}className="text-emerald-500"/>
                      <span>Movement story</span>
                    </div>
                    <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 overflow-hidden text-[10px]">
                      {["ALL","SAMPLING","DISPENSING"].map((scope)=>(
                        <button
                          key={scope}
                          type="button"
                          onClick={()=>setTimelineScope(scope)}
                          className={[
                            "px-2 py-0.5",
                            timelineScope===scope
                              ?"bg-emerald-600 text-white"
                              :"text-slate-600 hover:bg-slate-100"
                          ].join(" ")}
                        >
                          {scope==="ALL"?"All":scope==="SAMPLING"?"Sampling":"Dispensing"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {timelineLoading&&(
                    <div className="space-y-1">
                      {Array.from({length:3}).map((_,i)=>(
                        <Skeleton key={i}className="h-6 rounded-md"/>
                      ))}
                    </div>
                  )}

                  {!timelineLoading&&!timelineError&&sortedTimeline.length===0&&(
                    <div className="text-[11px] text-slate-500">
                      No movements found for this material in the selected window/scope.
                    </div>
                  )}

                  {!timelineLoading&&timelineError&&(
                    <div className="text-[11px] text-rose-600">
                      {timelineError}
                    </div>
                  )}

                  {!timelineLoading&&!timelineError&&sortedTimeline.length>0&&(
                    <div className="space-y-1 max-h-40 overflow-auto pr-1">
                      {sortedTimeline.map((r)=>(
                        <div
                          key={r.id}
                          className="rounded-md border border-slate-100 bg-slate-50/70 px-2 py-1.5 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-slate-900">
                              {r.event_type||"-"}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {formatDateTime(r.event_at||r.created_at)}
                            </span>
                          </div>
                          <div className="text-slate-700">
                            {r.from_location||"—"} → {r.to_location||"—"}
                          </div>
                          <div className="text-slate-700">
                            Qty: {r.qty!=null?r.qty:"—"}{" "}
                            {r.container_count!=null?`• Ctn: ${r.container_count}`:""}
                          </div>
                          {(r.movement_reason||r.movement_note||r.done_by)&&(
                            <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-slate-500">
                              {r.movement_reason&&(
                                <span>Reason: {r.movement_reason}</span>
                              )}
                              {r.movement_note&&(
                                <span>Note: {r.movement_note}</span>
                              )}
                              {r.done_by&&(
                                <span>By: {r.done_by}</span>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>

          {/* Agentic AI panel */}
          <Card className="p-0 overflow-hidden">
            <div className="border-b border-slate-100 px-3 py-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16}className="text-emerald-600"/>
                <span className="text-xs font-semibold text-slate-900">
                  Agentic AI – Material insights
                </span>
              </div>
            </div>

            <div className="h-[320px]">
              <AgenticAssistantPanel
                context={{
                  screen:"MaterialIntelligence",
                  timeframe,
                  material_code:selectedMaterial?.material_code||null,
                  material_name:selectedMaterial?.material_name||null,
                  last_status:selectedMaterial?.current_status||null,
                  last_location:selectedMaterial?.last_location||null
                }}
                initialPrompt={
                  selectedMaterial
                    ?`You are assisting on pharma material analytics. Focus on material ${selectedMaterial.material_code} (${selectedMaterial.material_name||"name N/A"}). Summarize key risks, movement patterns in ${activeTimeframeLabel}, and how received/ sampling / dispensing / live qty look for this batch.`
                    :"You are assisting on pharma material analytics. Give a short overview of how this dashboard can be used daily, weekly, and monthly by QA, Warehouse, and Production."
                }
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default MaterialIntelligence;
