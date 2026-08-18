// src/pages/Pricing.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import{Link,useLocation,useNavigate}from"react-router-dom";
import toast from"react-hot-toast";
import{
  CheckCircle2,
  Loader2,
  ArrowLeft,
  Star,
  Building2,
  PhoneCall,
  ArrowRight,
  CreditCard,
  Shield,
  Users,
  FileText,
  ClipboardCheck,
  LockKeyhole,
  HelpCircle,
  ExternalLink,
  Mail,
  Settings2,
  Cpu,
  GraduationCap,
  Globe,
  Award,
  TrendingUp,
  Calendar,
  Zap,
  Gift,
  ChevronRight
}from"lucide-react";

import PublicHeader from"../components/public/PublicHeader";
import{useAuth}from"../contexts/AuthContext";
import supabase from"../utils/supabaseClient";

/* ---------- constants ---------- */
const SUPPORT_EMAIL=import.meta.env.VITE_SUPPORT_EMAIL||"contact@digitizerx.space";
const WEBSITE_URL=import.meta.env.VITE_WEBSITE_URL||"https://digitizerx.space";

const PRICE_WEEKLY=import.meta.env.VITE_STRIPE_PRICE_WEEKLY||"price_1T7aI4D8oclAHDl0AJA0YZRT";
const PRICE_MONTHLY=import.meta.env.VITE_STRIPE_PRICE_MONTHLY||"price_1T7aI7D8oclAHDl0ICOGZ2FQ";
const PRICE_YEARLY=import.meta.env.VITE_STRIPE_PRICE_YEARLY||"price_1T7aI7D8oclAHDl0SwQQ4PFn";

const PRICES={
  weekly:PRICE_WEEKLY,
  monthly:PRICE_MONTHLY,
  yearly:PRICE_YEARLY
};

const safeTrim=(v)=>String(v??"").trim();

