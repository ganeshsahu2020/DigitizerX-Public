// src/components/SubscriptionGuard.jsx
import React,{useCallback,useEffect,useMemo,useRef,useState}from"react";
import {useLocation,useNavigate,Link,Navigate}from"react-router-dom";
import {Loader2,Lock,Mail,ArrowRight,LifeBuoy,UserCircle2,ShieldCheck,RefreshCw}from"lucide-react";
import toast from"react-hot-toast";

import {useAuth}from"../contexts/AuthContext";
import supabase from"../utils/supabaseClient";
import {fetchMyRights}from"../utils/permissions";

import PublicHeader from"./public/PublicHeader";

const safeTrim=(v)=>String(v??"").trim();
const cx=(...a)=>a.filter(Boolean).join(" ");

const isVerified=(u)=>Boolean(u?.email_confirmed_at||u?.confirmed_at);

const hasAdminBypass=(roleStr)=>{
  const s=String(roleStr||"").toLowerCase();
  return s.includes("super admin")||s.includes("admin");
};

const isProfileComplete=(p)=>{
  if(!p) return false;
  const req=["first_name","last_name","company_name","designation","department"];
  return req.every((k)=>safeTrim(p?.[k]).length>0);
};

const appUrl=()=>{
  const v=import.meta.env.VITE_APP_URL;
  if(v&&safeTrim(v)) return safeTrim(v).replace(/\/$/,"");
  return window.location.origin;
};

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

const normalizeRequiredPlan=(v)=>{
  const s=String(v||"starter").toLowerCase();
  if(s==="enterprise") return"enterprise";
  if(s==="pro") return"pro";
  return"starter";
};

const planRank=(p)=>{
  const s=String(p||"starter").toLowerCase();
  if(s==="enterprise") return 3;
  if(s==="pro") return 2;
  return 1;
};

const isAuthRoute=(pathname)=>{
  const p=String(pathname||"");
  return p==="/login"||p==="/register"||p==="/forgot"||p==="/reset"||p.startsWith("/auth/");
};

const isAcademyRoute=(pathname)=>{
  const p=String(pathname||"");
  return p==="/academy"||p.startsWith("/academy/");
};

