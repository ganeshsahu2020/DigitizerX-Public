// src/components/submodules/weighingbalance/dailyverificationlog/DailyVerificationLogExplorer.jsx
import React,{useEffect,useMemo,useState}from "react";
import {
  Search,
  Filter,
  RefreshCw,
  CalendarClock,
  User,
  CheckCircle2,
  XCircle,
  Clock3,
  ListChecks,
  ChevronRight,
  Scale
}from "lucide-react";

import {supabase}from "../../../../utils/supabaseClient"; // 🔁 adjust path if needed
import {Card,CardHeader,CardTitle,CardContent}from "../../../ui/card";
import Button from "../../../ui/button";
import Input from "../../../ui/input";
import {Skeleton}from "../../../ui/skeleton";
// If you already have a Badge component, use that; else you can replace with a simple span
// import {Badge} from "../../../ui/badge";

const STATUS_COLORS={
  VERIFIED:"bg-emerald-100 text-emerald-700 border-emerald-300",
  PENDING:"bg-amber-100 text-amber-700 border-amber-300",
  REJECTED:"bg-rose-100 text-rose-700 border-rose-300"
};

const quickRanges=[
  {id:"7d",label:"Last 7 days",days:7},
  {id:"30d",label:"Last 30 days",days:30},
  {id:"90d",label:"Last 90 days",days:90}
];

const safeParseJson=(raw)=>{
  if(!raw)return null;
  try{
    if(typeof raw==="object")return raw;
    let v=raw;
    if(typeof v!=="string")v=String(v);
    let parsed=JSON.parse(v);
    if(typeof parsed==="string"){
      try{
        parsed=JSON.parse(parsed);
      }catch(e){
        return parsed;
      }
    }
    return parsed;
  }catch(e){
    try{
      const cleaned=String(raw).replace(/^"+|"+$/g,"");
      return JSON.parse(cleaned);
    }catch(e2){
      console.error("Failed to parse JSON field",raw);
      return null;
    }
  }
};

const formatDate=(value)=>{
  if(!value)return "-";
  const d=new Date(value);
  if(Number.isNaN(d.getTime()))return String(value);
  return d.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"2-digit"});
};

const formatDateTime=(value)=>{
  if(!value)return "-";
  const d=new Date(value);
  if(Number.isNaN(d.getTime()))return String(value);
  return d.toLocaleString(undefined,{
    year:"numeric",
    month:"short",
    day:"2-digit",
    hour:"2-digit",
    minute:"2-digit"
  });
};

const buildMonthKey=(value)=>{
  const d=new Date(value);
  if(Number.isNaN(d.getTime()))return "Unknown";
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
};

const monthLabel=(key)=>{
  if(key==="Unknown")return "Unknown";
  const [y,m]=key.split("-");
  const d=new Date(Number(y),Number(m)-1,1);
  return d.toLocaleDateString(undefined,{year:"numeric",month:"long"});
};

/**
 * Optional props:
 *  - balanceId: pre-filter to a single balance_id
 *  - balanceCode: just used in the header for context (BAL-003 etc.)
 */
