import React from"react";
import {FileText}from"lucide-react";

const cx=(...a)=>a.filter(Boolean).join(" ");

export default function EvidenceSelector({
  evidenceOptions,
  pickedEvidence,
  onToggleEvidence,
  docsByKey,
  onOpenDoc,
}){
  return(
    <div className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs tracking-[0.18em] uppercase text-slate-400">B. Evidence Selection</div>
        <div className="text-xs text-slate-500">Select 2–3</div>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(evidenceOptions||[]).map((ev,idx)=>{
          const selected=(pickedEvidence||[]).some((p)=>p?.text===ev?.text);
          const hasDoc=Boolean(ev?.doc_key&&docsByKey?.[ev.doc_key]);

          return(
            <button
              key={`${idx}-${ev?.text||"ev"}`}
              type="button"
              onClick={()=>onToggleEvidence(ev)}
              onDoubleClick={()=>{
                if(!hasDoc) return;
                onOpenDoc(ev.doc_key);
              }}
              className={cx(
                "rounded-xl px-3 py-3 text-left",
                "border",
                selected
                  ?"border-slate-300/40 bg-white/5"
                  :"border-white/10 bg-transparent hover:bg-white/[0.03]"
              )}
              title={hasDoc?"Double-click: show document drill-down":""}
            >
              <div className="flex items-start gap-2">
                <FileText className="w-4 h-4 mt-0.5 text-slate-300" />
                <div className="min-w-0">
                  <div className="text-sm text-slate-100 leading-snug">{ev?.text}</div>
                  {hasDoc&&(
                    <div className="mt-1 text-[11px] text-slate-500">
                      Double-click: show document
                    </div>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-2 text-xs text-slate-500">
        Selected: <span className="text-slate-200">{(pickedEvidence||[]).length}</span>
        {(pickedEvidence||[]).length>=3&&<span className="ml-2 text-slate-400">Maximum reached</span>}
        <span className="ml-2 text-slate-600">• Double-click a document-backed evidence item.</span>
      </div>
    </div>
  );
}