const safePath=(value)=>{
  const s=String(value??"").trim();
  if(!s.startsWith("/")) return"/dashboard";
  if(s.startsWith("//")) return"/dashboard";
  return s;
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

const StatusBadge=({status,plan})=>{
  if(status==="active"){
    return(
      <Pill variant="emerald" className="text-[10px]">
        <CheckCircle2 className="h-3 w-3"/>
        Active • {plan==="admin"?"Admin Access":`${plan} plan`}
      </Pill>
    );
  }
  if(status==="loading"){
    return(
      <Pill variant="amber" className="text-[10px]">
        <Loader2 className="h-3 w-3 animate-spin"/>
        Checking subscription...
      </Pill>
    );
  }
  return(
    <Pill variant="rose" className="text-[10px]">
      <LockKeyhole className="h-3 w-3"/>
      Upgrade required
    </Pill>
  );
};

const isActiveSub=(row)=>{
  if(!row) return false;
  const status=String(row.status||"").toLowerCase();
  if(status!=="active"&&status!=="trialing") return false;
  if(!row.current_period_end) return true;
  const end=new Date(row.current_period_end);
  return !Number.isNaN(end.getTime())&&end.getTime()>Date.now();
};

const fmtMoney=(n,currency="CAD")=>{
  try{
    return new Intl.NumberFormat(undefined,{
      style:"currency",
      currency,
      maximumFractionDigits:0
    }).format(n);
  }catch{
    return `$${n}`;
  }
};

const planCopy={
  starter:{
    key:"starter",
    title:"Starter",
    badge:"Free onboarding",
    icon:GraduationCap,
    color:"slate",
    subtitle:"Perfect for students and beginners exploring GMP workflows.",
    bullets:[
      {icon:ClipboardCheck,text:"Platform overview + guided onboarding"},
      {icon:Shield,text:"Email verification (controlled activation)"},
      {icon:FileText,text:"Public resources & walkthroughs"},
      {icon:HelpCircle,text:"Community support access"}
    ],
    note:"Free tier. Includes onboarding and trainer modules. Upgrade to unlock premium simulations."
  },
  pro:{
    key:"pro",
    title:"Pro",
    badge:"Most Popular",
    icon:Cpu,
    color:"blue",
    subtitle:"For professionals needing full simulation access.",
    bullets:[
      {icon:LockKeyhole,text:"Full module library access"},
      {icon:Users,text:"Role-based workflows"},
      {icon:Award,text:"Audit-ready simulation logs"},
      {icon:Globe,text:"21 CFR Part 11 compliant"}
    ],
    note:"Cancel anytime. Secure Stripe checkout."
  },
  enterprise:{
    key:"enterprise",
    title:"Enterprise",
    badge:"Regulated scale",
    icon:Building2,
    color:"purple",
    subtitle:"For pharma manufacturers and training institutes.",
    bullets:[
      {icon:Building2,text:"Multi-site deployment"},
      {icon:Users,text:"Custom roles & workflows"},
      {icon:FileText,text:"Validation documentation"},
      {icon:Award,text:"SLA + dedicated support"}
    ],
    note:"Custom pricing based on scope. Contact our team."
  }
};

const displayFor=(period)=>{
  if(period==="weekly"){
    return{
      starter:{amount:0,unit:"mo"},
      pro:{amount:9,unit:"wk"},
      enterprise:{amount:null,unit:"mo"}
    };
  }
  if(period==="yearly"){
    return{
      starter:{amount:0,unit:"mo"},
      pro:{amount:199,unit:"yr",savings:"Save 13%"},
      enterprise:{amount:null,unit:"mo"}
    };
  }
  return{
    starter:{amount:0,unit:"mo"},
    pro:{amount:19,unit:"mo"},
    enterprise:{amount:null,unit:"mo"}
  };
};

function FeatureBand(){
  const items=[
    {icon:ClipboardCheck,title:"Controlled workflows",desc:"Guided steps aligned to GMP habits.",stats:"42+ templates"},
    {icon:FileText,title:"Audit-friendly logs",desc:"Designed for traceability and review.",stats:"21 CFR Part 11"},
    {icon:LockKeyhole,title:"Role-based access",desc:"Permissions, approvals, and control.",stats:"RBAC enabled"}
  ];

  return(
    <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
      {items.map((it)=>(
        <div key={it.title} className="rounded-2xl border bg-white p-5 hover:shadow-md transition-all group">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 grid place-items-center border border-blue-100 group-hover:scale-110 transition-transform">
              <it.icon className="h-5 w-5 text-blue-700"/>
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">{it.title}</div>
              <div className="text-xs text-slate-600 mt-1">{it.desc}</div>
              <div className="mt-2 text-[9px] text-blue-600 font-medium">{it.stats}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProPriceButtons({period,setPeriod}){
  const weekly=displayFor("weekly").pro;
  const monthly=displayFor("monthly").pro;
  const yearly=displayFor("yearly").pro;

  const items=[
    {k:"weekly",label:"Weekly",val:weekly,icon:Calendar},
    {k:"monthly",label:"Monthly",val:monthly,icon:TrendingUp},
    {k:"yearly",label:"Yearly",val:yearly,icon:Zap,badge:yearly.savings}
  ];

  return(
    <div className="mt-4 grid grid-cols-3 gap-2">
      {items.map((x)=>{
        const Icon=x.icon;
        const isSelected=period===x.k;
        return(
          <button
            key={x.k}
            type="button"
            onClick={()=>setPeriod(x.k)}
            className={[
              "relative rounded-xl border p-3 text-left transition-all duration-200",
              isSelected
                ?"bg-gradient-to-br from-blue-600 to-indigo-600 text-white border-transparent shadow-lg shadow-blue-600/20 scale-[1.02]"
                :"bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-200"
            ].join(" ")}
          >
            {x.badge&&(
              <span className="absolute -top-2 -right-2">
                <Pill variant="amber" className="text-[8px] px-1.5 py-0.5">
                  {x.badge}
                </Pill>
              </span>
            )}
            <div className="flex items-center gap-1 mb-1">
              <Icon className={`h-3 w-3 ${isSelected?"text-white/80":"text-blue-600"}`}/>
              <span className="text-[10px] font-medium">{x.label}</span>
            </div>
            <div className={`text-base font-bold ${isSelected?"text-white":"text-slate-900"}`}>
              {fmtMoney(x.val.amount,"CAD")}
            </div>
            <div className={`text-[8px] ${isSelected?"text-white/70":"text-slate-500"}`}>
              /{x.val.unit}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default function Pricing(){
  const{ready,user,role}=useAuth();
  const nav=useNavigate();
  const loc=useLocation();

  const params=useMemo(()=>new URLSearchParams(loc.search),[loc.search]);

  const from=useMemo(()=>{
    const qsReturn=params.get("returnTo");
    const stateReturn=loc?.state?.from;
    return safePath(qsReturn||stateReturn||"/dashboard");
  },[params,loc.state]);

  const success=params.get("success")==="1";
  const canceled=params.get("canceled")==="1";

  const [period,setPeriod]=useState("monthly");
  const [loading,setLoading]=useState(true);
  const [subRow,setSubRow]=useState(null);
  const [subErr,setSubErr]=useState("");

  const isAdmin=useMemo(()=>{
    const s=String(role||"").toLowerCase();
    return s.includes("super admin")||s.includes("admin");
  },[role]);

  const active=useMemo(()=>isActiveSub(subRow)||isAdmin,[subRow,isAdmin]);
  const display=useMemo(()=>displayFor(period),[period]);
  const backLabel=from==="/dashboard"?"Back to Dashboard":"Back";

  const fetchMySub=useCallback(async()=>{
    if(!user||isAdmin) return null;

    try{
      const r=await supabase
        .from("user_subscriptions")
        .select("plan,status,current_period_end,updated_at")
        .eq("auth_uid",user.id)
        .maybeSingle();
      if(!r.error&&r.data) return r.data;
    }catch{}

    const r2=await supabase
      .from("subscriptions")
      .select("status,current_period_end,updated_at,price_id")
      .eq("user_id",user.id)
      .maybeSingle();

    if(r2.error) throw r2.error;
    return r2.data?{...r2.data,plan:"pro"}:null;
  },[user,isAdmin]);

  useEffect(()=>{
    let mounted=true;

    const load=async()=>{
      if(!ready) return;

      if(!user){
        if(mounted){
          setLoading(false);
          setSubRow(null);
        }
        return;
      }

      if(isAdmin){
        if(mounted){
          setLoading(false);
          setSubRow({status:"active",current_period_end:null,plan:"admin"});
        }
        return;
      }

      try{
        setLoading(true);
        setSubErr("");
        const data=await fetchMySub();
        if(mounted) setSubRow(data);
      }catch(e){
        if(mounted){
          setSubErr(e?.message||"Failed to load subscription");
          setSubRow(null);
        }
      }finally{
        if(mounted) setLoading(false);
      }
    };

    load();
    return()=>{mounted=false;};
  },[ready,user,isAdmin,fetchMySub]);

  useEffect(()=>{
    if(success){
      toast.success(
        <div className="flex flex-col">
          <span className="font-medium">Payment successful!</span>
          <span className="text-xs mt-1">Your subscription is being activated.</span>
        </div>
      );
      window.dispatchEvent(new Event("dx-subscription-refresh"));
      return;
    }

    if(canceled){
      toast("Subscription was not completed.",{icon:"⚠️"});
    }
  },[success,canceled]);

  useEffect(()=>{
    if(!canceled) return;

    const t=window.setTimeout(()=>{
      nav(from,{
        replace:true,
        state:{subscriptionCanceled:true}
      });
    },1500);

    return()=>window.clearTimeout(t);
  },[canceled,from,nav]);

  useEffect(()=>{
    const onRefresh=async()=>{
      if(!user||isAdmin) return;
      try{
        const data=await fetchMySub();
        setSubRow(data);
      }catch{}
    };
    window.addEventListener("dx-subscription-refresh",onRefresh);
    return()=>window.removeEventListener("dx-subscription-refresh",onRefresh);
  },[user,isAdmin,fetchMySub]);

  const goBack=()=>nav(from,{replace:false});

  const contactSupport=()=>{
    const subject=encodeURIComponent("DigitizerX Enterprise - Request Access");
    const body=encodeURIComponent(
      `Hello DigitizerX Support,\n\nI would like to inquire about Enterprise access for our organization.\n\n`+
      `User email: ${user?.email||"(not signed in)"}\n`+
      `Selected Pro period: ${period}\n\n`+
      `Company/Organization:\n`+
      `Number of users:\n`+
      `Specific requirements:\n\n`+
      `Please contact me with next steps.\n`
    );
    window.location.href=`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  };

  const subscribe=useCallback(async(selectedPeriod)=>{
    const p=String(selectedPeriod||"monthly");
    const priceId=safeTrim(PRICES[p]||"");

    if(!user){
      toast.error("Please sign in to subscribe");
      nav("/login",{
        replace:false,
        state:{from:`/pricing?returnTo=${encodeURIComponent(from)}`}
      });
      return;
    }

    if(!priceId){
      toast.error("Missing Stripe Price ID. Please contact support.");
      return;
    }

    try{
      toast.loading("Redirecting to Stripe checkout...",{id:"dx-stripe"});
      const {data,error}=await supabase.functions.invoke("create-checkout-session",{
        body:{
          price_id:priceId,
          return_to:from,
          metadata:{
            plan:"pro",
            period:p,
            price_key:p
          }
        }
      });

      if(error) throw error;
      if(!data?.url) throw new Error("Checkout URL missing from server");

      toast.success("Opening Stripe checkout...",{id:"dx-stripe"});
      window.location.href=data.url;
    }catch(e){
      toast.error(e?.message||"Unable to start checkout",{id:"dx-stripe"});
    }
  },[user,nav,from]);

  const onSubscribePro=useCallback(async()=>{
    await subscribe(period);
  },[subscribe,period]);

  const onStarter=()=>{
    if(user) nav("/welcome",{replace:false});
    else nav("/register",{replace:false});
  };

  if(!ready) return null;

  const proPrimaryCta=active
    ?{label:"Go to Dashboard",onClick:()=>nav(from,{replace:false}),tone:"success"}
    :{label:"Subscribe to Pro",onClick:onSubscribePro,tone:"primary"};

  const showEnvHint=Boolean(import.meta.env.DEV);

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Plans & Pricing"/>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-6 w-1 bg-blue-600 rounded-full"/>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">DigitizerX Plans</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                Plans built for{" "}
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  GMP operations
                </span>
              </h1>
              <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                Choose the right plan for your pharmaceutical training and simulation needs. All plans include GMP-validated workflows and audit-ready logs.
              </p>
            </div>

            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border bg-white/80 text-sm hover:bg-white hover:border-blue-200 transition-all shadow-sm"
            >
              <ArrowLeft className="h-4 w-4"/>
              {backLabel}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {user?(
              <Pill variant="blue" className="text-[10px]">
                <Mail className="h-3 w-3"/>
                {user.email}
              </Pill>
            ):(
              <Pill variant="amber" className="text-[10px]">
                <Users className="h-3 w-3"/>
                Not signed in
              </Pill>
            )}

            <StatusBadge
              status={loading?"loading":active?"active":"inactive"}
              plan={subRow?.plan}
            />

            {subErr&&(
              <Pill variant="rose" className="text-[10px]">
                <HelpCircle className="h-3 w-3"/>
                {subErr}
              </Pill>
            )}
          </div>

          {canceled&&(
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Subscription was not completed. Redirecting you back...
            </div>
          )}
        </div>

        <FeatureBand/>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="relative rounded-2xl border bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-lg hover:scale-[1.02]">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-slate-100 to-transparent rounded-bl-full opacity-50"/>

            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 grid place-items-center border border-slate-200 mb-3">
                    <GraduationCap className="h-6 w-6 text-slate-700"/>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">{planCopy.starter.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{planCopy.starter.subtitle}</p>
                </div>
                <Pill className="text-[10px]">{planCopy.starter.badge}</Pill>
              </div>

              <div className="mb-4">
                <div className="flex items-end gap-1">
                  <span className="text-4xl font-bold text-slate-900">{fmtMoney(0,"CAD")}</span>
                  <span className="text-sm text-slate-500 mb-1">/ forever</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">No credit card required</p>
              </div>

              <ul className="space-y-3 mb-6">
                {planCopy.starter.bullets.map((b)=>{
                  const Icon=b.icon;
                  return(
                    <li key={b.text} className="flex items-start gap-3 text-xs">
                      <Icon className="h-4 w-4 text-emerald-600 mt-0.5 flex-shrink-0"/>
                      <span className="text-slate-700">{b.text}</span>
                    </li>
                  );
                })}
              </ul>

              <button
                onClick={onStarter}
                className="w-full py-3 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-blue-200 hover:text-blue-700 transition-all flex items-center justify-center gap-2 group"
              >
                Start onboarding
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform"/>
              </button>

              <p className="text-[9px] text-slate-500 mt-3 text-center">{planCopy.starter.note}</p>
            </div>
          </div>

          <div className="relative rounded-2xl border-2 border-blue-200 bg-gradient-to-b from-white to-blue-50/30 shadow-xl overflow-hidden transition-all duration-300 hover:shadow-2xl hover:scale-[1.02] lg:-mt-4 lg:mb-[-1rem]">
            <div className="absolute top-0 right-0">
              <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] font-semibold px-3 py-1 rounded-bl-lg shadow-sm flex items-center gap-1">
                <Star className="h-3 w-3"/>
                MOST POPULAR
              </div>
            </div>

            <div className="absolute top-20 -right-20 w-40 h-40 bg-blue-200/20 rounded-full blur-3xl"/>
            <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-indigo-200/20 rounded-full blur-3xl"/>

            <div className="relative p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 grid place-items-center mb-3 shadow-lg shadow-blue-600/20">
                    <Cpu className="h-6 w-6 text-white"/>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">{planCopy.pro.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{planCopy.pro.subtitle}</p>
                </div>
              </div>

              <div className="mb-2">
                <div className="flex items-end gap-1">
                  <span className="text-4xl font-bold text-slate-900">{fmtMoney(display.pro.amount,"CAD")}</span>
                  <span className="text-sm text-slate-500 mb-1">/{display.pro.unit}</span>
                </div>
                {period==="yearly"&&(
                  <Pill variant="emerald" className="mt-2 text-[9px]">
                    <Gift className="h-3 w-3"/>
                    Save 13% with annual billing
                  </Pill>
                )}
              </div>

              <ProPriceButtons period={period} setPeriod={setPeriod}/>

              <ul className="mt-6 space-y-3 mb-6">
                {planCopy.pro.bullets.map((b)=>{
                  const Icon=b.icon;
                  return(
                    <li key={b.text} className="flex items-start gap-3 text-xs">
                      <Icon className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0"/>
                      <span className="text-slate-700">{b.text}</span>
                    </li>
                  );
                })}
              </ul>

              <button
                onClick={proPrimaryCta.onClick}
                className={[
                  "w-full py-3 px-4 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2 group shadow-lg",
                  proPrimaryCta.tone==="success"
                    ?"bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/20"
                    :"bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-blue-600/20"
                ].join(" ")}
              >
                {active?(
                  <>
                    <CheckCircle2 className="h-4 w-4"/>
                    Go to Dashboard
                  </>
                ):(
                  <>
                    Subscribe to Pro
                    <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform"/>
                  </>
                )}
              </button>

              <div className="mt-3 flex items-center justify-center gap-2 text-[9px] text-slate-500">
                <CreditCard className="h-3 w-3"/>
                Secure Stripe checkout
                <span className="w-1 h-1 rounded-full bg-slate-300"/>
                Cancel anytime
              </div>

              {showEnvHint&&(
                <div className="mt-2 text-[8px] text-slate-400 text-center">
                  Price IDs: weekly={PRICES.weekly} • monthly={PRICES.monthly} • yearly={PRICES.yearly}
                </div>
              )}
            </div>
          </div>

          <div className="relative rounded-2xl border bg-white shadow-sm overflow-hidden transition-all duration-300 hover:shadow-lg hover:scale-[1.02]">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-purple-100 to-transparent rounded-bl-full opacity-50"/>

            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-purple-100 to-purple-200 grid place-items-center border border-purple-200 mb-3">
                    <Building2 className="h-6 w-6 text-purple-700"/>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">{planCopy.enterprise.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{planCopy.enterprise.subtitle}</p>
                </div>
                <Pill variant="purple" className="text-[10px]">{planCopy.enterprise.badge}</Pill>
              </div>

              <div className="mb-4">
                <div className="flex items-end gap-1">
                  <span className="text-4xl font-bold text-slate-900">Custom</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">Tailored to your organization</p>
              </div>

              <ul className="space-y-3 mb-6">
                {planCopy.enterprise.bullets.map((b)=>{
                  const Icon=b.icon;
                  return(
                    <li key={b.text} className="flex items-start gap-3 text-xs">
                      <Icon className="h-4 w-4 text-purple-600 mt-0.5 flex-shrink-0"/>
                      <span className="text-slate-700">{b.text}</span>
                    </li>
                  );
                })}
              </ul>

              <button
                onClick={contactSupport}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-sm font-medium hover:from-purple-700 hover:to-indigo-700 transition-all flex items-center justify-center gap-2 group shadow-lg shadow-purple-600/20"
              >
                <PhoneCall className="h-4 w-4"/>
                Contact Sales
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform"/>
              </button>

              <div className="mt-4 flex items-center justify-between text-[9px] text-slate-500">
                <a href={`mailto:${SUPPORT_EMAIL}`} className="flex items-center gap-1 hover:text-blue-600 transition-colors">
                  <Mail className="h-3 w-3"/>
                  Email us
                </a>
                <a href={WEBSITE_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-blue-600 transition-colors">
                  <Globe className="h-3 w-3"/>
                  Website
                  <ExternalLink className="h-2 w-2"/>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border bg-gradient-to-br from-slate-50 to-white p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-amber-100 to-amber-200 grid place-items-center border border-amber-200 flex-shrink-0">
                <Settings2 className="h-6 w-6 text-amber-700"/>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Need more than Pro?</h3>
                <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                  Our Pro+ add-on includes additional seats, custom workflows, validation support, and priority implementation.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Pill variant="blue" className="text-[9px]"><Users className="h-3 w-3"/> Extra seats</Pill>
                  <Pill variant="purple" className="text-[9px]"><FileText className="h-3 w-3"/> SOP templates</Pill>
                  <Pill variant="amber" className="text-[9px]"><Award className="h-3 w-3"/> Validation support</Pill>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={contactSupport}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-all shadow-md"
              >
                Request Quote
                <ChevronRight className="h-4 w-4"/>
              </button>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium hover:bg-slate-50 transition-all"
              >
                <Mail className="h-4 w-4"/>
                Ask a question
              </a>
            </div>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border bg-white p-6">
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="h-5 w-5 text-blue-600"/>
            <h3 className="text-sm font-semibold text-slate-900">Frequently Asked Questions</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="text-xs font-medium text-slate-900 mb-1">Can I switch plans later?</h4>
              <p className="text-[10px] text-slate-600">Yes, you can upgrade or downgrade anytime. Changes reflect in next billing cycle.</p>
            </div>
            <div>
              <h4 className="text-xs font-medium text-slate-900 mb-1">Is there a free trial for Pro?</h4>
              <p className="text-[10px] text-slate-600">Start with Starter plan free, then upgrade when ready. No time limit.</p>
            </div>
            <div>
              <h4 className="text-xs font-medium text-slate-900 mb-1">What payment methods?</h4>
              <p className="text-[10px] text-slate-600">All major credit cards via Stripe. Enterprise can invoice.</p>
            </div>
            <div>
              <h4 className="text-xs font-medium text-slate-900 mb-1">Is my data secure?</h4>
              <p className="text-[10px] text-slate-600">21 CFR Part 11 compliant, encrypted, and audit-ready.</p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t text-center">
            <Link to="/contact" className="text-[10px] text-blue-600 hover:underline inline-flex items-center gap-1">
              View all FAQs
              <ChevronRight className="h-3 w-3"/>
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-[10px] text-slate-500">
          <span>© 2026 DigitizerX Technologies</span>
          <span className="w-1 h-1 rounded-full bg-slate-300"/>
          <Link to="/terms" className="hover:text-blue-600 transition-colors">Terms</Link>
          <span className="w-1 h-1 rounded-full bg-slate-300"/>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-blue-600 transition-colors">Support</a>
          <span className="w-1 h-1 rounded-full bg-slate-300"/>
          <span>GMP Validated • 21 CFR Part 11 Ready</span>
        </div>
      </div>
    </div>
  );
}