// src/utils/sampling.api.js
import {supabase}from "./supabaseClient";

/* ─────────── tiny utils ─────────── */
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number(n||0)));
export const autoContainerNos=(n)=>Array.from({length:clamp(n,0,999)},(_,i)=>i+1);

/** Preferred label size in millimeters (W×H) for jsPDF */
export const LABEL_MM=[100,90];

/* ─────────── date/id helpers ─────────── */
export const localYmd=(d=new Date())=>{
  const yyyy=d.getFullYear();
  const mm=String(d.getMonth()+1).padStart(2,"0");
  const dd=String(d.getDate()).padStart(2,"0");
  return `${yyyy}-${mm}-${dd}`;
};
const isUuid=(v)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

/** Choose the right column based on token type (uuid vs human code) */
const applyBalanceFilter=(query,rawToken)=>{
  const token=String(rawToken??"").trim();
  if(!token) return query;
  if(isUuid(token)) return query.eq("balance_id",token);
  return query.eq("balance_balance_id",token);
};

/* ─────────── Pickings ─────────── */
export async function getPickings(limit=200){
  return supabase
    .from("qc_picking")
    .select("pick_uid,serial_code,ama_no,area_uid,material_code,item_batch_no,uom,scanned_location,total_qty,total_containers,created_at")
    .order("created_at",{ascending:false})
    .limit(limit);
}

export async function getPickLabels(pick_uid){
  return supabase
    .from("qc_picking_labels")
    .select("id,label_uid,location_code,qty,containers,exp_date,next_inspection_date,container_nos")
    .eq("pick_uid",pick_uid)
    .order("id",{ascending:true});
}

/* ─────────── Balances (very tolerant) ─────────── */
export async function getBalancesByArea(area_uid){
  const sources=[{table:"vw_weighing_balance_master"},{table:"weighing_balance_master"}];
  let rows=[];
  for(const src of sources){
    const {data,error}=await supabase.from(src.table).select("*");
    if(!error&&Array.isArray(data)&&data.length){rows=data;break;}
  }
  const norm=(rows||[]).map((r)=>{
    const uid=r.balance_uid||r.id||r.uid||r.weighing_balance_uid||r.device_uid||null;
    const code=r.balance_code||r.balance_no||r.device_code||r.balance_id||r.code||null;
    const area=r.area_uid||r.area_id||r.area||r.area_code||r.area_name||null;
    const capacity=r.capacity??r.max_capacity??r.max_range??null;
    const uom=r.uom??r.capacity_uom??r.unit??null;
    const model=r.model??r.balance_model??null;
    const description=r.description??r.name??r.balance_description??null;
    const stamping_due_on=r.stamping_due_on??r.stamping_due_date??r.next_stamping_due_on??r.next_calibration_due??null;
    return {_uid:uid,_code:code,area_uid:area,description,capacity,model,uom,stamping_due_on,...r};
  });
  const areaStr=String(area_uid??"");
  const filtered=areaStr?norm.filter((r)=>String(r.area_uid??"")===areaStr):norm;
  const out=(filtered.length?filtered:norm).slice().sort(
    (a,b)=>String(a._code||"").localeCompare(String(b._code||""))||String(a.model||"").localeCompare(String(b.model||""))
  );
  return {data:out,error:null};
}

/* ─────────── GRN/Label metadata (augment AR No. from GRN view) ─────────── */
const normalizeMeta=(r={})=>({
  manufacturer:r.manufacturer??null,
  mfg_date:r.mfg_date??null,
  exp_date:r.exp_date??null,
  grn_no:r.grn_no??null,
  analytical_ref_no:r.analytical_ref_no??r.analytica_ref_no??null
});

