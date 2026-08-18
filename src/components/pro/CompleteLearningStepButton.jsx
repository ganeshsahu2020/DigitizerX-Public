// src/components/pro/CompleteLearningStepButton.jsx
import React,{useCallback,useEffect,useMemo,useState}from"react";
import {useNavigate}from"react-router-dom";
import toast from"react-hot-toast";

import{
  getActiveTrack,
  ensureFlowInitialized,
  computeNextStep
}from"../../utils/proLearningFlow";

const safeTrim=(v)=>String(v??"").trim();
const cx=(...a)=>a.filter(Boolean).join(" ");

/**
 * Route overrides when UI grouping != actual route location.
 * Example: Product BOM appears under Procurement in UI,
 * but route is actually under Manufacturing.
 */
const STEP_PATH_OVERRIDES={
  procurement:{
    "product-bom":"/dashboard/manufacturing/product-bom",
  },
};

const getStepPath=(flowKey,stepId)=>{
  const fk=safeTrim(flowKey);
  const sk=safeTrim(stepId);
  if(!fk||!sk)return null;
  return STEP_PATH_OVERRIDES?.[fk]?.[sk]||`/dashboard/${fk}/${sk}`;
};

// --- Safe fallback (prevents blank UI if utils are broken) ---
const lsKey=({trackKey,flowKey})=>`dx:learn:${safeTrim(trackKey)||"core"}:${safeTrim(flowKey)}`;

const getLocalCompleted=(trackKey,flowKey)=>{
  try{
    const raw=localStorage.getItem(lsKey({trackKey,flowKey}))||"[]";
    const arr=JSON.parse(raw);
    return Array.isArray(arr)?arr:[];
  }catch{
    return[];
  }
};

const setLocalCompleted=(trackKey,flowKey,stepId)=>{
  const fk=safeTrim(flowKey);
  const sk=safeTrim(stepId);
  if(!fk||!sk)return;
  const done=new Set(getLocalCompleted(trackKey,fk));
  done.add(sk);
  try{
    localStorage.setItem(lsKey({trackKey,flowKey:fk}),JSON.stringify(Array.from(done)));
  }catch{}
};

export default function CompleteLearningStepButton({
  flowKey,
  stepId,
  className,
  children,
  autoRedirectNext=true
}){
  const navigate=useNavigate();
  const fk=safeTrim(flowKey);
  const sk=safeTrim(stepId);

  const[loading,setLoading]=useState(true);
  const[completed,setCompleted]=useState(false);
  const[nextStep,setNextStep]=useState(null);

  const label=useMemo(()=>{
    if(children)return children;
    if(loading)return"Checking…";
    if(completed)return"Completed ✅";
    return"Complete Step";
  },[children,loading,completed]);

  const refresh=useCallback(async()=>{
    if(!fk||!sk){
      setLoading(false);
      setCompleted(false);
      setNextStep(null);
      return;
    }

    setLoading(true);
    try{
      const active=await getActiveTrack().catch(()=>null);
      const trackKey=safeTrim(active?.trackKey)||"core";

      // Primary: server-backed progress
      let done=[];
      try{
        const prog=await ensureFlowInitialized({trackKey,flowKey:fk});
        done=Array.isArray(prog?.completed_steps)?prog.completed_steps:[];
      }catch{
        // Fallback: local progress (keeps UI alive if server/util fails)
        done=getLocalCompleted(trackKey,fk);
      }

      const isDone=done.includes(sk);
      const next=computeNextStep({trackKey,flowKey:fk,completedSteps:done});

      setCompleted(!!isDone);
      setNextStep(next||null);
      setLoading(false);
    }catch{
      setCompleted(false);
      setNextStep(null);
      setLoading(false);
    }
  },[fk,sk]);

  useEffect(()=>{refresh();},[refresh]);

  useEffect(()=>{
    const onRefresh=()=>refresh();
    window.addEventListener("dx-flow-refresh",onRefresh);
    return()=>window.removeEventListener("dx-flow-refresh",onRefresh);
  },[refresh]);

  const markCompleteSafe=async()=>{
    // ✅ IMPORTANT: do NOT static-import proFlowProgress here.
    // If that file has `completeLearningStep is not defined`, static import will crash render.
    try{
      const mod=await import("../../utils/proFlowProgress");
      const fn=
        (typeof mod?.markFlowComplete==="function"&&mod.markFlowComplete)||
        (typeof mod?.completeLearningStep==="function"&&mod.completeLearningStep)||
        null;

      if(!fn)throw new Error("Progress function missing");
      await fn({flowKey:fk,stepId:sk});
      return{ok:true,mode:"server"};
    }catch(e){
      // Fallback: local record (still unlocks UI flow)
      const active=await getActiveTrack().catch(()=>null);
      const trackKey=safeTrim(active?.trackKey)||"core";
      setLocalCompleted(trackKey,fk,sk);
      return{ok:true,mode:"local",error:e};
    }
  };

  const onClick=async()=>{
    if(!fk)return toast.error("Missing flowKey");
    if(!sk)return toast.error("Missing stepId");
    if(loading)return;

    try{
      const res=await markCompleteSafe();
      await refresh();

      // Notify listeners (guards/pages) to re-check gating immediately
      window.dispatchEvent(new CustomEvent("dx-flow-refresh"));

      // Optional auto-jump
      if(autoRedirectNext&&nextStep&&nextStep!==sk){
        const nextPath=getStepPath(fk,nextStep);
        if(!nextPath){
          toast("Step path not configured yet (coming soon)");
          return;
        }
        navigate(nextPath,{replace:true});
      }

      if(res?.mode==="local"){
        toast.success("Step recorded (local) • server sync pending");
      }
    }catch(e){
      toast.error(e?.message||"Could not mark step complete");
    }
  };

  return(
    <button
      type="button"
      onClick={onClick}
      disabled={loading||completed}
      className={cx(
        "px-3 py-1 rounded text-sm",
        completed
          ?"bg-emerald-600 text-white cursor-default"
          :"bg-blue-600 text-white hover:bg-blue-700",
        (loading||completed)?"opacity-80":"opacity-100",
        className
      )}
      title={completed?"Already completed":"Mark this step as completed"}
    >
      {label}
    </button>
  );
}