// src/pages/academy/AcademyModule.jsx
// ✅ FIXED: Progress is never overwritten on mount.
// - ensureProgress() changed to "insert-missing-only" (ignoreDuplicates:true)
// - No other "defaults upsert" runs on mount
// - Emits dx-training-refresh whenever step progress is saved (so ProOnboarding updates instantly)

import React,{useEffect,useMemo,useState,useCallback}from"react";
import {useNavigate,useParams,Link}from"react-router-dom";
import {ArrowLeft,ArrowRight,CheckCircle2,ShieldCheck,Loader2,Lock,FileText,AlertTriangle,Info,ClipboardCheck,BookOpen}from"lucide-react";
import toast from"react-hot-toast";
import ReactMarkdown from"react-markdown";
import remarkGfm from"remark-gfm";

import PublicHeader from"../../components/public/PublicHeader";
import {supabase}from"../../utils/supabaseClient";


const cx=(...a)=>a.filter(Boolean).join(" ");

async function getUid(){
  const {data:{session}={}}=await supabase.auth.getSession();
  return session?.user?.id||null;
}

async function fetchSteps(moduleKey){
  const {data,error}=await supabase
    .from("pro_training_steps")
    .select("id,module_key,step_no,title,content_md,media_url,required,quiz_check,active,updated_at")
    .eq("module_key",moduleKey)
    .eq("active",true)
    .order("step_no",{ascending:true});
  if(error) throw error;
  return data||[];
}

// ✅ Only insert missing progress rows; never overwrite existing progress
async function ensureProgressRow(uid,moduleKey){
  const row={
    user_id:uid,
    module_key:moduleKey,
    percent:0,
    completed:false,
    current_step:1,
    completed_steps:[],
    certified:false,
    certified_at:null,
  };

  const {error}=await supabase
    .from("pro_training_progress")
    .upsert([row],{
      onConflict:"user_id,module_key",
      ignoreDuplicates:true,
    });

  if(error) throw error;
}

async function fetchProgress(uid,moduleKey){
  const {data,error}=await supabase
    .from("pro_training_progress")
    .select("module_key,percent,completed,completed_at,updated_at,current_step,completed_steps,certified,certified_at")
    .eq("user_id",uid)
    .eq("module_key",moduleKey)
    .maybeSingle();
  if(error) throw error;
  return data||null;
}

async function saveProgress(uid,moduleKey,patch){
  if(!uid) throw new Error("Missing session");
  const payload={
    user_id:uid,
    module_key:moduleKey,
    updated_at:new Date().toISOString(),
    ...patch,
  };
  const {error}=await supabase
    .from("pro_training_progress")
    .upsert(payload,{onConflict:"user_id,module_key"});
  if(error) throw error;
}

function toSet(arr){
  const s=new Set();
  for(const v of (Array.isArray(arr)?arr:[])){
    const n=Number(v);
    if(Number.isFinite(n)) s.add(n);
  }
  return s;
}

const mdComponents={
  h1:(p)=><h1 className="mt-4 mb-2 text-xl font-semibold text-slate-900"{...p}/>,
  h2:(p)=><h2 className="mt-4 mb-2 text-lg font-semibold text-slate-900"{...p}/>,
  h3:(p)=><h3 className="mt-4 mb-2 text-base font-semibold text-slate-900"{...p}/>,
  p:(p)=><p className="my-2 text-sm text-slate-700 leading-7"{...p}/>,
  strong:(p)=><strong className="font-semibold text-slate-900"{...p}/>,
  em:(p)=><em className="italic text-slate-800"{...p}/>,
  ul:(p)=><ul className="my-2 ml-5 list-disc space-y-1 text-sm text-slate-700"{...p}/>,
  ol:(p)=><ol className="my-2 ml-5 list-decimal space-y-1 text-sm text-slate-700"{...p}/>,
  li:(p)=><li className="leading-7"{...p}/>,
  a:(p)=><a className="text-blue-700 underline underline-offset-2 hover:text-blue-800"{...p}/>,
  blockquote:(p)=><blockquote className="my-3 border-l-4 border-slate-200 pl-4 text-slate-700"{...p}/>,
  code:(p)=><code className="rounded bg-slate-100 px-1 py-0.5 text-[12px] text-slate-800"{...p}/>,
};

