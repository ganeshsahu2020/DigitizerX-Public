// src/components/submodules/UserAuthorization/PasswordManagement.jsx
import React,{useMemo,useState}from"react";
import toast from"react-hot-toast";

import {supabase}from"../../../utils/supabaseClient";

const safe=(v)=>String(v??"").trim();

const normalizeEmail=(v)=>{
  return String(v??"")
    .trim()
    .replace(/[\u201C\u201D\u2018\u2019]/g,"") // smart quotes
    .replace(/[<>\(\)\[\]\{\}]/g,"") // stray brackets
    .replace(/^"+|"+$/g,"") // surrounding quotes
    .replace(/\s+/g,"") // ANY whitespace/newlines
    .toLowerCase();
};

const isEmail=(v)=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

export default function PasswordManagement(){
  const [mode,setMode]=useState("reset"); // reset | change

  // reset
  const [email,setEmail]=useState("");
  const [resetBusy,setResetBusy]=useState(false);
  const [cooldownUntil,setCooldownUntil]=useState(0);

  // change (logged-in user)
  const [pw1,setPw1]=useState("");
  const [pw2,setPw2]=useState("");
  const [changeBusy,setChangeBusy]=useState(false);

  // ✅ Optional hard-proof toggle (set true to bypass input)
  const FORCE_TEST_EMAIL=false;
  const TEST_EMAIL="admin@digitizerx.space";

  const appUrl=useMemo(()=>{
    return safe(import.meta?.env?.VITE_APP_URL)||window.location.origin;
  },[]);

  const redirectTo=useMemo(()=>{
    return `${appUrl.replace(/\/$/,"")}/update-password`;
  },[appUrl]);

  const fmtCooldown=(ms)=>{
    const s=Math.max(0,Math.ceil(ms/1000));
    if(s<=0) return "";
    return s>=60?`${Math.ceil(s/60)}m`:`${s}s`;
  };

  const sendResetLink=async(e)=>{
    e?.preventDefault?.();

    const em=FORCE_TEST_EMAIL?TEST_EMAIL:normalizeEmail(email);

    // ✅ Deep debug (shows hidden chars)
    console.log("[reset] raw JSON:",JSON.stringify(email));
    console.log("[reset] raw len:",String(email??"").length);
    console.log("[reset] norm JSON:",JSON.stringify(em));
    console.log("[reset] norm len:",em.length);
    console.log("[reset] norm charcodes:",Array.from(em).map((c)=>c.charCodeAt(0)));
    console.log("[reset] redirectTo:",redirectTo);

    if(Date.now()<cooldownUntil){
      const left=fmtCooldown(cooldownUntil-Date.now());
      toast.error(`Please wait ${left} before requesting another reset link.`);
      return;
    }

    if(!isEmail(em)){
      toast.error("Please enter a valid email.");
      return;
    }

    setResetBusy(true);
    try{
      const {error}=await supabase.auth.resetPasswordForEmail(em,{redirectTo});
      if(error) throw error;

      toast.success("Reset link sent. Check your email inbox.");
      setCooldownUntil(Date.now()+60_000); // 60s cooldown
    }catch(err){
      const msg=safe(err?.message)||"Failed to send reset link.";
      const lower=msg.toLowerCase();

      if(lower.includes("rate limit")||lower.includes("too many")||lower.includes("429")){
        toast.error("Too many requests. Please wait 1 minute and try again.");
        setCooldownUntil(Date.now()+60_000);
      }else{
        toast.error(msg);
      }

      console.error("[reset] error:",msg);
    }finally{
      setResetBusy(false);
    }
  };

  const changePassword=async(e)=>{
    e?.preventDefault?.();

    if(!pw1||!pw2){
      toast.error("Enter and confirm the new password.");
      return;
    }
    if(pw1!==pw2){
      toast.error("Passwords do not match.");
      return;
    }
    if(pw1.length<8){
      toast.error("Password must be at least 8 characters.");
      return;
    }

    setChangeBusy(true);
    try{
      const {data}=await supabase.auth.getSession();
      const hasSession=Boolean(data?.session?.user);
      if(!hasSession){
        toast.error("Please login first to change password here, or use Reset Link.");
        return;
      }

      const {error}=await supabase.auth.updateUser({password:pw1});
      if(error) throw error;

      toast.success("Password updated.");
      setPw1("");
      setPw2("");
    }catch(err){
      const msg=safe(err?.message)||"Update failed.";
      toast.error(msg);
      console.error("[change] error:",msg);
    }finally{
      setChangeBusy(false);
    }
  };

  const cooldownActive=Date.now()<cooldownUntil;
  const cooldownLeft=fmtCooldown(cooldownUntil-Date.now());

  return(
    <div className="w-full">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Password Management</h2>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={()=>setMode("reset")}
            className={`px-3 py-2 text-sm ${mode==="reset"?"bg-slate-900 text-white":"text-slate-700 hover:bg-slate-50"}`}
          >
            Reset Link
          </button>
          <button
            type="button"
            onClick={()=>setMode("change")}
            className={`px-3 py-2 text-sm ${mode==="change"?"bg-slate-900 text-white":"text-slate-700 hover:bg-slate-50"}`}
          >
            Change (Logged in)
          </button>
        </div>
      </div>

      {mode==="reset"?(
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-sm text-slate-600 mb-3">
            Send a password reset link to your email. Open the email link to set a new password.
          </p>

          <form onSubmit={sendResetLink} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e)=>setEmail(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                placeholder="admin@digitizerx.space"
                autoComplete="email"
              />
            </div>

            <div className="text-xs text-slate-500">
              Redirect after email click:
              <span className="ml-1 font-mono break-all">{redirectTo}</span>
            </div>

            {FORCE_TEST_EMAIL&&(
              <div className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg p-2">
                Test mode ON: forcing email to <span className="font-mono font-semibold">{TEST_EMAIL}</span>
              </div>
            )}

            {cooldownActive&&(
              <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                Rate limit protection: please wait <span className="font-semibold">{cooldownLeft}</span> before sending again.
              </div>
            )}

            <button
              type="submit"
              disabled={resetBusy||cooldownActive}
              className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              {resetBusy?"Sending…":cooldownActive?"Please wait…":"Send reset link"}
            </button>
          </form>
        </div>
      ):(
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-sm text-slate-600 mb-3">
            Change password for the currently logged-in user. If you’re not logged in, use Reset Link.
          </p>

          <form onSubmit={changePassword} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">New password</label>
              <input
                type="password"
                value={pw1}
                onChange={(e)=>setPw1(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                autoComplete="new-password"
                minLength={8}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Confirm password</label>
              <input
                type="password"
                value={pw2}
                onChange={(e)=>setPw2(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                autoComplete="new-password"
                minLength={8}
              />
            </div>

            <button
              type="submit"
              disabled={changeBusy}
              className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              {changeBusy?"Updating…":"Update password"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}