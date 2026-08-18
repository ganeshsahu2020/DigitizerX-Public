// src/components/EntitlementRoute.jsx
import React,{useEffect,useMemo,useRef,useState,useCallback}from"react";
import {useLocation,useNavigate}from"react-router-dom";
import {Loader2}from"lucide-react";

import {useAuth}from"../contexts/AuthContext";
import supabase from"../utils/supabaseClient";
import {fetchMyRights,hasRight,getIsAdmin,clearRightsCache}from"../utils/permissions";

const safeTrim=(v)=>String(v??"").trim();

const safePath=(value)=>{
  const s=String(value??"").trim();
  if(!s.startsWith("/")) return"/dashboard";
  if(s.startsWith("//")) return"/dashboard";
  return s;
};

const buildPricingPath=(from)=>{
  const safeFrom=safePath(from||"/dashboard");
  return`/pricing?returnTo=${encodeURIComponent(safeFrom)}`;
};

const withTimeout=(p,ms,label="request")=>{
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
};

const normalizePlan=(v)=>{
  const s=String(v||"starter").toLowerCase();
  if(s==="pro") return"pro";
  return"starter";
};

export default function EntitlementRoute({children,requiredPlan="starter"}){
  const loc=useLocation();
  const nav=useNavigate();
  const {ready,acl:authAcl}=useAuth();

  const needPlan=useMemo(()=>normalizePlan(requiredPlan),[requiredPlan]);

  const [loading,setLoading]=useState(true);

  const cacheRef=useRef({
    entTs:0,
    modsTs:0,
    starterSet:new Set(),
    proSet:new Set(),
    pathMap:new Map(),
  });

  const runIdRef=useRef(0);
  const inflightRef=useRef(false);
  const debounceRef=useRef(null);

  const lastRunAtRef=useRef(0);
  const MIN_INTERVAL_MS=1200;

  const normalizedPath=useMemo(()=>{
    const p=safeTrim(loc.pathname).replace(/\/+$/,"");
    return p||"/";
  },[loc.pathname]);

  const from=useMemo(()=>{
    return safePath(normalizedPath||"/dashboard");
  },[normalizedPath]);

  const normalizeKey=(p)=>safeTrim(p).replace(/\/+$/,"")||"/";

  const buildMaps=useCallback(async()=>{
    const now=Date.now();
    const ENT_TTL_MS=60_000;
    const MODS_TTL_MS=60_000;

    let s=cacheRef.current.starterSet;
    let p=cacheRef.current.proSet;
    let m=cacheRef.current.pathMap;

    if(!cacheRef.current.entTs||(now-cacheRef.current.entTs)>ENT_TTL_MS){
      const ent=await withTimeout(
        supabase
          .from("plan_entitlements")
          .select("plan,submodule_id")
          .in("plan",["starter","pro"]),
        10_000,
        "plan_entitlements"
      );

      const nextS=new Set();
      const nextP=new Set();

      for(const r of(ent.data||[])){
        const plan=String(r.plan||"").toLowerCase();
        const id=String(r.submodule_id||"").trim();
        if(!id) continue;
        if(plan==="starter") nextS.add(id);
        if(plan==="pro") nextP.add(id);
      }

      s=nextS;
      p=nextP;

      cacheRef.current.entTs=now;
      cacheRef.current.starterSet=s;
      cacheRef.current.proSet=p;
    }

    if(!cacheRef.current.modsTs||(now-cacheRef.current.modsTs)>MODS_TTL_MS){
      const mods=await withTimeout(
        supabase
          .from("vw_app_modules")
          .select("module_id,module_name,submodule_id,submodule_name,route_key,path_override,module_sort,submodule_sort")
          .order("module_sort",{ascending:true})
          .order("submodule_sort",{ascending:true}),
        10_000,
        "vw_app_modules"
      );

      const nextM=new Map();

      for(const r of(mods.data||[])){
        const rawPath=r?.path_override
          ? String(r.path_override)
          : `/dashboard/${r.module_id}/${r.route_key}`;

        const key=normalizeKey(rawPath);
        if(nextM.has(key)) continue;

        const accessKey=safeTrim(r?.route_key)||safeTrim(r?.submodule_id);

        nextM.set(key,{
          accessKey,
          route_key:r?.route_key||"",
          submodule_id:r?.submodule_id||"",
          submodule_name:r?.submodule_name||"",
          module_id:r?.module_id||"",
          module_name:r?.module_name||""
        });
      }

      m=nextM;

      cacheRef.current.modsTs=now;
      cacheRef.current.pathMap=m;
    }

    return{s,p,m};
  },[]);

  const finish=(runId)=>{
    if(runId===runIdRef.current){
      setLoading(false);
      inflightRef.current=false;
    }
  };

  const runCheck=useCallback(async({force=false}={})=>{
    if(!ready) return;

    const now=Date.now();

    if(!force&&(now-lastRunAtRef.current)<MIN_INTERVAL_MS) return;
    lastRunAtRef.current=now;

    if(inflightRef.current) return;
    inflightRef.current=true;

    const runId=++runIdRef.current;
    const watchdog=setTimeout(()=>finish(runId),15_000);

    try{
      setLoading(true);

      let isAdmin=false;
      try{
        isAdmin=await withTimeout(getIsAdmin(),6_000,"dx_is_admin");
      }catch{
        isAdmin=false;
      }
      if(runId!==runIdRef.current) return;

      if(isAdmin){
        finish(runId);
        return;
      }

      if(!normalizedPath.startsWith("/dashboard")){
        finish(runId);
        return;
      }

      const{s,p,m}=await buildMaps();
      if(runId!==runIdRef.current) return;

      const meta=m.get(normalizedPath);

      if(!meta){
        finish(runId);
        return;
      }

      const accessKey=String(meta?.accessKey||"").trim();
      if(!accessKey){
        finish(runId);
        return;
      }

      let ctx=null;
      try{
        ctx=authAcl||await withTimeout(
          fetchMyRights({force:!!force,silent:true,timeoutMs:12_000,retries:0}),
          12_000,
          "fetchMyRights"
        );
      }catch{
        finish(runId);
        return;
      }
      if(runId!==runIdRef.current) return;

      const internal=!!ctx?.internal;
      const canView=hasRight(ctx?.rights||{},accessKey,["View"]);

      if(!canView){
        finish(runId);
        if(normalizeKey(normalizedPath)!=="/dashboard"){
          nav("/dashboard",{replace:true,state:{
            locked:true,
            reason:"permission",
            access_key:accessKey,
            from
          }});
        }
        return;
      }

      if(internal){
        finish(runId);
        return;
      }

      const inStarter=s.has(accessKey);
      const inPro=p.has(accessKey);

      if(!inStarter&&!inPro){
        finish(runId);
        nav(buildPricingPath(from),{replace:false,state:{
          locked:true,
          reason:"entitlement",
          access_key:accessKey,
          from
        }});
        return;
      }

      if(needPlan==="pro"){
        const active=!!ctx?.subActive;
        if(!active){
          finish(runId);
          nav(buildPricingPath(from),{replace:false,state:{
            locked:true,
            reason:"subscription",
            access_key:accessKey,
            from
          }});
          return;
        }

        const trainingRequired=!!ctx?.trainingRequired;
        const trainingComplete=ctx?.trainingComplete!==false;

        if(trainingRequired&&!trainingComplete){
          finish(runId);
          nav("/academy",{replace:false,state:{from}});
          return;
        }

        if(!inPro){
          finish(runId);
          nav(buildPricingPath(from),{replace:false,state:{
            locked:true,
            reason:"entitlement",
            access_key:accessKey,
            from
          }});
          return;
        }

        finish(runId);
        return;
      }

      if(inPro&&!inStarter){
        const active=!!ctx?.subActive;
        if(!active){
          finish(runId);
          nav(buildPricingPath(from),{replace:false,state:{
            locked:true,
            reason:"subscription",
            access_key:accessKey,
            from
          }});
          return;
        }

        const trainingRequired=!!ctx?.trainingRequired;
        const trainingComplete=ctx?.trainingComplete!==false;

        if(trainingRequired&&!trainingComplete){
          finish(runId);
          nav("/academy",{replace:false,state:{from}});
          return;
        }
      }

      finish(runId);
    }catch{
      finish(runId);
    }finally{
      clearTimeout(watchdog);
      if(runId===runIdRef.current) inflightRef.current=false;
      setLoading(false);
    }
  },[authAcl,buildMaps,normalizedPath,from,nav,needPlan,ready]);

  useEffect(()=>{
    runCheck({force:false});
  },[runCheck]);

  useEffect(()=>{
    const schedule=(force)=>{
      if(debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current=setTimeout(()=>{
        if(force) clearRightsCache();
        runCheck({force:!!force});
      },450);
    };

    const onAclRefresh=()=>schedule(true);

    window.addEventListener("dx-acl-refresh",onAclRefresh);

    return()=>{
      if(debounceRef.current) clearTimeout(debounceRef.current);
      window.removeEventListener("dx-acl-refresh",onAclRefresh);
    };
  },[runCheck]);

  if(!ready){
    return(
      <div className="min-h-[40vh] grid place-items-center">
        <div className="flex items-center gap-2 text-slate-600 text-sm" role="status" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin"/>
          <span>Preparing access…</span>
        </div>
      </div>
    );
  }

  if(loading){
    return(
      <div className="min-h-[40vh] grid place-items-center">
        <div className="flex items-center gap-2 text-slate-600 text-sm" role="status" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin"/>
          <span>Checking access…</span>
        </div>
      </div>
    );
  }

  return<>{children}</>;
}