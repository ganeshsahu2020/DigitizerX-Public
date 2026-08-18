// src/components/ModuleRenderer.jsx
import React,{useRef,useState,useEffect,Suspense,useCallback,useMemo}from"react";
import {useParams,useLocation,Link,useNavigate}from"react-router-dom";
import {AlertCircle,Eye,EyeOff,LockKeyhole,ArrowRight,ShieldAlert,X}from"lucide-react";

import {useAuth}from"../contexts/AuthContext";

import {Alert,AlertDescription,AlertTitle}from"./ui/alert";

/* ---------------- Small helpers ---------------- */
const toKey=(s)=>(s?s.toLowerCase().replace(/\s+/g,"-"):"");
const toKebab=(s="")=>
  s
    .replace(/([A-Z]+)([A-Z][a-z])/g,"$1-$2")
    .replace(/([a-z0-9])([A-Z])/g,"$1-$2")
    .replace(/[\s_]+/g,"-")
    .toLowerCase();
const titleize=(s="")=>
  s.replace(/[-_]+/g," ").replace(/\b\w/g,(m)=>m.toUpperCase());
const safeTrim=(v)=>String(v??"").trim();

const isSmokeRun=()=>{
  try{
    if(globalThis.__DX_SMOKE__) return true;
    const v=String(import.meta?.env?.VITE_SMOKE||"").trim().toLowerCase();
    return v==="1"||v==="true";
  }catch{
    return false;
  }
};

const SmokeAiAssistant=()=>
  <div className="p-4">
    <div className="rounded-xl border shadow p-4">
      <div className="font-semibold text-lg mb-2">AI Assistant</div>
      <div className="text-sm text-slate-700">
        Smoke-safe placeholder for AI Assistant.
      </div>
    </div>
  </div>;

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

const buildAcademyState=(from)=>({
  from:safePath(from||"/dashboard")
});

const normalizeAccessKey=(k)=>{
  const s=safeTrim(k).toLowerCase();
  if(!s) return"";
  if(s.startsWith("admin/")) return s.slice("admin/".length);
  return s;
};

const normalizeRouteKey=(k)=>{
  const s=normalizeAccessKey(k);
  if(!s) return"";
  if(s==="super-admin-password-reset") return"superadmin-password-reset";
  if(s==="landingonescreen"||s==="landing_one_screen") return"landing-one-screen";
  if(s==="templatesadmin"||s==="templates_admin") return"templates-admin";
  return s;
};

const hasAdminBypass=(roleStr)=>{
  const s=String(roleStr||"").toLowerCase();
  return s.includes("super admin")||s.includes("admin");
};

const hasRight=(rightsObj,key,required=["View"])=>{
  const k=normalizeRouteKey(key);
  if(!k) return false;
  const r=rightsObj||{};
  const bucket=r[k]||r[toKey(k)]||r[toKebab(k)]||null;
  if(!bucket) return false;

  if(Array.isArray(bucket)){
    const set=new Set(bucket.map((x)=>String(x||"").toLowerCase()));
    return required.every((rr)=>set.has(String(rr||"").toLowerCase()));
  }
  if(typeof bucket==="object"){
    return required.every((rr)=>!!bucket[String(rr||"")]);
  }
  return false;
};

/* ---------------- RouteMap (from LandingPage) ---------------- */
const getRouteMap=()=>{
  try{
    const raw=sessionStorage.getItem("dx.routeMap")||"";
    if(!raw) return null;
    const map=JSON.parse(raw);
    return(map&&typeof map==="object")?map:null;
  }catch{
    return null;
  }
};

/**
 * ✅ Derive activeKey robustly:
 * Supports:
 * - /dashboard
 * - /dashboard/:moduleKey
 * - /dashboard/:moduleKey/:submoduleKey
 * - /dashboard/admin/:submoduleKey
 */
