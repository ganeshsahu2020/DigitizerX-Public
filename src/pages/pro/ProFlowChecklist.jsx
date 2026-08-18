// src/pages/pro/ProFlowChecklist.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import{useLocation,useNavigate}from"react-router-dom";
import{CheckCircle2,LockKeyhole,ArrowRight}from"lucide-react";

import{useAuth}from"../../contexts/AuthContext";

import{
  getActiveTrack,
  ensureFlowInitialized,
  completeStep,
  isStepAllowedStrict
}from"../../utils/proLearningFlow";

import{DEFAULT_TRACK_KEY,getFlowSteps,getFlowTitle}from"../../config/proFlowConfig";

const safeTrim=(v)=>String(v??"").trim();
const cx=(...a)=>a.filter(Boolean).join(" ");

const titleize=(s="")=>
  String(s||"")
    .replace(/[-_]+/g," ")
    .replace(/\b\w/g,(m)=>m.toUpperCase());

const parseFlow=(pathname)=>{
  // expects /dashboard/:moduleKey/:submoduleKey
  const parts=String(pathname||"").split("?")[0].split("#")[0].split("/").filter(Boolean);
  const i=parts.indexOf("dashboard");
  const moduleKey=safeTrim(parts[i+1]||"");
  return moduleKey;
};

export default function ProFlowChecklist(){
  const nav=useNavigate();
  const loc=useLocation();
  const{acl}=useAuth();

  const plan=String(acl?.plan||"starter").toLowerCase();
  const isPro=!!acl?.subActive&&(plan==="pro"||plan==="enterprise");
  const flowKey=useMemo(()=>parseFlow(loc.pathname),[loc.pathname]);

  const[trackKey,setTrackKey]=useState(DEFAULT_TRACK_KEY);
  const[prog,setProg]=useState(null);
  const[busy,setBusy]=useState(false);

  const steps=useMemo(()=>{
    const arr=getFlowSteps(trackKey,flowKey)||[];
    return Array.isArray(arr)?arr:[];
  },[trackKey,flowKey]);

  const completed=useMemo(()=>{
    const arr=prog?.completed_steps||[];
    return Array.isArray(arr)?arr:[];
  },[prog]);

  const flowTitle=useMemo(()=>{
    return getFlowTitle(trackKey,flowKey)||titleize(flowKey);
  },[trackKey,flowKey]);

  const load=useCallback(async()=>{
    if(!flowKey) return;
    setBusy(true);
    try{
      const active=await getActiveTrack().catch(()=>null);
      const tk=safeTrim(active?.trackKey)||DEFAULT_TRACK_KEY;
      setTrackKey(tk);
      const p=await ensureFlowInitialized({trackKey:tk,flowKey});
      setProg(p||null);
    }finally{
      setBusy(false);
    }
  },[flowKey]);

  useEffect(()=>{load();},[load]);

  const canConfirm=useCallback((stepKey)=>{
    return isStepAllowedStrict({
      trackKey,
      flowKey,
      stepKey,
      completedSteps:completed
    });
  },[trackKey,flowKey,completed]);

  const onConfirm=useCallback(async(stepKey)=>{
    if(!isPro) return;
    if(!canConfirm(stepKey)) return;
    setBusy(true);
    try{
      await completeStep({trackKey,flowKey,stepKey});
      window.dispatchEvent(new Event("dx-flow-refresh"));
      await load();

      const idx=steps.indexOf(stepKey);
      const next=steps[idx+1]||"";
      if(next){
        nav(`/dashboard/${flowKey}/${next}`);
      }
    }finally{
      setBusy(false);
    }
  },[isPro,canConfirm,trackKey,flowKey,load,steps,nav]);

  if(!flowKey){
    return(
      <div className="p-4">
        <div className="rounded-2xl border bg-white p-4">
          <div className="font-semibold text-slate-900">Flow Checklist</div>
          <div className="text-sm text-slate-600 mt-1">
            Open this from a module route like <code>/dashboard/weighing-balance/weightbox-master</code>
          </div>
        </div>
      </div>
    );
  }

  return(
    <div className="p-4">
      <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b">
          <div className="font-semibold text-slate-900">Pro Flow Checklist • {flowTitle}</div>
          <div className="text-[12px] text-slate-600 mt-1">
            Confirm each step in order to unlock the next one.
          </div>
        </div>

        <div className="p-4 space-y-2">
          {busy?<div className="text-sm text-slate-600">Loading…</div>:null}

          {!steps.length&&!busy?(
            <div className="text-sm text-slate-600">
              No steps configured for <b>{flowKey}</b> in <code>proFlowConfig</code>.
            </div>
          ):null}

          {steps.map((k)=>{
            const done=completed.includes(k);
            const allowed=canConfirm(k);
            const locked=!done&&!allowed;

            return(
              <div
                key={k}
                className={cx(
                  "rounded-xl border px-3 py-3 flex items-center justify-between",
                  done?"bg-emerald-50 border-emerald-200":locked?"bg-amber-50 border-amber-200":"bg-white"
                )}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{titleize(k)}</div>
                  <div className="text-[12px] text-slate-600">
                    {done?"Completed":locked?"Locked until previous steps are completed":"Ready to confirm"}
                  </div>
                </div>

                {done?(
                  <span className="inline-flex items-center gap-2 text-emerald-800 text-sm">
                    <CheckCircle2 size={18}/> Done
                  </span>
                ):locked?(
                  <span className="inline-flex items-center gap-2 text-amber-900 text-sm">
                    <LockKeyhole size={18}/> Locked
                  </span>
                ):(
                  <button
                    type="button"
                    disabled={busy||!isPro}
                    onClick={()=>onConfirm(k)}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white px-3 py-2 text-sm hover:bg-blue-700 disabled:opacity-60"
                  >
                    Mark complete <ArrowRight size={16}/>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}