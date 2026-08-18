import {createClient} from "@supabase/supabase-js";

/* ---------------- helpers ---------------- */
const safeTrim=(v)=>String(v??"").trim();

/* ✅ Smoke-run detection (Playwright can set window.__DX_SMOKE__ via addInitScript) */
const isSmokeRun=()=>{
  try{
    if(globalThis.__DX_SMOKE__) return true;
    const v=safeTrim(import.meta?.env?.VITE_SMOKE);
    return v==="1"||v.toLowerCase()==="true";
  }catch{
    return false;
  }
};

/* ✅ Error logger: downgrade console.error -> console.warn in DEV smoke runs */
const errLog=(...a)=>{
  if(import.meta?.env?.DEV&&isSmokeRun()){
    // eslint-disable-next-line no-console
    console.warn(...a);
    return;
  }
  // eslint-disable-next-line no-console
  console.error(...a);
};

/* ---------------- dev logger ---------------- */
const log=(...a)=>{
  if(import.meta?.env?.DEV){
    // eslint-disable-next-line no-console
    console.log("[supabase]",...a);
  }
};

/* ---------------- env ---------------- */
export const supabaseUrl=safeTrim(import.meta?.env?.VITE_SUPABASE_URL);
export const supabaseAnonKey=safeTrim(import.meta?.env?.VITE_SUPABASE_ANON_KEY);

const isLocalSupabase=()=>{
  const u=(supabaseUrl||"").toLowerCase();
  return u.includes("127.0.0.1:54321")||u.includes("localhost:54321");
};

/* Print env snapshot once (DEV only) */
if(import.meta?.env?.DEV){
  // eslint-disable-next-line no-console
  console.log("[env-snapshot]",{
    MODE:import.meta?.env?.MODE,
    BASE_URL:import.meta?.env?.BASE_URL,
    HAS_URL:Object.prototype.hasOwnProperty.call(import.meta.env,"VITE_SUPABASE_URL"),
    HAS_KEY:Object.prototype.hasOwnProperty.call(import.meta.env,"VITE_SUPABASE_ANON_KEY"),
    URL_RAW:import.meta?.env?.VITE_SUPABASE_URL,
    KEY_PREFIX_RAW:String(import.meta?.env?.VITE_SUPABASE_ANON_KEY||"").slice(0,12),
    LOCAL:isLocalSupabase(),
  });
}

// eslint-disable-next-line no-console
console.log(
  "[supabase] creating client",
  supabaseUrl,
  (supabaseAnonKey||"").substring(0,10)+"...",
  isLocalSupabase()?"(LOCAL)":"(REMOTE)"
);

/** Fail fast if env is missing/empty */
if(!supabaseUrl||!supabaseAnonKey){
  errLog("[supabase] Missing env at runtime.",{
    supabaseUrl:supabaseUrl||"(empty)",
    supabaseAnonKeyPrefix:(supabaseAnonKey||"").slice(0,12)||"(empty)",
    mode:import.meta?.env?.MODE,
  });

  // eslint-disable-next-line no-console
  console.warn(
    "[supabase] env missing. Ensure .env.local has:\n"+
    "VITE_SUPABASE_URL=...\n"+
    "VITE_SUPABASE_ANON_KEY=...\n"+
    "Then restart: npm run dev"
  );

  throw new Error("[supabase] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY (empty after trim).");
}

/* ---------------- fetch hardening ---------------- */
const sleep=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms));

const isSupabaseAuthUrl=(url)=>{
  const s=String(url||"");
  return s.includes("/auth/v1/user")||s.includes("/auth/v1/token");
};

const dxFetch=async(input,init)=>{
  const url=typeof input==="string"?input:input?.url||"";

  try{
    return await fetch(input,init);
  }catch(err){
    const msg=String(err?.message||err||"").toLowerCase();

    const shouldRetry=
      isSupabaseAuthUrl(url)&&(
        msg.includes("failed to fetch")||
        msg.includes("network")||
        msg.includes("load failed")
      );

    if(!shouldRetry) throw err;

    if(import.meta?.env?.DEV){
      // eslint-disable-next-line no-console
      console.warn("[supabase] retrying auth fetch once:",url,err);
    }

    await sleep(250);
    return fetch(input,init);
  }
};

/* ---------------- singleton client ---------------- */
/**
 * ✅ Single Supabase client across HMR.
 * Prevents: "Multiple GoTrueClient instances detected"
 */
const g=globalThis;
const KEY="__dx_supabase__";

const buildClient=()=>{
  log("creating client",supabaseUrl,(supabaseAnonKey||"").slice(0,10)+"...");

  const smoke=isSmokeRun();

  return createClient(supabaseUrl,supabaseAnonKey,{
    auth:{
      persistSession:true,
      autoRefreshToken:!smoke,
      detectSessionInUrl:!smoke,
      storageKey:"digitizerx.auth",
    },
    db:{
      schema:"public"
    },
    global:{
      headers:{"x-client-info":"digitizerx-web"},
      fetch:dxFetch
    },
    realtime:{params:{eventsPerSecond:5}},
  });
};

export const supabase=g[KEY]??(g[KEY]=buildClient());
// eslint-disable-next-line no-console
console.log("[supabase] client created");

try{
  const originalSignOut=supabase.auth.signOut.bind(supabase.auth);
  supabase.auth.signOut=async(...args)=>{
    // eslint-disable-next-line no-console
    console.warn("[supabase] signOut called",{
      args,
      path:typeof window!=="undefined"?window.location.pathname:"",
      stack:new Error().stack
    });
    return originalSignOut(...args);
  };
}catch(e){
  // eslint-disable-next-line no-console
  console.warn("[supabase] failed to wrap signOut",e);
}