const deriveActiveKey=({moduleKey,submoduleKey},pathname)=>{
  const mk=normalizeRouteKey(toKey(moduleKey));
  const sk=normalizeRouteKey(toKey(submoduleKey));

  if(mk==="admin"&&sk) return sk;
  if(sk) return sk;

  if(mk&&mk!=="dashboard") return mk;

  const parts=String(pathname||"")
    .split("?")[0]
    .split("#")[0]
    .split("/")
    .filter(Boolean);

  const dashIdx=parts.indexOf("dashboard");
  const after=dashIdx>=0?parts.slice(dashIdx+1):parts;

  if(!after.length) return"dashboard";

  if(after[0]==="admin"){
    return normalizeRouteKey(after[1]||"dashboard")||"dashboard";
  }

  if(after.length===1){
    return normalizeRouteKey(after[0]||"dashboard")||"dashboard";
  }

  return normalizeRouteKey(after[after.length-1]||"dashboard")||"dashboard";
};

/* ---------------- Layout-sensitive mount gate ---------------- */
const NEEDS_LAYOUT_KEYS=new Set([
  "scm-intelligence"
]);

function VisibilityMount({activeKey,children}){
  const ref=useRef(null);
  const[ready,setReady]=useState(false);

  useEffect(()=>{
    if(!NEEDS_LAYOUT_KEYS.has(String(activeKey||""))){
      setReady(true);
      return;
    }

    let alive=true;
    let raf=0;
    let ro=null;

    const check=()=>{
      if(!alive) return;
      const el=ref.current;
      if(!el) return;

      const r=el.getBoundingClientRect();
      const ok=r.width>50&&r.height>50;
      setReady(ok);
    };

    check();
    raf=requestAnimationFrame(check);

    try{
      ro=new ResizeObserver(()=>check());
      ro.observe(ref.current);
    }catch{}

    return()=>{
      alive=false;
      if(raf) cancelAnimationFrame(raf);
      try{ro?.disconnect?.();}catch{}
    };
  },[activeKey]);

  useEffect(()=>{
    if(!ready) return;
    try{window.dispatchEvent(new Event("resize"));}catch{}
  },[ready]);

  return(
    <div ref={ref} className="w-full min-w-0 min-h-[260px]">
      {ready?children:(
        <div className="min-h-[260px] w-full rounded-xl bg-slate-100/70 animate-pulse"/>
      )}
    </div>
  );
}

const ComingSoon=({title})=>
  <div className="p-4">
    <div className="rounded-xl border shadow p-4">
      <div className="font-semibold text-lg mb-2">{title||"Module"}</div>
      <div className="text-sm text-slate-700">
        Component is not available yet. This is a safe placeholder so the app stays up.
      </div>
    </div>
  </div>;

const PageLoader=()=>
  <div className="p-4 text-sm text-slate-600">Loading…</div>;

const lazySafe=(loader,title)=>
  React.lazy(async()=>{
    try{
      const mod=await loader();
      return{default:mod.default||(()=> <ComingSoon title={title}/> )};
    }catch(e){
      console.error("[lazySafe] Failed to load component:",title,e);
      return{default:()=> <ComingSoon title={title}/>};
    }
  });

/* ---------------- Admin-only gate ---------------- */
const ADMIN_ONLY_ROUTE_KEYS=new Set([
  "user-management",
  "role-management",
  "master-modules",
  "module-submodule-admin",
  "superadmin-password-reset",
  "templates-admin",
  "landing-one-screen"
]);

