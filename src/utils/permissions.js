// src/utils/permissions.js
import {supabase}from"./supabaseClient";
import {getUserSafe,getSessionSafe,clearSessionSafe}from"./authSession";

/**
 * Tiered access model (stable + fast)
 * - Internal EMP users: ACL-only (no subscription needed)
 * - Public users: entitlement required; pro-only requires active sub
 * - Admin bypass uses dx_is_admin() (server truth)
 *
 * Key performance fix:
 * - Resolve employee_id via user_profiles(user_id) first (fast)
 * - Avoid vw_user_management_ext* views (often heavy/recursive)
 *
 * StrictMode / lock fix:
 * - ALL session/user reads go through authSession single-flight
 */

let _cache=null;        // {employeeId,role,designation,rights,rightsSet,plan,subActive,entitlementsSet,starterEntitlementsSet,internal,trainingRequired,trainingComplete,_ts}
let _inflight=null;
let _subscribed=false;
let _channel=null;

let _entCache=null;      // {plan,starterSet,planSet,combinedSet,_ts}
let _subCache=null;      // {plan,status,current_period_end,subActive,_ts}
let _trainingCache=null; // {authUid,trainingRequired,trainingComplete,_ts}

let _lastRun=0;

const CACHE_TTL_MS=60_000;
const MIN_INTERVAL_MS=2_000;

const ENT_TTL_MS=60_000;
const SUB_TTL_MS=30_000;
const TRAINING_TTL_MS=30_000;

const DEFAULT_TIMEOUTMS=8_000;
const DEFAULT_RETRIES=0;

const safeTrim=(v)=>String(v??"").trim();
const toKey=(v)=>safeTrim(v).toLowerCase();

/* ---------------- helpers ---------------- */

const rightsShapeFallback=(employeeId=null)=>( {
  employeeId,
  role:[],
  designation:[],
  rights:{},
  rightsSet:new Set(),
  plan:"starter",
  subActive:false,
  entitlementsSet:new Set(),
  starterEntitlementsSet:new Set(),
  internal:false,
  trainingRequired:false,
  trainingComplete:true,
  _ts:Date.now()
});

function withTimeout(p,ms,label="request"){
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
}

const delay=(ms)=>new Promise((r)=>setTimeout(r,ms));

const emitRefreshed=(payload)=>{
  try{
    window.dispatchEvent(new CustomEvent("dx-acl-refreshed",{detail:payload}));
  }catch{}
};

// ✅ ONLY real employee IDs are internal (EMP123, EMP-123, EMP-ADMIN)
const isEmployeeIdInternal=(employeeId)=>{
  const s=String(employeeId||"").trim().toUpperCase();
  if(!s) return false;
  if(s==="EMP-ADMIN"||s==="EMPADMIN") return true;
  return /^EMP-?\d+$/.test(s);
};

/* ---------------- session via authSession ---------------- */

async function getSessionUser(){
  try{
    return await getUserSafe();
  }catch{
    return null;
  }
}

async function getAuthUid(){
  const u=await getSessionUser();
  return u?.id??null;
}

async function getCurrentEmail(){
  const u=await getSessionUser();
  return u?.email??null;
}

async function rpcEmployeeId(){
  try{
    const r=await withTimeout(
      supabase.rpc("my_employee_id"),
      5_000,
      "rpc.my_employee_id"
    );
    if(r?.error) return null;
    return r?.data||null;
  }catch{
    return null;
  }
}

const isActiveSub=(row)=>{
  if(!row) return false;
  const status=String(row.status||"").toLowerCase();
  if(status!=="active"&&status!=="trialing") return false;
  if(!row.current_period_end) return true;
  const end=new Date(row.current_period_end);
  return !Number.isNaN(end.getTime())&&end.getTime()>Date.now();
};

/* ---------------- admin helpers ---------------- */

export async function getIsAdmin(){
  try{
    const session=await getSessionSafe();
    if(!session?.access_token) return false;

    const r=await withTimeout(
      supabase.rpc("dx_is_admin"),
      5_000,
      "rpc.dx_is_admin"
    );
    if(r?.error) return false;
    return !!r?.data;
  }catch{
    return false;
  }
}

/* ---------------- subscription + entitlements ---------------- */