export const getGrnMetaByBatch=async(material_code,item_batch_no)=>{
  const mc=String(material_code||"").trim();
  const bn=String(item_batch_no||"").trim();
  if(!mc||!bn) return {data:null,error:null};
  const bnNoPrefix=bn.replace(/^BATCH[-_ ]?/i,"");
  const batchList=Array.from(new Set([bn,bnNoPrefix].filter(Boolean)));

  const augmentArFromGrn=async(meta)=>{
    if(meta?.analytical_ref_no) return meta;
    try{
      const {data:arRow}=await supabase
        .from("vw_grn_line_with_containers")
        .select("analytica_ref_no")
        .eq("material_code",mc)
        .in("item_batch_no",batchList)
        .order("created_at",{ascending:false})
        .limit(1)
        .maybeSingle();
      if(arRow?.analytica_ref_no){return {...meta,analytical_ref_no:arRow.analytica_ref_no};}
    }catch(e){console.warn("augmentArFromGrn:",e?.message);}
    return meta;
  };

  try{
    const v1=await supabase
      .from("vw_label_prints_latest")
      .select("manufacturer,mfg_date,exp_date,grn_no,item_batch_no,printed_at")
      .eq("material_code",mc).in("item_batch_no",batchList)
      .order("printed_at",{ascending:false}).limit(1).maybeSingle();
    if(!v1.error&&v1.data){return {data:await augmentArFromGrn(normalizeMeta(v1.data)),error:null};}
  }catch(e){console.warn("getGrnMetaByBatch: vw_label_prints_latest",e?.message);}

  try{
    const v2=await supabase
      .from("label_prints")
      .select("manufacturer,mfg_date,exp_date,grn_no,item_batch_no,printed_at")
      .eq("material_code",mc).in("item_batch_no",batchList)
      .order("printed_at",{ascending:false}).limit(1).maybeSingle();
    if(!v2.error&&v2.data){return {data:await augmentArFromGrn(normalizeMeta(v2.data)),error:null};}
  }catch(e){console.warn("getGrnMetaByBatch: label_prints",e?.message);}

  try{
    const v3=await supabase
      .from("vw_palletize_cards")
      .select("manufacturer,mfg_date,exp_date,grn_no,item_batch_no,printed_at")
      .eq("material_code",mc).in("item_batch_no",batchList)
      .order("printed_at",{ascending:false}).limit(1).maybeSingle();
    if(!v3.error&&v3.data){return {data:await augmentArFromGrn(normalizeMeta(v3.data)),error:null};}
  }catch(e){console.warn("getGrnMetaByBatch: vw_palletize_cards",e?.message);}

  try{
    const v4=await supabase
      .from("vw_grn_line_with_containers")
      .select("manufacturer,mfg_date,exp_date,grn_no,analytica_ref_no,item_batch_no,created_at")
      .eq("material_code",mc).in("item_batch_no",batchList)
      .order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(!v4.error&&v4.data){return {data:normalizeMeta(v4.data),error:null};}
  }catch(e){console.warn("getGrnMetaByBatch: vw_grn_line_with_containers",e?.message);}

  return {data:null,error:null};
};

/* ─────────── Sessions & dashboard ─────────── */
export async function findOpenSession({serial_code,material_code,item_batch_no,pick_uid}){
  let q=supabase
    .from("qc_sampling_session")
    .select("*")
    .eq("serial_code",serial_code)
    .eq("material_code",material_code)
    .eq("item_batch_no",item_batch_no)
    .eq("status","IN_PROGRESS")
    .order("created_at",{ascending:false})
    .limit(1);

  if(pick_uid){ q=q.eq("pick_uid",pick_uid); }

  const {data,error}=await q.maybeSingle();
  return {data,error};
}

export async function createSessionFromPick(pick,requiredQty=0){
  const insertRow={
    pick_uid:pick.pick_uid,
    serial_code:pick.serial_code,
    ama_no:pick.ama_no,
    area_uid:pick.area_uid,
    material_code:pick.material_code,
    item_batch_no:pick.item_batch_no,
    uom:pick.uom,
    total_qty:pick.total_qty??null,
    required_qty:(Number.isFinite(requiredQty)&&requiredQty>0)?+Number(requiredQty).toFixed(3):0
  };
  const {data,error}=await supabase
    .from("qc_sampling_session")
    .insert(insertRow)
    .select("*")
    .maybeSingle();
  return {data,error};
}

export async function getSession(sampling_uid){
  const {data,error}=await supabase
    .from("qc_sampling_session")
    .select("*")
    .eq("sampling_uid",sampling_uid)
    .maybeSingle();
  return {data,error};
}

export async function listSessions(limit=100){
  return supabase.from("qc_sampling_session").select("*").order("created_at",{ascending:false}).limit(limit);
}

