// src/components/Dashboard.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import {useSearchParams,useNavigate}from"react-router-dom";
import {
  Search,ClipboardList,Layers,AlertCircle,Clock,Link as LinkIcon,Sparkles,ShieldCheck,Gauge,CheckCircle2
}from"lucide-react";

import {useAuth}from"../contexts/AuthContext";
import {useAlerts}from"../contexts/AlertContext";
import {readPlcTag,GATEWAY_BASE}from"../lib/plcClient";
import {supabase}from"../utils/supabaseClient";

import InboundPOFlow from"./InboundPOFlow";
import {Alert,AlertDescription,AlertTitle as AlertTitleComponent}from"./ui/alert";
import {Button}from"./ui/button";
import {Card,CardContent,CardHeader,CardTitle}from"./ui/card";
import {Skeleton}from"./ui/skeleton";

/* ------- tiny local 'recent POs' store ------- */
const RECENT_KEY="mflow.recent";
const getRecents=()=>{
  try{return JSON.parse(localStorage.getItem(RECENT_KEY)||"[]");}catch{return[];}
};
const pushRecent=(po)=>{
  try{
    const r=getRecents().filter((x)=>x!==po);
    r.unshift(po);
    localStorage.setItem(RECENT_KEY,JSON.stringify(r.slice(0,6)));
  }catch{}
};

/* ✅ Hard timeout wrapper so dashboards never hang */
const withTimeout=(p,ms,label="request")=>{
  return new Promise((resolve,reject)=>{
    const tid=setTimeout(()=>{
      const e=new Error(`${label} timed out after ${ms}ms`);
      e.name="TimeoutError";
      reject(e);
    },ms);
    Promise.resolve(p)
      .then((v)=>{clearTimeout(tid);resolve(v);})
      .catch((e)=>{clearTimeout(tid);reject(e);});
  });
};