async function fetchMySubscriptionSoft({force=false}={}){
  const now=Date.now();
  if(!force&&_subCache&&now-(_subCache._ts||0)<SUB_TTL_MS) return _subCache;

  const authUid=await getAuthUid();
  if(!authUid){
    _subCache={plan:"starter",status:"none",current_period_end:null,subActive:false,_ts:Date.now()};
    return _subCache;
  }

  const normalize=(row)=>( {
    plan:String(row?.plan||"starter").toLowerCase(),
    status:row?.status||"none",
    current_period_end:row?.current_period_end||null,
    subActive:isActiveSub(row),
    _ts:Date.now()
  });

  // preferred: user_subscriptions
  try{
    const v=await withTimeout(
      supabase
        .from("user_subscriptions")
        .select("plan,status,current_period_end,updated_at")
        .eq("auth_uid",authUid)
        .maybeSingle(),
      6_000,
      "select.user_subscriptions"
    );
    if(!v.error&&v.data){
      _subCache=normalize(v.data);
      return _subCache;
    }
  }catch{}

  // fallback: subscriptions
  try{
    const t=await withTimeout(
      supabase
        .from("subscriptions")
        .select("status,current_period_end,updated_at")
        .eq("user_id",authUid)
        .maybeSingle(),
      6_000,
      "select.subscriptions"
    );
    if(t?.error) throw t.error;
    _subCache=normalize({...t.data,plan:"starter"});
    return _subCache;
  }catch{
    _subCache={plan:"starter",status:"none",current_period_end:null,subActive:false,_ts:Date.now()};
    return _subCache;
  }
}

async function fetchEntitlementsForPlan(plan,{force=false}={}){
  const now=Date.now();
  const p=String(plan||"starter").toLowerCase();

  if(!force&&_entCache&&_entCache.plan===p&&now-(_entCache._ts||0)<ENT_TTL_MS){
    return _entCache;
  }

  const plans=(p==="pro"||p==="enterprise")?["starter",p]:["starter"];

  try{
    const r=await withTimeout(
      supabase
        .from("plan_entitlements")
        .select("plan,submodule_id")
        .in("plan",plans),
      7_000,
      "select.plan_entitlements"
    );
    if(r.error) throw r.error;

    const starterSet=new Set();
    const planSet=new Set();

    for(const row of (r.data||[])){
      const accessKey=toKey(row?.submodule_id);
      if(!accessKey) continue;

      const rowPlan=String(row?.plan||"").toLowerCase();
      if(rowPlan==="starter") starterSet.add(accessKey);
      if(rowPlan===p) planSet.add(accessKey);
    }

    const combined=new Set([...starterSet,...planSet]);
    _entCache={plan:p,starterSet,planSet,combinedSet:combined,_ts:Date.now()};
    return _entCache;
  }catch{
    const starterSet=new Set();
    const planSet=new Set();
    const combinedSet=new Set();
    _entCache={plan:p,starterSet,planSet,combinedSet,_ts:Date.now()};
    return _entCache;
  }
}

async function fetchTrainingStatusSoft({authUid,plan,subActive,force=false}={}){
  const uid=safeTrim(authUid);
  const planLower=String(plan||"starter").toLowerCase();
  const trainingRequired=!!subActive&&(planLower==="pro"||planLower==="enterprise");

  if(!uid||!trainingRequired){
    _trainingCache={
      authUid:uid||null,
      trainingRequired:false,
      trainingComplete:true,
      _ts:Date.now()
    };
    return _trainingCache;
  }

  const now=Date.now();
  if(
    !force&&
    _trainingCache&&
    _trainingCache.authUid===uid&&
    now-(_trainingCache._ts||0)<TRAINING_TTL_MS
  ){
    return _trainingCache;
  }

  try{
    const r=await withTimeout(
      supabase
        .from("pro_training_status")
        .select("training_completed")
        .eq("user_id",uid)
        .maybeSingle(),
      6_000,
      "select.pro_training_status"
    );

    if(r?.error) throw r.error;

    _trainingCache={
      authUid:uid,
      trainingRequired:true,
      trainingComplete:!!r?.data?.training_completed,
      _ts:Date.now()
    };
    return _trainingCache;
  }catch{
    _trainingCache={
      authUid:uid,
      trainingRequired:true,
      trainingComplete:false,
      _ts:Date.now()
    };
    return _trainingCache;
  }
}

/* ---------------- employee id resolution (FAST) ---------------- */

