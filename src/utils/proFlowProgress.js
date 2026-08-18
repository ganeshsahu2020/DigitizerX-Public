// src/utils/proFlowProgress.js
import toast from"react-hot-toast";

import{DEFAULT_TRACK_KEY}from"../config/proFlowConfig";
import{getActiveTrack,completeStep}from"./proLearningFlow";

const safeTrim=(v)=>String(v??"").trim();

/* ---------------- key normalization (MUST match guard/console/buttons) ---------------- */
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
 * Mark a strict learning step complete (SOURCE OF TRUTH)
 * ✅ Writes into pro_learning_progress via proLearningFlow.completeStep()
 *
 * Required:
 * - flowKey: the module key, e.g. "material-inward"
 * - stepId: the step/submodule key, e.g. "palletization"
 */
export const markFlowComplete=async({trackKey,flowKey,stepId})=>{
  const fk=normFlowKey(flowKey);
  const sk=normFlowKey(stepId);

  if(!fk)throw new Error("Missing flowKey");
  if(!sk)throw new Error("Missing stepId");

  // If caller didn't pass trackKey, use active track (or default)
  let tk=safeTrim(trackKey);
  if(!tk){
    const active=await getActiveTrack().catch(()=>null);
    tk=safeTrim(active?.trackKey)||DEFAULT_TRACK_KEY;
  }

  await completeStep({trackKey:tk,flowKey:fk,stepKey:sk});

  try{window.dispatchEvent(new Event("dx-flow-refresh"));}catch{}
  try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}

  toast.success("Step marked as complete");
};

/**
 * ✅ Backwards-compatible alias
 * Some parts of the app still call completeLearningStep(...)
 * Keeping this prevents runtime ReferenceError.
 */
export const completeLearningStep=async(args)=>markFlowComplete(args);

export const tryMarkFlowComplete=async(args)=>{
  try{
    await markFlowComplete(args);
    return{ok:true};
  }catch(e){
    toast.error(e?.message||"Could not mark step complete");
    return{ok:false,error:e};
  }
};