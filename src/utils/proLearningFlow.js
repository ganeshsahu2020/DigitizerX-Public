// src/utils/proLearningFlow.js
import {DEFAULT_TRACK_KEY,getFlowSteps}from"../config/proFlowConfig";
import {supabase}from"./supabaseClient";

const nowIso=()=>new Date().toISOString();
const safeTrim=(v)=>String(v??"").trim();

/* ---------------- Normalizers (strict-mode safe) ---------------- */
const normKey=(v)=>safeTrim(v).toLowerCase().replace(/_/g,"-");

// Step aliases: merge common variants → ONE canonical key
const STEP_ALIASES={
  "daily-verification-log":"dailyverification-log",
  "monthly-calibration-log":"monthlycalibration-log",
  "weight-box-master":"weightbox-master",
  "standard-weight-master":"standardweight-master",
  "monthly-calibration-process":"monthlycalibration-log",
};

const normStepKey=(k)=>{
  const kk=normKey(k);
  return STEP_ALIASES[kk]||kk;
};

async function getSession(){
  const {data:{session}={}}=await supabase.auth.getSession();
  return session||null;
}

async function getUid(){
  const s=await getSession();
  return s?.user?.id||null;
}

async function getEmail(){
  const s=await getSession();
  return s?.user?.email||"";
}

const uniq=(arr)=>Array.from(new Set((arr||[]).filter(Boolean)));

const toTrackKey=(v)=>{
  const s=safeTrim(v).toLowerCase();
  if(s==="hr") return"hr";
  if(s==="engineering") return"engineering";
  if(s==="core") return"core";
  if(s==="default") return"core"; // ✅ normalize old default → core
  return"core"; // ✅ core is the true default
};

const parseRoles=(row)=>{
  const out=[];

  // roles[] column
  const rArr=row?.roles;
  if(Array.isArray(rArr)){
    for(const x of rArr){
      const s=safeTrim(x);
      if(s) out.push(s);
    }
  }

  // role text column (often "Hr, Operator")
  const rText=safeTrim(row?.role);
  if(rText){
    for(const part of rText.split(",")){
      const s=safeTrim(part);
      if(s) out.push(s);
    }
  }

  return uniq(out.map((x)=>x.toLowerCase()));
};

const inferFromStrings=({roles=[],designation="",department="",email=""})=>{
  const r=(roles||[]).map((x)=>String(x||"").toLowerCase());

  const des=String(designation||"").toLowerCase();
  const dep=String(department||"").toLowerCase();
  const em=String(email||"").toLowerCase();

  // HR
  if(r.includes("hr")||des.includes("hr")||dep.includes("hr")||em.startsWith("hr@")) return"hr";

  // Engineering
  if(r.includes("engineering")||des.includes("engineer")||dep.includes("engineering")||em.startsWith("engineering@")) return"engineering";

  return"core";
};

async function getRoleSignals(){
  const uid=await getUid();
  const email=await getEmail();

  if(!uid){
    return{roles:[],designation:"",department:"",email};
  }

  // 1) user_management (auth_uid link)
  let roles=[];
  try{
    const {data}=await supabase
      .from("user_management")
      .select("roles,role")
      .eq("auth_uid",uid)
      .maybeSingle();

    roles=parseRoles(data);
  }catch{
    roles=[];
  }

  // 2) user_profiles (user_id link)
  let designation="";
  let department="";
  try{
    const {data}=await supabase
      .from("user_profiles")
      .select("designation,department")
      .eq("user_id",uid)
      .maybeSingle();

    designation=safeTrim(data?.designation);
    department=safeTrim(data?.department);
  }catch{
    designation="";
    department="";
  }

  return{roles,designation,department,email};
}

async function autoSetTrackIfMissing({existingTrackKey,inferredTrackKey}){
  const uid=await getUid();
  if(!uid) return;

  const existing=toTrackKey(existingTrackKey);
  const inferred=toTrackKey(inferredTrackKey);

  // only auto-set if empty/invalid OR still default
  if(existing&&existing!=="core"&&existing!==DEFAULT_TRACK_KEY) return;
  if(!inferred) return;

  try{
    await supabase
      .from("pro_learning_state")
      .upsert({
        user_id:uid,
        active_track:inferred,
        strict_mode:true,
        started_at:nowIso(),
        updated_at:nowIso(),
      },{onConflict:"user_id"});
  }catch{}
}

export async function getActiveTrack(){
  const uid=await getUid();
  if(!uid) return{trackKey:"core",strict:true};

  // Read saved preference (if any)
  let savedTrack="core";
  let strict=true;

  try{
    const {data}=await supabase
      .from("pro_learning_state")
      .select("active_track,strict_mode")
      .eq("user_id",uid)
      .maybeSingle();

    savedTrack=toTrackKey(data?.active_track||"core");
    strict=!!data?.strict_mode;
  }catch{
    savedTrack="core";
    strict=true;
  }

  // Infer based on role/designation/department/email
  const sig=await getRoleSignals();
  const inferred=inferFromStrings(sig);

  // Auto-set once if missing/default
  await autoSetTrackIfMissing({existingTrackKey:savedTrack,inferredTrackKey:inferred});

  // If user has explicitly set something (not default), keep it.
  const finalTrack=(savedTrack&&savedTrack!=="core")?savedTrack:toTrackKey(inferred);

  return{trackKey:finalTrack,strict};
}

