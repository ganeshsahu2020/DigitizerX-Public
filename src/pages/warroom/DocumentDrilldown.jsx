import React from"react";

import Meta from"./Meta";

export default function DocumentDrilldown({doc,onClose}){
  if(!doc){
    return(
      <div className="space-y-3">
        <div className="text-sm text-slate-200">Document not available.</div>
        <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 border border-white/10 bg-white/5 hover:bg-white/[0.07] text-sm">Close</button>
      </div>
    );
  }

  return(
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs tracking-[0.18em] uppercase text-slate-400">Document Drill-down</div>
          <div className="mt-1 text-lg font-semibold text-slate-100">{doc.title}</div>
          <div className="mt-1 text-xs text-slate-400">{doc.doc_key} • {doc.doc_type}</div>
        </div>
        <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 border border-white/10 bg-transparent hover:bg-white/[0.03] text-sm text-slate-200">Close</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Meta label="Owner" value={doc.owner}/>
        <Meta label="Frequency" value={doc.frequency}/>
        <Meta label="Location" value={doc.location_hint}/>
        <Meta label="Last Reviewed" value={doc.last_reviewed_on}/>
      </div>

      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <div className="text-xs tracking-[0.14em] uppercase text-slate-500">Inspection-ready note</div>
        <div className="mt-2 text-sm text-slate-200 leading-relaxed">{doc.inspection_ready_note||"—"}</div>
      </div>
    </div>
  );
}