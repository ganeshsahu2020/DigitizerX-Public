// src/pages/academy/ProOnboarding.jsx
import React,{useEffect,useMemo,useState,useCallback,useRef}from"react";
import {Link,useNavigate,useLocation}from"react-router-dom";
import {GraduationCap,CheckCircle2,Lock,ArrowRight,ShieldCheck,BarChart3,FileText,RefreshCw,Clock,Info,ClipboardCheck,BookOpen,Award}from"lucide-react";
import toast from"react-hot-toast";

import PublicHeader from"../../components/public/PublicHeader";
import {supabase}from"../../utils/supabaseClient";

const cx=(...a)=>a.filter(Boolean).join(" ");

const REQUIRED_KEYS=["gmp","alcoa","gamp5","csv","part11","gdp","gxp"];

const TITLE_MAP={
  gmp:"GMP Fundamentals",
  alcoa:"ALCOA+ Data Integrity",
  gamp5:"GAMP 5",
  csv:"Computer System Validation (CSV)",
  part11:"21 CFR Part 11",
  gdp:"Good Documentation Practices (GDP)",
  gxp:"GxP Overview (Good Practices)",
};

const DESC_MAP={
  gmp:"Core GMP concepts, contamination control, documentation discipline, deviations, CAPA.",
  alcoa:"Attributable, Legible, Contemporaneous, Original, Accurate + extensions (complete, consistent, enduring, available).",
  gamp5:"Risk-based validation approach for computerized systems, lifecycle thinking and supplier leverage.",
  csv:"IQ/OQ/PQ, traceability, test evidence integrity, change control impact assessment.",
  part11:"Electronic records/signatures, audit trails, access controls, retention and integrity.",
  gdp:"Legible entries, controlled corrections, version control, traceability, retention, and inspection-ready documentation.",
  gxp:"GxP as an umbrella: QMS, risk, change control, deviations/CAPA, training, data integrity, audit readiness.",
};

const ETA_FALLBACK={
  gmp:90,
  alcoa:75,
  gamp5:75,
  csv:75,
  part11:75,
  gdp:75,
  gxp:60,
};

const pill=(type)=>(
  type==="done"
    ?"inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs border border-emerald-200"
    :type==="locked"
      ?"inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 text-slate-700 text-xs border border-slate-200"
      :"inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs border border-blue-200"
);

