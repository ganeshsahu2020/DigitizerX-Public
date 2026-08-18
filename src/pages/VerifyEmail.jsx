import React,{useMemo,useState}from"react";
import {Link,useLocation}from"react-router-dom";
import toast from"react-hot-toast";
import {Mail,ArrowRight,LifeBuoy,Loader2,ExternalLink}from"lucide-react";

import {supabase}from"../utils/supabaseClient";
import PublicHeader from"../components/public/PublicHeader";

const appUrl=()=>{
  const v=import.meta.env.VITE_APP_URL;
  if(v&&String(v).trim()) return String(v).trim().replace(/\/$/,"");
  return window.location.origin;
};

const safeTrim=(v)=>String(v??"").trim();

export default function VerifyEmail(){
  const SUPPORT_EMAIL=import.meta.env.VITE_SUPPORT_EMAIL||"contact@digitizerx.space";
  const WEBSITE_URL=import.meta.env.VITE_WEBSITE_URL||"https://digitizerx.space";

  const loc=useLocation();
  const emailFromState=loc?.state?.email||"";
  const [email,setEmail]=useState(emailFromState);
  const [sending,setSending]=useState(false);

  const canSend=useMemo(()=>Boolean(safeTrim(email)),[email]);

  const resend=async()=>{
    if(!canSend){
      toast.error("Please enter your email address first.");
      return;
    }

    setSending(true);
    try{
      const redirectTo=`${appUrl()}/auth/callback?next=${encodeURIComponent("/login?confirmed=1")}`;

      await toast.promise(
        (async()=>{
          const {error}=await supabase.auth.resend({
            type:"signup",
            email:safeTrim(email),
            options:{emailRedirectTo:redirectTo}
          });

          if(error) throw error;
          return true;
        })(),
        {
          loading:"Sending a fresh verification email...",
          success:"Verification email sent. Please check your inbox and spam folder.",
          error:(e)=>e?.message||"Could not resend verification email. Please check SMTP and Supabase Auth email settings."
        }
      );
    }finally{
      setSending(false);
    }
  };

  const contactSupport=()=>{
    const subject=encodeURIComponent("DigitizerX Email Verification Support");
    const body=encodeURIComponent(
      `Hello DigitizerX Support,\n\nI need help verifying my email.\n\nEmail: ${email||"(unknown)"}\n\nThanks`
    );
    window.location.href=`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  };

  return(
    <div className="min-h-screen bg-white">
      <PublicHeader badge="Verify Email"/>

      <div className="p-6">
        <div className="max-w-lg mx-auto border rounded-2xl p-6 bg-white">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 grid place-items-center">
              <Mail className="h-5 w-5 text-blue-700"/>
            </div>
            <div className="flex-1">
              <div className="text-xl font-bold text-slate-900">Verify your email</div>
              <div className="text-sm text-slate-600 mt-1">
                Check your inbox for a verification link. If it does not arrive, use Resend verification below. After verification, you’ll be redirected to the login page to sign in manually.
              </div>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium mb-1">Email</label>
            <input
              value={email}
              onChange={(e)=>setEmail(e.target.value)}
              className="border rounded text-sm w-full p-2"
              placeholder="you@company.com"
            />
          </div>

          <div className="mt-4 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={resend}
              disabled={!canSend||sending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700 disabled:opacity-60"
            >
              {sending?<Loader2 className="h-4 w-4 animate-spin"/>:null}
              Resend verification <ArrowRight className="h-4 w-4"/>
            </button>

            <button
              type="button"
              onClick={contactSupport}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
            >
              Contact support <LifeBuoy className="h-4 w-4"/>
            </button>
          </div>

          <div className="mt-4 text-xs text-slate-600">
            After verifying, you can also go to <Link className="text-blue-700 underline" to="/login">Login</Link> or{" "}
            <Link className="text-blue-700 underline" to="/pricing">Pricing</Link>.
          </div>

          <div className="mt-3 text-xs text-slate-600">
            Need help? Email{" "}
            <a className="text-blue-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>{" "}
            or visit{" "}
            <a className="inline-flex items-center gap-1 text-blue-700 underline" href={WEBSITE_URL} target="_blank" rel="noreferrer">
              digitizerx.space <ExternalLink className="h-3.5 w-3.5"/>
            </a>
            .
          </div>
        </div>
      </div>
    </div>
  );
}