function useStableAccess(activeKey,acl,role,subscription){
  const[st,setSt]=useState({
    ready:false,
    allowed:true,
    locked:false,
    lockReason:null,
    submoduleId:null,
    adminOnly:false,
    isAdmin:false
  });

  const lastRef=useRef({key:null,state:null});

  useEffect(()=>{
    const rk=normalizeRouteKey(activeKey);
    const adminOnly=ADMIN_ONLY_ROUTE_KEYS.has(rk);

    const isAdminFromAcl=!!(acl?.isAdmin||acl?.is_admin||acl?.admin);
    const isAdmin=isAdminFromAcl||hasAdminBypass(role)||!!acl?.internal;

    const map=getRouteMap();
    const submoduleId=map&&map[rk]?String(map[rk]||"")||null:null;

    const aclReady=!!acl&&(
      typeof acl.internal!=="undefined"||
      typeof acl.plan!=="undefined"||
      typeof acl.subActive!=="undefined"||
      typeof acl.rights!=="undefined"
    );

    if(!aclReady){
      const last=lastRef.current;
      if(last.key===rk&&last.state){
        setSt({...last.state,submoduleId,adminOnly,isAdmin,ready:false});
      }else{
        setSt({
          ready:false,
          allowed:true,
          locked:false,
          lockReason:null,
          submoduleId,
          adminOnly,
          isAdmin
        });
      }
      return;
    }

    if(isAdmin){
      const next={
        ready:true,
        allowed:true,
        locked:false,
        lockReason:null,
        submoduleId,
        adminOnly,
        isAdmin:true
      };
      lastRef.current={key:rk,state:next};
      setSt(next);
      return;
    }

    if(adminOnly){
      const next={
        ready:true,
        allowed:false,
        locked:false,
        lockReason:"adminOnly",
        submoduleId,
        adminOnly:true,
        isAdmin:false
      };
      lastRef.current={key:rk,state:next};
      setSt(next);
      return;
    }

    const internal=!!acl?.internal;
    const rights=acl?.rights||{};
    const canView=hasRight(rights,rk,["View"]);

    if(internal){
      const next={
        ready:true,
        allowed:!!canView,
        locked:!canView,
        lockReason:canView?null:"permission",
        submoduleId,
        adminOnly:false,
        isAdmin:false
      };
      lastRef.current={key:rk,state:next};
      setSt(next);
      return;
    }

    const entSet=acl?.entitlementsSet;
    const entitled=(entSet&&typeof entSet.has==="function")?entSet.has(rk):false;

    const subActive=typeof acl?.subActive==="boolean"
      ? !!acl.subActive
      : (()=>{
          const status=String(subscription?.status||"").toLowerCase();
          return status==="active"||status==="trialing";
        })();

    if(!entitled){
      const next={
        ready:true,
        allowed:false,
        locked:true,
        lockReason:subActive?"entitlement":"subscription",
        submoduleId,
        adminOnly:false,
        isAdmin:false
      };
      lastRef.current={key:rk,state:next};
      setSt(next);
      return;
    }

    if(!subActive){
      const next={
        ready:true,
        allowed:false,
        locked:true,
        lockReason:"subscription",
        submoduleId,
        adminOnly:false,
        isAdmin:false
      };
      lastRef.current={key:rk,state:next};
      setSt(next);
      return;
    }

    const trainingRequired=!!acl?.trainingRequired;
    const trainingComplete=acl?.trainingComplete!==false;

    if(trainingRequired&&!trainingComplete){
      const next={
        ready:true,
        allowed:false,
        locked:true,
        lockReason:"training",
        submoduleId,
        adminOnly:false,
        isAdmin:false
      };
      lastRef.current={key:rk,state:next};
      setSt(next);
      return;
    }

    const next={
      ready:true,
      allowed:!!canView,
      locked:!canView,
      lockReason:canView?null:"permission",
      submoduleId,
      adminOnly:false,
      isAdmin:false
    };
    lastRef.current={key:rk,state:next};
    setSt(next);
  },[activeKey,acl,role,subscription]);

  return st;
}