function InlineModal({open,title,subtitle,children,onClose,primary,secondary}){
  if(!open) return null;

  return(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center sm:justify-center" role="presentation">
      <div className="absolute inset-0 bg-slate-900/70" onClick={onClose} role="presentation"/>
      <div
        className={cx(
          "relative w-full sm:max-w-2xl",
          "bg-white",
          "rounded-t-3xl sm:rounded-3xl",
          "border border-slate-200",
          "shadow-[0_40px_120px_rgba(0,0,0,0.45)]",
          "p-5 sm:p-6",
          "max-h-[90vh] overflow-auto"
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby="academy-intro-title"
        onClick={(e)=>e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-2xl bg-blue-50 grid place-items-center border border-blue-100">
            <ClipboardCheck className="h-5 w-5 text-blue-700"/>
          </div>
          <div className="min-w-0 flex-1">
            <div id="academy-intro-title" className="text-lg sm:text-xl font-semibold text-slate-900">{title}</div>
            {subtitle?(
              <div className="mt-1 text-sm text-slate-600 leading-6">{subtitle}</div>
            ):null}
          </div>
        </div>

        <div className="mt-4">{children}</div>

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-end">
          {secondary?(
            <button
              type="button"
              onClick={secondary.onClick}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
            >
              {secondary.icon?secondary.icon:null}
              {secondary.label}
            </button>
          ):null}

          {primary?(
            <button
              type="button"
              onClick={primary.onClick}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
            >
              {primary.icon?primary.icon:null}
              {primary.label}
            </button>
          ):null}
        </div>
      </div>
    </div>
  );
}

async function getUid(){
  const {data:{session}={}}=await supabase.auth.getSession();
  return session?.user?.id||null;
}

async function ensureStatus(uid){
  const {error}=await supabase
    .from("pro_training_status")
    .upsert({user_id:uid},{onConflict:"user_id"});
  if(error) throw error;
}

/**
 * ✅ CRITICAL: insert-missing-only (never overwrite)
 */
async function ensureProgressRows(uid,moduleKeys){
  const rows=moduleKeys.map((k)=>({
    user_id:uid,
    module_key:k,
    percent:0,
    completed:false,
    current_step:1,
    completed_steps:[],
    certified:false,
    certified_at:null,
  }));

  const {error}=await supabase
    .from("pro_training_progress")
    .upsert(rows,{
      onConflict:"user_id,module_key",
      ignoreDuplicates:true,
    });

  if(error) throw error;
}

async function fetchStatus(uid){
  const {data,error}=await supabase
    .from("pro_training_status")
    .select("training_completed,final_score,completed_at,updated_at")
    .eq("user_id",uid)
    .maybeSingle();
  if(error) throw error;
  return data||{training_completed:false,final_score:null,completed_at:null};
}

async function fetchProgress(uid){
  const {data,error}=await supabase
    .from("pro_training_progress")
    .select("module_key,percent,completed,completed_at,updated_at,certified,certified_at,current_step,completed_steps")
    .eq("user_id",uid);
  if(error) throw error;
  return data||[];
}

async function fetchStepCounts(moduleKeys){
  const {data,error}=await supabase
    .from("pro_training_steps")
    .select("module_key,step_no")
    .in("module_key",moduleKeys)
    .eq("active",true);
  if(error) throw error;

  const map=new Map();
  for(const k of moduleKeys) map.set(k,0);
  for(const r of (data||[])){
    const k=String(r.module_key||"");
    map.set(k,(map.get(k)||0)+1);
  }
  return map;
}

function deriveStatusRow(row){
  const certified=!!row?.certified;
  const completed=!!row?.completed;
  const pct=Number(row?.percent||0);

  if(certified) return{label:"Certified",type:"done"};
  if(completed) return{label:"Completed",type:"done"};
  if(pct>0) return{label:"In progress",type:"progress"};
  return{label:"Not started",type:"locked"};
}

function getPrimaryAction(row){
  const certified=!!row?.certified;
  const completed=!!row?.completed;
  const pct=Number(row?.percent||0);

  if(certified) return{label:"Review",toModule:true};
  if(completed) return{label:"Assessment",toAssessment:true};
  if(pct>0) return{label:"Continue",toModule:true};
  return{label:"Start",toModule:true};
}

export default function ProOnboarding(){
  const navigate=useNavigate();
  const location=useLocation();

  const [loading,setLoading]=useState(true);
  const [status,setStatus]=useState(null);
  const [progress,setProgress]=useState([]);
  const [stepCounts,setStepCounts]=useState(new Map());
  const [err,setErr]=useState("");
  const [introOpen,setIntroOpen]=useState(false);

  const inflightRef=useRef(false);

  const load=useCallback(async(opts={})=>{
    const silent=!!opts?.silent;
    const force=!!opts?.force;

    if(inflightRef.current&&!force) return;
    inflightRef.current=true;

    if(!silent){
      setLoading(true);
      setErr("");
    }

    try{
      const uid=await getUid();
      if(!uid){
        const msg="Missing session.";
        setErr(msg);
        if(!silent) setLoading(false);
        return;
      }

      await ensureStatus(uid);
      await ensureProgressRows(uid,REQUIRED_KEYS);

      const [s,p,sc]=await Promise.all([
        fetchStatus(uid),
        fetchProgress(uid),
        fetchStepCounts(REQUIRED_KEYS),
      ]);

      setStatus(s);
      setProgress(p);
      setStepCounts(sc);

      if(!silent) setLoading(false);

      try{
        const k="dx_proacademy_intro_v2";
        const seen=localStorage.getItem(k)==="1";
        if(!seen&&!s?.training_completed){
          setIntroOpen(true);
        }
      }catch{}
    }catch(e){
      const msg=e?.message||"Failed to load Academy";
      setErr(msg);
      if(!silent) toast.error(msg);
      if(!silent) setLoading(false);
    }finally{
      inflightRef.current=false;
    }
  },[]);

  // ✅ Always re-fetch when returning to /academy (route key / search changes)
  useEffect(()=>{
    load();
  },[load,location.key,location.search]);

  // ✅ Primary training refresh signal (Assessment/Module should dispatch this)
  useEffect(()=>{
    const onTraining=()=>load({silent:true,force:true});
    window.addEventListener("dx-training-refresh",onTraining);
    return()=>window.removeEventListener("dx-training-refresh",onTraining);
  },[load]);

  // ✅ Optional: keep overview in sync with your existing events too
  useEffect(()=>{
    const onAcl=()=>load({silent:true});
    const onSub=()=>load({silent:true});
    window.addEventListener("dx-acl-refresh",onAcl);
    window.addEventListener("dx-subscription-refresh",onSub);
    return()=>{
      window.removeEventListener("dx-acl-refresh",onAcl);
      window.removeEventListener("dx-subscription-refresh",onSub);
    };
  },[load]);

  const map=useMemo(()=>{
    const m=new Map();
    for(const row of (progress||[])) m.set(String(row.module_key),row);
    return m;
  },[progress]);

  const certifiedCount=useMemo(()=>{
    let c=0;
    for(const k of REQUIRED_KEYS){
      if(map.get(k)?.certified) c+=1;
    }
    return c;
  },[map]);

  const overallPercent=useMemo(()=>{
    if(!REQUIRED_KEYS.length) return 0;
    let sum=0;
    for(const k of REQUIRED_KEYS){
      sum+=Number(map.get(k)?.percent||0);
    }
    return Math.round(sum/REQUIRED_KEYS.length);
  },[map]);

  const allCertified=certifiedCount===REQUIRED_KEYS.length;

  const canGenerateFinal=!status?.training_completed&&allCertified;
  const canViewFinal=!!status?.training_completed;
  const trainingIncomplete=!status?.training_completed;

  const firstActionTarget=useMemo(()=>{
    for(const k of REQUIRED_KEYS){
      const row=map.get(k)||{};
      if(!row?.certified){
        if(row?.completed) return{to:`/academy/${k}/assessment`,label:"Continue to the next assessment"};
        return{to:`/academy/${k}`,label:"Start the next module"};
      }
    }
    return{to:"/academy/certificate",label:"View your certificate"};
  },[map]);

  const closeIntro=useCallback(()=>{
    setIntroOpen(false);
    try{localStorage.setItem("dx_proacademy_intro_v2","1");}catch{}
  },[]);

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Pro Academy"/>

      <InlineModal
        open={introOpen}
        title="Pro Academy: required before Pro workflows"
        subtitle="Think of this as a GMP-style qualification. Once you’re certified, Pro stays unlocked on this account."
        onClose={closeIntro}
        secondary={{label:"Got it",onClick:closeIntro,icon:<Info className="h-4 w-4"/>}}
        primary={{label:firstActionTarget.label,onClick:()=>{closeIntro();navigate(firstActionTarget.to);},icon:<ArrowRight className="h-4 w-4"/>}}
      >
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Qualification flow</div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-700"/>
                <div className="text-sm font-semibold text-slate-900">1) Learn</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                Work through short, guided steps. Some steps include quick knowledge checks.
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-emerald-700"/>
                <div className="text-sm font-semibold text-slate-900">2) Assess</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                Pass the module assessment (≥80%) to receive certification for that topic.
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-blue-700"/>
                <div className="text-sm font-semibold text-slate-900">3) Certify all required topics</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                Certification is required across all listed modules to proceed to the final step.
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-emerald-700"/>
                <div className="text-sm font-semibold text-slate-900">4) Issue the final certificate</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                Once the final certificate is issued, Pro access is permanently enabled for this account.
              </div>
            </div>
          </div>

          <div className="mt-3 text-[12px] text-slate-600 leading-6">
            GMP note: your step progress, assessments, and certifications are recorded automatically as training evidence.
          </div>
        </div>
      </InlineModal>

      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl"/>
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-80 w-80 rounded-full bg-indigo-400/20 blur-3xl"/>

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">
          <div className="flex flex-col gap-6">
            <div className="rounded-3xl border border-slate-200/70 bg-white/70 shadow-xl backdrop-blur p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                <div className="h-12 w-12 rounded-2xl bg-blue-50 grid place-items-center">
                  <GraduationCap className="h-6 w-6 text-blue-700"/>
                </div>

                <div className="flex-1">
                  <div className="text-2xl font-semibold text-slate-900">DigitizerX Pro Certification</div>
                  <div className="mt-2 text-sm text-slate-600 leading-6">
                    Complete each module step-by-step and pass each assessment (≥80%).
                    When every required module is <b>Certified</b>, you can issue the final certificate to unlock Pro access.
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className={pill("progress")}>
                      <BarChart3 className="h-4 w-4"/>
                      Overall: <b>{overallPercent}%</b>
                    </span>

                    <span className={pill(allCertified?"done":"progress")}>
                      <ShieldCheck className="h-4 w-4"/>
                      Certified: <b>{certifiedCount}/{REQUIRED_KEYS.length}</b>
                    </span>

                    {canViewFinal?(
                      <span className={pill("done")}>
                        <CheckCircle2 className="h-4 w-4"/>
                        Certificate issued • Score <b>{status?.final_score??"-"}</b>
                      </span>
                    ):(
                      <span className={pill(canGenerateFinal?"progress":"locked")}>
                        {canGenerateFinal?<FileText className="h-4 w-4"/>:<Lock className="h-4 w-4"/>}
                        Final Certificate {canGenerateFinal?"Ready":"Locked"}
                      </span>
                    )}
                  </div>

                  {!canViewFinal?(
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-start gap-2">
                        <Info className="h-4 w-4 text-blue-700 mt-0.5"/>
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Why this is required</div>
                          <div className="mt-1 text-sm text-slate-700 leading-6">
                            Pro workflows are unlocked only after qualification is completed. This ensures consistent, inspection-ready use—like operator qualification in a GMP facility.
                          </div>
                          <button
                            type="button"
                            onClick={()=>setIntroOpen(true)}
                            className="mt-2 inline-flex items-center gap-2 text-sm text-blue-700 underline underline-offset-4 hover:text-blue-800"
                          >
                            View the qualification flow <ArrowRight className="h-4 w-4"/>
                          </button>
                        </div>
                      </div>
                    </div>
                  ):null}
                </div>

                <button
                  type="button"
                  onClick={()=>load({force:true})}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
                >
                  <RefreshCw className="h-4 w-4"/> Refresh
                </button>
              </div>

              {err?(
                <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {err}
                </div>
              ):null}
            </div>

            {trainingIncomplete?(
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
                <div className="text-sm font-semibold text-amber-900">
                  Pro Academy training required
                </div>
                <div className="text-sm text-amber-800 mt-1 leading-6">
                  Your Pro subscription is active. Complete the required Pro Academy training before accessing modules and submodules.
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={()=>{
                      const target=firstActionTarget?.to||"/academy/gmp";
                      navigate(target);
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                  >
                    Start required training <ArrowRight className="h-4 w-4"/>
                  </button>

                  <button
                    type="button"
                    onClick={()=>setIntroOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm text-amber-900 hover:bg-amber-100"
                  >
                    View training flow <Info className="h-4 w-4"/>
                  </button>
                </div>
              </div>
            ):null}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                {REQUIRED_KEYS.map((k)=>{
                  const row=map.get(k)||{};
                  const pct=Number(row.percent||0);
                  const st=deriveStatusRow(row);
                  const action=getPrimaryAction(row);

                  const stepsTotal=Number(stepCounts.get(k)||0);
                  const eta=ETA_FALLBACK[k]||60;

                  return(
                    <div key={k} className="rounded-2xl border border-slate-200/70 bg-white/70 shadow backdrop-blur p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className="text-lg font-semibold text-slate-900">{TITLE_MAP[k]||k}</div>

                            <span className={pill(st.type)}>
                              {st.label==="Certified"
                                ?<ShieldCheck className="h-4 w-4"/>
                                :st.label==="Completed"
                                  ?<CheckCircle2 className="h-4 w-4"/>
                                  :<BarChart3 className="h-4 w-4"/>
                              }
                              {st.label}
                            </span>

                            <span className={pill("progress")}>
                              <Clock className="h-4 w-4"/> {eta} min
                            </span>

                            <span className={pill("progress")}>
                              Steps <b>{stepsTotal||"-"}</b>
                            </span>
                          </div>

                          <div className="mt-1 text-sm text-slate-600">{DESC_MAP[k]||""}</div>

                          <div className="mt-4">
                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full bg-blue-600" style={{width:`${pct}%`}}/>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={()=>{
                            if(action.toAssessment) navigate(`/academy/${k}/assessment`);
                            else navigate(`/academy/${k}`);
                          }}
                          className={cx(
                            "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                            action.toAssessment
                              ?"bg-emerald-600 text-white hover:bg-emerald-700"
                              :"bg-blue-600 text-white hover:bg-blue-700"
                          )}
                        >
                          {action.label} <ArrowRight className="h-4 w-4"/>
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Progress: <b className="text-slate-700">{pct}%</b></span>
                        <span>
                          {row?.completed&&!row?.certified
                            ?"Assessment available"
                            :row?.certified
                              ?"Certified"
                              :"Assessment unlocks after the final step"
                          }
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-4">
                {trainingIncomplete?(
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 shadow backdrop-blur p-5">
                    <div className="text-base font-semibold text-amber-900">
                      Required before dashboard access
                    </div>

                    <div className="mt-3 space-y-2 text-sm text-amber-900">
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5">1.</span>
                        <span>Complete orientation</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5">2.</span>
                        <span>Complete module navigation basics</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5">3.</span>
                        <span>Complete guided learning overview</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5">4.</span>
                        <span>Mark training complete by finishing all required certifications</span>
                      </div>
                    </div>

                    <div className="mt-4 text-xs text-amber-800 leading-5">
                      Modules and submodules remain locked until this qualification is completed.
                    </div>
                  </div>
                ):null}

                <div className="rounded-2xl border border-slate-200/70 bg-white/70 shadow backdrop-blur p-5">
                  <div className="text-base font-semibold text-slate-900">Final Certificate</div>
                  <div className="mt-2 text-sm text-slate-600">
                    Available after all required modules are <b>Certified</b>.
                  </div>

                  <div className="mt-4">
                    {canViewFinal?(
                      <button
                        type="button"
                        onClick={()=>navigate("/academy/certificate")}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm hover:bg-emerald-700"
                      >
                        View certificate <ArrowRight className="h-4 w-4"/>
                      </button>
                    ):(
                      <button
                        type="button"
                        disabled={!canGenerateFinal}
                        onClick={()=>navigate("/academy/certificate")}
                        className={cx(
                          "w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                          canGenerateFinal
                            ?"bg-blue-600 text-white hover:bg-blue-700"
                            :"bg-slate-100 text-slate-500 cursor-not-allowed"
                        )}
                      >
                        Issue final certificate <ArrowRight className="h-4 w-4"/>
                      </button>
                    )}
                  </div>

                  {!allCertified&&!canViewFinal?(
                    <div className="mt-3 text-xs text-slate-500">
                      Complete certification for each required module to proceed.
                    </div>
                  ):null}
                </div>

                <div className="rounded-2xl border border-slate-200/70 bg-white/70 shadow backdrop-blur p-5">
                  <div className="text-base font-semibold text-slate-900">Navigation</div>

                  {trainingIncomplete?(
                    <button
                      type="button"
                      onClick={()=>{
                        const target=firstActionTarget?.to||"/academy/gmp";
                        navigate(target);
                      }}
                      className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
                    >
                      Continue required training <ArrowRight className="h-4 w-4"/>
                    </button>
                  ):(
                    <Link
                      to="/dashboard"
                      className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
                    >
                      Back to dashboard <ArrowRight className="h-4 w-4"/>
                    </Link>
                  )}

                  <div className="mt-3 text-xs text-slate-500">
                    Pro access will remain locked until qualification is completed.
                  </div>
                </div>
              </div>
            </div>

            {loading?(
              <div className="text-xs text-slate-500">Loading progress…</div>
            ):null}
          </div>
        </div>
      </div>
    </div>
  );
}