export async function setActiveTrack(trackKey){
  const uid=await getUid();
  if(!uid) throw new Error("Missing session");

  const t=toTrackKey(trackKey||"core");

  const {error}=await supabase
    .from("pro_learning_state")
    .upsert({
      user_id:uid,
      active_track:t,
      strict_mode:true,
      started_at:nowIso(),
      updated_at:nowIso(),
    },{onConflict:"user_id"});

  if(error) throw error;

  try{window.dispatchEvent(new Event("dx-flow-refresh"));}catch{}
}

export async function fetchFlowProgress({trackKey,flowKey}){
  const uid=await getUid();
  if(!uid) throw new Error("Missing session");

  const tk=toTrackKey(trackKey||"core");
  const fk=safeTrim(flowKey);

  if(!fk) throw new Error("Missing flowKey");

  const {data,error}=await supabase
    .from("pro_learning_progress")
    .select("user_id,track_key,flow_key,current_step_key,completed_steps,status,started_at,completed_at,updated_at")
    .eq("user_id",uid)
    .eq("track_key",tk)
    .eq("flow_key",fk)
    .maybeSingle();

  if(error) throw error;

  // ✅ If row doesn't exist, return null (do NOT fabricate a default object)
  return data||null;
}

export async function ensureFlowInitialized({trackKey,flowKey}){
  const uid=await getUid();
  if(!uid) throw new Error("Missing session");

  const tk=toTrackKey(trackKey||"core");
  const fk=safeTrim(flowKey);

  if(!fk) throw new Error("Missing flowKey");

  const steps=getFlowSteps(tk,fk);
  const first=steps?.[0]||null;

  const cur=await fetchFlowProgress({trackKey:tk,flowKey:fk});

  // ✅ If row exists, RETURN IT even if current_step_key is null (completed flows)
  if(cur) return cur;

  // ✅ Only create a new row if it truly doesn't exist
  const {error}=await supabase
    .from("pro_learning_progress")
    .upsert({
      user_id:uid,
      track_key:tk,
      flow_key:fk,
      current_step_key:first,
      completed_steps:[],
      status:first?"in_progress":"not_started",
      started_at:first?nowIso():null,
      updated_at:nowIso(),
    },{onConflict:"user_id,track_key,flow_key"});

  if(error) throw error;

  return await fetchFlowProgress({trackKey:tk,flowKey:fk});
}

/* ---------------- Strict-mode logic (normalized) ---------------- */

export function computeNextStep({trackKey,flowKey,completedSteps}){
  const tk=toTrackKey(trackKey||"core");
  const fk=safeTrim(flowKey);

  // NOTE: keep flowKey as-is for config lookup; normalize only the step ids.
  const steps=(getFlowSteps(tk,fk)||[]).map(normStepKey).filter(Boolean);
  const doneSet=new Set((completedSteps||[]).map(normStepKey).filter(Boolean));

  for(const s of steps){
    if(!doneSet.has(s)) return s;
  }
  return null;
}

export function isStepAllowedStrict({trackKey,flowKey,stepKey,completedSteps}){
  const sk=normStepKey(stepKey);
  if(!sk) return false;

  const done=(completedSteps||[]).map(normStepKey).filter(Boolean);
  if(done.includes(sk)) return true;

  const next=computeNextStep({trackKey,flowKey,completedSteps:done});
  return next===sk;
}

export async function completeStep({trackKey,flowKey,stepKey}){
  const uid=await getUid();
  if(!uid) throw new Error("Missing session");

  const tk=toTrackKey(trackKey||"core");
  const fk=safeTrim(flowKey);
  const sk=normStepKey(stepKey);

  if(!fk) throw new Error("Missing flowKey");
  if(!sk) throw new Error("Missing stepKey");

  const cur=await ensureFlowInitialized({trackKey:tk,flowKey:fk});

  const existing=(cur?.completed_steps||[]).map(normStepKey).filter(Boolean);
  const completed=uniq([...existing,sk]);

  const next=computeNextStep({trackKey:tk,flowKey:fk,completedSteps:completed});
  const isDone=!next;

  const {error}=await supabase
    .from("pro_learning_progress")
    .upsert({
      user_id:uid,
      track_key:tk,
      flow_key:fk,
      completed_steps:completed,
      current_step_key:next,
      status:isDone?"completed":"in_progress",
      completed_at:isDone?nowIso():null,
      updated_at:nowIso(),
    },{onConflict:"user_id,track_key,flow_key"});

  if(error) throw error;

  // ✅ sanity guard (prevents silent bad writes from empty keys)
  if(!sk) throw new Error("Missing stepKey");

  try{window.dispatchEvent(new Event("dx-flow-refresh"));}catch{}
  return{next,isDone};
}