const isProfileRoute=(pathname)=>{
  const p=String(pathname||"");
  return p==="/profile"||p.startsWith("/profile");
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

async function fetchTrainingStatus(uid){
  if(!uid) return{row:null,error:new Error("Missing uid")};

  try{
    const {data,error}=await withTimeout(
      supabase
        .from("pro_training_status")
        .select("training_completed,completed_at,final_score,updated_at")
        .eq("user_id",uid)
        .maybeSingle(),
      8_000,
      "select.pro_training_status"
    );

    if(error) return{row:null,error};
    return{row:data||{training_completed:false},error:null};
  }catch(e){
    return{row:null,error:e};
  }
}

const PageShell=({badge,children})=>(
  <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
    <PublicHeader badge={badge}/>
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl"/>
      <div className="pointer-events-none absolute -bottom-28 -left-28 h-80 w-80 rounded-full bg-indigo-400/20 blur-3xl"/>
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">
        {children}
      </div>
    </div>
  </div>
);

const GateCard=({icon,title,subtitle,children,accentClass})=>(
  <div className="min-h-[calc(100vh-72px)] flex items-center justify-center">
    <div className="w-full max-w-lg rounded-2xl border border-slate-200/70 bg-white/70 shadow-xl backdrop-blur p-6">
      <div className="flex items-start gap-3">
        <div className={cx("h-10 w-10 rounded-xl grid place-items-center",accentClass)}>
          {icon}
        </div>
        <div className="flex-1">
          <div className="text-lg font-semibold text-slate-900">{title}</div>
          {subtitle?(
            <div className="text-sm text-slate-600 mt-1">{subtitle}</div>
          ):null}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  </div>
);

async function fetchMyProfile(uid){
  if(!uid) return{profile:null,error:new Error("Missing uid")};

  try{
    const {data,error}=await withTimeout(
      supabase
        .from("user_profiles")
        .select("user_id,email,first_name,last_name,company_name,designation,department,created_at,updated_at,employee_id")
        .eq("user_id",uid)
        .maybeSingle(),
      8_000,
      "select.user_profiles"
    );

    if(error) return{profile:null,error};
    return{profile:data||null,error:null};
  }catch(e){
    return{profile:null,error:e};
  }
}

export default function SubscriptionGuard({children,requiredPlan="starter"}){
  const needPlan=useMemo(()=>normalizeRequiredPlan(requiredPlan),[requiredPlan]);
  const isStarterPlan=needPlan==="starter";

  const {
    ready,
    user,
    role,
    acl:authAcl,
    subscription,
    refreshEntitlements,
  }=useAuth();

  const navigate=useNavigate();
  const location=useLocation();

  const bypass=useMemo(()=>hasAdminBypass(role),[role]);

  const[loading,setLoading]=useState(!isStarterPlan);
  const[subRow,setSubRow]=useState(subscription||null);
  const[subErr,setSubErr]=useState("");
  const[profile,setProfile]=useState(null);
  const[profileErr,setProfileErr]=useState("");
  const[slowWarn,setSlowWarn]=useState("");
  const[acl,setAcl]=useState(authAcl||null);
  const[training,setTraining]=useState({completed:isStarterPlan,err:""});
  const[starterHydrating,setStarterHydrating]=useState(false);

  const emailVerified=useMemo(()=>isVerified(user),[user]);

  const metaProfile=useMemo(()=>( {
    first_name:user?.user_metadata?.first_name??null,
    last_name:user?.user_metadata?.last_name??null,
    company_name:user?.user_metadata?.company_name??null,
    designation:user?.user_metadata?.designation??null,
    department:user?.user_metadata?.department??null,
  } ),[user]);

  const profileOk=useMemo(()=>{
    return isProfileComplete(profile)||isProfileComplete(metaProfile);
  },[profile,metaProfile]);

  const internalBypass=useMemo(()=>!!(acl?.internal||authAcl?.internal),[acl?.internal,authAcl?.internal]);

  const from=useMemo(()=>{
    const st=location?.state||{};
    const stFrom=safePath(st?.from);
    if(stFrom&&stFrom!=="/dashboard") return stFrom;

    if(location.pathname==="/guard") return"/dashboard";

    const here=`${location.pathname}${location.search||""}${location.hash||""}`;
    if(isAuthRoute(location.pathname)) return"/dashboard";
    return safePath(here||"/dashboard");
  },[location.state,location.pathname,location.search,location.hash]);

  const reqIdRef=useRef(0);
  const redirectedRef=useRef(false);
  const watchdogRef=useRef(null);

  const goLogin=useCallback(()=>{
    if(redirectedRef.current) return;
    redirectedRef.current=true;

    if(isAuthRoute(location.pathname)) return;

    navigate("/login",{replace:true,state:{from}});
  },[navigate,from,location.pathname]);

  const goPricing=useCallback(()=>{
    navigate(buildPricingPath(from),{replace:false,state:{from}});
  },[navigate,from]);

  const goRegister=useCallback(()=>{
    navigate("/register",{replace:false,state:{from}});
  },[navigate,from]);

  const contactAdmin=useCallback(()=>{
    const supportEmail=import.meta.env.VITE_CONTACT_EMAIL||"contact@digitizerx.space";
    const subject=encodeURIComponent("DigitizerX Access Help");
    const body=encodeURIComponent(
      `Hello DigitizerX Team,\n\nI need help accessing DigitizerX.\n\nMy account: ${user?.email||"(unknown)"}\nPage: ${window.location.href}\n\nThanks`
    );
    window.location.href=`mailto:${supportEmail}?subject=${subject}&body=${body}`;
  },[user?.email]);

  const resendVerification=useCallback(async()=>{
    try{
      const email=user?.email;
      if(!email){
        toast.error("Missing email");
        return;
      }

      const redirectTo=`${appUrl()}/auth/callback?next=${encodeURIComponent("/login?confirmed=1")}`;

      const {error}=await supabase.auth.resend({
        type:"signup",
        email,
        options:{emailRedirectTo:redirectTo},
      });

      if(error) throw error;
      toast.success("Verification email sent. Please check your inbox.");
    }catch(e){
      toast.error(e?.message||"Could not resend verification email");
    }
  },[user?.email]);

  const refreshSub=useCallback(async(args={poll:false})=>{
    try{
      if(!user?.id) return subscription||null;

      const r=await refreshEntitlements?.({force:false,poll:!!args.poll,silent:true});
      const next=r||authAcl||null;

      if(next){
        setAcl((prev)=>{
          const same=
            prev?.plan===next?.plan &&
            prev?.subActive===next?.subActive &&
            prev?.internal===next?.internal &&
            prev?.employeeId===next?.employeeId &&
            prev?.trainingRequired===next?.trainingRequired &&
            prev?.trainingComplete===next?.trainingComplete;
          return same?prev:next;
        });

        const nextSub={
          status:next?.subActive?"active":"inactive",
          plan:next?.plan||"starter"
        };

        setSubRow((prev)=>{
          const same=prev?.status===nextSub.status&&prev?.plan===nextSub.plan;
          return same?prev:nextSub;
        });
      }else if(subscription){
        setSubRow(subscription);
      }

      return next||subscription||null;
    }catch(e){
      const msg=e?.message||"Subscription refresh failed.";
      setSubErr(msg);
      return subscription||null;
    }
  },[user?.id,refreshEntitlements,subscription,authAcl]);

  useEffect(()=>{
    if(authAcl){
      setAcl((prev)=>{
        const same=
          prev?.plan===authAcl?.plan &&
          prev?.subActive===authAcl?.subActive &&
          prev?.internal===authAcl?.internal &&
          prev?.employeeId===authAcl?.employeeId &&
          prev?.trainingRequired===authAcl?.trainingRequired &&
          prev?.trainingComplete===authAcl?.trainingComplete;
        return same?prev:authAcl;
      });
    }
  },[
    authAcl?.plan,
    authAcl?.subActive,
    authAcl?.internal,
    authAcl?.employeeId,
    authAcl?.trainingRequired,
    authAcl?.trainingComplete
  ]);

  useEffect(()=>{
    if(subscription){
      setSubRow((prev)=>{
        const same=prev?.status===subscription?.status&&prev?.plan===subscription?.plan;
        return same?prev:subscription;
      });
    }
  },[subscription?.status,subscription?.plan]);

  useEffect(()=>{
    let mounted=true;
    const reqId=++reqIdRef.current;
    redirectedRef.current=false;

    setSlowWarn("");
    setSubErr("");
    setProfileErr("");

    if(watchdogRef.current) clearTimeout(watchdogRef.current);

    if(!isStarterPlan){
      watchdogRef.current=setTimeout(()=>{
        if(!mounted||reqId!==reqIdRef.current) return;

        setSlowWarn("⚠️ Taking longer than expected. Continuing safely…");
        setLoading(false);
      },10_000);
    }

    const load=async()=>{
      if(!ready){
        if(mounted&&reqId===reqIdRef.current&&!isStarterPlan) setLoading(true);
        return;
      }

      if(!user){
        if(mounted&&reqId===reqIdRef.current){
          setLoading(false);
          setStarterHydrating(false);
          setSubRow(null);
          setProfile(null);
          setAcl(null);
          setTraining({completed:isStarterPlan,err:""});
        }
        return;
      }

      if(bypass){
        if(mounted&&reqId===reqIdRef.current){
          setSubRow({status:"active",plan:"admin",current_period_end:null});
          setAcl({internal:true,plan:"internal",subActive:true,employeeId:"EMP",trainingRequired:false,trainingComplete:true});
          setTraining({completed:true,err:""});
          setLoading(false);
          setStarterHydrating(false);
        }
        if(location.pathname==="/guard"){
          navigate(from||"/dashboard",{replace:true});
        }
        return;
      }

      if(isStarterPlan){
        if(mounted&&reqId===reqIdRef.current){
          setLoading(false);
          setStarterHydrating(true);
          setTraining({completed:true,err:""});
          if(!subRow&&!subscription){
            setSubRow({status:"inactive",plan:"starter",current_period_end:null});
          }
        }

        let ctx=authAcl||acl||null;

        if(!ctx){
          try{
            ctx=await withTimeout(
              fetchMyRights({force:false,silent:true,timeoutMs:6_000,retries:0}),
              8_000,
              "fetchMyRights"
            );
          }catch(e){
            if(mounted&&reqId===reqIdRef.current){
              setSlowWarn("⚠️ Rights check timed out. Continuing with starter access.");
            }
            ctx=null;
          }
        }

        if(!mounted||reqId!==reqIdRef.current) return;

        if(ctx){
          const plan=String(ctx?.plan||"starter").toLowerCase();
          const subActive=!!ctx?.subActive;
          const internal=!!ctx?.internal;
          const employeeId=ctx?.employeeId||null;

          setAcl((prev)=>{
            const same=
              prev?.plan===ctx?.plan &&
              prev?.subActive===ctx?.subActive &&
              prev?.internal===ctx?.internal &&
              prev?.employeeId===ctx?.employeeId &&
              prev?.trainingRequired===ctx?.trainingRequired &&
              prev?.trainingComplete===ctx?.trainingComplete;
            return same?prev:ctx;
          });

          setSubRow((prev)=>{
            const nextSub={
              status:subActive?"active":"inactive",
              plan:plan||"starter"
            };
            const same=prev?.status===nextSub.status&&prev?.plan===nextSub.plan;
            return same?prev:nextSub;
          });

          if(internal&&location.pathname==="/guard"){
            setStarterHydrating(false);
            navigate(from||"/dashboard",{replace:true});
            return;
          }
        }else{
          try{
            await refreshSub({poll:false});
          }catch{}
        }

        if(!mounted||reqId!==reqIdRef.current) return;

        setStarterHydrating(false);

        if(location.pathname==="/guard"){
          navigate(from&&from!=="/guard"?from:"/dashboard",{replace:true});
        }
        return;
      }

      if(mounted&&reqId===reqIdRef.current){
        if(!acl&&!authAcl) setLoading(true);
        if(!subRow&&!subscription){
          setSubRow({status:"inactive",plan:"starter",current_period_end:null});
        }
      }

      let ctx=authAcl||acl||null;

      if(!ctx){
        try{
          ctx=await withTimeout(
            fetchMyRights({force:false,silent:true,timeoutMs:10_000,retries:0}),
            12_000,
            "fetchMyRights"
          );
        }catch(e){
          if(mounted&&reqId===reqIdRef.current){
            setSlowWarn("⚠️ Rights check timed out. Continuing with starter access.");
          }
          ctx=null;
        }
      }

      const plan=String(ctx?.plan||"starter").toLowerCase();
      const subActive=!!ctx?.subActive;
      const internal=!!ctx?.internal;
      const employeeId=ctx?.employeeId||null;

      if(mounted&&reqId===reqIdRef.current){
        setAcl((prev)=>{
          const same=
            prev?.plan===ctx?.plan &&
            prev?.subActive===ctx?.subActive &&
            prev?.internal===ctx?.internal &&
            prev?.employeeId===ctx?.employeeId &&
            prev?.trainingRequired===ctx?.trainingRequired &&
            prev?.trainingComplete===ctx?.trainingComplete;
          return same?prev:ctx;
        });
      }

      if(internal){
        if(mounted&&reqId===reqIdRef.current){
          setSubRow({status:"active",plan:"internal",current_period_end:null});
          setTraining({completed:true,err:""});
          setLoading(false);
        }
        if(location.pathname==="/guard"){
          navigate(from||"/dashboard",{replace:true});
        }
        return;
      }

      const st=String(subscription?.status||subRow?.status||"").toLowerCase();
      const shouldPoll=(st==="pending"||st==="incomplete");
      const latestCtx=await refreshSub({poll:shouldPoll});

      if(!mounted||reqId!==reqIdRef.current) return;

      const effectiveAcl=latestCtx||ctx||acl||authAcl||{
        plan:"starter",
        subActive:false,
        internal:false,
        employeeId:null,
        trainingRequired:false,
        trainingComplete:true
      };
      const effectivePlan=String(effectiveAcl?.plan||"starter").toLowerCase();
      const effectiveSubActive=!!effectiveAcl?.subActive;

      const needsTrainingGate=!!effectiveAcl?.trainingRequired||
        (effectiveSubActive&&(effectivePlan==="pro"||effectivePlan==="enterprise"));

      const onAcademy=isAcademyRoute(location.pathname);
      const onProfile=isProfileRoute(location.pathname);

      let completedNow=effectiveAcl?.trainingComplete!==false;

      if(needsTrainingGate&&effectiveAcl?.trainingComplete===undefined){
        const t=await fetchTrainingStatus(user.id);

        if(!mounted||reqId!==reqIdRef.current) return;

        if(t?.error){
          setTraining({completed:true,err:t.error?.message||"Training status unavailable"});
          completedNow=true;
        }else{
          const done=!!t?.row?.training_completed;
          setTraining({completed:done,err:""});
          completedNow=done;
        }
      }else{
        setTraining({completed:completedNow,err:""});
      }

      try{
        const pr=await fetchMyProfile(user.id);

        if(!mounted||reqId!==reqIdRef.current) return;

        if(pr?.error){
          setProfileErr(pr.error?.message||"Profile lookup blocked.");
          setProfile(null);
        }else{
          setProfile(pr.profile||null);
          setProfileErr("");
        }
      }catch(e){
        if(mounted&&reqId===reqIdRef.current){
          setProfileErr(e?.message||"Profile lookup failed.");
          setProfile(null);
        }
      }

      if(!mounted||reqId!==reqIdRef.current) return;

      setLoading(false);

      const isGuardRoute=location.pathname==="/guard";

      if(isGuardRoute){
        if(needsTrainingGate&&!completedNow){
          navigate("/academy",{replace:true,state:{from:from==="/guard"?"/dashboard":from}});
          return;
        }
        navigate(from&&from!=="/guard"?from:"/dashboard",{replace:true});
        return;
      }

      if(needsTrainingGate&&!completedNow&&!onAcademy&&!onProfile){
        navigate("/academy",{replace:true,state:{from}});
        return;
      }
    };

    load();

    return()=>{
      mounted=false;
      if(watchdogRef.current){
        clearTimeout(watchdogRef.current);
        watchdogRef.current=null;
      }
    };
  },[
    ready,
    user?.id,
    user?.email,
    bypass,
    needPlan,
    isStarterPlan,
    authAcl?.plan,
    authAcl?.subActive,
    authAcl?.internal,
    authAcl?.employeeId,
    authAcl?.trainingRequired,
    authAcl?.trainingComplete,
    subscription?.status,
    subscription?.plan,
    location.pathname,
    from,
    navigate,
    refreshSub
  ]);

  useEffect(()=>{
    const onRefresh=async()=>{
      if(!user||bypass||internalBypass) return;
      await refreshSub({poll:true});
    };
    window.addEventListener("dx-subscription-refresh",onRefresh);
    return()=>window.removeEventListener("dx-subscription-refresh",onRefresh);
  },[user?.id,bypass,internalBypass,refreshSub]);

  if(!ready){
    return(
      <PageShell badge="Access Check">
        <div className="min-h-[calc(100vh-72px)] flex items-center justify-center">
          <div className="flex items-center gap-2 text-slate-700" role="status" aria-live="polite">
            <Loader2 className="h-6 w-6 animate-spin"/>
            <span>Preparing…</span>
          </div>
        </div>
      </PageShell>
    );
  }

  if(!user){
    return(
      <PageShell badge="Login Required">
        <GateCard
          accentClass="bg-blue-50"
          icon={<Lock className="h-5 w-5 text-blue-700"/>}
          title="Please login"
          subtitle="Your session is not available yet."
        >
          <button
            type="button"
            onClick={goLogin}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
          >
            Go to login <ArrowRight className="h-4 w-4"/>
          </button>
        </GateCard>
      </PageShell>
    );
  }

  if(loading){
    return(
      <PageShell badge="Access Check">
        <div className="min-h-[calc(100vh-72px)] flex items-center justify-center">
          <div className="w-full max-w-xl">
            {slowWarn?(
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <div className="font-semibold">⚠️ Taking longer than expected</div>
                <ul className="mt-2 list-disc pl-5 text-[13px] leading-5">
                  <li>Database/RLS policy delays</li>
                  <li>Network latency</li>
                  <li>Subscription/rights lookup timing out</li>
                </ul>
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={()=>setLoading(false)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 text-white px-4 py-2 text-sm hover:bg-amber-700"
                  >
                    Continue anyway <ArrowRight className="h-4 w-4"/>
                  </button>
                  <button
                    type="button"
                    onClick={()=>window.location.reload()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
                  >
                    Refresh <RefreshCw className="h-4 w-4"/>
                  </button>
                </div>
              </div>
            ):null}

            <div className="flex items-center justify-center gap-2 text-slate-700">
              <Loader2 className="h-5 w-5 animate-spin"/>
              <span className="text-sm">Checking access…</span>
            </div>
          </div>
        </div>
      </PageShell>
    );
  }

  if(bypass||internalBypass) return<>{children}</>;

  if(!emailVerified){
    return(
      <PageShell badge="Verify Email">
        <GateCard
          accentClass="bg-blue-50"
          icon={<Mail className="h-5 w-5 text-blue-700"/>}
          title="Verify your email"
          subtitle={<span>Please verify <b>{user.email}</b> to activate your account.</span>}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={resendVerification}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
            >
              Resend verification <ArrowRight className="h-4 w-4"/>
            </button>
            <button
              type="button"
              onClick={contactAdmin}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
            >
              Contact admin <LifeBuoy className="h-4 w-4"/>
            </button>
          </div>

          <div className="mt-4 text-[11px] text-slate-500">
            Tip: check spam/junk. After verification, return to Login and sign in.
          </div>
        </GateCard>
      </PageShell>
    );
  }

  const planLower=String(acl?.plan||authAcl?.plan||"starter").toLowerCase();
  const needsTrainingGate=!!(acl?.subActive??authAcl?.subActive)&&(planLower==="pro"||planLower==="enterprise");
  const onAcademy=isAcademyRoute(location.pathname);
  const onProfile=isProfileRoute(location.pathname);
  const isGuardRoute=location.pathname==="/guard";

  if(needsTrainingGate&&!training.completed&&!onAcademy&&!onProfile&&!isGuardRoute){
    return<Navigate to="/academy" replace state={{from}}/>;
  }

  if(isStarterPlan){
    return(
      <>
        <div className="sr-only" aria-hidden="true"><ShieldCheck/></div>
        {children}
      </>
    );
  }

  if(!profileOk){
    return(
      <PageShell badge="Complete Profile">
        <GateCard
          accentClass="bg-blue-50"
          icon={<UserCircle2 className="h-5 w-5 text-blue-700"/>}
          title="Complete your profile"
          subtitle="Please complete your profile details to enable controlled access."
        >
          {profileErr?(
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {profileErr}
            </div>
          ):null}

          <div className="mt-3 text-xs text-slate-600">
            Required: <b>First Name, Last Name, Company, Designation, Department</b>
          </div>

          <div className="mt-3 text-xs text-slate-600">
            Go to <Link className="text-blue-700 underline" to="/register">Register</Link> to fill details (or update).
          </div>

          <div className="mt-5 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={goRegister}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 text-sm hover:from-blue-700 hover:to-indigo-700"
            >
              Complete profile <ArrowRight className="h-4 w-4"/>
            </button>
            <button
              type="button"
              onClick={contactAdmin}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
            >
              Contact admin <LifeBuoy className="h-4 w-4"/>
            </button>
          </div>

          <div className="mt-4 text-[11px] text-slate-500">
            After profile completion, return here and proceed.
          </div>
        </GateCard>
      </PageShell>
    );
  }

  const requiredRank=planRank(needPlan);
  const haveRank=(acl?.subActive??authAcl?.subActive)?planRank(acl?.plan||authAcl?.plan||"starter"):1;

  if(requiredRank>haveRank){
    const s=String(subRow?.status||subscription?.status||"none");
    const p=String(subRow?.plan||subscription?.plan||acl?.plan||authAcl?.plan||"starter");

    return(
      <PageShell badge="Subscription Required">
        <GateCard
          accentClass="bg-amber-50"
          icon={<Lock className="h-5 w-5 text-amber-700"/>}
          title="Subscription required"
          subtitle={<span>This area requires <b>{needPlan.toUpperCase()}</b>. Please upgrade to continue.</span>}
        >
          {subErr?(
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {subErr}
            </div>
          ):null}

          <div className="mt-2 text-xs text-slate-600">
            Subscription status: <b>{s}</b> • Plan: <b>{p}</b>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={goPricing}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm hover:bg-emerald-700"
            >
              View pricing <ArrowRight className="h-4 w-4"/>
            </button>
            <button
              type="button"
              onClick={contactAdmin}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
            >
              Contact admin <LifeBuoy className="h-4 w-4"/>
            </button>
          </div>

          <div className="mt-4 text-[11px] text-slate-500">
            Starter is free. Pro unlocks premium workflows.
          </div>
        </GateCard>
      </PageShell>
    );
  }

  return(
    <>
      <div className="sr-only" aria-hidden="true"><ShieldCheck/></div>
      {children}
    </>
  );
}