export async function getDashboard(sampling_uid){
  const {data,error}=await supabase
    .from("vw_qc_sampling_dashboard")
    .select("*")
    .eq("sampling_uid",sampling_uid)
    .maybeSingle();
  return {data,error};
}

/* ─────────── Session labels (new cols + legacy fallback) ─────────── */
export async function upsertSessionLabel(payloadIn){
  const {
    sampling_uid,labelRow,sample_qty,sample_containers,container_nos,
    sample_qty_mass_kg,sample_qty_vol_l,density_kg_per_l,sample_basis,sample_method,device_id
  }=payloadIn;

  const base={
    sampling_uid,
    label_uid:labelRow.label_uid,
    location_code:labelRow.location_code,
    sample_qty:(sample_qty===undefined)?null:+Number(sample_qty).toFixed(3),
    sample_containers:Number(sample_containers||0),
    exp_date:labelRow.exp_date,
    next_inspection_date:labelRow.next_inspection_date,
    container_nos:(container_nos&&container_nos.length)?container_nos:null
  };

  const ext={
    sample_qty_mass_kg:(sample_qty_mass_kg===undefined)?null:+Number(sample_qty_mass_kg).toFixed(3),
    sample_qty_vol_l:(sample_qty_vol_l===undefined)?null:+Number(sample_qty_vol_l).toFixed(3),
    density_kg_per_l:(density_kg_per_l===undefined)?null:+Number(density_kg_per_l).toFixed(3),
    sample_basis:sample_basis??null,
    sample_method:sample_method??null,
    device_id:(device_id??"").trim()||null
  };

  let {error}=await supabase.from("qc_sampling_session_labels").upsert(
    {...base,...ext},
    {onConflict:"sampling_uid,label_uid"}
  );
  if(error&&/column .* does not exist/i.test(error.message)){
    const {error:legacyError}=await supabase.from("qc_sampling_session_labels").upsert(
      base,
      {onConflict:"sampling_uid,label_uid"}
    );
    return {error:legacyError};
  }
  return {error:null};
}
export const updateSessionLabel=upsertSessionLabel;

export async function getSessionLabels(sampling_uid){
  let {data,error}=await supabase
    .from("qc_sampling_session_labels")
    .select("label_uid,sample_qty,sample_containers,container_nos,sample_qty_mass_kg,sample_qty_vol_l,density_kg_per_l,sample_basis,sample_method,device_id")
    .eq("sampling_uid",sampling_uid)
    .order("label_uid",{ascending:true});
  if(!error) return {data,error:null};
  const res=await supabase
    .from("qc_sampling_session_labels")
    .select("label_uid,sample_qty,sample_containers,container_nos")
    .eq("sampling_uid",sampling_uid)
    .order("label_uid",{ascending:true});
  return {data:res.data,error:res.error};
}

export async function deleteSessionLabel(sampling_uid,label_uid){
  return supabase
    .from("qc_sampling_session_labels")
    .delete()
    .eq("sampling_uid",sampling_uid)
    .eq("label_uid",label_uid);
}

/* ─────────── Weights ─────────── */
export async function getWeights(sampling_uid){
  const {data,error}=await supabase
    .from("qc_sampling_session_weights")
    .select("id,gross,tare,net,weighing_time,remarks")
    .eq("sampling_uid",sampling_uid)
    .order("id",{ascending:true});
  return {data,error};
}

export async function addWeightLine({sampling_uid,gross,tare,remarks}){
  const {data,error}=await supabase
    .from("qc_sampling_session_weights")
    .insert({
      sampling_uid,
      gross:+Number(gross).toFixed(3),
      tare:+Number(tare).toFixed(3),
      remarks:remarks||null
    })
    .select("id,gross,tare,net,weighing_time,remarks")
    .maybeSingle();
  return {data,error};
}

export async function updateWeightLine({id,gross,tare,remarks}){
  const patch={};
  if(gross!==undefined) patch.gross=+Number(gross).toFixed(3);
  if(tare!==undefined) patch.tare=+Number(tare).toFixed(3);
  if(remarks!==undefined) patch.remarks=remarks||null;
  const {data,error}=await supabase
    .from("qc_sampling_session_weights")
    .update(patch)
    .eq("id",id)
    .select("id,gross,tare,net,weighing_time,remarks")
    .maybeSingle();
  return {data,error};
}

