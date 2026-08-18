// src/components/submodules/qc/SamplingActions.jsx
import {useCallback,useEffect,useState}from"react";
import {toast}from"sonner";

import {supabase}from"../../../utils/supabaseClient";

export default function SamplingActions({samplingUid}){
  const[loading,setLoading]=useState(null);
  const[lossQty,setLossQty]=useState("0.000");
  const[lossReason,setLossReason]=useState("In-Process loss");
  const[summary,setSummary]=useState(null);
  const[status,setStatus]=useState("");

  const refreshStatus=useCallback(async()=>{
    if(!samplingUid) return;

    const {data,error}=await supabase
      .from("qc_sampling_session")
      .select("status,loss_qty,loss_reason,completed_by,completed_at,updated_at")
      .eq("sampling_uid",samplingUid)
      .maybeSingle();

    if(error) throw error;

    if(data){
      setStatus(data.status||"");
      setLossQty(String(data.loss_qty??"0.000"));
      setLossReason(data.loss_reason||"In-Process loss");
      setSummary(data);
    }else{
      setStatus("");
      setSummary(null);
    }
  },[samplingUid]);

  useEffect(()=>{
    refreshStatus().catch((e)=>{
      toast.error(e?.message||"Failed to load sampling status");
    });
  },[refreshStatus]);

  const onApplyLoss=async()=>{
    if(!samplingUid) return;

    setLoading("loss");
    try{
      await toast.promise(
        (async()=>{
          const qty=Number(lossQty||0);

          const {error}=await supabase.rpc("fn_qc_sampling_apply_loss",{
            p_sampling_uid:samplingUid,
            p_qty:Number.isFinite(qty)?qty:0,
            p_reason:(lossReason||"").trim()||null
          });
          if(error) throw error;

          await refreshStatus();
          return `Loss saved (${(Number.isFinite(qty)?qty:0).toFixed(3)}): ${lossReason||"—"}`;
        })(),
        {loading:"Saving loss…",success:(m)=>m,error:(e)=>e?.message||"Apply loss failed"}
      );
    }finally{
      setLoading(null);
    }
  };

  const onComplete=async()=>{
    if(!samplingUid) return;

    setLoading("complete");
    try{
      await toast.promise(
        (async()=>{
          const {data,error}=await supabase.rpc("fn_qc_sampling_complete",{p_sampling_uid:samplingUid});
          if(error) throw error;

          setSummary(data||null);
          await refreshStatus();
          return "Sampling marked COMPLETED";
        })(),
        {loading:"Completing…",success:(m)=>m,error:(e)=>e?.message||"Complete failed"}
      );
    }finally{
      setLoading(null);
    }
  };

  const onReallocate=async(wipe)=>{
    if(!samplingUid) return;

    setLoading("realloc");
    try{
      await toast.promise(
        (async()=>{
          const {data,error}=await supabase.rpc("fn_qc_sampling_reallocate",{
            p_sampling_uid:samplingUid,
            p_wipe_session:!!wipe
          });
          if(error) throw error;

          setSummary(null);
          await refreshStatus();
          return `Reallocated → ${data?.status||"OK"}${wipe?" (wiped)":""}`;
        })(),
        {loading:"Reallocating…",success:(m)=>m,error:(e)=>e?.message||"Reallocate failed"}
      );
    }finally{
      setLoading(null);
    }
  };

  return(
    <div className="flex flex-col gap-3 p-3 rounded-lg border bg-white/50 dark:bg-white/5">
      <div className="text-sm opacity-70">Sampling UID: {samplingUid||"—"}</div>
      <div className="text-base font-medium">Status: {status||"—"}</div>

      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
        <input
          type="number"
          step="0.001"
          value={lossQty}
          onChange={(e)=>setLossQty(e.target.value)}
          className="border rounded px-2 py-1 w-full md:w-32"
          placeholder="Loss qty"
        />
        <input
          type="text"
          value={lossReason}
          onChange={(e)=>setLossReason(e.target.value)}
          className="border rounded px-2 py-1 flex-1"
          placeholder="Reason"
        />
        <button
          type="button"
          onClick={onApplyLoss}
          disabled={loading!==null||!samplingUid}
          className="px-3 py-1 rounded bg-amber-500 text-white disabled:opacity-60"
        >
          {loading==="loss"?"Saving…":"Apply Loss"}
        </button>
      </div>

      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
        <button
          type="button"
          onClick={onComplete}
          disabled={loading!==null||!samplingUid}
          className="px-3 py-1 rounded bg-emerald-600 text-white disabled:opacity-60"
        >
          {loading==="complete"?"Completing…":"Complete Sampling"}
        </button>

        <button
          type="button"
          onClick={()=>onReallocate(false)}
          disabled={loading!==null||!samplingUid}
          className="px-3 py-1 rounded bg-sky-600 text-white disabled:opacity-60"
        >
          {loading==="realloc"?"Reallocating…":"Reallocate (keep rows)"}
        </button>

        <button
          type="button"
          onClick={()=>onReallocate(true)}
          disabled={loading!==null||!samplingUid}
          className="px-3 py-1 rounded bg-rose-600 text-white disabled:opacity-60"
        >
          {loading==="realloc"?"Reallocating…":"Reallocate & Wipe"}
        </button>

        <button
          type="button"
          onClick={()=>refreshStatus().catch(()=>{})}
          disabled={loading!==null||!samplingUid}
          className="px-3 py-1 rounded border disabled:opacity-60"
        >
          Refresh
        </button>
      </div>

      {summary?(
        <pre className="text-xs bg-black/5 p-2 rounded overflow-auto">
{JSON.stringify(summary,null,2)}
        </pre>
      ):null}
    </div>
  );
}