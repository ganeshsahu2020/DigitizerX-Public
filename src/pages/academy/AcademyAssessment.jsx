// src/pages/academy/AcademyAssessment.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import {useNavigate,useParams,Link}from"react-router-dom";
import {ArrowLeft,ArrowRight,CheckCircle2,Loader2,AlertTriangle,Award,RefreshCw}from"lucide-react";
import toast from"react-hot-toast";

import PublicHeader from"../../components/public/PublicHeader";
import {supabase}from"../../utils/supabaseClient";

const cx=(...a)=>a.filter(Boolean).join(" ");
const PASS_SCORE=80;

// ✅ Keep in sync with your pro_training_progress module_key check constraint
const REQUIRED_MODULES=["gmp","alcoa","gamp5","csv","part11","gdp","gxp"];

async function getUid(){
  const {data:{session}={}}=await supabase.auth.getSession();
  return session?.user?.id||null;
}

async function fetchProgress(uid,moduleKey){
  const {data,error}=await supabase
    .from("pro_training_progress")
    .select("module_key,completed,percent,certified,certified_at,completed_at")
    .eq("user_id",uid)
    .eq("module_key",moduleKey)
    .maybeSingle();
  if(error) throw error;
  return data||null;
}

async function countAttemptsForModule(uid,moduleKey){
  const {count,error}=await supabase
    .from("pro_training_attempts")
    .select("*",{count:"exact",head:true})
    .eq("user_id",uid)
    .eq("module_key",moduleKey);
  if(error) throw error;
  return Number(count||0);
}

async function fetchQuestions(moduleKey){
  const {data,error}=await supabase
    .from("pro_training_questions")
    .select("id,module_key,prompt,options,correct_index,rationale")
    .eq("module_key",moduleKey)
    .eq("active",true);
  if(error) throw error;
  return data||[];
}

async function insertAttempt({uid,moduleKey,attemptNo,score,passed,answers}){
  const {error}=await supabase
    .from("pro_training_attempts")
    .insert({
      user_id:uid,
      module_key:moduleKey,
      attempt_no:attemptNo,
      score,
      passed,
      answers,
    });
  if(error) throw error;
}

async function certifyModule({uid,moduleKey}){
  const now=new Date().toISOString();

  const {error}=await supabase
    .from("pro_training_progress")
    .upsert({
      user_id:uid,
      module_key:moduleKey,
      certified:true,
      certified_at:now,
      updated_at:now,
      percent:100,
      completed:true,
      completed_at:now,
    },{onConflict:"user_id,module_key"});
  if(error) throw error;
}

async function fetchAllProgress(uid){
  const {data,error}=await supabase
    .from("pro_training_progress")
    .select("module_key,certified")
    .eq("user_id",uid)
    .in("module_key",REQUIRED_MODULES);
  if(error) throw error;
  return data||[];
}

async function fetchAttemptsForReadiness(uid){
  const {data,error}=await supabase
    .from("pro_training_attempts")
    .select("module_key,score,passed,attempt_no,created_at")
    .eq("user_id",uid)
    .in("module_key",REQUIRED_MODULES);
  if(error) throw error;
  return data||[];
}

function computeFinalReadiness({attempts}){
  const rows=Array.isArray(attempts)?attempts:[];
  const required=new Set(REQUIRED_MODULES);

  let failCount=0;
  for(const r of rows){
    const mk=String(r?.module_key||"");
    if(!required.has(mk)) continue;
    if(r?.passed===false) failCount+=1;
  }

  const latestPassed=new Map();
  const sorted=[...rows].sort((a,b)=>{
    const da=new Date(a?.created_at||0).getTime();
    const db=new Date(b?.created_at||0).getTime();
    return da-db;
  });

  for(const r of sorted){
    const mk=String(r?.module_key||"");
    if(!required.has(mk)) continue;
    if(r?.passed!==true) continue;
    latestPassed.set(mk,Number(r?.score||0));
  }

  let sum=0;
  let n=0;
  for(const mk of REQUIRED_MODULES){
    if(latestPassed.has(mk)){
      sum+=Number(latestPassed.get(mk)||0);
      n+=1;
    }
  }

  const knowledgeAvg=n?Math.round(sum/n):0;
  const discipline=Math.max(60,100-(failCount*10));
  const readiness=Math.round((0.75*knowledgeAvg)+(0.25*discipline));

  return{knowledgeAvg,discipline,readiness,failCount};
}