async function resolveEmployeeId({authUid,email}){
  // 1) RPC
  let employeeId=await rpcEmployeeId();
  if(employeeId) return employeeId;

  // 2) user_profiles by user_id
  if(authUid){
    try{
      const r=await withTimeout(
        supabase
          .from("user_profiles")
          .select("employee_id")
          .eq("user_id",authUid)
          .maybeSingle(),
        5_000,
        "select.user_profiles"
      );
      if(!r?.error&&r?.data?.employee_id) return r.data.employee_id;
    }catch{}
  }

  // 3) user_management by auth_uid
  if(authUid){
    try{
      const r=await withTimeout(
        supabase
          .from("user_management")
          .select("employee_id")
          .eq("auth_uid",authUid)
          .maybeSingle(),
        5_000,
        "select.user_management.auth_uid"
      );
      if(!r?.error&&r?.data?.employee_id) return r.data.employee_id;
    }catch{}
  }

  // 4) user_management by email (keep last)
  if(email){
    try{
      const r=await withTimeout(
        supabase
          .from("user_management")
          .select("employee_id")
          .ilike("email",email)
          .maybeSingle(),
        5_000,
        "select.user_management.email"
      );
      if(!r?.error&&r?.data?.employee_id) return r.data.employee_id;
    }catch{}
  }

  return null;
}

/* ---- realtime: single subscription, no storms ---- */
async function subscribeRealtime(employeeId){
  if(_subscribed||!employeeId) return;
  _subscribed=true;

  try{
    if(_channel){
      try{supabase.removeChannel(_channel);}catch{}
      _channel=null;
    }

    _channel=supabase
      .channel(`acl_rm_${employeeId}`)
      .on(
        "postgres_changes",
        {event:"*",schema:"public",table:"role_management",filter:`employee_id=eq.${employeeId}`},
        ()=>{
          _cache=null;
          _lastRun=0;
          try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
        }
      )
      .subscribe();
  }catch{}
}

/* ---------------- core fetch ---------------- */

async function _fetchCore(){
  const authUid=await getAuthUid();
  const email=await getCurrentEmail();

  const sub=await fetchMySubscriptionSoft({force:false});
  const ent=await fetchEntitlementsForPlan(sub.plan,{force:false});
  const training=await fetchTrainingStatusSoft({
    authUid,
    plan:sub.plan,
    subActive:sub.subActive,
    force:false
  });

  if(!authUid&&!email){
    _cache={
      ...rightsShapeFallback(null),
      plan:sub.plan,
      subActive:!!sub.subActive,
      entitlementsSet:ent.combinedSet,
      starterEntitlementsSet:ent.starterSet,
      internal:false,
      trainingRequired:false,
      trainingComplete:true,
      _ts:Date.now()
    };
    return _cache;
  }

  const employeeId=await resolveEmployeeId({authUid,email});
  const internal=isEmployeeIdInternal(employeeId);

  const plan=internal?"internal":String(sub.plan||"starter").toLowerCase();
  const subActive=internal?true:!!sub.subActive;

  const entitlementsSet=internal
    ?new Set()
    :(subActive?ent.combinedSet:ent.starterSet);

  const starterEntitlementsSet=internal?new Set():ent.starterSet;

  if(!employeeId){
    _cache={
      ...rightsShapeFallback(null),
      plan,
      subActive,
      entitlementsSet,
      starterEntitlementsSet,
      internal:false,
      trainingRequired:internal?false:!!training?.trainingRequired,
      trainingComplete:internal?true:training?.trainingComplete!==false,
      _ts:Date.now()
    };
    return _cache;
  }

  // role_management
  let role=[],designation=[],rights={},module_rights=[];
  try{
    const rm=await withTimeout(
      supabase
        .from("role_management")
        .select("role,designation,rights,module_rights")
        .eq("employee_id",employeeId)
        .maybeSingle(),
      6_000,
      "select.role_management"
    );

    if(rm.error) throw rm.error;

    role=Array.isArray(rm?.data?.role)?rm.data.role:[];
    designation=Array.isArray(rm?.data?.designation)?rm.data.designation:[];
    rights=(rm?.data?.rights&&typeof rm.data.rights==="object")?rm.data.rights:{};
    module_rights=Array.isArray(rm?.data?.module_rights)?rm.data.module_rights:[];
  }catch{
    _cache={
      ...rightsShapeFallback(employeeId),
      plan,
      subActive,
      entitlementsSet,
      starterEntitlementsSet,
      internal,
      trainingRequired:internal?false:!!training?.trainingRequired,
      trainingComplete:internal?true:training?.trainingComplete!==false,
      _ts:Date.now()
    };
    return _cache;
  }

  const rightsKeysLower=Object.keys(rights||{}).map((k)=>toKey(k)).filter(Boolean);
  const moduleRightsLower=(module_rights||[]).map((k)=>toKey(k)).filter(Boolean);
  const rightsSet=new Set([...rightsKeysLower,...moduleRightsLower]);

  const next={
    employeeId,
    role,
    designation,
    rights,
    rightsSet,
    plan,
    subActive,
    entitlementsSet,
    starterEntitlementsSet,
    internal,
    trainingRequired:internal?false:!!training?.trainingRequired,
    trainingComplete:internal?true:training?.trainingComplete!==false,
    _ts:Date.now()
  };

  const changed=
    !_cache||
    _cache.employeeId!==next.employeeId||
    _cache.plan!==next.plan||
    _cache.subActive!==next.subActive||
    _cache.internal!==next.internal||
    _cache.trainingRequired!==next.trainingRequired||
    _cache.trainingComplete!==next.trainingComplete||
    JSON.stringify({role:_cache.role,designation:_cache.designation,rights:_cache.rights})!==JSON.stringify({role:next.role,designation:next.designation,rights:next.rights});

  _cache=next;
  if(changed) emitRefreshed(next);

  subscribeRealtime(employeeId);

  return _cache;
}

