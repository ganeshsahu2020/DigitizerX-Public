import React from"react";
import {ShieldAlert}from"lucide-react";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function ScenarioSelector({
  loading,
  strictness,
  inspectionType,
  setStrictness,
  setInspectionType,
  STRICTNESS,
  INSPECTION_TYPES,
  onBegin,
  onExit,
}){
  return(
    <div className="mx-auto max-w-6xl px-0">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs tracking-[0.18em] text-slate-400 uppercase">DigitizerX – Inspection War Room</div>
          <div className="text-base sm:text-lg font-semibold text-slate-100">Regulatory Inspection Simulation</div>
        </div>
      </div>

      <div className="mt-8 sm:mt-12">
        <div className={cx(
          "rounded-2xl",
          "border border-white/10 bg-white/[0.03]",
          "p-5 sm:p-8"
        )}>
          <div className="max-w-2xl space-y-3">
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              You are entering a regulatory inspection simulation.
              Respond as you would in a real inspection.
            </p>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              This environment is intentionally minimal. The goal is disciplined, evidence-driven response behavior.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            <div className={cx("rounded-xl border border-white/10 bg-black/20 p-4 sm:p-5")}>
              <div className="text-xs tracking-[0.16em] uppercase text-slate-400">Inspection Type</div>
              <div className="mt-3 space-y-2">
                {INSPECTION_TYPES.map((t)=>(
                  <button
                    key={t.key}
                    type="button"
                    onClick={()=>setInspectionType(t.key)}
                    className={cx(
                      "w-full text-left rounded-lg px-3 py-2.5",
                      "border",
                      inspectionType===t.key
                        ?"border-slate-300/40 bg-white/5"
                        :"border-white/10 bg-transparent hover:bg-white/[0.03]"
                    )}
                  >
                    <div className="text-sm text-slate-100">{t.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className={cx("rounded-xl border border-white/10 bg-black/20 p-4 sm:p-5")}>
              <div className="text-xs tracking-[0.16em] uppercase text-slate-400">Inspector Strictness</div>
              <div className="mt-3 space-y-2">
                {STRICTNESS.map((s)=>(
                  <button
                    key={s.key}
                    type="button"
                    onClick={()=>setStrictness(s.key)}
                    className={cx(
                      "w-full text-left rounded-lg px-3 py-2.5",
                      "border",
                      strictness===s.key
                        ?"border-slate-300/40 bg-white/5"
                        :"border-white/10 bg-transparent hover:bg-white/[0.03]"
                    )}
                  >
                    <div className="text-sm text-slate-100">{s.label}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              type="button"
              onClick={onBegin}
              disabled={loading}
              className={cx(
                "inline-flex items-center justify-center gap-2",
                "rounded-xl px-4 py-3",
                "border border-white/10",
                "bg-white/5 hover:bg-white/[0.07]",
                "text-sm font-medium",
                loading&&"opacity-70 cursor-not-allowed"
              )}
            >
              <ShieldAlert className="w-4 h-4" />
              Begin Inspection
            </button>

            <button
              type="button"
              onClick={onExit}
              className={cx(
                "inline-flex items-center justify-center",
                "rounded-xl px-4 py-3",
                "border border-white/10",
                "bg-transparent hover:bg-white/[0.03]",
                "text-sm text-slate-200"
              )}
            >
              Exit
            </button>

            <div className="sm:ml-auto text-xs text-slate-500">
              No live scoring is shown during the session.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}