/* ---------------- Manual map (ALL LAZY) ---------------- */
const componentMap={
  dashboard:lazySafe(()=>import("./Dashboard.jsx"),"Dashboard"),

  "user-management":lazySafe(()=>import("./submodules/UserAuthorization/UserManagement.jsx"),"User Management"),
  "role-management":lazySafe(()=>import("./submodules/UserAuthorization/RoleManagement.jsx"),"Role Management"),
  "password-management":lazySafe(()=>import("./submodules/UserAuthorization/PasswordManagement.jsx"),"Password Management"),
  "superadmin-password-reset":lazySafe(()=>import("./submodules/UserAuthorization/SuperAdminPasswordReset.jsx"),"SuperAdmin Password Reset"),

  "plant-master":lazySafe(()=>import("./submodules/masters/PlantMaster.jsx"),"Plant Master"),
  "subplant-master":lazySafe(()=>import("./submodules/masters/SubPlantMaster.jsx"),"SubPlant Master"),
  "department-master":lazySafe(()=>import("./submodules/masters/DepartmentMaster.jsx"),"Department Master"),
  "area-master":lazySafe(()=>import("./submodules/masters/AreaMaster.jsx"),"Area Master"),
  "location-master":lazySafe(()=>import("./submodules/masters/LocationMaster.jsx"),"Location Master"),
  "equipment-master":lazySafe(()=>import("./submodules/masters/EquipmentMaster.jsx"),"Equipment Master"),
  "uom-master":lazySafe(()=>import("./submodules/masters/UomMaster.jsx"),"UOM Master"),
  "material-management":lazySafe(()=>import("./submodules/masters/MaterialManagement.jsx"),"Material Management"),

  "label-master":lazySafe(()=>import("./submodules/DocumentManagement/LabelMaster.jsx"),"Label Master"),
  "check-list-master":lazySafe(()=>import("./submodules/DocumentManagement/CheckListMaster.jsx"),"Checklists"),
  checklists:lazySafe(()=>import("./submodules/DocumentManagement/CheckListMaster.jsx"),"Checklists"),
  "module-submodule-admin":lazySafe(()=>import("./submodules/DocumentManagement/ModuleSubmoduleAdmin.jsx"),"Module/Submodule Admin"),

  "weightbox-master":lazySafe(()=>import("./submodules/weighingbalance/WeightBoxMaster.jsx"),"WeightBox Master"),
  "standardweight-master":lazySafe(()=>import("./submodules/weighingbalance/StandardWeightMaster.jsx"),"Standard Weight Master"),
  "standard-weight-master":lazySafe(()=>import("./submodules/weighingbalance/StandardWeightMaster.jsx"),"Standard Weight Master"),
  "weighing-modules":lazySafe(()=>import("./submodules/weighingbalance/WeighingModules.jsx"),"Weighing Modules"),
  "dailyverification-log":lazySafe(()=>import("./submodules/weighingbalance/DailyVerificationLog.jsx"),"Daily Verification Log"),
  "monthlycalibration-log":lazySafe(()=>import("./submodules/weighingbalance/monthlycalibrationlog/MonthlyCalibrationProcess.jsx"),"Monthly Calibration"),

  "asset-management":lazySafe(()=>import("./submodules/Engineering/AssetManagement.jsx"),"Asset Management"),

  "vendor-management":lazySafe(()=>import("./submodules/Procurement/VendorManagement.jsx"),"Vendor Management"),
  "purchase-order":lazySafe(()=>import("./submodules/Procurement/PurchaseOrderIndex.jsx"),"Purchase Order"),

  "gate-entry":lazySafe(()=>import("./submodules/materialinward/GateEntry.jsx"),"Gate Entry"),

  "ai-assistant":isSmokeRun()
    ? SmokeAiAssistant
    : lazySafe(()=>import("./AIChatPanel.jsx"),"AI Assistant"),

  "scm-intelligence":lazySafe(()=>import("./submodules/materialanalytics/SCMIntelligence.jsx"),"SCM Intelligence"),

  "landing-one-screen":lazySafe(()=>import("./submodules/Marketing/LandingOneScreen.jsx"),"Landing One Screen"),
  "templates-admin":lazySafe(()=>import("./submodules/Marketing/TemplatesAdmin.jsx"),"Templates Admin")
};

/* ---------------- Auto-registry (LAZY BY DESIGN) ---------------- */
const modulesGlob=import.meta.glob("./submodules/**/*.jsx");
const autoRegistry={};
for(const path of Object.keys(modulesGlob)){
  const file=path.split("/").pop().replace(/\.jsx$/i,"");
  autoRegistry[toKebab(file)]=modulesGlob[path];
}