function GMPCallout({kind,title,children}){
  const meta=useMemo(()=>{
    const k=String(kind||"note").toLowerCase();
    if(k==="inspector") return{icon:Info,bar:"border-blue-200",bg:"bg-blue-50",fg:"text-blue-900",tag:"Inspector note"};
    if(k==="finding") return{icon:AlertTriangle,bar:"border-amber-200",bg:"bg-amber-50",fg:"text-amber-900",tag:"Common finding"};
    if(k==="evidence") return{icon:FileText,bar:"border-emerald-200",bg:"bg-emerald-50",fg:"text-emerald-900",tag:"Evidence tip"};
    return{icon:Info,bar:"border-slate-200",bg:"bg-slate-50",fg:"text-slate-900",tag:"Note"};
  },[kind]);

  const Icon=meta.icon;

  return(
    <div className={cx("mt-4 rounded-2xl border p-4",meta.bar,meta.bg,meta.fg)}>
      <div className="flex items-start gap-2">
        <Icon className="h-4 w-4 mt-0.5"/>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{meta.tag}</div>
          <div className="mt-0.5 text-sm font-semibold">{title||meta.tag}</div>
          <div className="mt-1 text-sm text-slate-700 leading-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

function InlineFlowCard({onOpenHelp}){
  return(
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start gap-2">
        <ClipboardCheck className="h-4 w-4 text-blue-700 mt-0.5"/>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">How completion works</div>
          <div className="mt-1 text-sm text-slate-700 leading-6">
            Move through the steps <b>in order</b>. If a step includes a knowledge check, you’ll need to pass it to continue.
            After the final step, the <b>Assessment</b> becomes available for certification.
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-slate-700 text-xs border border-slate-200">
              <BookOpen className="h-4 w-4"/> Learn step-by-step
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-slate-700 text-xs border border-slate-200">
              <FileText className="h-4 w-4"/> Assess & certify
            </span>
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex items-center gap-2 text-xs text-blue-700 underline underline-offset-4 hover:text-blue-800"
            >
              View guidance <ArrowRight className="h-4 w-4"/>
            </button>
          </div>
          <div className="mt-2 text-[12px] text-slate-600">
            Your progress is saved automatically, so you can pause and resume anytime.
          </div>
        </div>
      </div>
    </div>
  );
}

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
        aria-labelledby="module-help-title"
        onClick={(e)=>e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-2xl bg-blue-50 grid place-items-center border border-blue-100">
            <Info className="h-5 w-5 text-blue-700"/>
          </div>
          <div className="min-w-0 flex-1">
            <div id="module-help-title" className="text-lg sm:text-xl font-semibold text-slate-900">{title}</div>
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

function QuizCheckCard({qid,quiz,onPassed}){
  const prompt=String(quiz?.prompt||"Quick check");
  const choices=Array.isArray(quiz?.choices)?quiz.choices:[];
  const correctIndex=Number(quiz?.correct?.index);
  const explanation=String(quiz?.explanation||"");

  const[selected,setSelected]=useState(null);
  const[submitted,setSubmitted]=useState(false);
  const[passed,setPassed]=useState(false);

  useEffect(()=>{
    setSelected(null);
    setSubmitted(false);
    setPassed(false);
  },[qid]);

  const canSubmit=selected!==null&&selected!==undefined;

  const submit=useCallback(()=>{
    if(!canSubmit) return;
    const ok=Number(selected)===correctIndex;
    setSubmitted(true);
    setPassed(ok);
    if(ok){
      try{onPassed?.();}catch{}
    }
  },[canSubmit,selected,correctIndex,onPassed]);

  return(
    <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-blue-900/70 font-semibold">Knowledge check</div>
          <div className="mt-1 text-sm sm:text-[15px] font-semibold text-blue-950">{prompt}</div>
        </div>

        <div className={cx(
          "shrink-0 text-[11px] px-2.5 py-1 rounded-full border",
          passed?"bg-emerald-50 text-emerald-700 border-emerald-200"
            :submitted?"bg-amber-50 text-amber-800 border-amber-200"
            :"bg-white/60 text-blue-900 border-blue-200"
        )}>
          {passed?"Passed":submitted?"Try again":"Required"}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {choices.map((c,idx)=>{
          const isSel=selected===idx;
          const showCorrect=submitted&&idx===correctIndex;
          const showWrong=submitted&&isSel&&idx!==correctIndex;

          return(
            <button
              key={`${qid}_${idx}`}
              type="button"
              onClick={()=>{setSelected(idx);}}
              className={cx(
                "text-left rounded-xl border px-3 py-2.5 sm:py-3 text-sm transition",
                isSel?"border-blue-300 bg-white text-slate-900":"border-blue-200 bg-white/70 hover:bg-white",
                showCorrect?"border-emerald-300 bg-emerald-50":"",
                showWrong?"border-amber-300 bg-amber-50":""
              )}
            >
              <div className="flex items-start gap-2">
                <div className={cx(
                  "mt-0.5 h-4 w-4 rounded-full border shrink-0",
                  isSel?"border-blue-400 bg-blue-100":"border-slate-300 bg-white",
                  showCorrect?"border-emerald-400 bg-emerald-100":"",
                  showWrong?"border-amber-400 bg-amber-100":""
                )}/>
                <div className="leading-6">{String(c)}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between">
        <div className="text-[12px] text-blue-900/70">
          Select one option, then submit. You must pass to complete this step.
        </div>

        <button
          type="button"
          disabled={!canSubmit||passed}
          onClick={submit}
          className={cx(
            "inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm border",
            (!canSubmit||passed)
              ?"bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed"
              :"bg-white text-blue-900 border-blue-200 hover:bg-blue-50"
          )}
        >
          {passed?"Passed":"Submit answer"}
        </button>
      </div>

      {submitted?(
        <div className={cx(
          "mt-3 rounded-xl border px-3 py-2 text-sm",
          passed?"border-emerald-200 bg-emerald-50 text-emerald-900":"border-amber-200 bg-amber-50 text-amber-900"
        )}>
          {passed?(
            <div className="font-semibold">Correct.</div>
          ):(
            <div className="font-semibold">Not quite — try again.</div>
          )}
          {explanation?(
            <div className="mt-1 text-[13px] leading-6 text-slate-700">{explanation}</div>
          ):null}
        </div>
      ):null}
    </div>
  );
}

// ✅ Callouts: purely UI-side (no DB changes)
const CALLOUTS={
  "alcoa:1":[
    {kind:"inspector",title:"What an inspector is really assessing",body:"Whether your data can be trusted enough to support a GMP decision (release, rejection, investigation). If the record isn’t trustworthy, the decision is challenged."},
    {kind:"finding",title:"Common finding",body:"People define Data Integrity as “no one edited it.” Inspectors look broader: completeness + accuracy + consistency across the full lifecycle."},
    {kind:"evidence",title:"Evidence tip (what to show quickly)",body:"Pick one real record (log/batch step) and show: who entered it, when, any changes, and the control that prevents silent edits (audit trail / metadata)."},
  ],

  "alcoa:5":[
    {kind:"inspector",title:"Contemporaneous recording expectation",body:"Entries should be made at the time the activity happens, not at the end of shift. Inspectors look for patterns that suggest reconstruction."},
    {kind:"finding",title:"Common finding",body:"Repeated “same timestamps”, end-of-shift bulk entries, or identical handwriting across multiple operators (paper). These patterns trigger deeper DI review."},
    {kind:"evidence",title:"Evidence tip (make it audit-proof)",body:"Show how the system enforces time capture (auto timestamp), prevents overwriting, and how corrections are made (reason, who, when)."},
  ],

  "alcoa:12":[
    {kind:"inspector",title:"Audit trail review is the key",body:"Having audit trails isn’t enough. Inspectors expect periodic review with defined responsibility, frequency, and documented follow-up for anomalies."},
    {kind:"finding",title:"Common finding",body:"Audit trail enabled but never reviewed, or reviewed only during inspections. Another: shared accounts (loss of attributable actions)."},
    {kind:"evidence",title:"Evidence tip (what to keep ready)",body:"A simple audit-trail review log: period covered, reviewer, issues found (if any), and CAPA/investigation linkage. This wins confidence fast."},
  ],
};

export default function AcademyModule(){
  const navigate=useNavigate();
  const {moduleKey}=useParams();
  const mk=String(moduleKey||"").trim().toLowerCase();

  const[loading,setLoading]=useState(true);
  const[steps,setSteps]=useState([]);
  const[row,setRow]=useState(null);

  const[stepQuizPassed,setStepQuizPassed]=useState(false);
  const[helpOpen,setHelpOpen]=useState(false);

  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const uid=await getUid();
      if(!uid) throw new Error("Missing session");

      const s=await fetchSteps(mk);
      if(!s.length){
        setSteps([]);
        setRow(null);
        setLoading(false);
        return;
      }

      // ✅ will NOT overwrite existing progress
      await ensureProgressRow(uid,mk);

      const r=await fetchProgress(uid,mk);
      setSteps(s);
      setRow(r);
      setLoading(false);

      try{
        const key=`dx_academy_module_help_v1_${mk}`;
        const seen=localStorage.getItem(key)==="1";
        if(!seen&&!r?.certified){
          setHelpOpen(true);
        }
      }catch{}
    }catch(e){
      toast.error(e?.message||"Failed to load module");
      setLoading(false);
    }
  },[mk]);

  useEffect(()=>{load();},[load]);

  const total=steps.length||1;

  const completedSet=useMemo(()=>toSet(row?.completed_steps),[row]);
  const currentStep=Number(row?.current_step||1);
  const currentIndex=useMemo(()=>{
    const idx=Math.max(1,Math.min(currentStep,total))-1;
    return idx;
  },[currentStep,total]);

  const percent=useMemo(()=>{
    if(row?.completed) return 100;
    const doneCount=completedSet.size;
    return Math.min(99,Math.max(Number(row?.percent||0),Math.round((doneCount/total)*100)));
  },[row,completedSet,total]);

  const step=steps[currentIndex]||steps[0];
  const atEnd=currentIndex>=total-1;
  const moduleCompleted=!!row?.completed;

  useEffect(()=>{
    const hasQuiz=!!step?.quiz_check;
    const alreadyDone=completedSet.has(Number(step?.step_no));
    setStepQuizPassed(!hasQuiz||alreadyDone);
  },[step?.id,step?.quiz_check,step?.step_no,completedSet]);

  const callouts=useMemo(()=>{
    const key=`${mk}:${Number(step?.step_no||0)}`;
    return Array.isArray(CALLOUTS[key])?CALLOUTS[key]:[];
  },[mk,step?.step_no]);

  const closeHelp=useCallback(()=>{
    setHelpOpen(false);
    try{localStorage.setItem(`dx_academy_module_help_v1_${mk}`,"1");}catch{}
  },[mk]);

  const markStepDone=useCallback(async(stepNo,{goNext}={goNext:true})=>{
    const wasCompleted=!!row?.completed;

    try{
      const uid=await getUid();
      if(!uid) return;

      const set=new Set(completedSet);
      set.add(stepNo);

      const completedSteps=Array.from(set).sort((a,b)=>a-b);
      const doneCount=completedSteps.length;

      const isComplete=doneCount>=total;
      const pct=isComplete?100:Math.round((doneCount/total)*100);

      const nextStepNo=isComplete
        ?stepNo
        :Math.min(total,Math.max(currentStep,stepNo+1));

      await saveProgress(uid,mk,{
        completed_steps:completedSteps,
        current_step:nextStepNo,
        percent:pct,
        completed:isComplete,
        completed_at:isComplete?new Date().toISOString():null,
      });

      const r=await fetchProgress(uid,mk);
      setRow(r);

      // ✅ notify overview to re-fetch immediately
      try{window.dispatchEvent(new Event("dx-training-refresh"));}catch{}

      if(isComplete&&!wasCompleted){
        toast.success("Module completed. Assessment unlocked.");
        navigate(`/academy/${mk}/assessment`);
        return;
      }

      if(goNext&&!isComplete){
        // UI moves because current_step updated
      }
    }catch(e){
      toast.error(e?.message||"Progress save failed");
    }
  },[row,completedSet,total,currentStep,mk,navigate]);

  const goPrev=useCallback(async()=>{
    try{
      const uid=await getUid();
      if(!uid) return;

      const prevIdx=Math.max(0,currentIndex-1);
      const prevStepNo=steps[prevIdx]?.step_no||1;

      await saveProgress(uid,mk,{current_step:prevStepNo});
      const r=await fetchProgress(uid,mk);
      setRow(r);

      try{window.dispatchEvent(new Event("dx-training-refresh"));}catch{}
    }catch(e){
      toast.error(e?.message||"Failed to go back");
    }
  },[currentIndex,steps,mk]);

  if(loading){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6 flex items-center gap-2 text-slate-700">
            <Loader2 className="h-5 w-5 animate-spin"/>
            <span className="text-sm">Loading module…</span>
          </div>
        </div>
      </div>
    );
  }

  if(!steps.length){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6">
            <div className="text-lg font-semibold text-slate-900">Module not found</div>
            <div className="text-sm text-slate-600 mt-2">No steps found for: <b>{mk}</b></div>
            <button
              type="button"
              onClick={()=>navigate("/academy")}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
            >
              <ArrowLeft className="h-4 w-4"/> Back to Academy
            </button>
          </div>
        </div>
      </div>
    );
  }

  const lockedInfo=(
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 flex items-center gap-2">
      <Lock className="h-4 w-4"/>
      Steps unlock sequentially. Complete the current step to proceed.
    </div>
  );

  const hasQuiz=!!step?.quiz_check;
  const stepAlreadyDone=completedSet.has(Number(step?.step_no));
  const mustPassQuiz=hasQuiz&&!stepAlreadyDone;

  const nextDisabled=!moduleCompleted&&(mustPassQuiz&&!stepQuizPassed);

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Pro Academy"/>

      <InlineModal
        open={helpOpen}
        title="Qualification rules for this module"
        subtitle="Designed like a GMP training record: evidence is captured per step, then validated by assessment."
        onClose={closeHelp}
        secondary={{label:"Close",onClick:closeHelp,icon:<Info className="h-4 w-4"/>}}
        primary={{label:"Continue training",onClick:closeHelp,icon:<ArrowRight className="h-4 w-4"/>}}
      >
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Completion flow</div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-700"/>
                <div className="text-sm font-semibold text-slate-900">Steps are sequential</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                You must complete the current step to unlock the next one.
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-emerald-700"/>
                <div className="text-sm font-semibold text-slate-900">Knowledge checks are required</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                If a step has a check, you must pass before “Complete & Next” is enabled.
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-700"/>
                <div className="text-sm font-semibold text-slate-900">Assessment unlocks after completion</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                After the final step, the assessment opens for certification.
              </div>
            </div>

            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700"/>
                <div className="text-sm font-semibold text-slate-900">Certification is evidence</div>
              </div>
              <div className="mt-1 text-sm text-slate-600 leading-6">
                Certified modules count toward the final certificate and permanent dashboard access.
              </div>
            </div>
          </div>

          <div className="mt-3 text-[12px] text-slate-600 leading-6">
            Tip: you can leave anytime. Your current step and evidence are saved automatically.
          </div>

          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <Link
              to="/academy"
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
              onClick={()=>{closeHelp();}}
            >
              <ArrowLeft className="h-4 w-4"/> Back to Academy
            </Link>
            <button
              type="button"
              onClick={()=>{
                closeHelp();
                if(row?.completed&&!row?.certified){
                  navigate(`/academy/${mk}/assessment`);
                }
              }}
              className={cx(
                "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                (row?.completed&&!row?.certified)
                  ?"bg-emerald-600 text-white hover:bg-emerald-700"
                  :"bg-slate-100 text-slate-500 cursor-not-allowed"
              )}
              disabled={!(row?.completed&&!row?.certified)}
            >
              Start assessment <ArrowRight className="h-4 w-4"/>
            </button>
          </div>
        </div>
      </InlineModal>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
        <div className="rounded-2xl border bg-white/80 backdrop-blur p-6 shadow">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xl font-semibold text-slate-900">{mk.toUpperCase()} Module</div>
              <div className="mt-2 text-sm text-slate-600">
                Step <b>{currentIndex+1}</b> of <b>{total}</b> • Progress <b>{moduleCompleted?100:percent}%</b>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={()=>setHelpOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
              >
                <Info className="h-4 w-4"/> Guidance
              </button>

              <Link
                to="/academy"
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
              >
                <ArrowLeft className="h-4 w-4"/> Academy
              </Link>
            </div>
          </div>

          <div className="mt-4 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-blue-600" style={{width:`${moduleCompleted?100:percent}%`}}/>
          </div>

          {!row?.certified?(
            <InlineFlowCard onOpenHelp={()=>setHelpOpen(true)}/>
          ):null}

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="text-[11px] text-slate-500">Step {step.step_no}</div>
            <div className="mt-1 text-base font-semibold text-slate-900">{step.title}</div>

            <div className="mt-3">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                {step.content_md||""}
              </ReactMarkdown>
            </div>

            {step.quiz_check?(
              <QuizCheckCard
                qid={step.id}
                quiz={step.quiz_check}
                onPassed={()=>setStepQuizPassed(true)}
              />
            ):null}

            {callouts.map((c,idx)=>(
              <GMPCallout key={`${mk}_${step.step_no}_${idx}`} kind={c.kind} title={c.title}>
                {c.body}
              </GMPCallout>
            ))}
          </div>

          {!moduleCompleted?lockedInfo:null}

          {!moduleCompleted&&nextDisabled?(
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4"/>
              Complete the knowledge check (pass) to unlock “Complete & Next”.
            </div>
          ):null}

          <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-between">
            <button
              type="button"
              disabled={currentIndex<=0}
              onClick={goPrev}
              className={cx(
                "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                currentIndex<=0?"bg-slate-100 text-slate-500 cursor-not-allowed":"border hover:bg-white"
              )}
            >
              <ArrowLeft className="h-4 w-4"/> Back
            </button>

            {!atEnd?(
              <button
                type="button"
                disabled={nextDisabled}
                onClick={async()=>{
                  if(nextDisabled){
                    toast.error("Pass the knowledge check first.");
                    return;
                  }
                  await markStepDone(step.step_no);
                }}
                className={cx(
                  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                  nextDisabled?"bg-slate-200 text-slate-600 cursor-not-allowed":"bg-blue-600 text-white hover:bg-blue-700"
                )}
              >
                Complete & Next <ArrowRight className="h-4 w-4"/>
              </button>
            ):(
              <button
                type="button"
                disabled={nextDisabled}
                onClick={async()=>{
                  if(nextDisabled){
                    toast.error("Pass the knowledge check first.");
                    return;
                  }
                  await markStepDone(step.step_no,{goNext:false});
                }}
                className={cx(
                  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                  nextDisabled?"bg-slate-200 text-slate-600 cursor-not-allowed":"bg-emerald-600 text-white hover:bg-emerald-700"
                )}
              >
                <FileText className="h-4 w-4"/> Unlock assessment
              </button>
            )}
          </div>

          {moduleCompleted?(
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4"/>
              Completed. Start assessment for this module.
              <button
                type="button"
                onClick={()=>navigate(`/academy/${mk}/assessment`)}
                className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs hover:bg-emerald-700"
              >
                <FileText className="h-4 w-4"/> Start assessment
              </button>
            </div>
          ):null}

          {row?.certified?(
            <div className="mt-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600"/>
              Certified. You can review steps anytime.
            </div>
          ):null}
        </div>
      </div>
    </div>
  );
}