// src/components/LandingPage.jsx
import React,{useState,useEffect,useRef,useMemo,useCallback}from"react";
import{Outlet,useNavigate,useLocation}from"react-router-dom";
import{
  ChevronLeft,ChevronRight,Menu,QrCode,Search,
  LayoutDashboard,Download,FileText,X,ArrowRight,LockKeyhole,ShieldAlert,Bot,
  LayoutGrid,Settings,Users,Package,FlaskConical,BarChart3,Scale,GraduationCap,Info
}from"lucide-react";

import{useAuth}from"../contexts/AuthContext";
import logo from"../assets/logo.png";
import supabase from"../utils/supabaseClient";
import{resolveInputToPath}from"../utils/globalResolver";
import{getIsAdmin,hasRight}from"../utils/permissions";
import{downloadChecklistPDF,downloadGmpLabelPackCSV}from"../utils/marketingDownloads";

import Button from"./ui/button";
import{Card}from"./ui/card";
import DebugOverlayTamer from"./common/DebugOverlayTamer";
import{
  getActiveTrack,
  ensureFlowInitialized,
  isStepAllowedStrict
}from"../utils/proLearningFlow";
import{DEFAULT_TRACK_KEY,getFlowSteps}from"../config/proFlowConfig";
import ProFlowGuard from"./guards/ProFlowGuard.jsx";
import toast from"react-hot-toast";

const SIDEBAR_W_EXPANDED=256;
const SIDEBAR_W_COLLAPSED=64;

const safeTrim=(v)=>String(v??"").trim();
const cx=(...a)=>a.filter(Boolean).join(" ");
const slug=(s)=>String(s||"").toLowerCase().replace(/\s+/g,"-");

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

const DISABLED_SUBMODULE_KEYS=new Set([
  "work-orders-management"
]);

const ICONS={
  layoutgrid:LayoutGrid,
  settings:Settings,
  users:Users,
  package:Package,
  flaskconical:FlaskConical,
  barchart3:BarChart3,
  scale:Scale,
  layoutdashboard:LayoutDashboard
};

const Icon=({name="LayoutGrid",size=22,className=""})=>{
  const key=String(name||"").toLowerCase();
  const Cmp=ICONS[key]||LayoutGrid;
  return<Cmp size={size} className={className}/>;
};

/** Admin-only module/submodule guard (UI layer) */
const isAdminOnlyPath=(p)=>{
  const s=String(p||"");
  if(!s) return false;
  return s.includes("/dashboard/admin/");
};

const isAdminOnlyTitle=(t)=>{
  const s=String(t||"").toLowerCase();
  if(!s) return false;
  return(
    s.includes("user management")||
    s.includes("role management")||
    s.includes("module/submodule admin")||
    s.includes("master modules")||
    s.includes("superadmin")||
    s.includes("super admin")
  );
};

// Fallback nav if DB menu fails
const fallbackModules=[
  {name:"Dashboard",icon:<LayoutDashboard size={22}/>,route:"dashboard",submodules:[]},
  {
    name:"Masters",icon:<Settings size={22}/>,route:"masters",submodules:[
      "Plant Master","SubPlant Master","Department Master","Area Master","Location Master","Equipment Master","Uom Master","Material Management"
    ]
  },
  {
    name:"User Authorization",icon:<Users size={22}/>,route:"user-authorization",submodules:[
      "User Management","Role Management","Password Management","SuperAdmin Password Reset"
    ]
  },
  {
    name:"Procurement",icon:<Package size={22}/>,route:"procurement",submodules:[
      "Vendor Management","Purchase Order"
    ]
  },
  {
    name:"Engineering",icon:<FlaskConical size={22}/>,route:"engineering",submodules:[
      "Asset Management"
    ]
  },
  {
    name:"Document Management",icon:<FileText size={22}/>,route:"document-management",submodules:[
      "Label Master","AI Assistant","Check List Master","Module/Submodule Admin"
    ]
  },
  {
    name:"Material Inward",icon:<Package size={22}/>,route:"material-inward",submodules:[
      "Inbound Flow","Gate Entry"
    ]
  },
  {
    name:"Analytics",icon:<BarChart3 size={22}/>,route:"analytics",submodules:[
      "SCM Intelligence"
    ]
  },
  {
    name:"Weighing Balance",icon:<Scale size={22}/>,route:"weighing-balance",submodules:[
      "WeightBox Master","StandardWeight Master","Weighing Modules","DailyVerification Log","MonthlyCalibration Log"
    ]
  }
];

const getUTM=()=>{
  try{
    const p=new URLSearchParams(window.location.search);
    return{
      utm_source:p.get("utm_source")||"",
      utm_medium:p.get("utm_medium")||"",
      utm_campaign:p.get("utm_campaign")||""
    };
  }catch{
    return{utm_source:"",utm_medium:"",utm_campaign:""};
  }
};

/* Hard timeout wrapper (reject-only) */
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

