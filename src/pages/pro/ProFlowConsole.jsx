// src/pages/pro/ProFlowConsole.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import{useLocation,useNavigate,useParams}from"react-router-dom";
import toast from"react-hot-toast";
import{CheckCircle2,LockKeyhole,ArrowRight,PlayCircle,Info,Target}from"lucide-react";

import{useAuth}from"../../contexts/AuthContext";
import{DEFAULT_TRACK_KEY,getFlowSteps,getFlowTitle,getAllFlowDefinitions}from"../../config/proFlowConfig";
import{
  getActiveTrack,
  ensureFlowInitialized,
  isStepAllowedStrict
}from"../../utils/proLearningFlow";
import{tryMarkFlowComplete}from"../../utils/proFlowProgress";

import ProFlowHelpModal from"./ProFlowHelpModal.jsx";

const safeTrim=(v)=>String(v??"").trim();

const titleize=(s="")=>
  String(s||"")
    .replace(/[-_]+/g," ")
    .replace(/\b\w/g,(m)=>m.toUpperCase());

/* ---------------- key normalization (MUST match guard/buttons/utils) ---------------- */
const normKey=(v)=>String(v??"").trim().toLowerCase().replace(/_/g,"-");

const FLOW_KEY_ALIASES={
  "daily-verification-log":"dailyverification-log",
  "monthly-calibration-log":"monthlycalibration-log",
  "weight-box-master":"weightbox-master",
  "standard-weight-master":"standardweight-master",
  "monthly-calibration-process":"monthlycalibration-log",
};

const normFlowKey=(k)=>{
  const kk=normKey(k);
  return FLOW_KEY_ALIASES[kk]||kk;
};

/**
 * STEP PATHS
 * ✅ Keep weighing-balance as working MVP.
 * Others can be added gradually.
 */
const STEP_PATHS={
  "weighing-balance":{
    "weightbox-master":"/dashboard/weighing-balance/weightbox-master",
    "standardweight-master":"/dashboard/weighing-balance/standardweight-master",
    "standard-weight-master":"/dashboard/weighing-balance/standard-weight-master",
    "weighing-modules":"/dashboard/weighing-balance/weighing-modules",
    "dailyverification-log":"/dashboard/weighing-balance/dailyverification-log",
    "daily-verification-log":"/dashboard/weighing-balance/daily-verification-log",
    "monthlycalibration-log":"/dashboard/weighing-balance/monthlycalibration-log",
    "monthly-calibration-log":"/dashboard/weighing-balance/monthly-calibration-log"
  },
  /* NEW: Procurement Guided Flow */
  "procurement":{
    "product-bom":"/dashboard/manufacturing/product-bom",
    "vendor-management":"/dashboard/procurement/vendor-management",
    "invoice-management":"/dashboard/procurement/invoice-management",
    "purchase-order":"/dashboard/procurement/purchase-order",
  },
    /* NEW: Material Inward Guided Flow */
  "material-inward":{
    "gate-entry":"/dashboard/material-inward/gate-entry",
    "vehicle-inspection":"/dashboard/material-inward/vehicle-inspection",
    "material-inspection":"/dashboard/material-inward/material-inspection",
    "weight-capture":"/dashboard/material-inward/weight-capture",
    "grn-posting":"/dashboard/material-inward/grn-posting",
    "label-printing":"/dashboard/material-inward/label-printing",
    "palletization":"/dashboard/material-inward/palletization"
  },
    /* NEW: Quality Control Guided Flow */
  "quality-control":{
    "area-material-assignment":"/dashboard/quality-control/area-material-assignment",
    "area-equipment-cleaning":"/dashboard/quality-control/area-equipment-cleaning",    
    "sampling-line-clearance":"/dashboard/quality-control/sampling-line-clearance",
    "picking":"/dashboard/quality-control/picking",
    "qc-sampling":"/dashboard/quality-control/qc-sampling"
  },
    /* NEW: Manufacturing Guided Flow */
  "manufacturing":{
    "operations-admin":"/dashboard/manufacturing/operations-admin",
    "recipe-master":"/dashboard/manufacturing/recipe-master",
    "approval-screen":"/dashboard/manufacturing/approval-screen",
    "process-order":"/dashboard/manufacturing/process-order",
    "recipe-link":"/dashboard/manufacturing/recipe-link"
  },
   /* NEW: Dispensing Guided Flow */
  "dispensing":{
    "area-process-order-assignment":"/dashboard/dispensing/area-process-order-assignment",
    "area-equipment-cleaning-dispensing":"/dashboard/dispensing/area-equipment-cleaning-dispensing",
    "line-clearance":"/dashboard/dispensing/line-clearance",
    "material-picking":"/dashboard/dispensing/material-picking",
    "material-staging":"/dashboard/dispensing/material-staging",
    "material-dispensing":"/dashboard/dispensing/material-dispensing",
    "stage-out-relocate":"/dashboard/dispensing/stage-out-relocate",
    "issue-to-production":"/dashboard/dispensing/issue-to-production"
  }
};

