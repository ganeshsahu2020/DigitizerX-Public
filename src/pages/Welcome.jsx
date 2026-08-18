// src/pages/Welcome.jsx
import React,{useEffect,useMemo,useRef,useState}from"react";
import{Link,useNavigate,useLocation}from"react-router-dom";
import{
  CheckCircle2,
  ArrowRight,
  Loader2,
  LockKeyhole,
  Grid3X3,
  FlaskConical,
  ExternalLink,
  Mail,
  Shield,
  Cpu,
  GraduationCap,
  Award,
  Sparkles,
  BookOpen,
  TrendingUp,
  ChevronRight,
  Rocket,
  Zap,
  Gift,
  AlertCircle
}from"lucide-react";
import toast from"react-hot-toast";

import PublicHeader from"../components/public/PublicHeader";
import{useAuth}from"../contexts/AuthContext";
import supabase from"../utils/supabaseClient";

const safeTrim=(v)=>String(v??"").trim();

const safePath=(value)=>{
  const s=String(value??"").trim();
  if(!s.startsWith("/")) return"/dashboard";
  if(s.startsWith("//")) return"/dashboard";
  return s;
};

const buildPricingPath=(from)=>{
  const safeFrom=safePath(from||"/welcome");
  return`/pricing?returnTo=${encodeURIComponent(safeFrom)}`;
};

