// src/pages/pro/ProFlowLearnMore.jsx
import React,{useMemo}from"react";
import{useNavigate,useParams}from"react-router-dom";
import{ArrowLeft,BookOpen}from"lucide-react";

const safeTrim=(v)=>String(v??"").trim();

const titleize=(s="")=>
  String(s||"")
    .replace(/[-_]+/g," ")
    .replace(/\b\w/g,(m)=>m.toUpperCase());

export default function ProFlowLearnMore(){
  const nav=useNavigate();
  const params=useParams();

  const flowKey=safeTrim(params.flowKey||"");
  const stepKey=safeTrim(params.stepKey||"");

  const heading=useMemo(()=>{
    return`${titleize(flowKey)} • ${titleize(stepKey)}`;
  },[flowKey,stepKey]);

  return(
    <div className="p-4 max-w-3xl mx-auto">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 font-semibold text-slate-900">
            <BookOpen size={18} className="text-blue-700"/> Learn more
          </div>
          <button
            type="button"
            onClick={()=>nav(-1)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50"
          >
            <ArrowLeft size={16}/> Back
          </button>
        </div>

        <div className="p-4">
          <div className="text-lg font-semibold text-slate-900">{heading}</div>
          <div className="text-sm text-slate-600 mt-2">
            This is a placeholder page for SOP-style guidance, screenshots, expected outcomes, checklist points,
            and “what good looks like” for this step.
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm font-semibold text-slate-900">Future extension (recommended)</div>
            <ul className="mt-2 list-disc pl-5 text-sm text-slate-700 space-y-1">
              <li>Purpose + GMP rationale</li>
              <li>Inputs required (master data / equipment / roles)</li>
              <li>Step-by-step actions (with screenshots)</li>
              <li>Common errors + troubleshooting</li>
              <li>Evidence captured (audit trail)</li>
              <li>Knowledge check / mini-quiz (optional)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}