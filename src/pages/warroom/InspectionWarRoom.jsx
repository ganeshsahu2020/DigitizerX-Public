// src/pages/warroom/InspectionWarRoom.jsx
import React,{useEffect,useMemo,useRef,useState,useCallback}from"react";
import {useNavigate}from"react-router-dom";
import toast from"react-hot-toast";

import {supabase}from"../../utils/supabaseClient";

/* UI blocks (split, behavior unchanged) */
import ScenarioSelector from"./ScenarioSelector";
import InspectionRoom from"./InspectionRoom";
import FinalInspectionReport from"./FinalInspectionReport";
import DocumentDrilldownModal from"./DocumentDrilldownModal";

const cx=(...a)=>a.filter(Boolean).join(" ");
const safeTrim=(v)=>String(v??"").trim();

const STRICTNESS=[
  {key:"standard",label:"Standard"},
  {key:"critical",label:"Critical"},
  {key:"adversarial",label:"Adversarial"},
];

const INSPECTION_TYPES=[
  {key:"gmp",label:"GMP Routine"},
  {key:"di",label:"Data Integrity Focus"},
  {key:"part11",label:"Part 11 Focus"},
  {key:"forcause",label:"For-Cause Inspection"},
];

const SCENARIO_CATEGORIES=[
  {key:"gmp_ops",label:"GMP Operations"},
  {key:"alcoa",label:"ALCOA+ / Data Integrity"},
  {key:"equipment",label:"Equipment"},
  {key:"material",label:"Material"},
  {key:"facility",label:"Facility"},
];

/* Map your existing seed scenario module_focus='alcoa' to DI selection, without breaking DB */
const normalizeModuleFocusToKey=(module_focus)=>{
  const m=String(module_focus||"").toLowerCase();
  if(m==="alcoa"||m==="di"||m==="data_integrity") return"di";
  if(m==="part11") return"part11";
  if(m==="gmp") return"gmp";
  if(m==="forcause"||m==="for-cause") return"forcause";
  return m||"di";
};

const formatTimer=(sec)=>{
  const s=Math.max(0,Math.floor(Number(sec||0)));
  const mm=String(Math.floor(s/60)).padStart(2,"0");
  const ss=String(s%60).padStart(2,"0");
  return`${mm}:${ss}`;
};

const findingFromScore=(score)=>{
  const s=Number(score||0);
  if(s>=85) return"Inspection Closed – No Findings";
  if(s>=70) return"Minor Observation";
  if(s>=55) return"Major Observation";
  return"Critical Data Integrity Concern";
};

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

/**
 * Scoring (hidden):
 * - Response option contributes metrics: evidence, clarity, risk, confidence
 * - Evidence picks contribute sum(value)
 * - Escalation adds small modifier
 * - Weighting from scoring_weights jsonb (per question)
 * Normalized to 0..100 (quiet, non-gamified)
 */
const scoreQuestion=({pickedResponse,pickedEvidence,pickedEscalation,weights})=>{
  const w={
    evidence_weight:Number(weights?.evidence_weight??0.30),
    clarity_weight:Number(weights?.clarity_weight??0.25),
    risk_weight:Number(weights?.risk_weight??0.20),
    confidence_weight:Number(weights?.confidence_weight??0.10),
  };

  const r={
    evidence:Number(pickedResponse?.evidence??0),
    clarity:Number(pickedResponse?.clarity??0),
    risk:Number(pickedResponse?.risk??0),
    confidence:Number(pickedResponse?.confidence??0),
  };

  const evidenceSum=(pickedEvidence||[]).reduce((acc,e)=>acc+Number(e?.value??0),0);

  // Escalation realism: early escalation can reduce confidence (unless "pause for docs")
  const escKey=String(pickedEscalation||"continue");
  const escMod=escKey==="pause_docs" ? 0.6 : escKey==="request_qa"||escKey==="request_it" ? -0.4 : 0;

  const evidenceStrength=(r.evidence+(evidenceSum/3));
  const regulatoryClarity=r.clarity;
  const riskContainment=r.risk;
  const confidence=r.confidence+escMod;

  const raw=
    (evidenceStrength*w.evidence_weight)+
    (regulatoryClarity*w.clarity_weight)+
    (riskContainment*w.risk_weight)+
    (confidence*w.confidence_weight);

  const pickedTexts=(pickedEvidence||[]).map((e)=>String(e?.text||"").toLowerCase());
  const nonePicked=pickedTexts.some((t)=>t.includes("none available"));
  const respText=String(pickedResponse?.text||"").toLowerCase();
  const deflect=respText.includes("vendor")||respText.includes("it manages")||respText.includes("it should answer");

  let penalty=0;
  if(nonePicked) penalty+=1.2;
  if(deflect) penalty+=0.6;

  const normalized=clamp(((raw-(-1.5))/(6.0-(-1.5)))*100-penalty*8,0,100);
  return normalized;
};

