// src/pages/Profile.jsx
import React,{useCallback,useEffect,useMemo,useState}from"react";
import {Link,useNavigate,useLocation}from"react-router-dom";
import toast from"react-hot-toast";
import {
  User,Building2,Briefcase,Factory,Mail,Save,Loader2,
  CreditCard,ReceiptText,ShieldCheck,ArrowRight,LogOut,LockKeyhole
}from"lucide-react";

import PublicHeader from"../components/public/PublicHeader";
import supabase from"../utils/supabaseClient";

const safeTrim=(v)=>String(v??"").trim();

const isActiveSub=(row)=>{
  if(!row) return false;
  const status=String(row.status||"").toLowerCase();
  if(status!=="active"&&status!=="trialing") return false;
  if(!row.current_period_end) return true;
  const end=new Date(row.current_period_end);
  return !Number.isNaN(end.getTime())&&end.getTime()>Date.now();
};

const fmtDT=(v)=>{
  if(!v) return"-";
  try{
    const d=new Date(v);
    return d.toLocaleString();
  }catch{
    return String(v);
  }
};

export default function Profile(){
  const nav=useNavigate();
  const loc=useLocation();

  const[loading,setLoading]=useState(true);
  const[saving,setSaving]=useState(false);
  const[portalBusy,setPortalBusy]=useState(false);
  const[signingOut,setSigningOut]=useState(false);

  const[user,setUser]=useState(null);

  const[profile,setProfile]=useState({
    first_name:"",
    last_name:"",
    company_name:"",
    designation:"",
    department:"",
    email:""
  });

  const[sub,setSub]=useState(null);

  const active=useMemo(()=>isActiveSub(sub),[sub]);

  const loadAll=useCallback(async()=>{
    setLoading(true);
    try{
      const {data:{user:me},error:uErr}=await supabase.auth.getUser();
      if(uErr||!me){
        setUser(null);
        setLoading(false);
        nav("/login",{replace:false,state:{from:"/profile"}});
        return;
      }
      setUser(me);

      let p=null;
      try{
        const r=await supabase
          .from("user_profiles")
          .select("email,first_name,last_name,company_name,designation,department,updated_at")
          .eq("user_id",me.id)
          .maybeSingle();
        if(r?.data) p=r.data;
      }catch{}

      setProfile((prev)=>({
        ...prev,
        email:safeTrim(me.email)||safeTrim(p?.email)||"",
        first_name:safeTrim(p?.first_name)||"",
        last_name:safeTrim(p?.last_name)||"",
        company_name:safeTrim(p?.company_name)||"",
        designation:safeTrim(p?.designation)||"",
        department:safeTrim(p?.department)||""
      }));

      let s=null;
      try{
        const r1=await supabase
          .from("user_subscriptions")
          .select("plan,status,current_period_end,updated_at,stripe_customer_id,stripe_subscription_id")
          .eq("auth_uid",me.id)
          .maybeSingle();
        if(r1?.data) s=r1.data;
      }catch{}

      if(!s){
        try{
          const r2=await supabase
            .from("subscriptions")
            .select("status,current_period_end,updated_at,price_id,stripe_customer_id,stripe_subscription_id")
            .eq("user_id",me.id)
            .order("created_at",{ascending:false})
            .limit(1)
            .maybeSingle();
          if(r2?.data) s={...r2.data,plan:"pro"};
        }catch{}
      }

      setSub(s||null);
    }catch(e){
      toast.error(e?.message||"We could not load your profile right now.");
    }finally{
      setLoading(false);
    }
  },[nav]);

  useEffect(()=>{
    loadAll();
  },[loadAll]);

  const onSaveProfile=useCallback(async()=>{
    if(!user) return;

    setSaving(true);
    try{
      const payload={
        user_id:user.id,
        email:safeTrim(profile.email)||safeTrim(user.email)||null,
        first_name:safeTrim(profile.first_name)||null,
        last_name:safeTrim(profile.last_name)||null,
        company_name:safeTrim(profile.company_name)||null,
        designation:safeTrim(profile.designation)||null,
        department:safeTrim(profile.department)||null
      };

      await toast.promise(
        (async()=>{
          const {error}=await supabase
            .from("user_profiles")
            .upsert(payload,{onConflict:"user_id"});

          if(error) throw error;
          return true;
        })(),
        {
          loading:"Saving your profile changes...",
          success:"Profile updated successfully.",
          error:(e)=>e?.message||"We could not save your profile right now."
        }
      );
    }finally{
      setSaving(false);
    }
  },[user,profile]);

    const openBillingPortal=useCallback(async()=>{
    if(!user){
      nav("/login",{replace:false,state:{from:"/profile"}});
      return;
    }

    if(!active){
      toast.error("No active subscription found for billing portal access.");
      return;
    }

    setPortalBusy(true);
    try{
      const result=await toast.promise(
        (async()=>{
          const {data,error}=await supabase.functions.invoke("create-portal-session",{
            body:{return_to:"/profile"}
          });

          console.log("[create-portal-session] data:",data);
          console.log("[create-portal-session] error:",error);

          if(error){
            throw new Error(error.message||"Billing portal request failed.");
          }

          if(data?.error){
            throw new Error(data.error);
          }

          if(!data?.url){
            throw new Error("Billing portal link is unavailable right now.");
          }

          return data;
        })(),
        {
          loading:"Opening your billing portal...",
          success:"Billing portal is ready. Redirecting now...",
          error:(e)=>e?.message||"Unable to open the billing portal right now."
        }
      );

      window.location.href=result.url;
    }finally{
      setPortalBusy(false);
    }
  },[user,nav,active]);

  const goPricing=()=>nav("/pricing",{replace:false,state:{from:"/profile"}});

  const onSignOut=useCallback(async()=>{
    setSigningOut(true);
    try{
      await toast.promise(
        (async()=>{
          const {error}=await supabase.auth.signOut();
          if(error) throw error;
          return true;
        })(),
        {
          loading:"Signing you out...",
          success:"You have been signed out successfully.",
          error:(e)=>e?.message||"We could not sign you out right now."
        }
      );

      nav("/login",{replace:false});
    }finally{
      setSigningOut(false);
    }
  },[nav]);

  if(loading){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="My Profile"/>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6 flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600"/>
            <div className="text-sm text-slate-700">Loading your account...</div>
          </div>
        </div>
      </div>
    );
  }

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="My Profile"/>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">Account</div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Profile & Billing</h1>
            <p className="text-sm text-slate-600 mt-1">Manage your details and subscription securely.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border bg-white text-sm hover:bg-slate-50 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4"/>
              {signingOut?"Signing out...":"Sign out"}
            </button>

            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm hover:bg-slate-800"
            >
              Go to Dashboard
              <ArrowRight className="h-4 w-4"/>
            </Link>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-[11px] text-slate-700">
            <Mail className="h-3 w-3 text-blue-600"/>
            {safeTrim(profile.email)||"-"}
          </span>

          {active?(
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-emerald-50 text-[11px] text-emerald-800 border-emerald-200">
              <ShieldCheck className="h-3 w-3"/>
              Active • {String(sub?.plan||"pro").toUpperCase()}
            </span>
          ):(
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-rose-50 text-[11px] text-rose-800 border-rose-200">
              <LockKeyhole className="h-3 w-3"/>
              No active subscription
            </span>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border bg-white shadow-sm overflow-hidden">
            <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600"/>
                <div className="text-sm font-semibold text-slate-900">Profile details</div>
              </div>
              <div className="text-xs text-slate-600 mt-1">These fields align with your registration profile.</div>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">First name</label>
                  <input
                    value={profile.first_name}
                    onChange={(e)=>setProfile((p)=>({...p,first_name:e.target.value}))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    placeholder="First name"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Last name</label>
                  <input
                    value={profile.last_name}
                    onChange={(e)=>setProfile((p)=>({...p,last_name:e.target.value}))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                    placeholder="Last name"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Company / Institute</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                      <Building2 className="h-4 w-4"/>
                    </div>
                    <input
                      value={profile.company_name}
                      onChange={(e)=>setProfile((p)=>({...p,company_name:e.target.value}))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      placeholder="Company / Institute"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Designation</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                      <Briefcase className="h-4 w-4"/>
                    </div>
                    <input
                      value={profile.designation}
                      onChange={(e)=>setProfile((p)=>({...p,designation:e.target.value}))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      placeholder="Designation"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Department</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                      <Factory className="h-4 w-4"/>
                    </div>
                    <input
                      value={profile.department}
                      onChange={(e)=>setProfile((p)=>({...p,department:e.target.value}))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      placeholder="Department"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSaveProfile}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60"
              >
                {saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Save className="h-4 w-4"/>}
                {saving?"Saving...":"Save profile"}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
            <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-blue-600"/>
                <div className="text-sm font-semibold text-slate-900">Billing</div>
              </div>
              <div className="text-xs text-slate-600 mt-1">Card updates & invoices handled by Stripe.</div>
            </div>

            <div className="p-5 space-y-3">
              <div className="rounded-xl border bg-slate-50 p-3">
                <div className="text-[11px] text-slate-600">Plan</div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{String(sub?.plan||"starter").toUpperCase()}</div>

                <div className="mt-3 text-[11px] text-slate-600">Status</div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{String(sub?.status||"none")}</div>

                <div className="mt-3 text-[11px] text-slate-600">Renews / ends</div>
                <div className="text-xs text-slate-700 mt-1">{fmtDT(sub?.current_period_end)}</div>
              </div>

              <button
                type="button"
                onClick={openBillingPortal}
                disabled={portalBusy||!active}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60"
              >
                <ReceiptText className="h-4 w-4"/>
                {portalBusy?"Opening portal...":active?"Manage cards & invoices":"Billing portal unavailable"}
              </button>

              {!active&&(
                <button
                  type="button"
                  onClick={goPricing}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border bg-white text-sm font-medium hover:bg-slate-50"
                >
                  Upgrade to Pro
                  <ArrowRight className="h-4 w-4"/>
                </button>
              )}

              <div className="text-[10px] text-slate-500">
                Stripe portal lets users update cards, download invoices, and cancel subscriptions safely.
              </div>
            </div>
          </div>
        </div>

        {safeTrim(new URLSearchParams(loc.search).get("portal"))==="1"&&(
          <div className="mt-6 rounded-2xl border bg-emerald-50 border-emerald-200 p-4 text-xs text-emerald-900">
            Billing portal closed. If you changed anything, it may take a moment to reflect.
          </div>
        )}
      </div>
    </div>
  );
}