export async function deleteWeightLine(id){
  return supabase
    .from("qc_sampling_session_weights")
    .delete()
    .eq("id",id);
}

/* ─────────── Daily verification (safe column choice) ─────────── */
export async function getLatestVerification(balanceToken){
  const q=supabase
    .from("vw_latest_daily_verification_log")
    .select("id,balance_id,balance_balance_id,balance_description,balance_capacity,balance_model,verification_status,effective_date,date,created_at,user_email,verifier_email")
    .limit(1);
  const {data,error}=await applyBalanceFilter(q,balanceToken).maybeSingle();
  return {data,error};
}

export async function checkDailyVerificationToday(balanceToken,dateISO){
  try{
    const targetDate=(dateISO?String(dateISO).slice(0,10):localYmd());
    {
      const q=supabase
        .from("vw_daily_verification_log")
        .select("verification_status")
        .eq("date",targetDate)
        .order("created_at",{ascending:false})
        .limit(1);
      const {data,error}=await applyBalanceFilter(q,balanceToken).maybeSingle();
      if(error) return {ok:false,msg:error.message};
      if(data){
        const ok=String(data.verification_status||"").toLowerCase()==="verified";
        return ok?{ok:true,msg:"Verified"}:{ok:false,msg:"Found but not VERIFIED."};
      }
    }
    {
      const q=supabase
        .from("vw_latest_daily_verification_log")
        .select("effective_date,verification_status")
        .limit(1);
      const {data,error}=await applyBalanceFilter(q,balanceToken).maybeSingle();
      if(error) return {ok:false,msg:error.message};
      if(data&&String(data.effective_date||"").slice(0,10)===targetDate){
        const ok=String(data.verification_status||"").toLowerCase()==="verified";
        return ok?{ok:true,msg:"Verified"}:{ok:false,msg:"Found but not VERIFIED."};
      }
      return {ok:false,msg:"No verification record for the given date."};
    }
  }catch(e){
    return {ok:false,msg:e?.message||"Verification lookup failed."};
  }
}

/* ─────────── Save balance snapshot ─────────── */
export async function saveBalanceSnapshot(sampling_uid,bal,verifiedOnISO){
  const balance_uid=bal._uid??bal.id??null;
  const balance_id=bal._code??bal.balance_id??null;
  return supabase
    .from("qc_sampling_session")
    .update({
      balance_uid,
      balance_id,
      balance_description:bal.description,
      balance_model:bal.model,
      balance_capacity:bal.capacity,
      balance_uom:bal.uom,
      balance_stamping_due_on:bal.stamping_due_on,
      balance_daily_verified_on:verifiedOnISO
    })
    .eq("sampling_uid",sampling_uid);
}

/* ─────────── Loss / Reallocation RPC wrappers ─────────── */
export async function applyLoss(sampling_uid,qty,reason){
  return supabase.rpc("fn_qc_sampling_apply_loss",{
    p_sampling_uid:sampling_uid,
    p_qty:+Number(qty).toFixed(3),
    p_reason:String(reason??"").trim()||null
  });
}

export async function reallocateToSource(sampling_uid,opts){
  const wipe=!!(opts&&opts.wipe);
  return supabase.rpc("fn_qc_sampling_reallocate",{
    p_sampling_uid:sampling_uid,
    p_wipe_session:wipe
  });
}

/* ✅ NEW: commit sampling using containerized consumption (v2) */
export async function commitContainerized(sampling_uid){
  return supabase.rpc("fn_qc_sampling_commit_v2",{p_sampling_uid:sampling_uid});
}

/* ✅ Optional: use new relocation RPC that moves leftovers per container */
export async function reallocateToSourceV2(sampling_uid,toLocation=null){
  return supabase.rpc("fn_qc_sampling_reallocate_v2",{
    p_sampling_uid:sampling_uid,
    p_to_location:toLocation
  });
}

/* Legacy completion (kept for compatibility) */
export async function completeSession(sampling_uid){
  return supabase.rpc("fn_qc_sampling_complete",{p_sampling_uid:sampling_uid});
}
export const tryParseJson=(t)=>{
  try{ return typeof t==="string"?JSON.parse(t):t; }
  catch(_){ return null; }
};