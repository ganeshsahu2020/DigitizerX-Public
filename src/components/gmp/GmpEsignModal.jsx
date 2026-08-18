// src/components/gmp/GmpEsignModal.jsx
import React from "react";
import {Loader2,Info}from "lucide-react";

const GmpEsignModal=({open,title,subtitle,fields,onCancel,onConfirm,signedBy,setSignedBy,remark,setRemark,confirmLabel="Confirm & e-sign",submitting})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
        <div className="mb-3">
          <div className="text-sm font-semibold text-slate-800">
            {title}
          </div>
          {subtitle&&(
            <div className="text-[11px] text-slate-500">
              {subtitle}
            </div>
          )}
        </div>

        <div className="space-y-2 text-xs mb-3">
          {fields.map((f)=>(
            <div key={f.label}className="flex justify-between gap-2">
              <span className="text-slate-500">{f.label}</span>
              <span className="font-mono text-right whitespace-pre-wrap">
                {f.value||"—"}
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-3 mb-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">
              Your initials / full name <span className="text-red-500">*</span>
            </label>
            <input
              className="w-full border rounded-md px-2 py-1.5 text-xs"
              placeholder="Type your initials or full name to e-sign"
              value={signedBy}
              onChange={(e)=>setSignedBy(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">
              Remark (optional)
            </label>
            <textarea
              className="w-full border rounded-md px-2 py-1.5 text-xs min-h-[60px] resize-y"
              placeholder="Short remark / reason (optional)"
              value={remark}
              onChange={(e)=>setRemark(e.target.value)}
            />
          </div>
          <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 border rounded-md px-2 py-1.5">
            <Info className="w-3 h-3 mt-0.5"/>
            <span>This action will be recorded in the GMP audit trail.</span>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="px-3 py-1.5 rounded-md border text-xs bg-white hover:bg-slate-50"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="px-3 py-1.5 rounded-md text-xs bg-emerald-600 text-white inline-flex items-center gap-1 disabled:opacity-50"
            onClick={onConfirm}
            disabled={submitting||!signedBy.trim()}
          >
            {submitting&&<Loader2 className="w-3 h-3 animate-spin"/>}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default GmpEsignModal;
