import React from"react";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function InspectorPrompt({scenario,qIndex,total,questionText,isFollowup}){
  return(
    <div className={cx(
      "rounded-2xl",
      "border border-white/10 bg-white/[0.03]",
      "p-5 sm:p-7",
      "min-h-[320px]"
    )}>
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs tracking-[0.18em] uppercase text-slate-400">Inspector</div>
          <div className="text-sm text-slate-300">
            {scenario?.title||"Inspection Session"}
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Question <span className="text-slate-200">{qIndex+1}</span> / {total}
        </div>
      </div>

      <div className="mt-6">
        <div className="text-lg sm:text-xl font-semibold leading-snug text-slate-100">
          {questionText||"…"}
        </div>

        <div className="mt-3 text-xs sm:text-sm text-slate-400 leading-relaxed">
          Provide a direct response. No hints will be provided.
        </div>

        {isFollowup&&(
          <div className="mt-4 text-xs text-slate-400">
            Follow-up question.
          </div>
        )}
      </div>

      <div className="mt-6 border-t border-white/10 pt-4 text-xs text-slate-500">
        Maintain composure. Anchor your response to controls and evidence.
      </div>
    </div>
  );
}