const Pill=({children,variant="default",className=""})=>{
  const cls=variant==="blue"
    ?"bg-blue-50 text-blue-800 border-blue-200"
    :variant==="emerald"
      ?"bg-emerald-50 text-emerald-800 border-emerald-200"
      :variant==="amber"
        ?"bg-amber-50 text-amber-900 border-amber-200"
        :variant==="purple"
          ?"bg-purple-50 text-purple-800 border-purple-200"
          :variant==="rose"
            ?"bg-rose-50 text-rose-800 border-rose-200"
            :"bg-white text-slate-700 border-slate-200";
  return(
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${cls} ${className}`}>
      {children}
    </span>
  );
};

const StatusBadge=({verified,signedIn})=>{
  if(!signedIn){
    return(
      <Pill variant="amber" className="text-[10px]">
        <LockKeyhole className="h-3 w-3"/>
        Public Preview
      </Pill>
    );
  }
  if(verified){
    return(
      <Pill variant="emerald" className="text-[10px]">
        <CheckCircle2 className="h-3 w-3"/>
        Email Verified
      </Pill>
    );
  }
  return(
    <Pill variant="rose" className="text-[10px]">
      <AlertCircle className="h-3 w-3"/>
      Verify Email Required
    </Pill>
  );
};

const isVerified=(u)=>Boolean(u?.email_confirmed_at||u?.confirmed_at);

const StatCard=({value,label,icon:Icon,trend})=>(
  <div className="rounded-xl border bg-white p-3 shadow-sm">
    <div className="flex items-center gap-2">
      <div className="h-8 w-8 rounded-lg bg-blue-50 grid place-items-center border border-blue-100">
        <Icon className="h-4 w-4 text-blue-700"/>
      </div>
      <div>
        <div className="text-lg font-bold text-slate-900">{value}</div>
        <div className="text-[9px] text-slate-600">{label}</div>
      </div>
    </div>
    {trend&&(
      <div className="mt-1 text-[8px] text-emerald-600 flex items-center gap-1">
        <TrendingUp className="h-2 w-2"/>
        {trend}
      </div>
    )}
  </div>
);

const StepCard=({number,title,desc,isActive=false,isCompleted=false})=>(
  <div className={`flex items-start gap-3 p-3 rounded-xl transition-all ${isActive?"bg-blue-50 border border-blue-200":"hover:bg-slate-50"}`}>
    <div className={`h-6 w-6 rounded-full ${isCompleted?"bg-emerald-600":isActive?"bg-blue-600":"bg-slate-100"} grid place-items-center text-xs font-semibold flex-shrink-0 ${isCompleted||isActive?"text-white":"text-slate-600"}`}>
      {isCompleted?<CheckCircle2 className="h-3 w-3"/>:number}
    </div>
    <div>
      <div className={`text-xs font-medium ${isActive?"text-blue-800":"text-slate-700"}`}>{title}</div>
      <div className="text-[9px] text-slate-500 mt-0.5">{desc}</div>
    </div>
  </div>
);

export default function Welcome(){
  const SUPPORT_EMAIL=import.meta.env.VITE_SUPPORT_EMAIL||"contact@digitizerx.space";
  const WEBSITE_URL=import.meta.env.VITE_WEBSITE_URL||"https://digitizerx.space";

  const nav=useNavigate();
  const loc=useLocation();
  const {ready,user}=useAuth();

  const [loading,setLoading]=useState(true);
  const [modules,setModules]=useState([]);
  const [subs,setSubs]=useState([]);
  const [err,setErr]=useState("");
  const [selectedModule,setSelectedModule]=useState(null);

  const signedIn=Boolean(user?.id);
  const verified=useMemo(()=>isVerified(user),[user]);

  const from=useMemo(()=>{
    const stFrom=safeTrim(loc?.state?.from);
    if(stFrom) return safePath(stFrom);

    const here=`${loc.pathname}${loc.search||""}${loc.hash||""}`;
    return safePath(here||"/welcome");
  },[loc]);

  const routedRef=useRef(false);
  useEffect(()=>{
    if(!ready) return;
    if(routedRef.current) return;

    if(signedIn&&verified){
      routedRef.current=true;
      nav(buildPricingPath(from),{replace:true,state:{from}});
    }
  },[ready,signedIn,verified,nav,from]);

  const load=async()=>{
    setLoading(true);
    setErr("");
    try{
      const {data:mods,error:mErr}=await supabase
        .from("module_master")
        .select("module_id,module_name,icon_name,module_sort")
        .eq("is_active",true)
        .order("module_sort",{ascending:true});

      if(mErr) throw mErr;

      const {data:subsRows,error:sErr}=await supabase
        .from("sub_module_master")
        .select("module_id,submodule_id,submodule_name")
        .eq("is_active",true)
        .order("submodule_name",{ascending:true});

      if(sErr) throw sErr;

      setModules(mods||[]);
      setSubs(subsRows||[]);
    }catch(e){
      console.error("Error loading modules:",e);
      setErr(e?.message||"Failed to load module previews");
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{
    load();
  },[]);

  const grouped=useMemo(()=>{
    const map=new Map();
    (subs||[]).forEach((s)=>{
      const k=safeTrim(s.module_id);
      if(!map.has(k)) map.set(k,[]);
      map.get(k).push(s);
    });
    return map;
  },[subs]);

  const stats=useMemo(()=>({
    modules:modules.length,
    submodules:subs.length,
    verified:verified?1:0
  }),[modules.length,subs.length,verified]);

  const contactSupport=()=>{
    const subject=encodeURIComponent("DigitizerX Access & Subscription Support");
    const body=encodeURIComponent(
      `Hello DigitizerX Support,\n\nI need help with onboarding / subscription.\n\n`+
      `User email: ${user?.email||"(not signed in)"}\n`+
      `Page: /welcome\n\n`+
      `Issue description:\n\n`+
      `---\n`+
      `Sent from DigitizerX Platform`
    );
    window.location.href=`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  };

  const onGoPricing=()=>{
    nav(buildPricingPath(from),{replace:false,state:{from}});
  };

  const onStarter=()=>{
    if(!signedIn){
      toast.error("Please sign in to continue with Starter");
      nav("/login",{replace:false,state:{from:"/welcome"}});
      return;
    }
    if(!verified){
      toast.error("Please verify your email before accessing the dashboard");
      nav("/verify-email",{replace:false,state:{email:user?.email}});
      return;
    }
    nav("/dashboard",{replace:false});
  };

  if(!ready) return null;

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Welcome Aboard"/>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Header Section */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-6 w-1 bg-blue-600 rounded-full"/>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">DigitizerX Onboarding</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                Welcome to{" "}
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  DigitizerX
                </span>
              </h1>
              <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                Your gateway to GMP-validated pharmaceutical simulations. Choose your path to start mastering industrial workflows.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge verified={verified} signedIn={signedIn}/>
              {user&&(
                <Pill variant="blue" className="text-[10px]">
                  <Mail className="h-3 w-3"/>
                  {user.email}
                </Pill>
              )}
            </div>
          </div>

          {/* Stats Grid - Centered */}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-md mx-auto lg:mx-0">
            <StatCard value={stats.modules} label="GMP Modules" icon={Cpu} trend="+3 new"/>
            <StatCard value={stats.submodules} label="Process Steps" icon={Grid3X3}/>
            <StatCard value={stats.verified?"Verified":"Pending"} label="Email Status" icon={Shield}/>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Main Content (2/3 width) */}
          <div className="lg:col-span-2 space-y-6">
            {/* Onboarding Paths Section */}
            <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
              <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Rocket className="h-5 w-5 text-blue-600"/>
                  Choose your onboarding path
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Start with Starter (free) to explore, or upgrade to Pro for full simulation access.
                </p>
              </div>

              <div className="p-5">
                {/* Centered Path Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl mx-auto">
                  {/* Starter Card */}
                  <div className="rounded-xl border-2 border-slate-200 bg-white p-4 hover:border-emerald-200 hover:shadow-md transition-all group h-full flex flex-col">
                    <div className="flex items-start justify-between mb-3">
                      <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-emerald-50 to-green-50 grid place-items-center border border-emerald-200">
                        <GraduationCap className="h-5 w-5 text-emerald-700"/>
                      </div>
                      <Pill variant="emerald" className="text-[9px]">Free</Pill>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">Starter</h3>
                    <p className="text-xs text-slate-600 mt-1">Perfect for beginners exploring GMP workflows.</p>
                    <ul className="mt-3 space-y-2 flex-1">
                      <li className="flex items-center gap-2 text-[10px] text-slate-700">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600"/>
                        Basic module access
                      </li>
                      <li className="flex items-center gap-2 text-[10px] text-slate-700">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600"/>
                        Guided onboarding
                      </li>
                      <li className="flex items-center gap-2 text-[10px] text-slate-700">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600"/>
                        Community support
                      </li>
                    </ul>
                    <button
                      onClick={onStarter}
                      className="mt-4 w-full py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 transition-all flex items-center justify-center gap-2 group"
                    >
                      Continue with Starter
                      <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform"/>
                    </button>
                  </div>

                  {/* Pro Card */}
                  <div className="rounded-xl border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/30 p-4 hover:shadow-lg transition-all group relative overflow-hidden h-full flex flex-col">
                    <div className="absolute top-0 right-0">
                      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[8px] font-semibold px-2 py-1 rounded-bl-lg flex items-center gap-1">
                        <Zap className="h-3 w-3"/>
                        RECOMMENDED
                      </div>
                    </div>

                    <div className="flex items-start justify-between mb-3">
                      <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 grid place-items-center shadow-lg shadow-blue-600/20">
                        <Cpu className="h-5 w-5 text-white"/>
                      </div>
                      <Pill variant="blue" className="text-[9px]">$19/mo</Pill>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">Pro</h3>
                    <p className="text-xs text-slate-600 mt-1">Full simulation access for professionals.</p>
                    <ul className="mt-3 space-y-2 flex-1">
                      <li className="flex items-center gap-2 text-[10px] text-slate-700">
                        <CheckCircle2 className="h-3 w-3 text-blue-600"/>
                        Full module library
                      </li>
                      <li className="flex items-center gap-2 text-[10px] text-slate-700">
                        <CheckCircle2 className="h-3 w-3 text-blue-600"/>
                        Audit-ready simulations
                      </li>
                      <li className="flex items-center gap-2 text-[10px] text-slate-700">
                        <CheckCircle2 className="h-3 w-3 text-blue-600"/>
                        Priority support
                      </li>
                    </ul>
                    <button
                      onClick={onGoPricing}
                      className="mt-4 w-full py-2 px-3 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-medium hover:from-blue-700 hover:to-indigo-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-blue-600/20"
                    >
                      View Pro Plans
                      <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform"/>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* GMP Modules Section */}
            <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
              <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                      <BookOpen className="h-5 w-5 text-blue-600"/>
                      Available GMP Modules
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      Preview the modules available in your plan. Upgrade to Pro for full access.
                    </p>
                  </div>
                  <button
                    onClick={load}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 self-start sm:self-center"
                    disabled={loading}
                  >
                    {loading?<Loader2 className="h-3 w-3 animate-spin"/>:<Sparkles className="h-3 w-3"/>}
                    Refresh
                  </button>
                </div>
              </div>

              <div className="p-5">
                {err?(
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 flex items-center gap-2 max-w-2xl mx-auto">
                    <AlertCircle className="h-4 w-4"/>
                    {err}
                  </div>
                ):loading?(
                  <div className="flex items-center justify-center py-12">
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-600"/>
                      <span className="text-xs text-slate-600">Loading module library...</span>
                    </div>
                  </div>
                ):(
                  /* Centered Modules Grid */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-4xl mx-auto">
                    {(modules||[]).map((m)=>{
                      const list=grouped.get(safeTrim(m.module_id))||[];
                      const isSelected=selectedModule===m.module_id;

                      return(
                        <div
                          key={m.module_id}
                          className={`rounded-xl border bg-white overflow-hidden transition-all cursor-pointer hover:shadow-md h-full flex flex-col ${
                            isSelected?"ring-2 ring-blue-600 border-transparent":""
                          }`}
                          onClick={()=>setSelectedModule(isSelected?null:m.module_id)}
                        >
                          <div className="p-4 flex-1">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-50 to-indigo-50 grid place-items-center border border-blue-100">
                                  <Grid3X3 className="h-4 w-4 text-blue-700"/>
                                </div>
                                <div>
                                  <h3 className="text-sm font-semibold text-slate-900">{m.module_name}</h3>
                                  <p className="text-[9px] text-slate-500 font-mono">{m.module_id}</p>
                                </div>
                              </div>
                              <Pill variant="blue" className="text-[8px]">
                                {list.length} steps
                              </Pill>
                            </div>

                            <div className="space-y-1.5">
                              {(list||[]).slice(0,3).map((s)=>(
                                <div key={`${s.module_id}:${s.submodule_id}`} className="flex items-center gap-2 text-[9px] text-slate-600">
                                  <FlaskConical className="h-3 w-3 text-slate-400 flex-shrink-0"/>
                                  <span className="truncate">{s.submodule_name}</span>
                                </div>
                              ))}
                              {list.length>3&&(
                                <div className="text-[8px] text-slate-500 pl-5">
                                  +{list.length-3} more submodules
                                </div>
                              )}
                            </div>

                            <div className="mt-3 pt-2 border-t border-dashed flex items-center justify-between">
                              <span className="text-[8px] text-slate-400">GMP Validated</span>
                              <ChevronRight className={`h-3 w-3 text-slate-400 transition-transform ${isSelected?"rotate-90":""}`}/>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Sidebar (1/3 width) */}
          <div className="space-y-4">
            {/* Onboarding Progress */}
            <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
              <div className="p-4 border-b bg-gradient-to-br from-slate-50 to-white">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-blue-600"/>
                  Onboarding Progress
                </h3>
              </div>
              <div className="p-4 space-y-2">
                <StepCard
                  number={1}
                  title="Create Account"
                  desc="Register with your professional details"
                  isCompleted={signedIn}
                  isActive={!signedIn}
                />
                <StepCard
                  number={2}
                  title="Verify Email"
                  desc="Confirm your email address"
                  isCompleted={verified}
                  isActive={signedIn&&!verified}
                />
                <StepCard
                  number={3}
                  title="Choose Plan"
                  desc="Starter (free) or Pro subscription"
                  isActive={signedIn&&verified}
                />
                <StepCard
                  number={4}
                  title="Access Dashboard"
                  desc="Start GMP simulations"
                />
              </div>
            </div>

            {/* Quick Actions */}
            <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
              <div className="p-4 border-b bg-gradient-to-br from-slate-50 to-white">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Zap className="h-4 w-4 text-blue-600"/>
                  Quick Actions
                </h3>
              </div>
              <div className="p-4 space-y-2">
                {!signedIn&&(
                  <Link
                    to="/login"
                    className="flex items-center justify-between p-3 rounded-xl hover:bg-blue-50 transition-colors text-xs text-slate-700 group"
                  >
                    <span className="flex items-center gap-2">
                      <LockKeyhole className="h-4 w-4 text-slate-400"/>
                      Sign in to your account
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400 group-hover:translate-x-1 transition-transform"/>
                  </Link>
                )}

                <Link
                  to={buildPricingPath(from)}
                  state={{from}}
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-blue-50 transition-colors text-xs text-slate-700 group"
                >
                  <span className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-slate-400"/>
                    View pricing plans
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-400 group-hover:translate-x-1 transition-transform"/>
                </Link>

                <button
                  onClick={contactSupport}
                  className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-blue-50 transition-colors text-xs text-slate-700 group"
                >
                  <span className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-slate-400"/>
                    Contact support
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-400 group-hover:translate-x-1 transition-transform"/>
                </button>

                <a
                  href={WEBSITE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-blue-50 transition-colors text-xs text-slate-700 group"
                >
                  <span className="flex items-center gap-2">
                    <ExternalLink className="h-4 w-4 text-slate-400"/>
                    Visit website
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-400 group-hover:translate-x-1 transition-transform"/>
                </a>
              </div>
            </div>

            {/* Special Offer Card */}
            <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-4 text-white">
              <Gift className="h-8 w-8 mb-3 text-white/90"/>
              <h4 className="text-sm font-semibold mb-1">Special Offer</h4>
              <p className="text-xs text-white/90 mb-3">
                Upgrade to Pro annual and save 13% on your subscription.
              </p>
              <button
                onClick={()=>nav(buildPricingPath(from),{replace:false,state:{from}})}
                className="w-full py-2 px-3 rounded-lg bg-white/20 backdrop-blur-sm text-white text-xs font-medium hover:bg-white/30 transition-all flex items-center justify-center gap-2 border border-white/30"
              >
                Explore platform features
                <ArrowRight className="h-3 w-3"/>
              </button>
            </div>

            {/* Compliance Notice */}
            <div className="text-[9px] text-slate-500 p-3">
              <div className="flex items-start gap-2">
                <Shield className="h-3 w-3 text-blue-600 mt-0.5 flex-shrink-0"/>
                <span>
                  GMP validated • 21 CFR Part 11 compliant • Audit-ready workflows •
                  Your progress is tracked for compliance purposes.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}