function StatusLegend(){
  return(
    <div className="rounded-xl mb-6 shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-5 md:px-7 py-5 flex flex-wrap items-center gap-3">
        <div className="text-xl md:text-2xl font-semibold tracking-tight">
          Material Tracking Flow
        </div>
        <div className="flex items-center gap-2 ml-auto flex-wrap">
          <span className="text-blue-900 bg-white/95 px-2.5 py-1 rounded-full text-xs font-medium">
            Open
          </span>
          <span className="text-amber-900 bg-white/95 px-2.5 py-1 rounded-full text-xs font-medium">
            In-Process
          </span>
          <span className="text-green-900 bg-white/95 px-2.5 py-1 rounded-full text-xs font-medium">
            Completed/Posted
          </span>
          <span className="text-slate-900 bg-white/95 px-2.5 py-1 rounded-full text-xs font-medium">
            Closed
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------- compact live balance widget ------- */
const TAG_NET_WEIGHT="BALANCE_NET_WEIGHT";

function BalanceMiniCard(){
  const [value,setValue]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(null);
  const [enabled,setEnabled]=useState(false);

  useEffect(()=>{
    let alive=true;
    const timer=window.setTimeout(()=>{
      if(alive) setEnabled(true);
    },400);

    return()=>{
      alive=false;
      window.clearTimeout(timer);
    };
  },[]);

  const handleRead=useCallback(async()=>{
    try{
      setLoading(true);
      setError(null);
      const res=await withTimeout(
        readPlcTag(TAG_NET_WEIGHT,{userId:"dashboard-widget",userName:"Dashboard"}),
        3000,
        "readPlcTag"
      );
      setValue(res?.value??null);
    }catch(err){
      setError(err?.message||"Read failed");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    if(!enabled) return;
    handleRead();
  },[enabled,handleRead]);

  return(
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-lg border border-slate-200 bg-white">
      <div className="flex-1">
        <div className="text-[11px] uppercase text-slate-500 flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5 text-blue-500"/>
          <span>Balance live weight</span>
        </div>
        <div className="mt-1 text-lg font-semibold text-slate-900">
          {value??"—"}
          <span className="ml-1 text-xs font-normal text-slate-500">kg</span>
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500">
          Tag: <span className="font-mono">{TAG_NET_WEIGHT}</span>
        </div>
      </div>
      <div className="flex flex-col items-stretch gap-1">
        <Button size="sm" onClick={handleRead} disabled={loading}>
          {loading?"Reading...":"Refresh"}
        </Button>
        {error?(
          <div className="text-[10px] text-red-600 max-w-[180px]">
            {error}
          </div>
        ):null}
      </div>
    </div>
  );
}

/* ------- EBR process KPIs from vw_dx_ebr_process_kpis ------- */
function EBRProcessKpiWidget(){
  const [kpi,setKpi]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(null);
  const [enabled,setEnabled]=useState(false);

  useEffect(()=>{
    let alive=true;
    const timer=window.setTimeout(()=>{
      if(alive) setEnabled(true);
    },250);

    return()=>{
      alive=false;
      window.clearTimeout(timer);
    };
  },[]);

  useEffect(()=>{
    let alive=true;

    const load=async()=>{
      if(!enabled) return;

      try{
        setLoading(true);
        setError(null);

        const q=supabase
          .from("vw_dx_ebr_process_kpis")
          .select("*")
          .limit(1);

        const r=await withTimeout(q,3000,"select.vw_dx_ebr_process_kpis");
        if(r?.error) throw r.error;

        if(alive){
          setKpi((r?.data&&r.data[0])||null);
        }
      }catch(e){
        if(alive){
          setError(e?.message||"Failed to load EBR process KPIs");
          setKpi(null);
        }
      }finally{
        if(alive) setLoading(false);
      }
    };

    load();
    return()=>{alive=false;};
  },[enabled]);

  const cardsData=useMemo(()=>{
    const traceabilityPct=kpi?Number(kpi.traceability_pct)||0:0;
    const cleaningPct=kpi?Number(kpi.cleaning_readiness_pct)||0:0;
    const gmpPct=kpi?Number(kpi.gmp_compliance_pct)||0:0;

    return[
      {
        key:"traceability",
        label:"Material Traceability",
        pct:traceabilityPct,
        detail:kpi?`${kpi.fully_traceable_lots}/${kpi.total_lots} lots fully traceable`:"Waiting for genealogy",
        icon:Layers
      },
      {
        key:"cleaning",
        label:"Cleaning Readiness",
        pct:cleaningPct,
        detail:kpi?`${kpi.equipments_ready}/${kpi.total_equipments} equipment ready`:"Waiting for cleaning data",
        icon:Gauge
      },
      {
        key:"gmp",
        label:"GMP Compliance",
        pct:gmpPct,
        detail:kpi?`${kpi.gmp_ok_orders}/${kpi.total_orders} orders GMP-ok`:"Waiting for journey data",
        icon:ShieldCheck
      }
    ];
  },[kpi]);

  if(error){
    return(
      <Card className="mb-6 border-amber-200 bg-amber-50">
        <CardContent className="py-3">
          <div className="text-[11px] text-amber-800">
            KPI snapshot not available right now: {error}
          </div>
        </CardContent>
      </Card>
    );
  }

  return(
    <Card className="mb-6 shadow-sm">
      <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-sm font-semibold text-slate-800">
            EBR Process Compliance Snapshot
          </CardTitle>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Material traceability, equipment cleaning readiness, and GMP compliance from live EBR data.
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600"/>
          {loading?"Loading KPIs...":"Latest snapshot"}
        </div>
      </CardHeader>
      <CardContent className="pt-1">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {cardsData.map((c)=>(
            <div
              key={c.key}
              className="border rounded-lg px-3 py-2 bg-white flex flex-col gap-1"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <c.icon className="h-4 w-4 text-blue-600"/>
                  <div className="text-[11px] uppercase text-slate-500">
                    {c.label}
                  </div>
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {loading?"—":`${Math.max(0,Math.min(100,c.pct)).toFixed(1)}%`}
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500"
                  style={{width:loading?"0%":`${Math.max(0,Math.min(100,c.pct))}%`}}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                {loading?"Waiting for latest metrics...":c.detail}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const Dashboard=()=>{
  const {session,role}=useAuth();
  const {alerts}=useAlerts();
  const alertCount=alerts?.length||0;

  const navigate=useNavigate();
  const [searchParams,setSearchParams]=useSearchParams();

  const [input,setInput]=useState("");
  const [poNo,setPoNo]=useState("");
  const [recents,setRecents]=useState(getRecents());
  const [showHeavy,setShowHeavy]=useState(false);

  useEffect(()=>{
    const timer=window.setTimeout(()=>{
      setShowHeavy(true);
    },150);
    return()=>window.clearTimeout(timer);
  },[]);

  useEffect(()=>{
    const qp=searchParams.get("po");
    if(qp&&!poNo){
      const v=String(qp||"").trim();
      if(!v) return;
      setInput(v);
      setPoNo(v);
      pushRecent(v);
      setRecents(getRecents());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  const handleSubmit=(e)=>{
    e?.preventDefault?.();
    const v=String(input||"").trim();
    if(!v) return;

    setPoNo(v);
    pushRecent(v);
    setRecents(getRecents());

    const next=new URLSearchParams(searchParams);
    next.set("po",v);
    setSearchParams(next,{replace:true});
  };

  const clearPo=()=>{
    setPoNo("");
    setInput("");

    const next=new URLSearchParams(searchParams);
    next.delete("po");
    setSearchParams(next,{replace:true});
  };

  const copyLink=async()=>{
    try{
      if(!poNo) return;
      const url=new URL(window.location.href);
      url.searchParams.set("po",poNo);
      await navigator.clipboard.writeText(url.toString());
    }catch{}
  };

  const showingTokens=useMemo(()=>(poNo?[poNo]:[]),[poNo]);
  const userEmail=session?.user?.email||"—";

  return(
    <div className="container mx-auto pb-6">
      <StatusLegend/>

      {import.meta.env.DEV?(
        <div className="text-[11px] text-slate-500 mb-2">
          PLC Gateway: <code>{GATEWAY_BASE||"(not configured)"}</code>
        </div>
      ):null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        <Card className="border-blue-100">
          <CardContent className="py-4">
            <div className="text-[11px] uppercase text-slate-500">Signed in as</div>
            <div className="text-sm flex items-center gap-2 mt-1">
              <ClipboardList className="h-4 w-4 text-blue-600"/>
              <span className="font-medium">{userEmail}</span>
            </div>
            <div className="text-xs mt-1 text-slate-600 flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-600"/> Role: <b>{role||"N/A"}</b>
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-100">
          <CardContent className="py-4">
            <div className="text-[11px] uppercase text-slate-500">Alerts</div>
            <div className="text-2xl font-semibold leading-none mt-1">{alertCount}</div>
            <div className="text-xs text-slate-600 mt-1 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600"/> Upcoming stamping reminders
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-100">
          <CardContent className="py-4">
            <div className="text-[11px] uppercase text-slate-500">Last viewed PO</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {recents.length?recents.map((po)=>(
                <button
                  key={po}
                  type="button"
                  className="px-2 py-1 text-xs rounded-md border bg-white hover:bg-slate-50"
                  onClick={()=>{
                    setInput(po);
                    setPoNo(po);
                    const next=new URLSearchParams(searchParams);
                    next.set("po",po);
                    setSearchParams(next,{replace:true});
                  }}
                >
                  {po}
                </button>
              )):(
                <span className="text-sm text-slate-500">—</span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {showHeavy?(
        <EBRProcessKpiWidget/>
      ):(
        <Card className="mb-6 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-slate-800">
              EBR Process Compliance Snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-1">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {Array.from({length:3}).map((_,i)=>(
                <div key={i} className="border rounded-lg px-3 py-2 bg-white">
                  <Skeleton className="h-4 w-28 mb-2"/>
                  <Skeleton className="h-4 w-16 mb-2"/>
                  <Skeleton className="h-2 w-full mb-2"/>
                  <Skeleton className="h-3 w-40"/>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-6">
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-xl font-semibold text-blue-800">
                Dashboard
              </CardTitle>
              <div className="flex items-center gap-2 flex-wrap">
                <Button onClick={()=>navigate("/dashboard")} className="px-3 py-1">
                  Dashboard
                </Button>

                <Button
                  onClick={()=>navigate("/dashboard/factory-3d")}
                  className="px-3 py-1 bg-indigo-600 text-white hover:bg-indigo-500"
                >
                  Factory 3D
                </Button>

                <Button
                  onClick={()=>navigate("/dashboard/environment-event-logbook")}
                  className="px-3 py-1 bg-amber-600 text-white hover:bg-amber-500"
                >
                  Event Logbook
                </Button>

                <Button
                  onClick={()=>navigate("/dashboard/environment-monitor-audit")}
                  className="px-3 py-1 bg-sky-700 text-white hover:bg-sky-600"
                >
                  Monitor Audit
                </Button>

                <Button
                  onClick={()=>navigate("/dashboard/environment-investigation/demo")}
                  className="px-3 py-1 bg-violet-700 text-white hover:bg-violet-600"
                >
                  Investigation
                </Button>
                                
                {import.meta.env.DEV?(
                  <Button
                    onClick={()=>navigate("/dashboard/agentic-tools")}
                    className="px-3 py-1 bg-emerald-600 text-white hover:bg-emerald-500"
                  >
                    Agentic Tools
                  </Button>
                ):null}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {alertCount>0?(
              <Alert variant="warning" className="mb-2">
                <AlertCircle className="h-4 w-4"/>
                <AlertTitleComponent>Upcoming Stamping Alerts</AlertTitleComponent>
                <AlertDescription>
                  <ul className="list-disc ml-5 text-sm">
                    {(alerts||[]).map((a)=>(
                      <li key={a.id}>
                        <strong>[{a.source}]</strong> {a.weightbox_id}{" "}
                        {a.standard_weight_id?`- ${a.standard_weight_id}`:""}{" "}
                        {a.area?`- ${a.area}`:""} - Due in {a.days_left} days ({a.due_on})
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            ):null}

            <form onSubmit={handleSubmit} className="sticky top-3 z-10">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-blue-600 pointer-events-none"/>
                <input
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  autoCapitalize="characters"
                  placeholder="Enter PO (e.g. MFI/25/PO/00069)"
                  className="w-full pl-10 pr-40 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-sm"
                  value={input}
                  onChange={(e)=>setInput(e.target.value)}
                  aria-label="Search PO"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-2">
                  <Button type="button" variant="secondary" onClick={copyLink} disabled={!poNo}>
                    <LinkIcon className="h-4 w-4 mr-1"/> Link
                  </Button>
                  {poNo?(
                    <Button type="button" variant="secondary" onClick={clearPo}>
                      Clear
                    </Button>
                  ):null}
                  <Button type="submit" disabled={!input.trim()} className="px-4">
                    View
                  </Button>
                </div>
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                <Clock className="h-3.5 w-3.5"/> Tip: Deep-link with <code>?po=PO_NUMBER</code> in the URL.
              </div>
            </form>

            <Card className="bg-gray-50 shadow-sm">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold text-slate-800">
                    Inbound Process Flow
                  </h3>
                  <div className="text-[11px] inline-flex items-center gap-1 px-2 py-1 rounded-full border bg-white">
                    <Sparkles size={12}/> Live view
                  </div>
                </div>

                {!poNo?(
                  <div className="space-y-3">
                    <Skeleton className="h-[44px] w-56 rounded"/>
                    <Skeleton className="h-[52vh] w-full rounded"/>
                    <div className="mt-3 text-xs text-slate-600">
                      Enter a PO above to view its flow.
                    </div>
                  </div>
                ):showHeavy?(
                  <InboundPOFlow poNo={poNo} stageHeightVh={52} autoFetch/>
                ):(
                  <div className="space-y-3">
                    <Skeleton className="h-[52vh] w-full rounded"/>
                    <div className="text-xs text-slate-600">
                      Preparing inbound flow...
                    </div>
                  </div>
                )}

                {showingTokens.length?(
                  <div className="mt-3 text-xs text-slate-600">
                    Showing flow for: <b>{showingTokens.join(", ")}</b>
                  </div>
                ):null}

                <div className="mt-5 border-t border-slate-200 pt-4">
                  {showHeavy?(
                    <BalanceMiniCard/>
                  ):(
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="flex-1">
                        <div className="text-[11px] uppercase text-slate-500">
                          Balance live weight
                        </div>
                        <div className="mt-1 text-lg font-semibold text-slate-900">—</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Preparing live balance widget...
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;