/* ---------------- public API ---------------- */

export async function fetchMyRights(options={}){
  const opts=typeof options==="boolean"?{force:options}:options;
  const {force=false,timeoutMs=DEFAULT_TIMEOUTMS,retries=DEFAULT_RETRIES,silent=true}=opts;

  const now=Date.now();
  if(!force&&_cache&&now-(_cache._ts||0)<CACHE_TTL_MS) return _cache;
  if(!force&&_cache&&now-_lastRun<MIN_INTERVAL_MS) return _cache;

  if(_inflight) return _inflight;

  _inflight=(async()=>{
    let attempt=0;
    const maxAttempts=Math.max(1,Number(retries||0)+1);

    while(attempt<maxAttempts){
      attempt+=1;
      try{
        const result=await withTimeout(_fetchCore(),timeoutMs,"fetchMyRights");
        return result;
      }catch(e){
        if(!silent) console.warn("[acl] timeout:",e?.message||String(e));
        if(attempt<maxAttempts){await delay(250*attempt);continue;}
        return _cache||rightsShapeFallback(null);
      }finally{
        _lastRun=Date.now();
      }
    }

    return _cache||rightsShapeFallback(null);
  })()
    .catch(()=>_cache||rightsShapeFallback(null))
    .finally(()=>{_inflight=null;});

  return _inflight;
}

export function clearRightsCache(){
  _cache=null;
  _entCache=null;
  _subCache=null;
  _trainingCache=null;
  _lastRun=0;
  _inflight=null;
  clearSessionSafe();
}

export function hasRight(rightsMap,submoduleId,required=["View"]){
  const key=toKey(submoduleId);
  if(!key) return false;

  const bucket=
    rightsMap?.[key]||
    rightsMap?.[submoduleId]||
    rightsMap?.[String(submoduleId||"")]||
    null;

  if(!bucket) return false;

  const req=Array.isArray(required)?required:["View"];

  // bucket: ["View","Edit"]
  if(Array.isArray(bucket)){
    const set=new Set(bucket.map((x)=>String(x||"").toLowerCase()));
    return req.every((r)=>set.has(String(r||"").toLowerCase()));
  }

  // bucket: {View:true,Edit:true}
  if(typeof bucket==="object"){
    return req.every((r)=>!!bucket[String(r||"")]);
  }

  return false;
}

export async function canAccessSubmodule(submoduleId,{requiredRights=["View"]}={}){
  const id=toKey(submoduleId);
  if(!id) return false;

  const isAdmin=await getIsAdmin();
  if(isAdmin) return true;

  const ctx=await fetchMyRights({force:false,silent:true});

  if(ctx?.internal){
    return hasRight(ctx?.rights,id,requiredRights);
  }

  const ent=ctx?.entitlementsSet instanceof Set?ctx.entitlementsSet:new Set();
  if(!ent.has(id)) return false;

  return hasRight(ctx?.rights,id,requiredRights);
}

/* ---------------- minimal global listeners (no storms) ---------------- */

try{
  const {data}=supabase.auth.onAuthStateChange(()=>{
    clearRightsCache();
    try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
  });

  const onRefresh=()=>{
    fetchMyRights({force:true,silent:true}).catch(()=>{});
  };

  if(typeof window!=="undefined"){
    window.addEventListener("dx-acl-refresh",onRefresh);
    window.addEventListener("dx-subscription-refresh",()=>{
      _subCache=null;
      onRefresh();
    });
  }

  if(import.meta?.hot){
    import.meta.hot.dispose(()=>{
      try{data?.subscription?.unsubscribe?.();}catch{}
      try{if(_channel) supabase.removeChannel(_channel);}catch{}
      _subscribed=false;
      _channel=null;

      if(typeof window!=="undefined"){
        window.removeEventListener("dx-acl-refresh",onRefresh);
        window.removeEventListener("dx-subscription-refresh",onRefresh);
      }
    });
  }
}catch(e){
  console.warn("[permissions] listener setup failed:",e);
}