function LandingPage(){
  const[activeModule,setActiveModule]=useState(null);
  const[collapsed,setCollapsed]=useState(false);
  const[mobileOpen,setMobileOpen]=useState(false);

  const{ready,session,logout,acl,refreshEntitlements}=useAuth();
  const navigate=useNavigate();
  const location=useLocation();

  const userEmail=session?.user?.email||"";
  const username=userEmail?userEmail.split("@")[0]:"User";

  // ✅ prevent UI flicker: don't render shell until (isAdmin + menus) settle once
  const[shellReady,setShellReady]=useState(false);
  const initRef=useRef({uid:null,did:false});

  // Admin detection (UI gating)
  const[isAdmin,setIsAdmin]=useState(false);
  const refreshIsAdmin=useCallback(async()=>{
    try{
      const ok=await getIsAdmin();
      setIsAdmin((prev)=>{
        const next=!!ok;
        return prev===next?prev:next;
      });
      return!!ok;
    }catch{
      setIsAdmin((prev)=>prev===false?prev:false);
      return false;
    }
  },[]);

  const[flowCtx,setFlowCtx]=useState({enabled:false,trackKey:DEFAULT_TRACK_KEY,progress:{}});
  // progress[flowKey]={completed_steps,current_step_key,...}

  // Redirect to login when auth ready but no session
  useEffect(()=>{
    if(!ready) return;
    if(!session){
      setShellReady(false);
      initRef.current={uid:null,did:false};
    }
  },[ready,session]);

  // Prevent mobile "white tail"
  useEffect(()=>{
    const prev=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return()=>{document.body.style.overflow=prev;};
  },[]);

  // Track viewport for mobile logic
  const[isMobile,setIsMobile]=useState(()=>window.matchMedia("(max-width: 767px)").matches);
  useEffect(()=>{
    const mql=window.matchMedia("(max-width: 767px)");
    const sync=()=>setIsMobile(mql.matches);
    mql.addEventListener?.("change",sync);
    sync();
    return()=>mql.removeEventListener?.("change",sync);
  },[]);

  useEffect(()=>{
    if(!isMobile) setMobileOpen(false);
  },[isMobile]);

  // Global scan box state
  const[val,setVal]=useState("");
  const[busy,setBusy]=useState(false);
  const[err,setErr]=useState("");
  const[attemptedLookup,setAttemptedLookup]=useState(false);
  const[manualAllowed,setManualAllowed]=useState(()=>{
    try{
      return JSON.parse(localStorage.getItem("dx.manualAllowed")??"true");
    }catch{
      return true;
    }
  });

  const[supportsDetector,setSupportsDetector]=useState(false);
  const[scanning,setScanning]=useState(false);
  const[scanErr,setScanErr]=useState("");

  const videoRef=useRef(null);
  const streamRef=useRef(null);
  const rafRef=useRef(0);
  const detectorRef=useRef(null);
  const inputRef=useRef(null);

  useEffect(()=>{
    localStorage.setItem("dx.manualAllowed",JSON.stringify(manualAllowed));
  },[manualAllowed]);

  useEffect(()=>{
    setSupportsDetector(typeof window!=="undefined"&&"BarcodeDetector" in window);
  },[]);

  const stopScan=useCallback(()=>{
    if(rafRef.current) cancelAnimationFrame(rafRef.current);
    if(videoRef.current){
      try{videoRef.current.pause();}catch{}
      videoRef.current.srcObject=null;
    }
    if(streamRef.current){
      for(const t of(streamRef.current.getTracks?.()||[])) t.stop();
      streamRef.current=null;
    }
    setScanning(false);
  },[]);

  // Stop camera when sidebar collapses or closes on mobile
  useEffect(()=>{
    if(collapsed||(!mobileOpen&&typeof window!=="undefined"&&window.innerWidth<768)){
      stopScan();
    }
  },[collapsed,mobileOpen,stopScan]);

  useEffect(()=>{
    setErr("");
    setAttemptedLookup(false);
  },[location.pathname,location.search]);

  useEffect(()=>{
    setMobileOpen(false);
  },[location.pathname]);

  // Locked modal (why locked)
  const[lockedModal,setLockedModal]=useState({
    open:false,
    reason:"entitlement",
    title:"",
    moduleTitle:"",
    planHint:"",
    message:"",
    submodule_id:null,
    path:null
  });

  // Key down shortcuts
  useEffect(()=>{
    const handleKeyDown=(e)=>{
      const key=String(e?.key||"").toLowerCase();
      const ctrl=e?.ctrlKey||e?.metaKey;
      if(ctrl&&key==="k"){e?.preventDefault?.();inputRef.current?.focus?.();}
      if(ctrl&&key==="d"){e?.preventDefault?.();navigate("/dashboard");}
      if(key==="escape"&&scanning){stopScan();}
      if(key==="escape"&&mobileOpen){setMobileOpen(false);}
      if(key==="escape"&&lockedModal?.open){setLockedModal((m)=>({...m,open:false}));}
    };
    window.addEventListener("keydown",handleKeyDown);
    return()=>window.removeEventListener("keydown",handleKeyDown);
  },[scanning,navigate,mobileOpen,stopScan,lockedModal?.open]);

  // Logout handler (race-proof)
  const[logoutBusy,setLogoutBusy]=useState(false);
  const handleLogout=useCallback(async()=>{
    if(logoutBusy) return;
    setLogoutBusy(true);
    try{
      stopScan();
      try{await logout?.();}catch{}
    }finally{
      setShellReady(false);
      initRef.current={uid:null,did:false};
      const from=`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard";
      navigate("/login",{replace:true,state:{fromLogout:true,from,fromLogoutTs:Date.now()}});
      setTimeout(()=>{
        if(window.location.pathname!=="/login"){
          window.location.assign("/login");
        }
      },150);
      setLogoutBusy(false);
    }
  },[logout,logoutBusy,navigate,location.pathname,location.search,location.hash,stopScan]);

  // DB-driven navigation
  const[rows,setRows]=useState([]);
  const[dbError,setDbError]=useState("");

  // Show “Taking longer…” ONLY if menu load fails/timeouts
  const[menuTrouble,setMenuTrouble]=useState(false);

  const normalizeAccessKey=(k)=>{
    const s=safeTrim(k).toLowerCase();
    if(!s) return "";
    if(s.startsWith("admin/")) return s.slice("admin/".length);
    return s;
  };

  // ✅ UI entitlement set comes from ACL (single source of truth)
  const entitlementSet=useMemo(()=>{
    const s=acl?.entitlementsSet;
    return(s&&typeof s.has==="function")?s:new Set();
  },[acl]);

  // ✅ (optional) show "Pro" badge if user is Pro+active
  const isProActive=useMemo(()=>{
    if(isAdmin) return true;
    if(acl?.internal) return true;
    const plan=String(acl?.plan||"starter").toLowerCase();
    return !!acl?.subActive&&(plan==="pro"||plan==="enterprise");
  },[isAdmin,acl]);

  const trainingRequired=useMemo(()=>{
    if(isAdmin) return false;
    if(acl?.internal) return false;
    if(typeof acl?.trainingRequired==="boolean") return acl.trainingRequired;

    const plan=String(acl?.plan||"starter").toLowerCase();
    return !!acl?.subActive&&(plan==="pro"||plan==="enterprise");
  },[isAdmin,acl]);

  const trainingComplete=useMemo(()=>{
    if(isAdmin) return true;
    if(acl?.internal) return true;
    return acl?.trainingComplete!==false;
  },[isAdmin,acl]);

  const trainingIncomplete=useMemo(()=>{
    return trainingRequired&&!trainingComplete;
  },[trainingRequired,trainingComplete]);

  // Build routeMap + persist routeMap for ModuleRenderer
  const buildAndStoreRouteMap=useCallback((data)=>{
    try{
      const map={};
      for(const r of(data||[])){
        const ck=normalizeAccessKey(safeTrim(r.component_key));
        const sid=safeTrim(r.submodule_id);
        if(ck&&sid) map[ck]=sid;
      }
      sessionStorage.setItem("dx.routeMap",JSON.stringify(map));
    }catch{}
  },[]);

  // First load gets 12s, later reloads 4s
  const firstMenuLoadRef=useRef(true);

  const fetchModules=useCallback(async()=>{
    const timeoutMs=firstMenuLoadRef.current?12000:4000;

    try{
      const r=await withTimeout(
        supabase
          .from("vw_app_modules")
          .select("*")
          .order("module_sort",{ascending:true})
          .order("submodule_sort",{ascending:true}),
        timeoutMs,
        "select.vw_app_modules"
      );

      if(r.error) throw r.error;

      const data=r.data||[];
      setRows(data);
      setDbError("");
      setMenuTrouble(false);

      buildAndStoreRouteMap(data);

      firstMenuLoadRef.current=false;
      return data;
    }catch(e){
      console.warn("[LandingPage] fetchModules failed:",e?.message||e);
      setDbError("Menus could not be loaded. Using fallback navigation.");
      setMenuTrouble(true);
      setRows((prev)=>prev||[]);
      firstMenuLoadRef.current=false;
      return null;
    }
  },[buildAndStoreRouteMap]);

  // ✅ One-time init per session user (prevents repeated re-init flicker)
  useEffect(()=>{
    let mounted=true;

    const run=async()=>{
      if(!ready) return;
      if(!session?.user?.id) return;

      const uid=session.user.id;

      if(initRef.current.did&&initRef.current.uid===uid){
        if(mounted) setShellReady(true);
        return;
      }

      initRef.current={uid,did:true};
      if(mounted) setShellReady(false);

      try{
        await refreshIsAdmin().catch(()=>{});
        await fetchModules().catch(()=>{});
      }finally{
        if(mounted) setShellReady(true);
      }
    };

    run();
    return()=>{mounted=false;};
  },[ready,session?.user?.id,refreshIsAdmin,fetchModules]);

  useEffect(()=>{
    let live=true;

    const run=async()=>{
      try{
        // Enable only for qualified Pro users (AFTER academy; SubscriptionGuard already enforced)
        const plan=String(acl?.plan||"starter").toLowerCase();
        const enabled=(!isAdmin&&!acl?.internal)&&!!acl?.subActive&&(plan==="pro"||plan==="enterprise");

        if(!enabled){
          if(live) setFlowCtx({enabled:false,trackKey:DEFAULT_TRACK_KEY,progress:{}});
          return;
        }

        const active=await getActiveTrack().catch(()=>null);
        const trackKey=safeTrim(active?.trackKey)||DEFAULT_TRACK_KEY;

        if(live) setFlowCtx((s)=>({...s,enabled:true,trackKey}));
      }catch{
        if(live) setFlowCtx({enabled:false,trackKey:DEFAULT_TRACK_KEY,progress:{}});
      }
    };

    run();

    const onRefresh=()=>run();
    window.addEventListener("dx-flow-refresh",onRefresh);
    return()=>{
      live=false;
      window.removeEventListener("dx-flow-refresh",onRefresh);
    };
  },[acl?.plan,acl?.subActive,acl?.internal,isAdmin]);

  // ✅ After Stripe / webhook flip, refresh ACL + menus (no loops)
  useEffect(()=>{
    const onSubRefresh=async()=>{
      await refreshEntitlements?.({force:true,poll:true,silent:true}).catch(()=>{});
      await fetchModules().catch(()=>{});
    };

    window.addEventListener("dx-subscription-refresh",onSubRefresh);
    return()=>window.removeEventListener("dx-subscription-refresh",onSubRefresh);
  },[refreshEntitlements,fetchModules]);

  useEffect(()=>{
    const refetchMods=async()=>{
      await fetchModules();
    };
    window.addEventListener("dx:refetch",refetchMods);
    return()=>window.removeEventListener("dx:refetch",refetchMods);
  },[fetchModules]);

  const dbMods=useMemo(()=>{
    if(!rows?.length) return[];
    const map=new Map();

    for(const r of rows){
      const moduleId=safeTrim(r.module_id);
      if(!moduleId) continue;

      // Hard-skip marketing module inside dashboard shell
      if(moduleId==="marketing"&&!isAdmin) continue;

      if(!map.has(moduleId)){
        map.set(moduleId,{
          module_id:moduleId,
          module_name:r.module_name,
          icon_name:r.icon_name||"LayoutGrid",
          is_active:!!r.is_active,
          submodules:[]
        });
      }

      if(!r.submodule_id) continue;

      const routeKey=safeTrim(r.route_key);
      if(!routeKey&&moduleId!=="dashboard") continue;

      const mod=map.get(moduleId);

      const pathOverride=safeTrim(r.path_override);

      const componentKey=safeTrim(r.component_key)||routeKey;
      const accessKey=normalizeAccessKey(componentKey);
      const rkNorm=safeTrim(routeKey).replace(/^\/+/,"");

      const computedPath=pathOverride
        ? pathOverride
        : moduleId==="dashboard"
          ? "/dashboard"
          : (
              rkNorm==="user-management"||
              rkNorm==="role-management"||
              rkNorm==="password-management"||
              rkNorm==="superadmin-password-reset"||
              rkNorm==="master-modules"
            )
            ? `/dashboard/${rkNorm}`
            : moduleId==="admin"
              ? `/dashboard/${rkNorm}`
              : `/dashboard/${moduleId}/${rkNorm}`;

            const path=safeTrim(computedPath);

      // Block anything outside /dashboard from being shown in dashboard menus
      if(!path.startsWith("/dashboard")) continue;

      if(DISABLED_SUBMODULE_KEYS.has(String(routeKey||"").toLowerCase())) continue;

      mod.submodules.push({
        submodule_id:r.submodule_id,
        access_key:accessKey,
        submodule_name:r.submodule_name,
        route_key:routeKey,
        component_key:componentKey,
        path
      });
    }

    return Array.from(map.values());
  },[rows,isAdmin]);

  const modalClose=useCallback(()=>setLockedModal((m)=>({...m,open:false})),[]);
  const modalUpgrade=useCallback(()=>{
    const from=safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard");
    setLockedModal((m)=>({...m,open:false}));
    navigate(buildPricingPath(from),{replace:false,state:{from}});
  },[navigate,location.pathname,location.search,location.hash]);

  const modalContact=useCallback(()=>{
    const adminEmail=import.meta.env.VITE_ADMIN_EMAIL||"admin@digitizerx.space";
    const subject=encodeURIComponent("DigitizerX Access Request");
    const body=encodeURIComponent(
      `Hello Admin,\n\nI need access help in DigitizerX.\n\nUser: ${session?.user?.email||"(unknown)"}\nRequested: ${lockedModal?.moduleTitle||""} > ${lockedModal?.title||""}\nReason: ${lockedModal?.reason||""}\nPage: ${window.location.href}\n\nThanks`
    );
    window.location.href=`mailto:${adminEmail}?subject=${subject}&body=${body}`;
  },[session?.user?.email,lockedModal]);

  const explainLock=useCallback(({accessKey})=>{
    const id=normalizeAccessKey(accessKey);
    const subActive=!!acl?.subActive;

    if(isAdmin){
      return{
        reason:"none",
        planHint:"Admin",
        message:""
      };
    }

    const internal=!!acl?.internal;
    const canView=hasRight(acl?.rights||{},id,["View"]);

    if(internal){
      if(!canView){
        return{
          reason:"permission",
          planHint:"Permission Required",
          message:"Your account does not currently have permission to view this submodule. Contact your admin to grant access."
        };
      }
      return{
        reason:"none",
        planHint:"Internal",
        message:""
      };
    }

    const entitled=entitlementSet.has(id);

    if(!entitled){
      return{
        reason:"entitlement",
        planHint:"Upgrade Required",
        message:"This submodule is not included in your current plan. Upgrade to unlock it and access premium workflows and training content."
      };
    }

    if(!subActive){
      return{
        reason:"subscription",
        planHint:"Subscription Required",
        message:"This submodule is part of Pro features. Your subscription is not active yet. Subscribe to unlock premium modules and special DigitizerX training."
      };
    }

    if(trainingIncomplete){
      return{
        reason:"training",
        planHint:"Training Required",
        message:"Your Pro subscription is active, but you must complete Pro Academy training before opening this workflow."
      };
    }

    if(!canView){
      return{
        reason:"permission",
        planHint:"Permission Required",
        message:"Your plan includes this submodule, but your account does not currently have permission to view it. Contact your admin to grant access."
      };
    }

    return{
      reason:"none",
      planHint:isProActive?"Pro":"Starter",
      message:""
    };
  },[acl,entitlementSet,isAdmin,isProActive,trainingIncomplete]);

  const openLockedModal=useCallback(({accessKey,title,moduleTitle,path})=>{
    const info=explainLock({accessKey,title,moduleTitle,path});
    setLockedModal({
      open:true,
      reason:info.reason,
      title:String(title||"").trim(),
      moduleTitle:String(moduleTitle||"").trim(),
      planHint:info.planHint,
      message:info.message,
      submodule_id:accessKey||null,
      path:path||null
    });
  },[explainLock]);

    // ✅ FIX: define isFlowLockedCached (used by launcher tiles)
  const isFlowLockedCached=useCallback((flowKey,stepKey)=>{
    if(!flowCtx.enabled) return false;

    const fk=safeTrim(flowKey);
    const sk=safeTrim(stepKey);
    if(!fk||!sk) return false;

    const prog=flowCtx.progress?.[fk];
    // If progress isn't loaded yet, don't hard-lock in launcher (prevents false locks)
    if(!prog) return false;

    // Strict step rules: only allow completed/current/next as per your flow engine
    try{
      return !isStepAllowedStrict({
        trackKey:flowCtx.trackKey,
        flowKey:fk,
        stepKey:sk,
        progress:prog
      });
    }catch{
      return false;
    }
  },[flowCtx.enabled,flowCtx.trackKey,flowCtx.progress]);

  // ✅ FIX 1: helpers OUTSIDE tierStateForSubmodule
  const getFlowProgress=useCallback(async(flowKey)=>{
    if(!flowCtx.enabled) return null;

    const fk=safeTrim(flowKey);
    if(!fk) return null;

    if(flowCtx.progress?.[fk]) return flowCtx.progress[fk];

    const steps=getFlowSteps(flowCtx.trackKey,fk);
    if(!steps?.length) return null;

    const prog=await ensureFlowInitialized({trackKey:flowCtx.trackKey,flowKey:fk}).catch(()=>null);
    if(!prog) return null;

    setFlowCtx((s)=>({
      ...s,
      progress:{...s.progress,[fk]:prog}
    }));
    return prog;
  },[flowCtx.enabled,flowCtx.trackKey,flowCtx.progress]);

  const tierStateForSubmodule=useCallback((accessKey)=>{
    const id=normalizeAccessKey(accessKey);
    if(!id) return{visible:false,allowed:false,locked:false,tier:"none",reason:null};

    if(isAdmin){
      return{visible:true,allowed:true,locked:false,tier:"admin",reason:null};
    }

    const internal=!!acl?.internal;
    const canView=hasRight(acl?.rights||{},id,["View"]);

    if(internal){
      return{
        visible:true,
        allowed:!!canView,
        locked:!canView,
        tier:"internal",
        reason:canView?null:"permission"
      };
    }

    const entitled=entitlementSet.has(id);
    if(!entitled){
      return{
        visible:true,
        allowed:false,
        locked:true,
        tier:"locked",
        reason:"entitlement"
      };
    }

    const subActive=!!acl?.subActive;
    if(!subActive){
      return{
        visible:true,
        allowed:false,
        locked:true,
        tier:"pro",
        reason:"subscription"
      };
    }

    if(trainingIncomplete){
      return{
        visible:true,
        allowed:false,
        locked:true,
        tier:"training",
        reason:"training"
      };
    }

    return{
      visible:true,
      allowed:!!canView,
      locked:!canView,
      tier:"pro",
      reason:canView?null:"permission"
    };
  },[isAdmin,acl,entitlementSet,trainingIncomplete]);

  const ModulesNav=useMemo(()=>{
  if(!dbMods.length) return null;

  const src=dbMods;

  const noAdmin=(!isAdmin)
    ? src
      .map((m)=>({
        ...m,
        submodules:(m.submodules||[]).filter((s)=>{
          if(isAdminOnlyPath(s.path)) return false;
          if(isAdminOnlyTitle(s.submodule_name)) return false;
          return true;
        })
      }))
      .filter((m)=>{
        if(m.module_id==="dashboard") return true;
        return(m.submodules||[]).length>0;
      })
    : src;

  return noAdmin.length?noAdmin:src;
},[dbMods,isAdmin]);

/* ✅ ADD THIS RIGHT HERE (below ModulesNav) */
const getStepBadgeInfo=useCallback((flowKey,stepKey)=>{
  if(!flowCtx.enabled||!ModulesNav) return null;

  const fk=safeTrim(flowKey);
  const sk=safeTrim(stepKey);
  if(!fk||!sk) return null;

  const steps=getFlowSteps(flowCtx.trackKey,fk);
  if(!steps?.length) return null;
  if(!steps.includes(sk)) return null;

  const prog=flowCtx.progress?.[fk];
  if(!prog) return null;

  const completedSteps=prog?.completed_steps||[];
  const currentKey=safeTrim(prog?.current_step_key);

  if(completedSteps.includes(sk)){
    return{kind:"completed",label:"Completed"};
  }

  if(currentKey&&currentKey===sk){
    return{kind:"inprogress",label:"In Progress"};
  }

  const nextKey=steps.find((k)=>!completedSteps.includes(k));
  if(nextKey&&nextKey===sk){
    return{kind:"next",label:"Next Step"};
  }

  return null;
},[
  flowCtx.enabled,
  flowCtx.trackKey,
  flowCtx.progress,
  ModulesNav
]);

useEffect(()=>{
  if(!flowCtx.enabled||!ModulesNav) return;
  if(activeModule===null||activeModule===undefined) return;

  const mod=ModulesNav?.[activeModule];
  const flowKey=safeTrim(mod?.module_id);
  if(!flowKey) return;

  void getFlowProgress(flowKey);
},[
  activeModule,
  flowCtx.enabled,
  ModulesNav,
  getFlowProgress
]);

  const toRouteFallback=(modRoute,sub)=>
    modRoute==="dashboard"?"/dashboard":
      sub==="Weighing Modules"?"/dashboard/weighing-balance/weighing-modules":
        sub==="DailyVerification Log"?"/dashboard/weighing-balance/dailyverification-log":
          sub==="MonthlyCalibration Log"?"/dashboard/weighing-balance/monthlycalibration-log":
            (modRoute==="material-inward"&&sub==="Inbound Flow")?"/dashboard/inbound-flow":
              (modRoute==="document-management"&&sub==="Module/Submodule Admin")?"/dashboard/module-submodule-admin":
                `/dashboard/${modRoute}/${slug(sub)}`;

  const startScan=async()=>{
    setScanErr("");
    if(!supportsDetector){
      navigate("/scan");
      return;
    }
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
      streamRef.current=stream;
      if(videoRef.current){
        videoRef.current.srcObject=stream;
        await videoRef.current.play();
      }
      detectorRef.current=new window.BarcodeDetector({formats:["qr_code"]});
      setScanning(true);
      const tick=async()=>{
        if(!scanning||!videoRef.current) return;
        try{
          const codes=await detectorRef.current.detect(videoRef.current);
          const text=codes?.[0]?.rawValue||"";
          if(text){
            await handleLookup(text,"scan");
            return;
          }
        }catch{}
        rafRef.current=requestAnimationFrame(tick);
      };
      rafRef.current=requestAnimationFrame(tick);
    }catch(e){
      setScanErr(e?.message||"Camera/scan not available");
      setScanning(false);
    }
  };

  useEffect(()=>{
    const handleBeforeIdleLogout=()=>stopScan();
    window.addEventListener("dx-before-idle-logout",handleBeforeIdleLogout);
    return()=>window.removeEventListener("dx-before-idle-logout",handleBeforeIdleLogout);
  },[stopScan]);

  useEffect(()=>{
    const visibilityChange=()=>{if(document.hidden) stopScan();};
    document.addEventListener("visibilitychange",visibilityChange);
    return()=>document.removeEventListener("visibilitychange",visibilityChange);
  },[stopScan]);

  const handleLookup=useCallback(async(raw,source="manual")=>{
    if(source==="manual"&&!manualAllowed) return;
    const input=String((raw??val)||"").trim();
    if(!input) return;

    if(/^dash(board)?$/i.test(input)){
      navigate("/dashboard");
      setVal("");
      stopScan();
      setAttemptedLookup(false);
      return;
    }

    setErr("");
    setAttemptedLookup(true);
    setBusy(true);
    try{
      const path=await resolveInputToPath(input,supabase);
      if(path){
        navigate(path);
        setVal("");
        stopScan();
        setAttemptedLookup(false);
      }else{
        setErr("No match found. Try another code or scan.");
      }
    }finally{
      setBusy(false);
    }
  },[manualAllowed,navigate,val,stopScan]);

  // Lead modal
  const[leadOpen,setLeadOpen]=useState(false);
  const leadFormRef=useRef(null);
  const[leadBusy,setLeadBusy]=useState(false);
  const[leadMsg,setLeadMsg]=useState("");

  const submitLead=async(e)=>{
    e?.preventDefault?.();
    if(leadBusy) return;

    const fd=new FormData(leadFormRef.current);
    const utm=getUTM();
    const payload={
      name:fd.get("name"),
      email:fd.get("email"),
      company:fd.get("company"),
      role:fd.get("role"),
      challenge:fd.get("challenge"),
      source:"lp_one_screen",
      ...utm
    };

    try{
      setLeadBusy(true);
      setLeadMsg("");
      const url=`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/lead`;
      const r=await fetch(url,{
        method:"POST",
        headers:{
          "content-type":"application/json",
          apikey:import.meta.env.VITE_SUPABASE_ANON_KEY,
          authorization:`Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
        },
        body:JSON.stringify(payload)
      });
      if(!r.ok){
        const txt=await r.text();
        throw new Error(`lead_save_failed ${r.status} ${txt}`);
      }
      setLeadMsg("Thanks! We'll email the checklist shortly.");
      leadFormRef.current?.reset?.();
    }catch(err2){
      console.error(err2);
      setLeadMsg("Could not save lead. Please try again.");
    }finally{
      setLeadBusy(false);
    }
  };

  const sidebarWidth=collapsed?SIDEBAR_W_COLLAPSED:SIDEBAR_W_EXPANDED;

  // Module launcher state
  const[launcherQ,setLauncherQ]=useState("");
  const[hovered,setHovered]=useState(null);
  const[sheet,setSheet]=useState(null);
  const isTouch=useMemo(()=>{
    if(typeof window==="undefined") return false;
    return window.matchMedia?.("(hover: none)").matches||window.matchMedia?.("(pointer: coarse)").matches;
  },[isMobile]);

  // ✅ FIX 2: clean map braces + return placement
  const allMods=useMemo(()=>{
    const src=(ModulesNav||fallbackModules)||[];

    if(ModulesNav){
      const base=src.map((m)=>({
        key:m.module_id,
        title:m.module_name,
        iconName:m.icon_name||"LayoutGrid",
        routeBase:m.module_id==="dashboard"?"/dashboard":`/dashboard/${m.module_id}`,
        items:(m.submodules||[]).map((s)=>{
          const st=tierStateForSubmodule(s.access_key);

          const flowKey=m.module_id;
          const stepKey=safeTrim(s.route_key);
          const flowLocked=isFlowLockedCached(flowKey,stepKey);

          return{
            key:s.submodule_id||`${m.module_id}:${s.route_key}`,
            submodule_id:s.submodule_id,
            access_key:s.access_key,
            title:s.submodule_name,
            path:s.path,

            flowKey,
            stepKey,

            allowed:st.allowed&&!flowLocked,
            locked:st.locked||flowLocked,
            tier:st.tier,
            lockReason:flowLocked?"training-flow":st.reason,
            moduleTitle:m.module_name
          };
        })
      }));

      if(isAdmin) return base;

      return base
        .map((m)=>({
          ...m,
          items:(m.items||[]).filter((it)=>!isAdminOnlyPath(it.path)&&!isAdminOnlyTitle(it.title))
        }))
        .filter((m)=>m.key==="dashboard"||(m.items||[]).length>0);
    }

    const baseFallback=src.map((m)=>({
      key:m.route||m.name,
      title:m.name,
      iconNode:m.icon,
      routeBase:m.route==="dashboard"?"/dashboard":`/dashboard/${m.route}`,
      items:(m.submodules||[]).map((s)=>({
        key:`${m.route}:${s}`,
        title:s,
        path:toRouteFallback(m.route,s),
        allowed:true,
        locked:false,
        tier:"fallback",
        moduleTitle:m.name
      }))
    }));

    if(isAdmin) return baseFallback;

    return baseFallback
      .map((m)=>({
        ...m,
        items:(m.items||[]).filter((it)=>!isAdminOnlyPath(it.path)&&!isAdminOnlyTitle(it.title))
      }))
      .filter((m)=>{
        if(String(m.title||"").toLowerCase().includes("user authorization")) return false;
        if(m.key==="dashboard") return true;
        return(m.items||[]).length>0;
      });
  },[ModulesNav,isAdmin,isMobile,isTouch,tierStateForSubmodule,isFlowLockedCached]);

  const filteredMods=useMemo(()=>{
    const q=safeTrim(launcherQ).toLowerCase();
    if(!q) return allMods;
    return allMods
      .map((m)=>{
        const hitModule=m.title.toLowerCase().includes(q);
        const items=(m.items||[]).filter((it)=>it.title.toLowerCase().includes(q));
        if(hitModule) return m;
        if(items.length) return{...m,items};
        return null;
      })
      .filter(Boolean);
  },[allMods,launcherQ]);

  const goUpgrade=useCallback(()=>{
    const from=safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard");
    navigate(buildPricingPath(from),{replace:false,state:{from}});
  },[navigate,location.pathname,location.search,location.hash]);

  const openModule=(m)=>{
    const hasChildren=Boolean(m.items?.length);
    if(hasChildren){
      if(isTouch||isMobile){
        setSheet({module:m,items:m.items});
      }else{
        setHovered(m.key);
      }
      return;
    }
    navigate(m.routeBase==="/dashboard"?"/dashboard":m.routeBase);
  };

    // ✅ Unified navigation into Pro Flow Console (optionally open instructions)
  const openFlowConsole=useCallback(({flowKey,focusStepKey,fromPath,openHelp})=>{
    const fk=safeTrim(flowKey);
    if(!fk){
      toast?.error?.("Flow key missing");
      return;
    }
    navigate(`/dashboard/pro-flow/${fk}`,{
      state:{
        focusStepKey:safeTrim(focusStepKey||""),
        fromPath:safeTrim(fromPath||""),
        openHelp:!!openHelp
      }
    });
  },[navigate]);

  const openItem=useCallback(async(it)=>{
    if(!it) return;

    const flowKey=safeTrim(it.flowKey);
    const stepKey=safeTrim(it.stepKey);

    if(it?.lockReason==="training"){
      setSheet(null);
      setHovered(null);
      setMobileOpen(false);
      navigate("/academy",{
        replace:false,
        state:{from:it.path}
      });
      return;
    }

    if(it?.locked){
      openLockedModal({
        accessKey:it.access_key,
        title:it.title,
        moduleTitle:it.moduleTitle,
        path:it.path
      });
      return;
    }

    if(flowCtx.enabled&&ModulesNav&&flowKey&&stepKey){
      const prog=await getFlowProgress(flowKey);
      const completedSteps=prog?.completed_steps||[];

      if(completedSteps.includes(stepKey)){
        setSheet(null);
        setHovered(null);
        setMobileOpen(false);
        navigate(it.path);
        return;
      }

      setSheet(null);
      setHovered(null);
      setMobileOpen(false);
      openFlowConsole({
        flowKey,
        focusStepKey:stepKey,
        fromPath:it.path,
        openHelp:false
      });
      return;
    }

    setSheet(null);
    setHovered(null);
    setMobileOpen(false);
    navigate(it.path);
  },[
    flowCtx.enabled,
    ModulesNav,
    getFlowProgress,
    navigate,
    openLockedModal,
    openFlowConsole
  ]);

  const closeSheet=()=>setSheet(null);

  const showLauncher=useMemo(()=>{
    const p=safeTrim(location.pathname).replace(/\/+$/,"");
    return p==="/dashboard";
  },[location.pathname]);

  const showAcademyBtn=useMemo(()=>{
    if(isAdmin) return true;
    if(acl?.internal) return true;
    const plan=String(acl?.plan||"starter").toLowerCase();
    const subActive=!!acl?.subActive;
    return subActive&&(plan==="pro"||plan==="enterprise");
  },[isAdmin,acl]);

  const canOpenWarRoom=useMemo(()=>{
    if(isAdmin) return true;
    if(acl?.internal) return true;
    const plan=String(acl?.plan||"starter").toLowerCase();
    return plan!=="free";
  },[isAdmin,acl]);

  useEffect(()=>{
    if(!ready) return;
    if(!session) return;
    if(isAdmin) return;
    if(acl?.internal) return;
    if(!trainingIncomplete) return;

    const onAcademy=location.pathname==="/academy"||location.pathname.startsWith("/academy/");
    const onProfile=location.pathname==="/profile"||location.pathname.startsWith("/profile");

    if(onAcademy||onProfile) return;

    navigate("/academy",{
      replace:true,
      state:{
        from:`${location.pathname}${location.search||""}${location.hash||""}`
      }
    });
  },[
    ready,
    session,
    isAdmin,
    acl?.internal,
    trainingIncomplete,
    location.pathname,
    location.search,
    location.hash,
    navigate
  ]);

  const hasConfiguredFlow=useCallback((flowKey)=>{
  const fk=safeTrim(flowKey);
  if(!fk) return false;
  const steps=getFlowSteps(flowCtx.trackKey,fk);
  return Array.isArray(steps)&&steps.length>0;
},[flowCtx.trackKey]);