const STEP_TITLES={
  "weightbox-master":"WeightBox Master",
  "standardweight-master":"Standard Weight Master",
  "standard-weight-master":"Standard Weight Master",
  "weighing-modules":"Weighing Modules",
  "dailyverification-log":"Daily Verification Log",
  "daily-verification-log":"Daily Verification Log",
  "monthlycalibration-log":"Monthly Calibration Log",
  "monthly-calibration-log":"Monthly Calibration Log",

  "product-bom":"Product BOM",
  "vendor-management":"Vendor Management",
  "invoice-management":"Invoice Management",
  "purchase-order":"Purchase Order",

  "gate-entry":"Gate Entry",
  "vehicle-inspection":"Vehicle Inspection",
  "material-inspection":"Material Inspection",
  "weight-capture":"Weight Capture",
  "grn-posting":"GRN Posting",
  "label-printing":"Label Printing",
  "palletization":"Palletization",

  "area-material-assignment":"Area Material Assignment",
  "area-equipment-cleaning":"Area Equipment Cleaning",  
  "sampling-line-clearance":"Sampling Line Clearance",
  "picking":"Picking (Sampling)",
  "qc-sampling":"Sampling",

  "operations-admin":"Operations Admin",
  "recipe-master":"Recipe Master",
  "approval-screen":"Approval Screen",
  "process-order":"Process Order",
  "recipe-link":"Recipe Link",

  "area-process-order-assignment":"Area Process Order Assignment",
  "area-equipment-cleaning-dispensing":"Area Equipment Cleaning",
  "line-clearance":"Line Clearance",
  "material-picking":"Material Picking",
  "material-staging":"Material Staging",
  "material-dispensing":"Material Dispensing",
  "stage-out-relocate":"Stage-Out Relocate",
  "issue-to-production":"Issue To Production"
};

const getFirstUncompleted=(steps,completed)=>{
  const done=new Set(Array.isArray(completed)?completed:[]);
  for(const s of (steps||[])){
    if(!done.has(s)) return s;
  }
  return steps?.[0]||"";
};