const DailyVerificationLogExplorer=({balanceId=null,balanceCode=null})=>{
  const [runs,setRuns]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(null);

  const [statusFilter,setStatusFilter]=useState("ALL");
  const [emailFilter,setEmailFilter]=useState("");
  const [searchText,setSearchText]=useState("");
  const [fromDate,setFromDate]=useState("");
  const [toDate,setToDate]=useState("");
  const [activeQuickRange,setActiveQuickRange]=useState("30d");

  const [selectedRunId,setSelectedRunId]=useState(null);

  const loadRuns=async()=>{
    setLoading(true);
    setError(null);
    try{
      let query=supabase
        .from("vw_daily_verification_log")
        .select("*")
        .order("date",{ascending:false})
        .limit(500);

      if(balanceId){
        query=query.eq("balance_id",balanceId);
      }

      if(statusFilter!=="ALL"){
        query=query.eq("verification_status",statusFilter);
      }

      if(fromDate){
        query=query.gte("date",fromDate);
      }

      if(toDate){
        query=query.lte("date",toDate);
      }

      if(emailFilter){
        query=query.ilike("user_email",`%${emailFilter}%`);
      }

      const {data,error:dbError}=await query;
      if(dbError)throw dbError;

      setRuns(data||[]);
      if(data&&data.length>0){
        setSelectedRunId(data[0].id);
      }else{
        setSelectedRunId(null);
      }
    }catch(e){
      console.error("Failed to load verification log",e);
      setError(e.message||"Failed to load log");
    }finally{
      setLoading(false);
    }
  };

  const applyQuickRange=(id)=>{
    setActiveQuickRange(id);
    const opt=quickRanges.find((r)=>r.id===id);
    if(!opt){
      setFromDate("");
      setToDate("");
      return;
    }
    const now=new Date();
    const from=new Date(now);
    from.setDate(now.getDate()-opt.days);
    const toIso=now.toISOString().slice(0,10);
    const fromIso=from.toISOString().slice(0,10);
    setFromDate(fromIso);
    setToDate(toIso);
  };

  useEffect(()=>{
    // default quick range on first mount
    if(!fromDate&&!toDate){
      applyQuickRange("30d");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  useEffect(()=>{
    loadRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[balanceId,statusFilter,fromDate,toDate,emailFilter]);

  const filteredRuns=useMemo(()=>{
    if(!searchText)return runs;
    const t=searchText.toLowerCase();
    return runs.filter((r)=>{
      return (
        (r.balance_balance_id&&r.balance_balance_id.toLowerCase().includes(t))||
        (r.balance_description&&r.balance_description.toLowerCase().includes(t))||
        (r.department&&r.department.toLowerCase().includes(t))||
        (r.area&&r.area.toLowerCase().includes(t))||
        (r.user_email&&r.user_email.toLowerCase().includes(t))||
        (r.verifier_email&&r.verifier_email.toLowerCase().includes(t))
      );
    });
  },[runs,searchText]);

  const groupedByMonth=useMemo(()=>{
    const acc={};
    filteredRuns.forEach((run)=>{
      const key=buildMonthKey(run.date);
      if(!acc[key])acc[key]=[];
      acc[key].push(run);
    });
    const entries=Object.entries(acc);
    entries.sort((a,b)=>{
      if(a[0]==="Unknown")return 1;
      if(b[0]==="Unknown")return -1;
      return a[0]<b[0]?1:-1;
    });
    return entries;
  },[filteredRuns]);

  const selectedRun=useMemo(()=>{
    if(!selectedRunId||!runs.length)return null;
    return runs.find((r)=>r.id===selectedRunId)||runs[0]||null;
  },[runs,selectedRunId]);

  const parsedChecklist=useMemo(()=>{
    if(!selectedRun)return [];
    const parsed=safeParseJson(selectedRun.checklist);
    return Array.isArray(parsed)?parsed:[];
  },[selectedRun]);

  const parsedStandards=useMemo(()=>{
    if(!selectedRun)return [];
    const parsed=safeParseJson(selectedRun.standard_weights);
    return Array.isArray(parsed)?parsed:[];
  },[selectedRun]);

  const parsedResults=useMemo(()=>{
    if(!selectedRun)return [];
    const parsed=safeParseJson(selectedRun.verification_results);
    return Array.isArray(parsed)?parsed:[];
  },[selectedRun]);

  const statusBadgeClass=(status)=>{
    const base="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium";
    const extra=STATUS_COLORS[status]||"bg-slate-100 text-slate-700 border-slate-300";
    return `${base} ${extra}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="border border-slate-200 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <ListChecks className="h-4 w-4" />
              Daily Verification Log
              {balanceCode&&(
                <span className="ml-2 text-xs font-normal text-slate-500">
                  Balance {balanceCode}
                </span>
              )}
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              Per-run history from <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">
              vw_daily_verification_log
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-500">
              <CalendarClock className="h-3 w-3" />
              <span>Date range</span>
            </div>
            <div className="flex items-center gap-1">
              <Input
                type="date"
                value={fromDate}
                onChange={(e)=>{setFromDate(e.target.value);setActiveQuickRange("");}}
                className="h-8 w-[7.5rem] text-xs"
              />
              <span className="px-1 text-[10px] text-slate-400">to</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e)=>{setToDate(e.target.value);setActiveQuickRange("");}}
                className="h-8 w-[7.5rem] text-xs"
              />
            </div>
            <div className="hidden sm:flex items-center gap-1">
              {quickRanges.map((r)=>(
                <button
                  key={r.id}
                  type="button"
                  onClick={()=>applyQuickRange(r.id)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] ${
                    activeQuickRange===r.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={loadRuns}
              className="h-8 w-8"
              title="Refresh"
            >
              <RefreshCw className={`h-3 w-3 ${loading?"animate-spin":""}`} />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px] max-w-[260px]">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchText}
                onChange={(e)=>setSearchText(e.target.value)}
                placeholder="Search balance, location, remarks..."
                className="pl-7 h-8 text-xs"
              />
            </div>

            <div className="relative min-w-[160px]">
              <User className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={emailFilter}
                onChange={(e)=>setEmailFilter(e.target.value)}
                placeholder="Operator / QA email"
                className="pl-7 h-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-1">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e)=>setStatusFilter(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="ALL">All statuses</option>
                <option value="VERIFIED">Verified</option>
                <option value="PENDING">Pending</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>

            <div className="ml-auto text-[11px] text-slate-500 flex items-center gap-1">
              <span>{filteredRuns.length}</span>
              <span>runs</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
        {/* Left: Monthly grouped run list */}
        <Card className="border border-slate-200 shadow-sm">
          <CardHeader className="py-3">
            <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Clock3 className="h-4 w-4" />
              Run History
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {loading&&(
              <div className="space-y-2">
                {[0,1,2,3,4].map((i)=>(
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            )}
            {!loading&&error&&(
              <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {error}
              </div>
            )}
            {!loading&&!error&&groupedByMonth.length===0&&(
              <div className="text-xs text-slate-500 py-4 text-center">
                No runs found for the selected filters.
              </div>
            )}

            {!loading&&!error&&groupedByMonth.length>0&&(
              <div className="max-h-[420px] overflow-auto pr-1 space-y-3">
                {groupedByMonth.map(([monthKey,monthRuns])=>(
                  <div key={monthKey} className="border border-slate-100 rounded-lg overflow-hidden bg-slate-50/60">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100/80 border-b border-slate-200">
                      <div className="text-[11px] font-semibold text-slate-700">
                        {monthLabel(monthKey)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {monthRuns.length} run{monthRuns.length>1?"s":""}
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100 bg-white">
                      {monthRuns.map((run)=>(
                        <button
                          key={run.id}
                          type="button"
                          onClick={()=>setSelectedRunId(run.id)}
                          className={`w-full text-left px-3 py-2.5 flex items-start gap-3 text-xs hover:bg-slate-50 ${
                            selectedRunId===run.id?"bg-slate-100/80":""
                          }`}
                        >
                          <div className="mt-0.5 min-w-[68px] text-[11px] font-mono text-slate-600">
                            {formatDate(run.date)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="font-semibold text-slate-800 truncate">
                                {run.balance_balance_id||"—"}{" "}
                                <span className="font-normal text-[11px] text-slate-500">
                                  {run.balance_description}
                                </span>
                              </div>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              {(run.department||run.area)&&(
                                <span className="truncate">
                                  {run.department||"-"}{" "}
                                  {run.area?`/ ${run.area}`:""}
                                </span>
                              )}
                              {run.user_email&&(
                                <span className="truncate">
                                  • Operator: {run.user_email}
                                </span>
                              )}
                              {run.verifier_email&&(
                                <span className="truncate">
                                  • QA: {run.verifier_email}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className={statusBadgeClass(run.verification_status)}>
                              {run.verification_status||"—"}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Selected run detail */}
        <Card className="border border-slate-200 shadow-sm">
          <CardHeader className="py-3">
            <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Scale className="h-4 w-4" />
              Run Details
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-1 space-y-3 text-xs">
            {!selectedRun&&(
              <div className="text-xs text-slate-500 py-4 text-center">
                Select a run from the list to view full details.
              </div>
            )}

            {selectedRun&&(
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border border-slate-100 rounded-md px-3 py-2 bg-slate-50/60">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-slate-500 mb-0.5">
                      {selectedRun.balance_balance_id||"Balance"}
                    </div>
                    <div className="font-semibold text-slate-800">
                      {selectedRun.balance_description||"-"}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Capacity {selectedRun.balance_capacity||"-"} • Model {selectedRun.balance_model||"-"}
                    </div>
                    {(selectedRun.department||selectedRun.area)&&(
                      <div className="text-[11px] text-slate-500">
                        {selectedRun.department||"-"} {selectedRun.area?`/ ${selectedRun.area}`:""}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={statusBadgeClass(selectedRun.verification_status)}>
                      {selectedRun.verification_status||"—"}
                    </span>
                    <div className="text-[11px] text-slate-500 flex flex-col items-end">
                      <span>Run date: {formatDate(selectedRun.date)}</span>
                      <span>Created: {formatDateTime(selectedRun.created_at)}</span>
                      {selectedRun.updated_at&&(
                        <span>Updated: {formatDateTime(selectedRun.updated_at)}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {/* Operators / QA */}
                  <div className="border border-slate-100 rounded-md px-3 py-2">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 mb-1.5">
                      <User className="h-3.5 w-3.5" />
                      Personnel
                    </div>
                    <div className="space-y-0.5 text-[11px] text-slate-600">
                      <div>
                        Operator:{" "}
                        <span className="font-medium text-slate-800">
                          {selectedRun.user_email||"-"}
                        </span>
                      </div>
                      <div>
                        QA / Verifier:{" "}
                        <span className="font-medium text-slate-800">
                          {selectedRun.verifier_email||"-"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Checklist */}
                  <div className="border border-slate-100 rounded-md px-3 py-2">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 mb-1.5">
                      <ListChecks className="h-3.5 w-3.5" />
                      Pre-use Checklist
                    </div>
                    {parsedChecklist&&parsedChecklist.length>0?(
                      <div className="max-h-40 overflow-auto border border-slate-100 rounded-md">
                        <table className="w-full text-[11px]">
                          <thead className="bg-slate-50">
                            <tr className="text-left text-slate-500">
                              <th className="px-2 py-1 font-medium w-1/2">Checkpoint</th>
                              <th className="px-2 py-1 font-medium w-[70px]">Status</th>
                              <th className="px-2 py-1 font-medium">Remarks</th>
                              <th className="px-2 py-1 font-medium w-[40px]">Init.</th>
                            </tr>
                          </thead>
                          <tbody>
                            {parsedChecklist.map((c,idx)=>(
                              <tr key={`${c.checkpoint||idx}-${idx}`} className="border-t border-slate-100">
                                <td className="px-2 py-1 align-top text-slate-700">
                                  {c.checkpoint||"-"}
                                </td>
                                <td className="px-2 py-1 align-top">
                                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-700">
                                    {c.status||"-"}
                                  </span>
                                </td>
                                <td className="px-2 py-1 align-top text-slate-600">
                                  {c.remarks||"-"}
                                </td>
                                <td className="px-2 py-1 align-top text-slate-600">
                                  {c.initials||"-"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ):(
                      <div className="text-[11px] text-slate-500">
                        No checklist captured for this run.
                      </div>
                    )}
                  </div>

                  {/* Standards & Results */}
                  <div className="border border-slate-100 rounded-md px-3 py-2">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                        <Scale className="h-3.5 w-3.5" />
                        Weight Sets & Results
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-500">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Pass / Fail by tolerance</span>
                      </div>
                    </div>

                    {parsedResults&&parsedResults.length>0?(
                      <div className="max-h-44 overflow-auto border border-slate-100 rounded-md">
                        <table className="w-full text-[11px]">
                          <thead className="bg-slate-50">
                            <tr className="text-left text-slate-500">
                              <th className="px-2 py-1 font-medium w-[70px]">Std wt</th>
                              <th className="px-2 py-1 font-medium w-[80px]">Captured</th>
                              <th className="px-2 py-1 font-medium w-[90px]">Range</th>
                              <th className="px-2 py-1 font-medium w-[60px]">Result</th>
                              <th className="px-2 py-1 font-medium">Remarks</th>
                            </tr>
                          </thead>
                          <tbody>
                            {parsedResults.map((r,idx)=>(
                              <tr key={`res-${idx}`} className="border-t border-slate-100">
                                <td className="px-2 py-1 align-top font-mono text-slate-700">
                                  {r.standard_weight??"-"}
                                </td>
                                <td className="px-2 py-1 align-top font-mono text-slate-700">
                                  {r.capturedWeight??"-"}
                                </td>
                                <td className="px-2 py-1 align-top text-[10px] text-slate-600">
                                  {r.min_operating_range!=null&&r.max_operating_range!=null?(
                                    <span>
                                      {r.min_operating_range} – {r.max_operating_range}
                                    </span>
                                  ):"-"}
                                </td>
                                <td className="px-2 py-1 align-top">
                                  <span className={statusBadgeClass(r.result==="Pass"?"VERIFIED":"REJECTED")}>
                                    {r.result||"-"}
                                  </span>
                                </td>
                                <td className="px-2 py-1 align-top text-slate-600">
                                  {r.remarks||"-"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ):(
                      <div className="text-[11px] text-slate-500">
                        No weight verification rows captured for this run.
                      </div>
                    )}
                  </div>

                  {/* Raw JSON (debug / GMP evidence) */}
                  <div className="border border-slate-100 rounded-md px-3 py-2 bg-slate-50/70">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 mb-1.5">
                      <CodeIcon />
                      Raw JSON (audit/debug)
                    </div>
                    <div className="max-h-36 overflow-auto text-[10px] font-mono text-slate-700 bg-slate-900/95 text-slate-100 rounded-md p-2">
                      <pre className="whitespace-pre-wrap">
                        {JSON.stringify(
                          {
                            checklist:selectedRun.checklist,
                            standard_weights:selectedRun.standard_weights,
                            verification_results:selectedRun.verification_results
                          },
                          null,
                          2
                        )}
                      </pre>
                    </div>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

// tiny inline icon so we don't depend on extra imports
const CodeIcon=()=>(  
  <svg
    aria-hidden="true"
    className="h-3 w-3 text-slate-500"
    viewBox="0 0 24 24"
    fill="none"
  >
    <path
      d="M9 18L4 13L9 8M15 18L20 13L15 8"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default DailyVerificationLogExplorer;
