// src/components/UpdatePassword.jsx
import React,{useEffect,useState}from"react";
import {useNavigate}from"react-router-dom";
import toast from"react-hot-toast";
import {Loader2,Lock,ShieldCheck,ArrowRight}from"lucide-react";

import {supabase}from"../utils/supabaseClient";

const safe=(v)=>String(v??"").trim();

const parseHashParams=()=>{
  const raw=String(window.location.hash||"").replace(/^#/,"");
  return new URLSearchParams(raw);
};

const clearUrl=()=>{
  try{
    window.history.replaceState({},document.title,window.location.pathname);
  }catch{}
};

export default function UpdatePassword(){
  const[stage,setStage]=useState("checking"); // checking | ready | done | error
  const[err,setErr]=useState("");
  const[pw1,setPw1]=useState("");
  const[pw2,setPw2]=useState("");
  const[busy,setBusy]=useState(false);
  const navigate=useNavigate();

  useEffect(()=>{
    let mounted=true;

    (async()=>{
      setErr("");
      setStage("checking");

      try{
        const sp=new URLSearchParams(window.location.search||"");
        const code=sp.get("code");

        const hp=parseHashParams();
        const access_token=hp.get("access_token");
        const refresh_token=hp.get("refresh_token");

        const qErr=sp.get("error_description")||sp.get("error");
        const hErr=hp.get("error_description")||hp.get("error");

        if(qErr||hErr){
          throw new Error(safe(qErr||hErr)||"This password reset link is invalid or has expired.");
        }

        if(code){
          const {error}=await supabase.auth.exchangeCodeForSession(code);
          if(error) throw error;
          clearUrl();
        }

        if(!code&&access_token&&refresh_token){
          const {error}=await supabase.auth.setSession({access_token,refresh_token});
          if(error) throw error;
          clearUrl();
        }

        const sleep=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms));
        let ok=false;

        for(let i=0;i<12;i++){
          const {data,error}=await supabase.auth.getSession();
          if(error) throw error;
          if(data?.session?.user){
            ok=true;
            break;
          }
          await sleep(250);
        }

        if(!mounted) return;

        if(ok){
          setStage("ready");
        }else{
          setErr("No recovery session was found. Please reopen the password reset link from your email.");
          setStage("error");
        }
      }catch(e){
        if(!mounted) return;
        setErr(safe(e?.message)||"We could not verify your password reset session.");
        setStage("error");
      }
    })();

    return()=>{mounted=false;};
  },[]);

  const onSubmit=async(e)=>{
    e.preventDefault();
    setErr("");

    if(!pw1||!pw2){
      setErr("Please enter and confirm your new password.");
      return;
    }

    if(pw1!==pw2){
      setErr("The password and confirm password fields do not match.");
      return;
    }

    if(pw1.length<8){
      setErr("Your new password must be at least 8 characters long.");
      return;
    }

    setBusy(true);

    try{
      await toast.promise(
        (async()=>{
          const {error}=await supabase.auth.updateUser({password:pw1});
          if(error) throw error;

          await supabase.auth.signOut().catch(()=>{});
          return true;
        })(),
        {
          loading:"Updating your password securely...",
          success:"Password updated successfully. Redirecting to login...",
          error:(e)=>safe(e?.message)||"We could not update your password right now."
        }
      );

      setStage("done");
      navigate("/login",{replace:true});
    }catch(e){
      const msg=safe(e?.message)||"We could not update your password right now.";
      setErr(msg);
    }finally{
      setBusy(false);
    }
  };

  if(stage==="checking"){
    return(
      <div className="min-h-screen grid place-items-center p-6 bg-slate-50">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600"/>
          Verifying your password reset link...
        </div>
      </div>
    );
  }

  if(stage==="done"){
    return(
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-6 rounded-xl shadow-sm w-full max-w-md border border-slate-200">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600"/>
            <h1 className="text-xl font-semibold text-slate-900">Password updated</h1>
          </div>
          <p className="text-sm text-slate-600">Redirecting you to login...</p>
        </div>
      </div>
    );
  }

  return(
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="bg-white p-6 rounded-xl shadow-sm w-full max-w-md border border-slate-200">
        <div className="text-center mb-5">
          <div className="mx-auto mb-3 h-11 w-11 rounded-2xl bg-blue-50 grid place-items-center">
            <Lock className="h-5 w-5 text-blue-700"/>
          </div>
          <h2 className="text-2xl font-bold text-blue-700">
            Reset Your Password
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Set a new password to restore secure access to your DigitizerX account.
          </p>
        </div>

        {err?(
          <div className="mb-3 rounded-lg p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {err}
          </div>
        ):null}

        {stage==="ready"?(
          <form onSubmit={onSubmit}>
            <div className="relative mb-3">
              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                <Lock className="h-4 w-4"/>
              </div>
              <input
                type="password"
                placeholder="Enter new password (minimum 8 characters)"
                className="w-full px-3 py-2.5 pl-9 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={pw1}
                onChange={(e)=>setPw1(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                disabled={busy}
              />
            </div>

            <div className="relative mb-4">
              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
                <Lock className="h-4 w-4"/>
              </div>
              <input
                type="password"
                placeholder="Confirm new password"
                className="w-full px-3 py-2.5 pl-9 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={pw2}
                onChange={(e)=>setPw2(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                disabled={busy}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className={`w-full inline-flex items-center justify-center gap-2 bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 transition ${busy?"opacity-60 cursor-not-allowed":""}`}
            >
              {busy?<Loader2 className="h-4 w-4 animate-spin"/>:null}
              {busy?"Updating password...":"Update Password"}
              {!busy?<ArrowRight className="h-4 w-4"/>:null}
            </button>
          </form>
        ):(
          <div className="text-sm text-slate-600">
            Please reopen the password reset link from your email and try again.
          </div>
        )}
      </div>
    </div>
  );
}