async function finalizeCertificateIfEligible(uid){
  const progress=await fetchAllProgress(uid);
  const map=new Map();
  for(const r of (progress||[])){
    map.set(String(r.module_key),!!r.certified);
  }

  const allCertified=REQUIRED_MODULES.every((k)=>map.get(k)===true);
  if(!allCertified) return{issued:false,allCertified:false};

  const attempts=await fetchAttemptsForReadiness(uid);
  const {knowledgeAvg,discipline,readiness,failCount}=computeFinalReadiness({attempts});

  const now=new Date().toISOString();
  const {error}=await supabase
    .from("pro_training_status")
    .upsert({
      user_id:uid,
      training_completed:true,
      final_score:readiness,
      completed_at:now,
      updated_at:now,
    },{onConflict:"user_id"});
  if(error) throw error;

  return{issued:true,allCertified:true,knowledgeAvg,discipline,readiness,failCount};
}

function getQuizCount({poolSize}){
  const n=Number(poolSize||0);
  if(n<=0) return 0;
  if(n<=15) return n;
  if(n<=25) return 15;
  return 20;
}

function buildQuiz(pool,count){
  const list=[...(pool||[])];

  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    const tmp=list[i];
    list[i]=list[j];
    list[j]=tmp;
  }

  return list.slice(0,Math.min(count,list.length));
}