export default supabase;

/* ---------------- JWT helpers ---------------- */
export const decodeJwt=(token)=>{
  try{
    const payload=(token||"").split(".")[1];
    return payload?JSON.parse(atob(payload)):null;
  }catch{
    return null;
  }
};

export async function getCurrentClaims(){
  const {data:{session}={}}=await supabase.auth.getSession();
  return session?.access_token?decodeJwt(session.access_token):null;
}

/** Ensure JWT has expected claims (e.g., employee_id). If missing, refresh once. */
export async function ensureFreshJwt(){
  const {data:{session}={}}=await supabase.auth.getSession();
  if(!session) return null;

  const claims=decodeJwt(session.access_token)||{};
  if(!(claims||{}).employee_id){
    log("No employee_id in JWT; refreshing session...");
    await supabase.auth.refreshSession().catch(()=>{});
    const again=await getCurrentClaims();
    log("claims after refresh:",again);
    return again;
  }
  return claims;
}

/** Lightweight health probe for CORS/network debugging. */
export async function supabaseHealthcheck(){
  try{
    const res=await fetch(`${supabaseUrl}/rest/v1/`,{
      method:"GET",
      headers:{apikey:supabaseAnonKey},
    });
    return{
      ok:res.ok,
      status:res.status,
      corsOrigin:res.headers.get("access-control-allow-origin"),
      supabaseApiVersion:res.headers.get("x-supabase-api-version"),
    };
  }catch(err){
    if(import.meta?.env?.DEV){
      errLog("[supabase] healthcheck error:",err);
    }
    return{ok:false,error:String(err)};
  }
}

/** Bare REST helper: adds apikey and (if signed in) the access token. */
export async function restFetch(path,init={}){
  const {data:{session}={}}=await supabase.auth.getSession();
  const token=session?.access_token;

  const headers=new Headers(init.headers||{});
  headers.set("apikey",supabaseAnonKey);
  if(token) headers.set("Authorization",`Bearer ${token}`);

  return fetch(`${supabaseUrl}${path}`,{...init,headers});
}

/* ---------------- dev console helper ---------------- */
if(import.meta?.env?.DEV){
  // eslint-disable-next-line no-undef
  window.supabase=supabase;
}

/**
 * Optional: call this manually from anywhere (DEV only) when you want debug logs,
 * instead of running RPC/auth logic during module import.
 */
export async function dxDebugIdentity(){
  if(!import.meta?.env?.DEV) return null;
  try{
    const {data:{session}={}}=await supabase.auth.getSession();
    if(!session?.user?.id) return{employeeId:null,isAdmin:false};

    const [{data:emp},{data:adm}]=await Promise.all([
      supabase.rpc("my_employee_id"),
      supabase.rpc("dx_is_admin"),
    ]);

    return{employeeId:emp||null,isAdmin:!!adm};
  }catch(e){
    return{error:e?.message||String(e)};
  }
}

/**
 * Test connection to Supabase
 * Call this function to verify connectivity and table access
 */
export const testConnection=async()=>{
  try{
    // eslint-disable-next-line no-console
    console.log("[supabase] Testing connection...");

    const health=await supabaseHealthcheck();
    // eslint-disable-next-line no-console
    console.log("[supabase] Health check:",health);

    if(!health.ok){
      // eslint-disable-next-line no-console
      console.warn("[supabase] Health check failed:",health);
    }

    const {data:{session}}=await supabase.auth.getSession();
    // eslint-disable-next-line no-console
    console.log("[supabase] Auth session:",session?"active":"none");

    if(session?.user){
      // eslint-disable-next-line no-console
      console.log("[supabase] User:",session.user.email);
    }

    // eslint-disable-next-line no-console
    console.log("[supabase] Testing user_subscriptions access...");
    const subResult=await supabase
      .from("user_subscriptions")
      .select("count")
      .limit(1)
      .maybeSingle();

    // eslint-disable-next-line no-console
    console.log("[supabase] user_subscriptions test:",{
      hasData:!!subResult.data,
      error:subResult.error?.message
    });

    // eslint-disable-next-line no-console
    console.log("[supabase] Testing subscriptions access...");
    const subsResult=await supabase
      .from("subscriptions")
      .select("count")
      .limit(1)
      .maybeSingle();

    // eslint-disable-next-line no-console
    console.log("[supabase] subscriptions test:",{
      hasData:!!subsResult.data,
      error:subsResult.error?.message
    });

    // eslint-disable-next-line no-console
    console.log("[supabase] Testing user_profiles access...");
    const profileResult=await supabase
      .from("user_profiles")
      .select("count")
      .limit(1)
      .maybeSingle();

    // eslint-disable-next-line no-console
    console.log("[supabase] user_profiles test:",{
      hasData:!!profileResult.data,
      error:profileResult.error?.message
    });

    return{
      ok:true,
      health,
      hasSession:!!session,
      tables:{
        user_subscriptions:!subResult.error,
        subscriptions:!subsResult.error,
        user_profiles:!profileResult.error
      }
    };
  }catch(e){
    errLog("[supabase] Connection test failed:",e);
    return{
      ok:false,
      error:e?.message||String(e)
    };
  }
};

// ✅ Auto-run connection test in development (but NOT during Playwright smoke runs)
if(import.meta?.env?.DEV&&!isSmokeRun()){
  setTimeout(()=>{
    testConnection().then((result)=>{
      // eslint-disable-next-line no-console
      console.log("[supabase] Connection test complete:",result);
    });
  },1000);
}