import React,{useMemo,useState,useCallback}from"react";
import toast from"react-hot-toast";

import{supabase}from"../../utils/supabaseClient";
import{getIsAdmin}from"../../utils/permissions";

const safeTrim=(v)=>String(v??"").trim();

export default function AdminResetFlowButton({
  userId,
  trackKey="core",
  flowKey,
  label="Reset Flow",
  className=""
}){
  const[busy,setBusy]=useState(false);

  const canRun=useMemo(()=>{
    return !!safeTrim(userId)&&!!safeTrim(trackKey)&&!!safeTrim(flowKey);
  },[userId,trackKey,flowKey]);

  const onReset=useCallback(async()=>{
    if(busy) return;
    if(!canRun) return toast.error("Missing userId/trackKey/flowKey");

    setBusy(true);
    try{
      const isAdmin=await getIsAdmin().catch(()=>false);
      if(!isAdmin) return toast.error("Admin only");

      const {error}=await supabase.rpc("dx_reset_pro_flow",{
        p_user_id:userId,
        p_track_key:safeTrim(trackKey),
        p_flow_key:safeTrim(flowKey),
      });

      if(error) throw error;

      try{window.dispatchEvent(new Event("dx-flow-refresh"));}catch{}
      toast.success("Flow reset");
    }catch(e){
      toast.error(e?.message||"Reset failed");
    }finally{
      setBusy(false);
    }
  },[busy,canRun,userId,trackKey,flowKey]);

  return(
    <button
      type="button"
      onClick={onReset}
      disabled={busy||!canRun}
      className={[
        "inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm",
        "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100",
        (busy||!canRun)?"opacity-60 cursor-not-allowed":"opacity-100",
        className
      ].join(" ")}
      title="Admin: reset this flow progress for the user"
    >
      {busy?"Resetting…":label}
    </button>
  );
}