const safeOpenFlowConsole=useCallback((args)=>{
  const fk=safeTrim(args?.flowKey);
  if(!fk){
    toast?.error?.("Guided flow is not available for this module yet.");
    return;
  }
  if(!hasConfiguredFlow(fk)){
    toast?.error?.("Guided learning is coming soon for this module.");
    return;
  }
  openFlowConsole(args);
},[hasConfiguredFlow,openFlowConsole]);

  const headerFlowKey=useMemo(()=>{
  // Prefer currently expanded module (left sidebar), else default
    if(ModulesNav&&activeModule!==null&&activeModule!==undefined){
      const mod=ModulesNav?.[activeModule];
      const fk=safeTrim(mod?.module_id);
      if(fk) return fk;
    }
    return"weighing-balance";
  },[ModulesNav,activeModule]);

  const headerStepKey=useMemo(()=>{
    const fk=safeTrim(headerFlowKey);
    if(!flowCtx.enabled||!ModulesNav||!fk) return"";
    const steps=getFlowSteps(flowCtx.trackKey,fk);
    if(!steps?.length) return"";
    const prog=flowCtx.progress?.[fk];
    const completed=prog?.completed_steps||[];
    return safeTrim(steps.find((k)=>!completed.includes(k))||"");
  },[flowCtx.enabled,flowCtx.trackKey,flowCtx.progress,ModulesNav,headerFlowKey]);

  const headerBadge=useMemo(()=>{
    const fk=safeTrim(headerFlowKey);
    const sk=safeTrim(headerStepKey);
    if(!fk||!sk) return null;
    return getStepBadgeInfo(fk,sk);
  },[headerFlowKey,headerStepKey,getStepBadgeInfo]);

  useEffect(()=>{
    if(!flowCtx.enabled||!ModulesNav) return;
    if(!headerFlowKey) return;
    void getFlowProgress(headerFlowKey);
  },[flowCtx.enabled,ModulesNav,headerFlowKey,getFlowProgress]);

  const onOpenWarRoom=useCallback(()=>{
    if(!canOpenWarRoom){
      const from=safePath(`${location.pathname}${location.search||""}${location.hash||""}`||"/dashboard");
      navigate(buildPricingPath(from),{replace:false,state:{from}});
      return;
    }
    navigate("/dashboard/warroom");
  },[canOpenWarRoom,navigate,location.pathname,location.search,location.hash]);

  // While auth is initializing
  if(!ready){
    return(
      <div className="min-h-screen grid place-items-center bg-slate-50">
        <div className="text-center">
          <div className="text-sm text-slate-600 mb-2">Loading DigitizerX...</div>
          <div className="w-48 h-1 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 animate-pulse" style={{width:"60%"}}/>
          </div>
        </div>
      </div>
    );
  }

  if(!session) return null;

  // ✅ Prevent “lock/unlock flicker” while shell is still resolving
  if(!shellReady){
    return(
      <div className="min-h-screen grid place-items-center bg-slate-50">
        <div className="text-center">
          <div className="text-sm text-slate-600 mb-2">Loading dashboard...</div>
          <div className="w-56 h-1 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 animate-pulse" style={{width:"55%"}}/>
          </div>
          <div className="text-[11px] text-slate-500 mt-2">Preparing menus and access…</div>
        </div>
      </div>
    );
  }

  return(
    <div className="flex h-[100dvh] overflow-hidden bg-white" style={{"--sbw":`${sidebarWidth}px`}}>
      <DebugOverlayTamer/>

      {isMobile&&mobileOpen?(
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/30"
          onClick={()=>setMobileOpen(false)}
          aria-label="Close menu backdrop"
        />
      ):null}

      <aside
        className={[
          "bg-blue-800 text-white flex flex-col z-40 transition-all duration-300 ease-in-out",
          isMobile?(mobileOpen?"fixed inset-y-0 left-0 translate-x-0":"fixed inset-y-0 left-0 -translate-x-full"):"relative",
          "shrink-0"
        ].join(" ")}
        style={{width:sidebarWidth}}
      >
        <div className="flex items-center justify-between p-3 border-b border-white/10">
          {!collapsed?(
            <div className="font-bold text-lg">Modules</div>
          ):(
            <div className="w-10"/>
          )}
          {isMobile?(
            <button
              type="button"
              onClick={()=>setMobileOpen(false)}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20"
              aria-label="Close menu"
            >
              <X size={18}/>
            </button>
          ):null}
        </div>

        {!collapsed&&(
          <div className="p-3 border-b border-white/10">
            <div className="text-xs uppercase tracking-wide opacity-80 mb-2 flex items-center gap-1">
              <QrCode size={14}/> Scan &amp; lookup
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-2 top-2.5 opacity-80"/>
                <input
                  ref={inputRef}
                  value={val}
                  onChange={(e)=>setVal(e.target.value)}
                  onKeyDown={(e)=>e.key==="Enter"&&handleLookup(undefined,"manual")}
                  placeholder="Enter WO code, equipment ID/serial/UUID, or scan"
                  className="w-full text-sm text-slate-900 placeholder:text-slate-500 pl-7 pr-2 py-1.5 rounded border border-white/20 focus:border-white/40 bg-white"
                  disabled={busy}
                  aria-label="Global scan & lookup"
                />
              </div>
              <button
                type="button"
                onClick={()=>handleLookup(undefined,"manual")}
                disabled={busy||!val.trim()}
                className="px-3 py-1.5 rounded bg-white text-blue-800 text-sm hover:bg-blue-50 disabled:opacity-60"
                title="Open"
              >
                Open
              </button>
            </div>

            {attemptedLookup&&err?(
              <div className="text-[11px] mt-2 text-rose-200">{err}</div>
            ):null}

            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={scanning?stopScan:startScan}
                className="px-3 py-1.5 rounded bg-white text-blue-800 text-sm hover:bg-blue-50"
                title="Scan with camera"
              >
                {scanning?"Stop camera":"Scan (camera)"}
              </button>
              <label className="ml-auto text-[12px] flex items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={manualAllowed}
                  onChange={(e)=>setManualAllowed(e.target.checked)}
                  style={{marginRight:"0.25rem"}}
                />
                Allow typing
              </label>
            </div>

            {scanning?(
              <div className="mt-3">
                <div className="text-[11px] opacity-80 mb-1">
                  Point the camera at a QR with a UUID/code. You can also type a WO code or equipment ID above.
                </div>
                <video
                  ref={videoRef}
                  className="w-full rounded border border-white/20"
                  playsInline
                  muted
                  autoPlay
                />
                {scanErr?(
                  <div className="text-[11px] mt-2 text-rose-200">{scanErr}</div>
                ):null}
              </div>
            ):null}

            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={()=>navigate("/dashboard")}
                className="px-2 py-1 rounded bg-white text-blue-800 text-xs hover:bg-blue-50"
              >
                Open Dashboard
              </button>
            </div>
          </div>
        )}

        <nav className="flex-1 p-2 overflow-y-auto overscroll-contain">
          {(ModulesNav||fallbackModules).map((mod,index)=>{
            const key=ModulesNav?mod.module_id:mod.name;
            const hasChildren=ModulesNav?(mod.submodules?.length>0):(mod.submodules.length>0);
            const label=ModulesNav?mod.module_name:mod.name;
            const iconName=ModulesNav?(mod.icon_name||"LayoutGrid"):null;

            if(!ModulesNav&&!isAdmin&&String(label||"").toLowerCase().includes("user authorization")) return null;

            return(
              <div key={key} className="mb-1">
                <Button
                  type="button"
                  variant="ghost"
                  title={label}
                  className={cx(
                    "flex items-center w-full rounded-lg transition",
                    collapsed?"justify-center px-0 py-2.5":"px-3 py-2",
                    activeModule===index?"bg-white/20":"hover:bg-white/10"
                  )}
                  onClick={()=>{
                    if(hasChildren){
                      setActiveModule(activeModule===index?null:index);
                    }else{
                      setMobileOpen(false);
                      navigate("/dashboard");
                    }
                  }}
                >
                  <div className={cx("flex items-center justify-center",collapsed?"w-10":"w-10")}>
                    {ModulesNav?<Icon name={iconName}/>:mod.icon}
                  </div>
                  {!collapsed?(
                    <span className="ml-2 text-sm text-white flex-1 text-left truncate">{label}</span>
                  ):null}
                </Button>

                {!collapsed&&activeModule===index&&hasChildren?(
                  <div className="pl-12 mt-1 space-y-1">
                    {(ModulesNav?mod.submodules:mod.submodules).map((s)=>{
                      const path=ModulesNav?s.path:toRouteFallback(mod.route,s);
                      const name=ModulesNav?s.submodule_name:s;

                      if(!isAdmin&&(isAdminOnlyPath(path)||isAdminOnlyTitle(name))) return null;

                      const accessKey=ModulesNav?s.access_key:null;
                      const st=ModulesNav?tierStateForSubmodule(accessKey):{allowed:true,locked:false,reason:null};
                      const subKey=ModulesNav?`${mod.module_id}-${s.submodule_id}`:`${mod.route}-${s}`;

                      return(
                        <div key={subKey}>
                          {/* ✅ Sidebar click: lock check + console-first routing */}
                          <button
                            type="button"
                            onClick={async()=>{
                              setMobileOpen(false);

                              const accessKey=ModulesNav?s.access_key:null;
                              const st=ModulesNav?tierStateForSubmodule(accessKey):{allowed:true,locked:false,reason:null};

                              const flowKey=mod.module_id;
                              const stepKey=safeTrim(ModulesNav?s.route_key:name);

                              // 1) Entitlement / permission lock first
                              if(st.reason==="training"){
                                navigate("/academy",{
                                  replace:false,
                                  state:{from:path}
                                });
                                return;
                              }

                              if(st.locked){
                                openLockedModal({accessKey,title:name,moduleTitle:label,path});
                                return;
                              }

                              // 2) Strict Pro flow: completed → open directly, otherwise → console-first
                              if(flowCtx.enabled&&ModulesNav&&flowKey&&stepKey){
                                const prog=await getFlowProgress(flowKey);
                                const completedSteps=prog?.completed_steps||[];

                                if(completedSteps.includes(stepKey)){
                                  navigate(path);
                                  return;
                                }

                                openFlowConsole({
                                  flowKey,
                                  focusStepKey:stepKey,
                                  fromPath:path,
                                  openHelp:false
                                });
                                return;
                              }

                              // 3) Normal navigation
                              navigate(path);
                            }}
                            title={`${name}`}
                            className={cx(
                              "w-full text-left block px-2 py-1 text-xs rounded transition text-white",
                              st.locked?"opacity-80 hover:bg-white/5":"hover:bg-white/10"
                            )}
                          >
                            <span className="inline-flex items-center gap-2">
                              {name==="AI Assistant"&&<Bot size={12}/>}
                              {st.locked?<LockKeyhole size={12} className="text-amber-200"/>:null}
                              <span className="truncate">{name}</span>

                              {flowCtx.enabled&&ModulesNav?(()=>{
                                const flowKey=mod.module_id;
                                const stepKey=safeTrim(s.route_key);
                                const b=getStepBadgeInfo(flowKey,stepKey);
                                if(!b) return null;

                                const cls=b.kind==="completed"
                                  ? "bg-emerald-500/20 border-emerald-200/30 text-emerald-100"
                                  : b.kind==="inprogress"
                                    ? "bg-sky-500/20 border-sky-200/30 text-sky-100"
                                    : "bg-amber-500/20 border-amber-200/30 text-amber-100";

                                const dot=b.kind==="completed"?"🟢":b.kind==="inprogress"?"🔵":"🟡";

                                return(
                                  <span
                                    className={cx(
                                      "ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-none",
                                      cls
                                    )}
                                    title={b.label}
                                  >
                                    <span>{dot}</span>
                                    <span className="hidden lg:inline">{b.label}</span>
                                  </span>
                                );
                              })():null}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ):null}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 flex justify-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={()=>setCollapsed(!collapsed)}
            className="bg-white/20 hover:bg-white/30 rounded-full transition w-9 h-9"
            aria-label="Toggle sidebar"
            title={collapsed?"Expand menu":"Collapse menu"}
          >
            {collapsed?<ChevronRight size={18}/>:<ChevronLeft size={18}/>}
          </Button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between bg-white/90 backdrop-blur border-b border-slate-200 px-4 md:px-6 py-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={()=>setMobileOpen((v)=>!v)}
              className="md:hidden"
              aria-label={mobileOpen?"Close menu":"Open menu"}
              title="Menu"
            >
              <Menu size={22}/>
            </Button>

            <button
              type="button"
              onClick={()=>navigate("/dashboard")}
              className="inline-flex items-center gap-3"
              title="Go to dashboard"
            >
              <img src={logo} alt="Logo" className="w-10 h-10 rounded-md"/>
              <div className="hidden sm:block">
                <div className="text-lg font-extrabold tracking-tight text-blue-700 leading-5">
                  DigitizerX
                </div>
                <div className="text-[11px] text-slate-500 leading-4">
                  GMP-ready digital workflows
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {showAcademyBtn?(
              <button
                type="button"
                onClick={()=>navigate("/academy")}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 px-2.5 sm:px-3 py-2 text-sm"
                title="Open Pro Academy"
                aria-label="Open Pro Academy"
              >
                <GraduationCap size={16}/>
                <span className="hidden sm:inline">Pro Academy</span>
              </button>
            ):null}

            <button
              type="button"
              onClick={onOpenWarRoom}
              className={cx(
                "inline-flex items-center gap-2 rounded-xl border px-2.5 sm:px-3 py-2 text-sm",
                canOpenWarRoom
                  ? "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              )}
              title={canOpenWarRoom?"Open Inspection War Room":"War Room is not available on Free tier"}
              aria-label="Open Inspection War Room"
            >
              <ShieldAlert size={16}/>
              <span className="hidden sm:inline">War Room</span>
              {!canOpenWarRoom?<LockKeyhole size={14} className="ml-1"/>:null}
            </button>

            {flowCtx.enabled&&ModulesNav?(
              <div className="relative group">
                <button
                  type="button"
                  disabled={!hasConfiguredFlow(headerFlowKey)}
                  onClick={()=>safeOpenFlowConsole({
                    flowKey:headerFlowKey,
                    focusStepKey:"",
                    fromPath:"",
                    openHelp:true
                  })}
                  className={cx(
                    "inline-flex items-center gap-2 rounded-xl border px-2.5 sm:px-3 py-2 text-sm",
                    hasConfiguredFlow(headerFlowKey)
                      ? "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      : "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                  )}
                  aria-label="Open learning instructions"
                  title={hasConfiguredFlow(headerFlowKey)?"Learning instructions":"Learning instructions (coming soon)"}
                >
                  <Info size={16}/>
                  <span className="hidden sm:inline">Instructions</span>
                </button>

                <div className="pointer-events-none absolute right-0 top-full mt-2 hidden group-hover:block">
                  <div className="w-[280px] rounded-xl border border-slate-200 bg-white shadow-lg p-3">
                    <div className="text-[12px] font-semibold text-slate-900 flex items-center justify-between gap-2">
                      <span>Learning Instructions</span>

                      {headerBadge?(
                        <span
                          className={cx(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-none",
                            headerBadge.kind==="completed"
                              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                              : headerBadge.kind==="inprogress"
                                ? "bg-sky-50 border-sky-200 text-sky-800"
                                : "bg-amber-50 border-amber-200 text-amber-800"
                          )}
                          title={headerBadge.label}
                        >
                          <span>{headerBadge.kind==="completed"?"🟢":headerBadge.kind==="inprogress"?"🔵":"🟡"}</span>
                          <span>{headerBadge.label}</span>
                        </span>
                      ):null}
                    </div>

                    <div className="mt-1 text-[11px] text-slate-600">
                      Opens the guided roadmap for this module and shows what’s next. Complete steps in order to unlock the workflow.
                    </div>

                    <div className="mt-2 text-[11px] text-slate-500">
                      Module: <span className="font-semibold text-slate-700">{headerFlowKey}</span>
                    </div>

                    {headerStepKey?(
                      <div className="mt-1 text-[11px] text-slate-500">
                        Next step: <span className="font-semibold text-slate-700">{headerStepKey}</span>
                      </div>
                    ):null}
                  </div>
                </div>
              </div>
            ):null}

            <button
              type="button"
              onClick={()=>setLeadOpen(true)}
              className="hidden lg:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm hover:bg-emerald-500"
              title="Get 10-pt checklist"
            >
              <Download size={16}/> Get Checklist
            </button>

            <button
              type="button"
              onClick={downloadChecklistPDF}
              className="hidden lg:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm hover:bg-slate-50"
              title="Download PDF"
            >
              <FileText size={16}/> PDF
            </button>

            <button
              type="button"
              onClick={downloadGmpLabelPackCSV}
              className="hidden lg:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm hover:bg-slate-50"
              title="Download CSV"
            >
              <Download size={16}/> Label CSV
            </button>

            <div className="hidden md:flex flex-col items-end mr-1">
              <div className="text-sm font-semibold text-slate-700">{username}</div>
              <div className="text-[11px] text-slate-500">{isAdmin?"Admin":"User"}</div>
            </div>

            <div className="w-9 h-9 bg-blue-700 text-white flex items-center justify-center rounded-full font-bold">
              {username?.[0]?.toUpperCase()||"U"}
            </div>

            <Button
              type="button"
              variant="destructive"
              onClick={handleLogout}
              disabled={logoutBusy}
              className="px-3 py-1"
              title="Logout"
              aria-label="Logout"
            >
              {logoutBusy?"Logging out…":"Logout"}
            </Button>
          </div>
        </header>

        <main className="flex-1 min-h-0 bg-slate-50 overflow-y-auto overscroll-contain">
          <div className="w-full px-3 sm:px-4 md:px-8 py-3 md:py-6 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <div className="max-w-6xl mx-auto space-y-4">
              {menuTrouble?(
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <div className="font-semibold">⚠️ Taking longer than expected</div>
                  <div className="text-[12px] mt-1 text-amber-900/80">
                    Some menus may be limited. You can continue using the dashboard.
                    <button
                      type="button"
                      onClick={()=>{setMenuTrouble(false);fetchModules();}}
                      className="ml-2 underline font-semibold"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ):null}

              {dbError?(
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {dbError}
                </div>
              ):null}

              {showLauncher?(
                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                  <div className="px-4 md:px-6 py-4 border-b border-slate-200">
                    <div className="flex flex-col md:flex-row md:items-center gap-3">
                      <div className="flex-1">
                        <div className="text-lg font-semibold text-slate-900">Module Launcher</div>
                        <div className="text-[11px] text-slate-500">
                          Hover on desktop to preview submodules. Tap on mobile/tablet to open.
                        </div>
                      </div>

                      <div className="relative w-full md:w-[340px]">
                        <Search className="h-4 w-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2"/>
                        <input
                          value={launcherQ}
                          onChange={(e)=>setLauncherQ(e.target.value)}
                          placeholder="Search modules or submodules…"
                          className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          aria-label="Search modules"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 md:p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredMods.map((m)=>{
                        const isHovering=hovered===m.key;
                        const hasChildren=Boolean(m.items?.length);
                        const lockedCount=(m.items||[]).filter((x)=>x.locked).length;

                        return(
                          <div
                            key={m.key}
                            className="relative"
                            onMouseEnter={()=>{if(!isTouch) setHovered(m.key);}}
                            onMouseLeave={()=>{if(!isTouch) setHovered(null);}}
                          >
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={()=>openModule(m)}
                              onKeyDown={(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openModule(m);}}}
                              className={cx(
                                "w-full text-left rounded-2xl border bg-white px-4 py-4 shadow-sm transition",
                                "hover:shadow-md hover:-translate-y-[1px]",
                                "border-slate-200 hover:border-blue-200"
                              )}
                            >
                              <div className="flex items-start gap-3">
                                <div className="h-11 w-11 rounded-2xl bg-blue-50 grid place-items-center shrink-0">
                                  {ModulesNav?<Icon name={m.iconName} className="text-blue-700" size={22}/>:m.iconNode}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-semibold text-slate-900 truncate">{m.title}</div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    {hasChildren?`${m.items.length} submodules`:"Open module"}
                                  </div>

                                {flowCtx.enabled&&ModulesNav?(
                                  <button
                                    type="button"
                                    disabled={!hasConfiguredFlow(m.key)}
                                    onClick={(e)=>{
                                      e.preventDefault();
                                      e.stopPropagation();
                                      openFlowConsole({
                                        flowKey:m.key,
                                        focusStepKey:"",
                                        fromPath:"",
                                        openHelp:true
                                      });
                                    }}
                                    className={cx(
                                      "mt-2 inline-flex items-center gap-2 text-[11px] px-2 py-1 rounded-lg border",
                                      hasConfiguredFlow(m.key)
                                        ? "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                                        : "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                                    )}
                                    title={hasConfiguredFlow(m.key)?"View learning instructions":"Learning instructions (coming soon)"}
                                  >
                                    Instructions <ArrowRight size={14}/>
                                  </button>
                                ):null}
                              </div>

                                <div className="text-slate-400 mt-1 inline-flex items-center gap-2">
                                  {lockedCount>0?(
                                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                                      <LockKeyhole size={12}/>
                                      {lockedCount} locked
                                    </span>
                                  ):null}
                                  <ChevronRight size={18}/>
                                </div>
                              </div>

                              {hasChildren?(
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {(m.items||[]).slice(0,3).map((it)=>(
                                    <span
                                      key={it.key}
                                      className={cx(
                                        "text-[10px] px-2 py-1 rounded-full border",
                                        it.locked
                                          ? "bg-amber-50 border-amber-200 text-amber-800"
                                          : "bg-slate-50 border-slate-200 text-slate-600"
                                      )}
                                    >
                                      {it.locked?"🔒 ":""}{it.title}
                                    </span>
                                  ))}
                                  {m.items.length>3?(
                                    <span className="text-[10px] px-2 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-700">
                                      +{m.items.length-3} more
                                    </span>
                                  ):null}
                                </div>
                              ):null}
                            </div>

                            {!isTouch&&hasChildren&&isHovering?(
                              <div className="absolute left-0 right-0 mt-2 z-10 rounded-2xl border border-slate-200 bg-white shadow-lg overflow-hidden">
                                <div className="px-3 py-2 border-b border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
                                  <span>Submodules</span>
                                  {lockedCount>0?(
                                    <button
                                      type="button"
                                      onClick={goUpgrade}
                                      className="text-blue-700 hover:underline text-[11px]"
                                    >
                                      Upgrade
                                    </button>
                                  ):null}
                                </div>

                                <div className="max-h-[240px] overflow-auto">
                                  {(m.items||[]).map((it)=>(
                                    <button
                                      key={it.key}
                                      type="button"
                                      onClick={()=>{void openItem(it);}}
                                      className={cx(
                                        "w-full text-left px-3 py-2 text-sm flex items-center justify-between",
                                        it.locked?"hover:bg-amber-50":"hover:bg-slate-50"
                                      )}
                                      title={it.locked?`${it.title} (Locked)`:it.title}
                                    >
                                      <span className="truncate inline-flex items-center gap-2">
                                        {it.locked?<LockKeyhole size={14} className="text-amber-700"/>:null}
                                        {it.title}
                                      </span>
                                      <ArrowRight size={16} className={cx(it.locked?"text-amber-500":"text-slate-400")}/>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ):null}
                          </div>
                        );
                      })}
                    </div>

                    {!filteredMods.length?(
                      <div className="mt-4 text-sm text-slate-600">
                        No modules matched your search.
                      </div>
                    ):null}
                  </div>
                </div>
              ):null}

              {showLauncher?(
                <Card className="max-w-6xl mx-auto">
                  <ProFlowGuard>
                    <Outlet/>
                  </ProFlowGuard>
                </Card>
              ):(
                <div className="max-w-6xl mx-auto">
                  <ProFlowGuard>
                    <Outlet/>
                  </ProFlowGuard>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile/Tablet Submodule Sheet */}
      {sheet?(
        <div
          className="fixed inset-0 z-[200] flex items-end md:items-center md:justify-center"
          role="dialog"
          aria-modal="true"
          onClick={closeSheet}
        >
          <div className="absolute inset-0 bg-black/50"/>
          <div
            className="relative w-full md:max-w-xl bg-white rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-200 max-h-[85vh] overflow-hidden"
            onClick={(e)=>e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{sheet.module?.title}</div>
                <div className="text-[11px] text-slate-500 truncate">Select a submodule</div>
              </div>
              <button
                type="button"
                onClick={closeSheet}
                className="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center"
                aria-label="Close"
              >
                <X size={18}/>
              </button>
            </div>

            <div className="max-h-[75vh] overflow-auto">
              {sheet.items.map((it)=>(
                <button
                  key={it.key}
                  type="button"
                  onClick={()=>{void openItem(it);}}
                  className={cx(
                    "w-full px-4 py-3 text-left flex items-center justify-between border-b border-slate-100",
                    it.locked?"hover:bg-amber-50":"hover:bg-slate-50"
                  )}
                  title={it.locked?`${it.title} (Locked)`:it.title}
                >
                  <span className="text-sm text-slate-900 inline-flex items-center gap-2">
                    {it.locked?<LockKeyhole size={16} className="text-amber-700"/>:null}
                    {it.title}
                  </span>
                  <ChevronRight size={18} className={cx(it.locked?"text-amber-500":"text-slate-400")}/>
                </button>
              ))}
            </div>

            <div className="p-3 border-t border-slate-200 bg-white">
              <button
                type="button"
                onClick={goUpgrade}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
              >
                Upgrade to unlock more <ArrowRight size={16}/>
              </button>
            </div>
          </div>
        </div>
      ):null}

      {/* Locked Reason Modal */}
      {lockedModal?.open?(
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={modalClose}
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
                    {lockedModal?.moduleTitle?`${lockedModal.moduleTitle} • `:""}{lockedModal?.planHint||"Access control"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={modalClose}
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

              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
                <div className="font-semibold text-slate-700">Why am I seeing this?</div>
                {lockedModal?.reason==="entitlement"?(
                  <div className="mt-1">Your current plan doesn't include this submodule. Upgrading unlocks premium workflows and training.</div>
                ):lockedModal?.reason==="subscription"?(
                  <div className="mt-1">This is a Pro feature. Activate your subscription to unlock it.</div>
                ):lockedModal?.reason==="training"?(
                  <div className="mt-1">Your Pro subscription is active, but Pro Academy training must be completed before this workflow opens.</div>
                ):(
                  <div className="mt-1">Your plan may include it, but your role permissions don't. Request access from your admin.</div>
                )}
              </div>

              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                {lockedModal?.reason==="training"?(
                  <button
                    type="button"
                    onClick={()=>{
                      const target=safePath(lockedModal?.path||"/dashboard");
                      setLockedModal((m)=>({...m,open:false}));
                      navigate("/academy",{replace:false,state:{from:target}});
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                  >
                    Go to Pro Academy <ArrowRight size={16}/>
                  </button>
                ):(
                  <button
                    type="button"
                    onClick={modalUpgrade}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                  >
                    See plans / Upgrade <ArrowRight size={16}/>
                  </button>
                )}

                <button
                  type="button"
                  onClick={modalContact}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50"
                >
                  Request access
                </button>
              </div>

              <div className="mt-3 text-[11px] text-slate-500">
                DigitizerX plans can include premium modules, guided simulations, GMP training paths, and compliance-ready templates.
              </div>
            </div>
          </div>
        </div>
      ):null}

      {/* Lead Modal */}
      {leadOpen?(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-lg p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Get the 10-point Part 11 Checklist</h3>
              <button
                type="button"
                onClick={()=>setLeadOpen(false)}
                title="Close"
                className="rounded-full p-1 hover:bg-slate-100"
              >
                <X size={18}/>
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              We'll email you the PDF and a short 3-min demo.
            </p>

            <form
              ref={leadFormRef}
              onSubmit={submitLead}
              className="mt-4 grid gap-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  name="name"
                  placeholder="Full name"
                  className="rounded-xl border px-3 py-2 outline-none"
                />
                <input
                  name="email"
                  required
                  type="email"
                  placeholder="Work email"
                  className="rounded-xl border px-3 py-2 outline-none"
                />
                <input
                  name="company"
                  placeholder="Company"
                  className="rounded-xl border px-3 py-2 outline-none"
                />
                <input
                  name="role"
                  placeholder="Role (QA/CSV/Manufacturing…)"
                  className="rounded-xl border px-3 py-2 outline-none"
                />
              </div>

              <input
                name="challenge"
                placeholder="Top challenge (optional)"
                className="rounded-xl border px-3 py-2 outline-none"
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={leadBusy}
                  className="rounded-xl bg-emerald-600 text-white px-4 py-2 hover:bg-emerald-500 disabled:opacity-60"
                >
                  {leadBusy?"Sending…":"Email me the checklist"}
                </button>
                <button
                  type="button"
                  onClick={downloadChecklistPDF}
                  className="rounded-xl border px-3 py-2 hover:bg-slate-50"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={downloadGmpLabelPackCSV}
                  className="rounded-xl border px-3 py-2 hover:bg-slate-50"
                >
                  Label Pack CSV
                </button>
              </div>

              {leadMsg?<div className="text-sm text-slate-700">{leadMsg}</div>:null}

              <p className="text-[11px] text-slate-500 mt-1">
                By submitting, you agree to receive product emails from DigitizerX. Unsubscribe anytime.
              </p>
            </form>
          </div>
        </div>
      ):null}
    </div>
  );
}

export default LandingPage;