/* ---------------- Route aliases ---------------- */
const routeAliases={
  "ai-assistant":"ai-chat-panel",

  marketing:"landing-one-screen",
  landingonescreen:"landing-one-screen",
  landing_one_screen:"landing-one-screen",

  templates:"templates-admin",
  templatesadmin:"templates-admin",
  templates_admin:"templates-admin",

  "qc-sampling":"sampling",
  "hr-document-management":"document-management",
  "subplant-master":"sub-plant-master",
  "weightbox-master":"weight-box-master",
  "standardweight-master":"standard-weight-master",
  "dailyverification-log":"daily-verification-log",
  "monthlycalibration-log":"monthly-calibration-process",
  "process-order":"processorder",
  "super-admin-password-reset":"superadmin-password-reset",
  "purchase-order":"purchase-order-index"
};

const resolveLoaderForKey=async(routeKey)=>{
  const key=normalizeRouteKey(routeKey);
  if(!key) return null;

  if(autoRegistry[key]) return autoRegistry[key];

  const alias=routeAliases[key];
  if(alias&&autoRegistry[alias]) return autoRegistry[alias];

  const noDash=key.replace(/-/g,"");
  if(autoRegistry[noDash]) return autoRegistry[noDash];

  return null;
};

/* ---------------- Component ---------------- */
export default function ModuleRenderer(){
  const params=useParams();
  const location=useLocation();
  const navigate=useNavigate();

  const auth=useAuth();
  const acl=auth?.acl;
  const role=auth?.role;
  const subscription=auth?.subscription;

  const activeKey=useMemo(
    ()=>deriveActiveKey(params,location.pathname),
    [params,location.pathname]
  );

  const access=useStableAccess(activeKey,acl,role,subscription);

  const[lockedModal,setLockedModal]=useState({
    open:false,
    reason:"entitlement",
    title:"",
    message:""
  });

  const openLockedModal=useCallback(()=>{
    const title=titleize(activeKey||"Locked feature");
    const reason=access.lockReason||"permission";
    const msg=
      reason==="training"
        ?"Your Pro subscription is active, but you must complete Pro Academy training before opening this page."
        :reason==="subscription"
          ?"This feature needs an active subscription. If you just completed checkout, wait a moment and refresh — your access will unlock automatically."
          :reason==="permission"
            ?"Your role permissions don’t allow View access. Request access from your administrator."
            :"This submodule is not included in your current plan. Upgrade to unlock it.";
    setLockedModal({open:true,reason,title,message:msg});
  },[activeKey,access.lockReason]);

  const closeLockedModal=useCallback(()=>setLockedModal((m)=>({...m,open:false})),[]);

  const goUpgrade=useCallback(()=>{
    const from=safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard");
    setLockedModal((m)=>({...m,open:false}));
    navigate(buildPricingPath(from),{replace:false,state:{from}});
  },[navigate,location.pathname,location.search,location.hash]);

  const goAcademy=useCallback(()=>{
    const from=safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard");
    setLockedModal((m)=>({...m,open:false}));
    navigate("/academy",{replace:false,state:buildAcademyState(from)});
  },[navigate,location.pathname,location.search,location.hash]);

  const requestAccess=useCallback(()=>{
    const adminEmail=import.meta.env.VITE_ADMIN_EMAIL||"admin@digitizerx.space";
    const subject=encodeURIComponent("DigitizerX Access Request");
    const body=encodeURIComponent(
      `Hello Admin,\n\nI need access help in DigitizerX.\n\nRequested page: ${activeKey}\nReason: ${lockedModal?.reason||""}\nURL: ${window.location.href}\n\nThanks`
    );
    window.location.href=`mailto:${adminEmail}?subject=${subject}&body=${body}`;
  },[activeKey,lockedModal]);

  const cacheRef=useRef(new Map());
  const[element,setElement]=useState(null);

  useEffect(()=>{
    let dead=false;

    (async()=>{
      const key=normalizeRouteKey(activeKey)||"dashboard";

      if(cacheRef.current.has(key)){
        if(!dead) setElement(cacheRef.current.get(key));
        return;
      }

      const Manual=componentMap[key]||null;
      if(Manual){
        const el=(
          <Suspense fallback={<PageLoader/>}>
            <Manual/>
          </Suspense>
        );
        cacheRef.current.set(key,el);
        if(!dead) setElement(el);
        return;
      }

      const loader=await resolveLoaderForKey(key);
      if(loader){
        const Auto=lazySafe(loader,titleize(key));
        const el=(
          <Suspense fallback={<PageLoader/>}>
            <Auto/>
          </Suspense>
        );
        cacheRef.current.set(key,el);
        if(!dead) setElement(el);
      }else{
        cacheRef.current.delete(key);
        if(!dead) setElement(null);
      }
    })();

    return()=>{dead=true;};
  },[activeKey]);

  let content=null;

  if(!element){
    content=(
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4"/>
        <AlertTitle>Not found</AlertTitle>
        <AlertDescription>
          Component for route key <b>"{activeKey||"(empty)"}"</b> was not found.
          Check your URL or the mapping list in <code>ModuleRenderer.jsx</code>.
        </AlertDescription>
      </Alert>
    );
  }else if(!access.ready){
    content=<div className="p-4 text-sm text-slate-600">Checking access…</div>;
  }else if(access.adminOnly&&!access.isAdmin){
    content=(
      <div className="p-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4"/>
          <AlertTitle>Admin only</AlertTitle>
          <AlertDescription>
            This page (<b>{activeKey}</b>) is restricted to administrators.
          </AlertDescription>
        </Alert>
      </div>
    );
  }else if(access.locked){
    content=(
      <div className="p-4">
        <Alert variant="destructive">
          <LockKeyhole className="h-4 w-4"/>
          <AlertTitle>Locked</AlertTitle>
          <AlertDescription>
            {access.lockReason==="training"
              ?"You must complete Pro Academy training before accessing this page."
              :access.lockReason==="subscription"
                ?"This feature requires an active subscription."
                :access.lockReason==="permission"
                  ?"You need permission to view this page."
                  :"This feature is not included in your current plan."}
            {access.submoduleId?<> (submodule_id: <code>{access.submoduleId}</code>)</>:null}
            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={openLockedModal}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50"
              >
                Why locked?
              </button>

              {access.lockReason==="training"?(
                <button
                  type="button"
                  onClick={goAcademy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                >
                  Go to Pro Academy <ArrowRight size={16}/>
                </button>
              ):(
                <Link
                  to={buildPricingPath(safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard"))}
                  state={{from:safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard")}}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                >
                  View plans <ArrowRight size={16}/>
                </Link>
              )}
            </div>
          </AlertDescription>
        </Alert>
      </div>
    );
  }else if(!access.allowed){
    content=(
      <div className="p-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4"/>
          <AlertTitle>Access denied</AlertTitle>
          <AlertDescription>
            You don&apos;t have permission to open <b>{activeKey}</b>
            {access.submoduleId?<> (submodule_id: <code>{access.submoduleId}</code>)</>:null}. Ask an administrator to grant access in Role Management.
          </AlertDescription>
        </Alert>
      </div>
    );
  }else{
    content=(
      <VisibilityMount activeKey={activeKey}>
        {element}
      </VisibilityMount>
    );
  }

  const isDev=import.meta.env.MODE==="development";
  const initialShow=useMemo(()=>{
    try{
      const qp=new URLSearchParams(location.search);
      if(qp.has("hud")){
        return !["0","false","no"].includes((qp.get("hud")||"").toLowerCase());
      }
      return JSON.parse(localStorage.getItem("dx.hud.visible")??"true");
    }catch{
      return true;
    }
  },[location.search]);

  const[showHud,setShowHud]=useState(initialShow);

  useEffect(()=>{
    localStorage.setItem("dx.hud.visible",JSON.stringify(showHud));
  },[showHud]);

  useEffect(()=>{
    const onKey=(e)=>{
      const key=String(e?.key||"").toLowerCase();
      const ctrl=e?.ctrlKey||e?.metaKey;
      if(ctrl&&e?.shiftKey&&key==="h"){
        e.preventDefault();
        setShowHud((v)=>!v);
      }
      if(key==="escape"&&lockedModal?.open){
        e.preventDefault();
        closeLockedModal();
      }
    };
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[lockedModal?.open,closeLockedModal]);

  return(
    <div className="relative p-4 min-w-0 min-h-0">
      {content}

      {lockedModal?.open?(
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={closeLockedModal}
        >
          <div className="absolute inset-0 bg-black/55"/>
          <div
            className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e)=>e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0 flex items-start gap-2">
                <div className="mt-0.5 h-9 w-9 rounded-xl bg-amber-50 border border-amber-200 grid place-items-center shrink-0">
                  <ShieldAlert className="h-5 w-5 text-amber-700"/>
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {lockedModal?.title||"Locked feature"}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {lockedModal?.reason==="training"
                      ?"Training required"
                      :lockedModal?.reason==="subscription"
                        ?"Subscription required"
                        :lockedModal?.reason==="permission"
                          ?"Permission required"
                          :"Upgrade required"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeLockedModal}
                className="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center"
                aria-label="Close"
                title="Close"
              >
                <X size={18}/>
              </button>
            </div>

            <div className="px-4 py-4">
              <div className="text-sm text-slate-700">
                {lockedModal?.message||"This item is locked."}
              </div>

              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                {lockedModal?.reason==="training"?(
                  <button
                    type="button"
                    onClick={goAcademy}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                  >
                    Go to Pro Academy <ArrowRight size={16}/>
                  </button>
                ):(
                  <button
                    type="button"
                    onClick={goUpgrade}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                  >
                    See plans / Upgrade <ArrowRight size={16}/>
                  </button>
                )}

                <button
                  type="button"
                  onClick={requestAccess}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50"
                >
                  Request access
                </button>
              </div>

              <div className="mt-3 text-[11px] text-slate-500">
                {lockedModal?.reason==="training"
                  ?"After completing Pro Academy, this page will unlock automatically once your ACL refresh finishes."
                  :"If you just completed checkout, your access should unlock automatically once the subscription sync finishes."}
              </div>
            </div>
          </div>
        </div>
      ):null}

      {isDev&&(
        <>
          <button
            type="button"
            onClick={()=>setShowHud((v)=>!v)}
            className="fixed bottom-2 right-2 z-50 rounded-full shadow-md border border-slate-300 bg-white/90 backdrop-blur px-2.5 py-2 hover:bg-white"
            title="Toggle Dev HUD (Ctrl/Cmd+Shift+H)"
            aria-label="Toggle Dev HUD"
          >
            {showHud?<EyeOff size={16}/>:<Eye size={16}/>}
          </button>

          {showHud&&(
            <div className="fixed bottom-12 right-2 bg-yellow-200 text-black border border-yellow-400 rounded p-2 text-xs shadow-lg z-50">
              <div><strong>Active Key:</strong> {activeKey}</div>
              <div><strong>ACL Ready:</strong> {access.ready?"→ yes":"→ no"}</div>
              <div><strong>Admin Only:</strong> {access.adminOnly?"→ yes":"→ no"}</div>
              <div><strong>Is Admin:</strong> {access.isAdmin?"→ yes":"→ no"}</div>
              <div>
                <strong>Matched:</strong>{" "}
                {componentMap[normalizeRouteKey(activeKey)]
                  ?"→ Manual"
                  :autoRegistry[normalizeRouteKey(activeKey)]
                    ?"→ Auto"
                    :"→ Missing"}
              </div>
              <div>
                <strong>Allowed:</strong>{" "}
                {!access.ready?"…checking":access.allowed?"→ yes":access.locked?`→ locked (${access.lockReason||"?"})`:"→ no"}
              </div>
              <div><strong>Submodule ID:</strong> {access.submoduleId||"—"}</div>
              <div><strong>RouteMap:</strong> {getRouteMap()?"→ ready":"→ missing"}</div>
              <div><strong>Sub status:</strong> {String(subscription?.status||"—")}</div>
              <div><strong>Sub plan:</strong> {String(subscription?.plan||"—")}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}