/* Phase-2 trigger matcher */
const matchTrigger=({trigger,answerScore,responseText,evidenceTextList})=>{
  const t=trigger||{};
  const any=Array.isArray(t.any)?t.any:[];
  const resp=String(responseText||"").toLowerCase();
  const evList=(evidenceTextList||[]).map((x)=>String(x||"").toLowerCase());

  const matchRule=(r)=>{
    const type=String(r?.type||"");
    const value=r?.value;

    if(type==="score_below") return Number(answerScore)<Number(value);
    if(type==="evidence_includes") return evList.some((e)=>e.includes(String(value||"").toLowerCase()));
    if(type==="response_contains_any"){
      const arr=Array.isArray(value)?value:[];
      return arr.some((w)=>resp.includes(String(w||"").toLowerCase()));
    }
    return false;
  };

  return any.some(matchRule);
};

export default function InspectionWarRoom(){
  const nav=useNavigate();

  const [phase,setPhase]=useState("entry"); // entry | room | report
  const [loading,setLoading]=useState(false);

  const [inspectionType,setInspectionType]=useState("di");
  const [scenarioCategory,setScenarioCategory]=useState("facility");
  const [strictness,setStrictness]=useState("standard");

  const [scenario,setScenario]=useState(null);
  const [questions,setQuestions]=useState([]);
  const [qIndex,setQIndex]=useState(0);

  const [timerSec,setTimerSec]=useState(0);
  const timerRef=useRef(null);

  // Per-question selections
  const [pickedResponseIdx,setPickedResponseIdx]=useState(null);
  const [pickedEvidence,setPickedEvidence]=useState([]);
  const [pickedEscalation,setPickedEscalation]=useState("continue");

  const [answers,setAnswers]=useState([]);
  const [finalReport,setFinalReport]=useState(null);

  // Phase-2: follow-ups + docs
  const [followupsByParent,setFollowupsByParent]=useState({});
  const [docsByKey,setDocsByKey]=useState({});
  const [docOpen,setDocOpen]=useState(false);
  const [docKey,setDocKey]=useState(null);

  // Quiet follow-up cue
  const [followupCue,setFollowupCue]=useState(false);
  const cueRef=useRef(null);

  const currentQuestion=questions?.[qIndex]||null;

  const parsedOptions=useMemo(()=>{
    const ro=currentQuestion?.response_options;
    const eo=currentQuestion?.evidence_options;

    const responseOptions=Array.isArray(ro)?ro:(
      typeof ro==="string" ? (()=>{
        try{return JSON.parse(ro);}catch{return[];}
      })() : []
    );

    const evidenceOptions=Array.isArray(eo)?eo:(
      typeof eo==="string" ? (()=>{
        try{return JSON.parse(eo);}catch{return[];}
      })() : []
    );

    return{responseOptions,evidenceOptions};
  },[currentQuestion]);

  const resetPerQuestion=useCallback(()=>{
    setPickedResponseIdx(null);
    setPickedEvidence([]);
    setPickedEscalation("continue");
  },[]);

  const stopTimer=useCallback(()=>{
    try{
      if(timerRef.current){
        clearInterval(timerRef.current);
        timerRef.current=null;
      }
    }catch{}
  },[]);

  const startTimer=useCallback(()=>{
    stopTimer();
    timerRef.current=setInterval(()=>setTimerSec((s)=>s+1),1000);
  },[stopTimer]);

  useEffect(()=>{
    return()=>{
      stopTimer();
      try{
        if(cueRef.current){
          clearTimeout(cueRef.current);
          cueRef.current=null;
        }
      }catch{}
    };
  },[stopTimer]);

  const showFollowupCue=useCallback(()=>{
    try{
      setFollowupCue(true);
      if(cueRef.current) clearTimeout(cueRef.current);
      cueRef.current=setTimeout(()=>setFollowupCue(false),2200);
    }catch{}
  },[]);

  const loadScenarioAndQuestions=useCallback(async()=>{
    setLoading(true);
    try{
      const {data:sData,error:sErr}=await supabase
        .from("inspection_scenarios")
        .select("id,module_focus,strictness,scenario_category,title,description,active,created_at")
        .eq("active",true)
        .eq("strictness",strictness)
        .order("created_at",{ascending:false});

      if(sErr) throw sErr;

      const normalized=(sData||[]).filter((s)=>{
        const typeOk=normalizeModuleFocusToKey(s.module_focus)===inspectionType;
        const catOk=String(s.scenario_category||"").toLowerCase()===String(scenarioCategory||"").toLowerCase();
        return typeOk&&catOk;
      });

      if(!normalized.length){
        toast.error("No scenario found for selection.");
        setLoading(false);
        return;
      }

      const picked=normalized[0];
      setScenario(picked);

      const {data:qData,error:qErr}=await supabase
        .from("inspection_questions")
        .select("id,scenario_id,question_order,question_text,response_options,evidence_options,scoring_weights,created_at")
        .eq("scenario_id",picked.id)
        .order("question_order",{ascending:true});

      if(qErr) throw qErr;

      const {data:fData,error:fErr}=await supabase
        .from("inspection_followups")
        .select("id,scenario_id,parent_question_id,followup_order,trigger,question_text,response_options,evidence_options,scoring_weights,created_at")
        .eq("scenario_id",picked.id)
        .order("followup_order",{ascending:true});

      if(fErr) throw fErr;

      const map={};
      (fData||[]).forEach((f)=>{
        const k=f.parent_question_id;
        map[k]=map[k]||[];
        map[k].push(f);
      });
      setFollowupsByParent(map);

      const {data:dData,error:dErr}=await supabase
        .from("inspection_documents")
        .select("doc_key,title,doc_type,owner,frequency,location_hint,last_reviewed_on,inspection_ready_note,tags");

      if(dErr) throw dErr;

      const dMap={};
      (dData||[]).forEach((d)=>{
        if(d?.doc_key) dMap[d.doc_key]=d;
      });
      setDocsByKey(dMap);

      setQuestions(qData||[]);
      setQIndex(0);
      setAnswers([]);
      setFinalReport(null);
      setTimerSec(0);
      resetPerQuestion();
      setDocOpen(false);
      setDocKey(null);
      setFollowupCue(false);

      setPhase("room");
      startTimer();
    }catch(e){
      console.error(e);
      toast.error("Unable to load inspection scenario.");
    }finally{
      setLoading(false);
    }
  },[inspectionType,scenarioCategory,strictness,resetPerQuestion,startTimer]);

  const canProceed=useMemo(()=>{
    const hasResponse=pickedResponseIdx!==null&&pickedResponseIdx!==undefined;
    const evidenceCount=(pickedEvidence||[]).length;
    const hasEvidence=evidenceCount>=2&&evidenceCount<=3;
    const hasEsc=Boolean(safeTrim(pickedEscalation));
    return Boolean(hasResponse&&hasEvidence&&hasEsc);
  },[pickedResponseIdx,pickedEvidence,pickedEscalation]);

  const onToggleEvidence=useCallback((item)=>{
    setPickedEvidence((prev)=>{
      const exists=(prev||[]).some((p)=>p?.text===item?.text);
      if(exists) return(prev||[]).filter((p)=>p?.text!==item?.text);
      if((prev||[]).length>=3) return prev;
      return[...(prev||[]),item];
    });
  },[]);

  const openDoc=useCallback((k)=>{
    if(!k) return;
    if(!docsByKey?.[k]) return;
    setDocKey(k);
    setDocOpen(true);
  },[docsByKey]);

  const onCloseDoc=useCallback(()=>{
    setDocOpen(false);
    setDocKey(null);
  },[]);

  const finalizeSession=useCallback(async(answersLocal)=>{
    const perQuestion=(answersLocal||[]);
    const finalScore=perQuestion.length
      ? (perQuestion.reduce((acc,a)=>acc+Number(a?.score||0),0)/perQuestion.length)
      : 0;

    const finding=findingFromScore(finalScore);

    const breakdown={
      duration_sec:timerSec,
      question_count:perQuestion.length,
      answers:perQuestion.map((a)=>({
        question_id:a.question_id,
        question_text:a.question_text,
        response_text:a.response?.text||null,
        evidence:(a.evidence||[]).map((e)=>({text:e.text,value:e.value,doc_key:e.doc_key||null})),
        escalation:a.escalation||null,
        score:Math.round(Number(a.score||0)),
        _type:a._type||"base",
        _parent_question_id:a._parent_question_id||null,
      })),
    };

    setFinalReport({
      final_score:Math.round(finalScore),
      finding_level:finding,
      breakdown,
    });

    try{
      const {data:{user}}=await supabase.auth.getUser();
      if(user?.id&&scenario?.id){
        await supabase
          .from("inspection_results")
          .insert([{
            user_id:user.id,
            scenario_id:scenario.id,
            final_score:Math.round(finalScore),
            finding_level:finding,
            breakdown,
          }]);
      }
    }catch(e){
      console.warn("inspection_results insert failed:",e);
    }

    stopTimer();
    setPhase("report");
  },[scenario?.id,stopTimer,timerSec]);

  const onNext=useCallback(async()=>{
    if(!currentQuestion) return;
    if(!canProceed){
      toast.error("Complete response + select 2–3 evidence + escalation.");
      return;
    }

    const response=parsedOptions.responseOptions?.[pickedResponseIdx]||null;
    const weights=currentQuestion?.scoring_weights;

    const qScore=scoreQuestion({
      pickedResponse:response,
      pickedEvidence:pickedEvidence,
      pickedEscalation:pickedEscalation,
      weights,
    });

    const nextAnswers=[
      ...answers,
      {
        question_id:currentQuestion.id,
        question_text:currentQuestion.question_text,
        response,
        evidence:pickedEvidence,
        escalation:pickedEscalation,
        score:qScore,
        _type:currentQuestion?._type||"base",
        _parent_question_id:currentQuestion?._parent_question_id||null,
      },
    ];

    setAnswers(nextAnswers);

    // Phase-2: inject follow-up (only after base question)
    let didInject=false;
    if(String(currentQuestion?._type||"base")==="base"){
      const parentId=currentQuestion.id;
      const fuList=followupsByParent?.[parentId]||[];
      if(fuList.length){
        const evTexts=(pickedEvidence||[]).map((e)=>e?.text);
        const respText=response?.text;

        const match=fuList.find((f)=>matchTrigger({
          trigger:f.trigger,
          answerScore:qScore,
          responseText:respText,
          evidenceTextList:evTexts,
        }));

        if(match){
          const injected={
            id:match.id,
            scenario_id:match.scenario_id,
            question_order:(Number(currentQuestion.question_order||0)+0.1),
            question_text:match.question_text,
            response_options:match.response_options,
            evidence_options:match.evidence_options,
            scoring_weights:match.scoring_weights,
            _type:"followup",
            _parent_question_id:parentId,
          };

          setQuestions((prev)=>{
            const arr=[...(prev||[])];
            const already=arr.some((q)=>String(q?._type||"")==="followup"&&String(q?.id||"")===String(injected.id||""));
            if(already) return arr;
            arr.splice(qIndex+1,0,injected);
            return arr;
          });

          didInject=true;
          showFollowupCue();
        }
      }
    }

    const isLast=qIndex>=((questions||[]).length-1);
    if(isLast&&!didInject){
      await finalizeSession(nextAnswers);
      return;
    }

    setQIndex((i)=>i+1);
    resetPerQuestion();
  },[
    answers,
    canProceed,
    currentQuestion,
    finalizeSession,
    followupsByParent,
    parsedOptions.responseOptions,
    pickedEvidence,
    pickedEscalation,
    pickedResponseIdx,
    qIndex,
    questions,
    resetPerQuestion,
    showFollowupCue,
  ]);

  const onPrev=useCallback(()=>{
    if(qIndex<=0) return;
    setQIndex((i)=>Math.max(0,i-1));
    resetPerQuestion();
  },[qIndex,resetPerQuestion]);

  return(
    <div className={cx(
      "min-h-screen",
      "bg-[#0A0C10] text-[#E5E7EB]",
      "selection:bg-slate-200 selection:text-black"
    )}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
        {phase==="entry"&&(
          <ScenarioSelector
            loading={loading}
            strictness={strictness}
            inspectionType={inspectionType}
            scenarioCategory={scenarioCategory}
            setStrictness={setStrictness}
            setInspectionType={setInspectionType}
            setScenarioCategory={setScenarioCategory}
            STRICTNESS={STRICTNESS}
            INSPECTION_TYPES={INSPECTION_TYPES}
            SCENARIO_CATEGORIES={SCENARIO_CATEGORIES}
            onBegin={loadScenarioAndQuestions}
            onExit={()=>nav("/dashboard")}
          />
        )}

        {phase==="room"&&(
          <InspectionRoom
            scenario={scenario}
            inspectionType={inspectionType}
            scenarioCategory={scenarioCategory}
            strictness={strictness}
            questions={questions}
            qIndex={qIndex}
            timerSec={timerSec}
            formatTimer={formatTimer}
            currentQuestion={currentQuestion}
            followupCue={followupCue}
            responseOptions={parsedOptions.responseOptions||[]}
            evidenceOptions={parsedOptions.evidenceOptions||[]}
            pickedResponseIdx={pickedResponseIdx}
            setPickedResponseIdx={setPickedResponseIdx}
            pickedEvidence={pickedEvidence}
            onToggleEvidence={onToggleEvidence}
            pickedEscalation={pickedEscalation}
            setPickedEscalation={setPickedEscalation}
            canProceed={canProceed}
            onPrev={onPrev}
            onNext={onNext}
            docsByKey={docsByKey}
            onOpenDoc={openDoc}
          />
        )}

        {phase==="report"&&(
          <FinalInspectionReport
            report={finalReport}
            scenario={scenario}
            formatTimer={formatTimer}
            onExit={()=>nav("/dashboard")}
            onRestart={()=>{
              setPhase("entry");
              setScenario(null);
              setQuestions([]);
              setQIndex(0);
              setAnswers([]);
              setFinalReport(null);
              setTimerSec(0);
              setFollowupsByParent({});
              setDocsByKey({});
              setDocOpen(false);
              setDocKey(null);
              setFollowupCue(false);
              stopTimer();
            }}
          />
        )}
      </div>

      <DocumentDrilldownModal
        open={docOpen}
        doc={docsByKey?.[docKey]}
        onClose={onCloseDoc}
      />
    </div>
  );
}