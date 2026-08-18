// src/utils/dispensing.api.js
import {supabase}from "./supabaseClient";

/* ---------------- common helpers ---------------- */

const withEsign=(userEmail,signedBy)=>{
  if(!userEmail&&!signedBy)return null;
  if(userEmail&&signedBy){
    return`${userEmail} [e-sign:${signedBy}]`;
  }
  return userEmail||signedBy||null;
};

const appendRemark=(base,remark,signedBy)=>{
  let out=base||"";
  if(remark){
    out+=` | Remark: ${remark}`;
  }
  if(signedBy){
    out+=` | e-sign: ${signedBy}`;
  }
  return out;
};

/* ---------------- Stage Out / Relocate ---------------- */

/** Label-level Stage Out dashboard view (aligned to vw_disp_stageout_dashboard) */
const STAGEOUT_LABEL_VIEW="vw_disp_stageout_dashboard";

/** Load Stage Out dashboard view + current auth user email
 *  Uses STAGEOUT_LABEL_VIEW which is label-level per label_uid
 */
export const loadStageOutDashboard=async()=>{
  const {data:auth,error:authErr}=await supabase.auth.getUser();
  if(authErr)throw authErr;
  const userEmail=auth?.user?.email??null;

  const {data,error}=await supabase
    .from(STAGEOUT_LABEL_VIEW)
    .select("*")
    .order("serial_code",{ascending:true})
    .order("apoa_no",{ascending:true})
    .order("po_code",{ascending:true})
    .order("material_code",{ascending:true})
    .order("item_batch_no",{ascending:true})
    .order("label_uid",{ascending:true});

  if(error)throw error;

  return{rows:data||[],userEmail};
};

/**
 * Stage Out = create/update disp_stageout row keyed by (po_code,label_uid)
 * Fills all NOT NULL columns using vw_disp_stageout_dashboard row
 */
export const saveStageOutRecord=async({row,userEmail,signedBy})=>{
  const actor=withEsign(userEmail,signedBy);
  const now=new Date().toISOString();

  const stageIn=Number(row.staged_qty??row.stage_in_qty??0);
  const disp=Number(row.dispensed_qty??0);
  const left=Number(
    row.left_over_qty??row.leftover_qty??stageIn-disp
  );

  const payload={
    serial_code:row.serial_code,
    apoa_no:row.apoa_no,
    po_code:row.po_code,
    ebr_no:row.ebr_no??null,
    label_uid:row.label_uid,

    material_code:row.material_code,
    material_name:row.material_name??null,
    item_batch_no:row.item_batch_no,
    uom:row.uom,

    staging_location:row.staging_location,
    source_location:row.source_location??null,

    stage_in_qty:stageIn,
    dispensed_qty:disp,
    leftover_qty:left,

    containers:row.containers??null,
    no_of_packs:row.no_of_packs??null,

    status:"STAGE_OUT",
    stage_out_at:now,
    stage_out_by:actor,

    created_by:actor,
    updated_at:now
  };

  const {data,error}=await supabase
    .from("disp_stageout")
    .upsert(payload,{
      // match composite unique index: (po_code,label_uid)
      onConflict:"po_code,label_uid"
    })
    .select("id")
    .maybeSingle();

  if(error){
    console.error("[saveStageOutRecord] error",error);
    throw error;
  }
  return data?.id||null;
};

/**
 * Relocate = mark label as RELOCATED in disp_stageout
 * Remark is folded into relocated_by string for easy GMP traceability
 */
export const relocateStageOutRecord=async({row,userEmail,signedBy,remark})=>{
  const actor=withEsign(userEmail,signedBy);
  const now=new Date().toISOString();

  const relocatedBy=appendRemark(actor,remark,null);

  const {error}=await supabase
    .from("disp_stageout")
    .update({
      status:"RELOCATED",
      relocated_by:relocatedBy,
      relocated_at:now,
      updated_at:now
    })
    .eq("label_uid",row.label_uid)
    .eq("po_code",row.po_code);

  if(error){
    console.error("[relocateStageOutRecord] error",error);
    throw error;
  }
};

/* ---------------- Issue to Production ---------------- */

/** Load Issue dashboard view (merged with Stage Out status) + user email */
export const loadIssueDashboard=async()=>{
  const {data:auth,error:authErr}=await supabase.auth.getUser();
  if(authErr)throw authErr;
  const userEmail=auth?.user?.email??null;

  const [issueRes,stageoutRes]=await Promise.all([
    supabase
      .from("vw_disp_issue_dashboard")
      .select("*")
      .order("po_code",{ascending:true})
      .order("material_code",{ascending:true}),
    supabase
      .from("disp_stageout")
      .select("po_code,label_uid,status")
  ]);

  if(issueRes.error)throw issueRes.error;
  if(stageoutRes.error)throw stageoutRes.error;

  const stageMap={};
  (stageoutRes.data||[]).forEach((s)=>{
    stageMap[`${s.po_code}|${s.label_uid}`]=s.status;
  });

  const merged=(issueRes.data||[]).map((r)=>({
    ...r,
    stage_status:stageMap[`${r.po_code}|${r.label_uid}`]||"PENDING"
  }));

  return{rows:merged,userEmail};
};

export const issueToProductionRecord=async({
  row,
  userEmail,
  issueLocation,
  signedBy,
  remark
})=>{
  const now=new Date().toISOString();
  const actor=withEsign(userEmail,signedBy);
  const loc=issueLocation||"WIP-PROD-01";

  const payload={
    serial_code:row.serial_code,
    apoa_no:row.apoa_no,
    po_code:row.po_code,
    product_name:row.product_name,
    ebr_no:row.ebr_no,
    material_code:row.material_code,
    material_name:row.material_name,
    item_batch_no:row.item_batch_no,
    uom:row.uom,
    label_uid:row.label_uid,
    dispensed_qty:row.dispensed_qty,
    dispensed_containers:row.dispensed_packs??null,
    no_of_packs:row.dispensed_packs??null,
    issue_location:loc,
    status:"ISSUED",
    issued_at:now,
    issued_by:actor
  };

  const {error}=await supabase
    .from("disp_issue_to_production")
    .upsert(payload,{onConflict:"po_code,label_uid"});

  if(error){
    console.error("[issueToProductionRecord] error",error);
    throw error;
  }
};
