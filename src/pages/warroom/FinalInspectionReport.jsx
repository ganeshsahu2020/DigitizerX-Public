import React,{useMemo}from"react";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function FinalInspectionReport({report,scenario,formatTimer,onExit,onRestart}){
  const summary=useMemo(()=>{
    const s=Number(report?.final_score||0);
    const finding=String(report?.finding_level||"");
    const duration=Number(report?.breakdown?.duration_sec||0);

    const answers=report?.breakdown?.answers||[];
    const noneCount=answers.reduce((acc,a)=>{
      const ev=(a?.evidence||[]).map((x)=>String(x?.text||"").toLowerCase());
      return acc+(ev.some((t)=>t.includes("none available"))?1:0);
    },0);

    const earlyEsc=answers.reduce((acc,a)=>{
      const k=String(a?.escalation||"");
      return acc+((k==="request_qa"||k==="request_it")?1:0);
    },0);

    const deflectCount=answers.reduce((acc,a)=>{
      const t=String(a?.response_text||"").toLowerCase();
      return acc+((t.includes("vendor")||t.includes("it manages")||t.includes("it should answer"))?1:0);
    },0);

    const concerns=[];
    if(noneCount>=1) concerns.push("Weak linkage between procedure and evidence");
    if(deflectCount>=1) concerns.push("Over-reliance on deflection (ownership not demonstrated)");
    if(earlyEsc>=3) concerns.push("Escalation used prematurely");
    if(!concerns.length) concerns.push("No major behavior concerns detected during this session");

    const strengths=[];
    if(noneCount===0) strengths.push("Evidence selection remained available and relevant");
    if(deflectCount===0) strengths.push("Ownership maintained; responsibilities were not diverted");
    if(earlyEsc<=1) strengths.push("Escalation used with restraint");
    if(!strengths.length) strengths.push("Response discipline can be strengthened with structured practice");

    const recommendations=[
      "Practice structured responses referencing SOP + Evidence + Frequency",
      "Align escalation timing with documented responsibility and retrieval readiness",
      "Strengthen control narratives: access, audit trail review, retention/retrieval, investigations",
    ];

    return{
      score:Math.round(s),
      finding,
      durationSec:duration,
      concerns,
      strengths,
      recommendations,
    };
  },[report]);

  return(
    <div className="mt-8 sm:mt-10">
      <div className={cx("rounded-2xl border border-white/10 bg-white/[0.03]","p-5 sm:p-8")}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs tracking-[0.18em] uppercase text-slate-400">Inspection Summary</div>
            <div className="text-lg sm:text-xl font-semibold text-slate-100">{scenario?.title||"Inspection Session"}</div>
            <div className="text-sm text-slate-400">
              Outcome: <span className="text-slate-200">{summary.finding}</span>
            </div>
          </div>

          <div className={cx("rounded-xl border border-white/10 bg-black/30","px-4 py-3 w-full sm:w-auto")}>
            <div className="text-xs text-slate-400">Regulatory Maturity Score</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-100">{summary.score} / 100</div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
          <div className="rounded-xl border border-white/10 bg-black/30 p-4">
            <div className="text-xs tracking-[0.16em] uppercase text-slate-400">Inspector Concern Areas</div>
            <ul className="mt-3 space-y-2">
              {summary.concerns.map((c,i)=>(
                <li key={`${i}-${c}`} className="text-sm text-slate-200 leading-relaxed">• {c}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-4">
            <div className="text-xs tracking-[0.16em] uppercase text-slate-400">Strengths</div>
            <ul className="mt-3 space-y-2">
              {summary.strengths.map((c,i)=>(
                <li key={`${i}-${c}`} className="text-sm text-slate-200 leading-relaxed">• {c}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-4">
            <div className="text-xs tracking-[0.16em] uppercase text-slate-400">Recommended Development</div>
            <ul className="mt-3 space-y-2">
              {summary.recommendations.map((c,i)=>(
                <li key={`${i}-${c}`} className="text-sm text-slate-200 leading-relaxed">• {c}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onRestart}
            className={cx(
              "inline-flex items-center justify-center rounded-xl px-4 py-3",
              "border border-white/10 bg-white/5 hover:bg-white/[0.07]",
              "text-sm font-medium"
            )}
          >
            Run Another Session
          </button>

          <button
            type="button"
            onClick={onExit}
            className={cx(
              "inline-flex items-center justify-center rounded-xl px-4 py-3",
              "border border-white/10 bg-transparent hover:bg-white/[0.03]",
              "text-sm text-slate-200"
            )}
          >
            Exit to Dashboard
          </button>

          <div className="sm:ml-auto text-xs text-slate-500 self-center">
            Duration: <span className="text-slate-300 tabular-nums">{formatTimer(summary.durationSec)}</span>
          </div>
        </div>

        <div className="mt-6 border-t border-white/10 pt-5">
          <details className="group">
            <summary className="cursor-pointer text-sm text-slate-300 hover:text-slate-100">
              View session detail (internal)
            </summary>

            <div className="mt-4 space-y-3">
              {(report?.breakdown?.answers||[]).map((a,idx)=>(
                <div key={`${idx}-${a?.question_id||"q"}`} className="rounded-xl border border-white/10 bg-black/30 p-4">
                  <div className="text-xs text-slate-400">Q{idx+1}{String(a?._type||"base")==="followup"?" (follow-up)":""}</div>
                  <div className="mt-1 text-sm text-slate-100">{a?.question_text}</div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <div className="text-xs tracking-[0.14em] uppercase text-slate-500">Response</div>
                      <div className="mt-1 text-sm text-slate-200 leading-relaxed">{a?.response_text||"—"}</div>
                    </div>
                    <div>
                      <div className="text-xs tracking-[0.14em] uppercase text-slate-500">Escalation</div>
                      <div className="mt-1 text-sm text-slate-200">{String(a?.escalation||"—")}</div>
                      <div className="mt-3 text-xs tracking-[0.14em] uppercase text-slate-500">Score</div>
                      <div className="mt-1 text-sm text-slate-200 tabular-nums">{Math.round(Number(a?.score||0))}</div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="text-xs tracking-[0.14em] uppercase text-slate-500">Evidence</div>
                    <ul className="mt-2 space-y-1">
                      {(a?.evidence||[]).map((e,i)=>(
                        <li key={`${i}-${e?.text||"e"}`} className="text-sm text-slate-200">• {e?.text}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}