export default function AcademyAssessment(){
  const navigate=useNavigate();
  const {moduleKey}=useParams();
  const mk=String(moduleKey||"").trim().toLowerCase();

  const [loading,setLoading]=useState(true);
  const [progress,setProgress]=useState(null);
  const [attemptsCount,setAttemptsCount]=useState(0);

  const [pool,setPool]=useState([]);
  const [quiz,setQuiz]=useState([]);
  const [answers,setAnswers]=useState(()=>Object.create(null));
  const [submitting,setSubmitting]=useState(false);

  const [review,setReview]=useState(null);
  const [lastIssued,setLastIssued]=useState(null);

  const load=useCallback(async()=>{
    setLoading(true);
    setReview(null);
    setLastIssued(null);

    try{
      if(!REQUIRED_MODULES.includes(mk)){
        setLoading(false);
        return;
      }

      const uid=await getUid();
      if(!uid) throw new Error("Missing session");

      const [p,a,q]=await Promise.all([
        fetchProgress(uid,mk),
        countAttemptsForModule(uid,mk),
        fetchQuestions(mk),
      ]);

      setProgress(p);
      setAttemptsCount(a);
      setPool(q);

      const cnt=getQuizCount({poolSize:q.length});
      const pick=buildQuiz(q,cnt);
      setQuiz(pick);

      setAnswers(Object.create(null));
      setLoading(false);
    }catch(e){
      toast.error(e?.message||"Failed to load assessment");
      setLoading(false);
    }
  },[mk]);

  useEffect(()=>{load();},[load]);

  const moduleUnlocked=!!progress?.completed;
  const alreadyCertified=!!progress?.certified;

  const unansweredCount=useMemo(()=>{
    let n=0;
    for(const q of quiz){
      const v=answers[q.id];
      if(v===null||v===undefined) n+=1;
    }
    return n;
  },[answers,quiz]);

  const score=useMemo(()=>{
    if(!quiz.length) return 0;
    let correct=0;
    for(const q of quiz){
      if(answers[q.id]===q.correct_index) correct+=1;
    }
    return Math.round((correct/quiz.length)*100);
  },[answers,quiz]);

  const buildWeakAreas=useCallback(()=>{
    const wrong=[];
    for(const q of quiz){
      const sel=answers[q.id];
      if(sel!==q.correct_index){
        wrong.push({
          id:q.id,
          prompt:q.prompt,
          selected:sel??null,
          correct:q.correct_index,
          options:Array.isArray(q.options)?q.options:[],
          rationale:q.rationale||"",
        });
      }
    }
    return wrong;
  },[answers,quiz]);

  const retake=useCallback(()=>{
    const cnt=getQuizCount({poolSize:pool.length});
    const pick=buildQuiz(pool,cnt);
    setQuiz(pick);
    setAnswers(Object.create(null));
    setReview(null);
    setLastIssued(null);
    try{window.scrollTo({top:0,behavior:"smooth"});}catch{}
  },[pool]);

  // ✅ PATCH: emit training refresh + force remount of /academy overview
  const submit=useCallback(async()=>{
    setSubmitting(true);

    try{
      const uid=await getUid();
      if(!uid) throw new Error("Missing session");
      if(!moduleUnlocked) throw new Error("Complete all steps first to unlock assessment.");
      if(alreadyCertified) throw new Error("Module already certified.");
      if(!quiz.length) throw new Error("No questions available for this module yet.");
      if(unansweredCount>0) throw new Error(`Answer all questions first (${unansweredCount} unanswered).`);

      const attemptNo=(attemptsCount||0)+1;
      const passed=score>=PASS_SCORE;

      const payloadAnswers={};
      for(const q of quiz){
        payloadAnswers[q.id]={
          selected:answers[q.id]??null,
          correct:q.correct_index,
          prompt:q.prompt,
          rationale:q.rationale||null,
        };
      }

      await insertAttempt({uid,moduleKey:mk,attemptNo,score,passed,answers:payloadAnswers});

      if(passed){
        await certifyModule({uid,moduleKey:mk});

        try{window.dispatchEvent(new Event("dx-training-refresh"));}catch{}

        const p=await fetchProgress(uid,mk);
        setProgress(p);

        const issued=await finalizeCertificateIfEligible(uid);
        setLastIssued(issued);

        // ✅ force any listeners to re-check immediately
        try{window.dispatchEvent(new Event("dx-training-refresh"));}catch{}
        try{window.dispatchEvent(new Event("dx-acl-refresh"));}catch{}
        try{window.dispatchEvent(new Event("dx-subscription-refresh"));}catch{}

        const ts=Date.now();

        if(issued?.issued){
          toast.success(`Module certified. Final certificate issued (Readiness ${issued.readiness}%). Redirecting…`);
          navigate("/guard",{replace:true,state:{from:"/dashboard",ts}});
        }else{
          toast.success("Module certified. Continue to the next module.");
          navigate(`/academy?ts=${ts}`,{replace:true});
        }

        setSubmitting(false);
        return;
      }

      setAttemptsCount(attemptNo);
      const wrong=buildWeakAreas();
      setReview({wrong,score});

      toast.error(`Not passed. Score ${score}%. Minimum ${PASS_SCORE}%.`);
      setSubmitting(false);
    }catch(e){
      toast.error(e?.message||"Submit failed");
      setSubmitting(false);
    }
  },[
    mk,
    answers,
    quiz,
    attemptsCount,
    score,
    moduleUnlocked,
    alreadyCertified,
    navigate,
    buildWeakAreas,
    unansweredCount
  ]);

  const retakeLabel=useMemo(()=>{
    const cnt=getQuizCount({poolSize:pool.length});
    return `Retake (new ${cnt} question${cnt===1?"":"s"})`;
  },[pool]);

  if(loading){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6 flex items-center gap-2 text-slate-700">
            <Loader2 className="h-5 w-5 animate-spin"/>
            <span className="text-sm">Loading assessment…</span>
          </div>
        </div>
      </div>
    );
  }

  if(!REQUIRED_MODULES.includes(mk)){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6">
            <div className="text-lg font-semibold text-slate-900">Invalid module</div>
            <div className="mt-2 text-sm text-slate-600">
              Unknown module key: <b>{String(moduleKey)}</b>
            </div>
            <div className="mt-4 flex gap-2">
              <Link to="/academy" className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white">
                <ArrowLeft className="h-4 w-4"/> Back to Academy
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if(alreadyCertified){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6">
            <div className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600"/> Module already certified
            </div>
            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              <Link to={`/academy/${mk}`} className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white">
                <ArrowLeft className="h-4 w-4"/> Back to Module
              </Link>
              <Link to="/academy" className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700">
                Academy <ArrowRight className="h-4 w-4"/>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if(!moduleUnlocked){
    return(
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
        <PublicHeader badge="Pro Academy"/>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
          <div className="rounded-2xl border bg-white p-6">
            <div className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600"/> Assessment locked
            </div>
            <div className="mt-2 text-sm text-slate-600">
              Complete all steps for <b>{mk}</b> first.
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={()=>navigate(`/academy/${mk}`)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
              >
                <ArrowLeft className="h-4 w-4"/> Back to Module
              </button>
              <Link
                to="/academy"
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
              >
                Academy <ArrowRight className="h-4 w-4"/>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const submitDisabled=submitting||unansweredCount>0;

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Pro Academy"/>
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
        <div className="rounded-2xl border bg-white/80 backdrop-blur p-6 shadow">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xl font-semibold text-slate-900">{mk.toUpperCase()} Assessment</div>
              <div className="mt-2 text-sm text-slate-600">
                {quiz.length} questions • Pass: <b>{PASS_SCORE}%</b> • Attempts: <b>{attemptsCount}</b>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={retake}
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
                title="Re-randomize questions"
              >
                <RefreshCw className="h-4 w-4"/> Retake set
              </button>

              <Link to="/academy" className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white">
                <ArrowLeft className="h-4 w-4"/> Academy
              </Link>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="text-sm text-slate-700">
              Current Score: <b>{score}%</b>
              {unansweredCount>0?(
                <span className="ml-2 text-xs text-amber-700">• {unansweredCount} unanswered</span>
              ):null}
            </div>
            <div className={cx(
              "text-xs px-3 py-1 rounded-full border w-fit",
              score>=PASS_SCORE?"bg-emerald-50 text-emerald-700 border-emerald-200":"bg-amber-50 text-amber-800 border-amber-200"
            )}>
              {score>=PASS_SCORE?"Pass threshold met":"Below pass threshold"}
            </div>
          </div>

          {review?.wrong?.length?(
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="text-sm font-semibold text-amber-900">Weak areas (review)</div>
              <div className="mt-1 text-xs text-amber-900/80">
                You missed <b>{review.wrong.length}</b> question(s). Review the rationale and retake.
              </div>

              <div className="mt-4 space-y-3">
                {review.wrong.slice(0,8).map((w,idx)=>{
                  const opts=Array.isArray(w.options)?w.options:[];
                  const selLabel=(w.selected===null||w.selected===undefined)?"(no answer)":(opts[w.selected]??`Option ${w.selected+1}`);
                  const corLabel=opts[w.correct]??`Option ${w.correct+1}`;

                  return(
                    <div key={w.id} className="rounded-xl border border-amber-200 bg-white p-4">
                      <div className="text-sm font-semibold text-slate-900">{idx+1}. {w.prompt}</div>
                      <div className="mt-2 text-xs text-slate-700">
                        Your answer: <b>{selLabel}</b> • Correct: <b>{corLabel}</b>
                      </div>
                      {w.rationale?(
                        <div className="mt-2 text-xs text-slate-600 leading-5">{w.rationale}</div>
                      ):null}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={retake}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm hover:bg-blue-700"
              >
                <RefreshCw className="h-4 w-4"/> {retakeLabel}
              </button>
            </div>
          ):null}

          <div className="mt-6 space-y-4">
            {quiz.map((q,i)=>{
              const selected=answers[q.id];
              const opts=Array.isArray(q.options)?q.options:[];

              return(
                <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="text-sm font-semibold text-slate-900">
                    {i+1}. {q.prompt}
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {opts.map((opt,idx)=>(
                      <button
                        key={`${q.id}_${idx}`}
                        type="button"
                        onClick={()=>setAnswers((prev)=>({...prev,[q.id]:idx}))}
                        className={cx(
                          "text-left rounded-xl border px-3 py-2 text-sm",
                          selected===idx
                            ?"border-blue-300 bg-blue-50 text-blue-900"
                            :"border-slate-200 hover:bg-slate-50"
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-between">
            <button
              type="button"
              onClick={()=>navigate(`/academy/${mk}`)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4"/> Back to Module
            </button>

            <button
              type="button"
              disabled={submitDisabled}
              onClick={submit}
              className={cx(
                "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm",
                submitDisabled?"bg-slate-200 text-slate-600 cursor-not-allowed":"bg-emerald-600 text-white hover:bg-emerald-700"
              )}
              title={unansweredCount>0?`Answer all questions first (${unansweredCount} unanswered)`:""}
            >
              {submitting?<><Loader2 className="h-4 w-4 animate-spin"/> Submitting…</>:<><Award className="h-4 w-4"/> Submit</>}
            </button>
          </div>

          <div className="mt-4 text-[11px] text-slate-500">
            Randomized from <code className="px-1 py-0.5 rounded bg-slate-100">pro_training_questions</code> for module_key <b>{mk}</b>.
            Final certificate is issued only after all modules are certified.
          </div>

          {lastIssued?.issued?(
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4"/>
              Final certificate issued • Readiness <b>{lastIssued.readiness}%</b>
            </div>
          ):null}
        </div>
      </div>
    </div>
  );
}