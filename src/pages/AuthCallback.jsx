// src/pages/AuthCallback.jsx
import React,{useEffect,useMemo,useRef,useState}from"react";
import {useNavigate,useSearchParams,Link}from"react-router-dom";
import {Loader2,ShieldCheck,CheckCircle2,ArrowRight,RefreshCw,Home,LifeBuoy,ExternalLink}from"lucide-react";

import {supabase}from"../utils/supabaseClient";
import PublicHeader from"../components/public/PublicHeader";

const SUPPORT_EMAIL=import.meta.env.VITE_SUPPORT_EMAIL||"contact@digitizerx.space";
const WEBSITE_URL=import.meta.env.VITE_WEBSITE_URL||"https://digitizerx.space";

const safeTrim=(v)=>String(v??"").trim();

const resolveNextPath=(sp)=>{
  const raw=safeTrim(sp.get("next"));

  if(!raw) return"/login?confirmed=1";
  if(!raw.startsWith("/")) return"/login?confirmed=1";
  if(raw.startsWith("//")) return"/login?confirmed=1";

  return raw;
};

const mailtoSupport=({subject,body})=>{
  const s=encodeURIComponent(subject||"DigitizerX Support");
  const b=encodeURIComponent(body||"");
  return`mailto:${SUPPORT_EMAIL}?subject=${s}&body=${b}`;
};

export default function AuthCallback(){
  const nav=useNavigate();
  const [sp]=useSearchParams();

  const [status,setStatus]=useState("verifying");
  const [message,setMessage]=useState("Confirming your email…");
  const [resolvedNext,setResolvedNext]=useState(resolveNextPath(sp));

  const code=useMemo(()=>safeTrim(sp.get("code")),[sp]);
  const ranRef=useRef(false);

  const run=async()=>{
    const nextPath=resolveNextPath(sp);
    setResolvedNext(nextPath);

    try{
      setStatus("verifying");
      setMessage("Confirming your email…");

      if(code){
        const {error}=await supabase.auth.exchangeCodeForSession(code);
        if(error) throw error;

        setStatus("ok");
        setMessage("Email verified successfully. Redirecting…");
        setTimeout(()=>nav(nextPath,{replace:true,state:{from:"/auth/callback"}}),650);
        return;
      }

      const {data,error}=await supabase.auth.getSession();
      if(error) throw error;

      if(data?.session){
        setStatus("ok");
        setMessage("Session already active. Redirecting…");
        setTimeout(()=>nav(nextPath,{replace:true,state:{from:"/auth/callback"}}),450);
        return;
      }

      setStatus("error");
      setMessage("Missing confirmation code. Please open the verification link from your email again, or resend it.");
    }catch(e){
      setStatus("error");
      setMessage(e?.message||"Verification failed. Please try again.");
    }
  };

  useEffect(()=>{
    if(ranRef.current) return;
    ranRef.current=true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[code]);

  const supportLink=useMemo(()=>{
    const email=safeTrim(sp.get("email"));
    const subject="DigitizerX Email Verification Support";
    const body=[
      "Hello DigitizerX Support,",
      "",
      "I need help verifying my email / accessing my account.",
      "",
      `Email: ${email||"(not provided)"}`,
      `Status: ${status}`,
      `Message: ${message}`,
      `Redirect target: ${resolvedNext}`,
      "",
      `Website: ${WEBSITE_URL}`,
      "",
      "Thanks,"
    ].join("\n");
    return mailtoSupport({subject,body});
  },[sp,status,message,resolvedNext]);

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Auth Callback"/>

      <div className="p-6">
        <div className="max-w-lg mx-auto border rounded-2xl bg-white shadow-sm p-6">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 grid place-items-center">
              {status==="ok"
                ?<CheckCircle2 className="h-5 w-5 text-emerald-700"/>
                :<ShieldCheck className="h-5 w-5 text-blue-700"/>
              }
            </div>
            <div className="flex-1">
              <div className="text-xl font-bold text-slate-900">
                {status==="ok"?"Email Verified":status==="error"?"Verification Issue":"Confirming Email"}
              </div>
              <div className="text-sm text-slate-600 mt-1">{message}</div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {status==="verifying"?(
              <div className="inline-flex items-center gap-2 text-sm text-slate-700">
                <Loader2 className="h-4 w-4 animate-spin"/>
                Verifying…
              </div>
            ):status==="ok"?(
              <>
                <button
                  type="button"
                  onClick={()=>nav(resolvedNext,{replace:true,state:{from:"/auth/callback"}})}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                >
                  Continue <ArrowRight className="h-4 w-4"/>
                </button>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/login?confirmed=1"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                  >
                    Go to Login
                  </Link>
                  <Link
                    to="/pricing"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                  >
                    Go to Pricing
                  </Link>
                </div>

                <a
                  href={WEBSITE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                >
                  Visit digitizerx.space <ExternalLink className="h-4 w-4"/>
                </a>
              </>
            ):(
              <>
                <button
                  type="button"
                  onClick={()=>{
                    ranRef.current=false;
                    run();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                >
                  <RefreshCw className="h-4 w-4"/>
                  Try again
                </button>

                <button
                  type="button"
                  onClick={()=>nav("/verify-email",{replace:false,state:{email:safeTrim(sp.get("email"))}})}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                >
                  Go to Verify Email <ArrowRight className="h-4 w-4"/>
                </button>

                <a
                  href={supportLink}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                >
                  <LifeBuoy className="h-4 w-4"/>
                  Contact Support ({SUPPORT_EMAIL})
                </a>

                <Link
                  to="/login"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                >
                  <Home className="h-4 w-4"/>
                  Back to Login
                </Link>

                <a
                  href={WEBSITE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-slate-50"
                >
                  Visit digitizerx.space <ExternalLink className="h-4 w-4"/>
                </a>
              </>
            )}
          </div>

          <div className="mt-4 text-[11px] text-slate-500">
            Tip: open the verification link in the same browser where you registered, or resend it from Verify Email.
            For help, email{" "}
            <a className="text-blue-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </div>
        </div>
      </div>
    </div>
  );
}