export default function ProFlowConsole(){
  const nav=useNavigate();
  const loc=useLocation();
  const params=useParams();
  const{acl}=useAuth();

  const flowKey=normFlowKey(safeTrim(params.flowKey)||"");
  const focusStepKey=normFlowKey(safeTrim(loc.state?.focusStepKey||""));
  const fromPath=safeTrim(loc.state?.fromPath||"");

  const[trackKey,setTrackKey]=useState(DEFAULT_TRACK_KEY);
  const[loading,setLoading]=useState(true);
  const[progress,setProgress]=useState(null);
  const[busyStep,setBusyStep]=useState("");

  // UI
  const[helpOpen,setHelpOpen]=useState(false);

  /* ✅ GMP-safe: never leave user on an invalid pro-flow link */
  useEffect(()=>{
    const fk=safeTrim(flowKey);
    if(fk) return;

    toast.error("Guided flow link is incomplete. Returning to Dashboard.");
    nav("/dashboard",{replace:true});
  },[flowKey,nav]);

  useEffect(()=>{
    if(loc.state?.openHelp){
      setHelpOpen(true);
      nav(loc.pathname,{replace:true,state:{...loc.state,openHelp:false}});
    }
  },[loc.state?.openHelp,loc.pathname,nav]);

  const isStrictEnabled=useMemo(()=>{
    const plan=String(acl?.plan||"starter").toLowerCase();
    const enabled=!!acl?.subActive&&(plan==="pro"||plan==="enterprise");
    return enabled&&!acl?.internal;
  },[acl]);

  const allGroups=useMemo(()=>{
    return getAllFlowDefinitions(trackKey)||[];
  },[trackKey]);

  const steps=useMemo(()=>{
    const arr=getFlowSteps(trackKey,flowKey)||[];
    return (Array.isArray(arr)?arr:[]).map((s)=>normFlowKey(s));
  },[trackKey,flowKey]);

  const flowTitle=useMemo(()=>{
    return getFlowTitle(trackKey,flowKey)||titleize(flowKey);
  },[trackKey,flowKey]);

  const pathMap=useMemo(()=>STEP_PATHS[flowKey]||{},[flowKey]);

  const resolveStepTitle=useCallback((k)=>{
    const kk=safeTrim(k);
    return STEP_TITLES[kk]||titleize(kk);
  },[]);

  const resolveStepPath=useCallback((k)=>{
    const kk=safeTrim(k);
    // try exact, then also try alias-reversed (rare)
    return safeTrim(pathMap[kk])||fromPath||"";
  },[pathMap,fromPath]);

  const load=useCallback(async()=>{
    if(!flowKey){
      setLoading(false);
      setProgress(null);
      return;
    }

    setLoading(true);
    try{
      const active=await getActiveTrack().catch(()=>null);
      const tk=safeTrim(active?.trackKey)||DEFAULT_TRACK_KEY;
      setTrackKey(tk);

      const prog=await ensureFlowInitialized({trackKey:tk,flowKey}).catch(()=>null);
      setProgress(prog);
    }catch(e){
      // eslint-disable-next-line no-console
      console.error(e);
      setProgress(null);
    }finally{
      setLoading(false);
    }
  },[flowKey]);

  useEffect(()=>{load();},[load]);

  useEffect(()=>{
    const onRefresh=()=>load();
    window.addEventListener("dx-flow-refresh",onRefresh);
    return()=>window.removeEventListener("dx-flow-refresh",onRefresh);
  },[load]);

  const completedSteps=useMemo(()=>{
    const arr=progress?.completed_steps||[];
    return (Array.isArray(arr)?arr:[]).map((s)=>normFlowKey(s));
  },[progress]);

  const isAllowed=useCallback((stepKey)=>{
    if(!isStrictEnabled) return true;
    return isStepAllowedStrict({
      trackKey,
      flowKey,
      stepKey:normFlowKey(stepKey),
      completedSteps
    });
  },[isStrictEnabled,trackKey,flowKey,completedSteps]);

  const isCompleted=useCallback((stepKey)=>{
    return completedSteps.includes(normFlowKey(stepKey));
  },[completedSteps]);

  const openStep=useCallback((stepKey)=>{
    const p=resolveStepPath(stepKey);
    if(!p){
      toast.error("Step path not configured yet (coming soon)");
      return;
    }
    nav(p);
  },[nav,resolveStepPath]);

  const completeStep=useCallback(async(stepKey)=>{
    const sk=normFlowKey(stepKey);
    if(!sk) return;
    if(busyStep) return;

    setBusyStep(sk);
    try{
      // ✅ IMPORTANT: pass flowKey so we write into the same record we read
      const res=await tryMarkFlowComplete({trackKey,flowKey,stepId:sk});
      if(!res.ok) return;

      await load();

      const idx=steps.indexOf(sk);
      const next=idx>=0?steps[idx+1]:"";
      if(next){
        toast.success("Next step unlocked");
      }else{
        toast.success("Flow progress saved");
      }
    }finally{
      setBusyStep("");
    }
  },[busyStep,trackKey,flowKey,steps,load]);

  // ✅ Coach Panel target
  const coachStepKey=useMemo(()=>{
    if(focusStepKey&&steps.includes(focusStepKey)) return focusStepKey;
    return getFirstUncompleted(steps,completedSteps);
  },[focusStepKey,steps,completedSteps]);

  const coachTitle=useMemo(()=>resolveStepTitle(coachStepKey),[resolveStepTitle,coachStepKey]);

  const coachDone=useMemo(()=>{
    if(!coachStepKey) return false;
    return isCompleted(coachStepKey);
  },[coachStepKey,isCompleted]);

  const coachLocked=useMemo(()=>{
    if(!coachStepKey) return false;
    if(coachDone) return false;
    return isStrictEnabled&&!isAllowed(coachStepKey);
  },[coachStepKey,coachDone,isStrictEnabled,isAllowed]);

  const coachHint=useMemo(()=>{
    if(!coachStepKey) return"";
    if(coachDone) return"Unlocked for reuse. You can revisit anytime.";
    if(coachLocked) return"Complete the previous step(s) to unlock this.";
    return"Open the step, do the work, then confirm completion here.";
  },[coachStepKey,coachDone,coachLocked]);

  // Fallback UI (should rarely show because of redirect effect)
  if(!flowKey){
    return(
      <div className="p-4">
        <div className="rounded-2xl border bg-white p-4">
          <div className="font-semibold text-slate-900">Pro Flow</div>
          <div className="text-sm text-slate-600 mt-1">
            Missing flowKey in the URL.
          </div>
          <button
            type="button"
            onClick={()=>nav("/dashboard")}
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
          >
            Back to Dashboard <ArrowRight size={16}/>
          </button>
        </div>
      </div>
    );
  }

  return(
    <div className="p-4 max-w-5xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* MAIN */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">Guided Flow • {flowTitle}</div>
                  <div className="text-[12px] text-slate-600 mt-1">
                    Open a step, finish the work, then confirm completion to unlock the next one.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={()=>setHelpOpen(true)}
                  className="shrink-0 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50"
                  title="Instructions"
                >
                  <Info size={16}/> Instructions
                </button>
              </div>

              {!isStrictEnabled?(
                <div className="mt-2 text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Strict flow is not enforced for your account right now.
                </div>
              ):null}
            </div>

            {loading?(
              <div className="p-4 text-sm text-slate-600">Loading steps…</div>
            ):(
              <div className="divide-y">
                {steps.map((sk)=>{
                  const allowed=isAllowed(sk);
                  const done=isCompleted(sk);
                  const locked=isStrictEnabled&&!allowed&&!done;

                  const highlight=focusStepKey&&safeTrim(focusStepKey)===safeTrim(sk);

                  return(
                    <div
                      key={sk}
                      className={[
                        "px-4 py-3 flex items-center justify-between gap-3",
                        highlight?"bg-blue-50":"bg-white"
                      ].join(" ")}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {done?(
                            <CheckCircle2 size={18} className="text-emerald-600"/>
                          ):locked?(
                            <LockKeyhole size={18} className="text-amber-600"/>
                          ):(
                            <PlayCircle size={18} className="text-blue-600"/>
                          )}
                          <div className="font-medium text-slate-900 truncate">
                            {resolveStepTitle(sk)}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          step_id: <code className="text-slate-700">{sk}</code>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={()=>openStep(sk)}
                          disabled={locked}
                          className={[
                            "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm border",
                            locked
                              ?"border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                              :"border-slate-300 bg-white hover:bg-slate-50 text-slate-800"
                          ].join(" ")}
                        >
                          Open
                        </button>

                        <button
                          type="button"
                          onClick={()=>completeStep(sk)}
                          disabled={locked||busyStep===sk}
                          className={[
                            "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm",
                            locked
                              ?"bg-slate-200 text-slate-500 cursor-not-allowed"
                              :done
                                ?"bg-emerald-100 text-emerald-800"
                                :"bg-blue-600 text-white hover:bg-blue-700"
                          ].join(" ")}
                          title="Confirm the step is completed"
                        >
                          {busyStep===sk?"Saving…":done?"Completed":"Confirm Complete"}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {!steps.length?(
                  <div className="p-4 text-sm text-slate-600">
                    No steps configured for <b>{flowKey}</b> in <code>proFlowConfig</code>.
                  </div>
                ):null}
              </div>
            )}

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                onClick={()=>nav("/dashboard")}
                className="text-sm text-blue-700 hover:underline"
              >
                Back to Dashboard
              </button>

              <div className="text-[11px] text-slate-600">
                Completed: <b>{completedSteps.length}</b>
              </div>
            </div>
          </div>
        </div>

        {/* COACH PANEL */}
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-4">
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Target size={16} className="text-blue-700"/> Coach Panel
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  Your recommended next action for this flow.
                </div>
              </div>

              <div className="px-4 py-3">
                <div className="text-[12px] text-slate-700">
                  Next: <b>{coachTitle||"—"}</b>
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  {coachHint||"Select a step to begin."}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={()=>openStep(coachStepKey)}
                    disabled={!coachStepKey||coachLocked}
                    className={[
                      "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm border flex-1",
                      (!coachStepKey||coachLocked)
                        ?"border-slate-200 bg-white/40 text-slate-400 cursor-not-allowed"
                        :"border-slate-300 bg-white hover:bg-slate-50 text-slate-800"
                    ].join(" ")}
                  >
                    Open
                  </button>

                  <button
                    type="button"
                    onClick={()=>completeStep(coachStepKey)}
                    disabled={!coachStepKey||coachLocked||busyStep===coachStepKey}
                    className={[
                      "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm flex-1",
                      (!coachStepKey||coachLocked)
                        ?"bg-slate-200 text-slate-500 cursor-not-allowed"
                        :coachDone
                          ?"bg-emerald-100 text-emerald-800"
                          :"bg-blue-600 text-white hover:bg-blue-700"
                    ].join(" ")}
                    title="Confirm the step is completed"
                  >
                    {busyStep===coachStepKey?"Saving…":coachDone?"Completed":"Confirm"}
                  </button>
                </div>

                {coachLocked?(
                  <div className="mt-3 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    This step is locked until you complete prerequisites.
                  </div>
                ):null}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Instructions modal (NOW: full roadmap) */}
      <ProFlowHelpModal
        open={helpOpen}
        onClose={()=>setHelpOpen(false)}
        title={`Learning instructions • ${flowTitle}`}
        currentFlowKey={flowKey}
        allGroups={allGroups}
        completedSteps={completedSteps}
      />
    </div>
  );
}