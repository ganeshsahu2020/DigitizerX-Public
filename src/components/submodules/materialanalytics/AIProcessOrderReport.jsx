// src/components/submodules/materialanalytics/AIProcessOrderReport.jsx
import React,{useEffect,useState}from "react";
import {useLocation,useNavigate}from "react-router-dom";
import {
  Bot,
  FileText,
  Download,
  Loader2,
  Info,
  ShieldCheck,
  Beaker,
  Layers,
  CheckCircle2,
  Factory,
  TriangleAlert,
  ArrowLeft
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {Card,CardContent,CardHeader,CardTitle}from "../../ui/card";
import Button from "../../ui/button";
import logo from "../../../assets/logo.png";

/* ---------- AI endpoint config ---------- */
const AI_BASE=import.meta.env.VITE_SUPABASE_URL||"";
const AI_ENDPOINT=AI_BASE+(import.meta.env.VITE_AI_ENDPOINT||"/functions/v1/ai-ask");

/* ---------- tiny md -> html (lite) ---------- */
const esc=(s)=>String(s||"").replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const mdToHtml=(raw)=>{
  let s=esc(raw||"");
  s=s.replace(/```(\w+)?\n([\s\S]*?)```/g,(m,lang,code)=>`<pre class="dx-pre"><code data-lang="${lang||""}">${code.replace(/\n/g,"<br/>").trim()}</code></pre>`);
  s=s
    .replace(/^######\s?(.*)$/gm,"<h6>$1</h6>")
    .replace(/^#####\s?(.*)$/gm,"<h5>$1</h5>")
    .replace(/^####\s?(.*)$/gm,"<h4>$1</h4>")
    .replace(/^###\s?(.*)$/gm,"<h3>$1</h3>")
    .replace(/^##\s?(.*)$/gm,"<h2>$1</h2>")
    .replace(/^#\s?(.*)$/gm,"<h1>$1</h1>")
    .replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>")
    .replace(/\*([^*]+)\*/g,"<i>$1</i>")
    .replace(/\n{2,}/g,"</p><p>")
    .replace(/^(?!<h\d|<pre|<p|<\/p>)(.+)$/gm,"<p>$1</p>")
    .replace(/\n/g,"<br/>");
  return s;
};

/* ---------- strip any machine JSON from visible text ---------- */
const stripMachinePayloads=(s)=>{
  let out=String(s||"");
  out=out.replace(/```(?:json|flow)[\s\S]*?```/gi,"");
  out=out.replace(/\n?flow\s*\{[\s\S]*\}\s*$/i,"");
  out=out.replace(/\n?\{\s*\"?(?:flow|logs)\"?\s*:[\s\S]*\}\s*$/i,"");
  return out.trim();
};

/* ---------- plain text helper for PDF ---------- */
const mdToPlain=(md="")=>String(md||"")
  .replace(/^#{1,6}\s*/gm,"")
  .replace(/```[\s\S]*?```/g,"")
  .replace(/`([^`]+)`/g,"$1")
  .replace(/^-+\s*/gm,"")
  .replace(/^[*\u2022]\s*/gm,"")
  .replace(/\|/g," ")
  .replace(/\[(.*?)\]\((.*?)\)/g,"$1")
  .replace(/\s{2,}/g," ")
  .replace(/\s*\n\s*/g,". ")
  .replace(/(\.)(\w)/g,"$1 $2")
  .replace(/#+/g,"")
  .trim();

const limitWords=(s,max=220)=>{
  const words=String(s||"").split(/\s+/);
  return words.length<=max?s:words.slice(0,max).join(" ")+"…";
};

/* ---------- EBR context fetcher ---------- */
const safeNum=(v)=>Number.isFinite(Number(v))?Number(v):0;

const detectTokenType=(token)=>{
  const t=String(token||"").trim().toUpperCase();
  if(/^EBR/.test(t)||/^BMR/.test(t)||/^BPR/.test(t))return "ebr";
  if(/^PO-/.test(t)||t.includes("/PO/"))return "po";
  return "po";
};

const fetchProcessOrderContext=async(token)=>{
  const trimmed=String(token||"").trim();
  const type=detectTokenType(trimmed);
  const poFilter=type==="po"?trimmed:null;
  const ebrFilter=type==="ebr"?trimmed:null;

  const rpcParams={
    from_ts:null,
    to_ts:null,
    product_filter:null,
    po_filter:poFilter,
    ebr_filter:ebrFilter,
    area_filter:null
  };

  const [
    {data:journeyData,error:journeyError},
    {data:genealogyData,error:genealogyError},
    {data:reconData,error:reconError},
    {data:equipmentData,error:equipmentError},
    {data:inventoryData,error:inventoryError}
  ]=await Promise.all([
    supabase.rpc("dx_ebr_dispense_journey",rpcParams),
    supabase.rpc("dx_ebr_material_genealogy",rpcParams),
    supabase.rpc("dx_ebr_batch_recon",rpcParams),
    supabase.rpc("dx_ebr_equipment_status",rpcParams),
    supabase.rpc("dx_ebr_inventory_positions",rpcParams)
  ]);

  const firstError=journeyError||genealogyError||reconError||equipmentError||inventoryError;
  if(firstError)throw new Error(firstError.message||"Failed to load EBR context");

  const journey=Array.isArray(journeyData)?journeyData:[];
  const genealogy=Array.isArray(genealogyData)?genealogyData:[];
  const recon=Array.isArray(reconData)?reconData:[];
  const equipment=Array.isArray(equipmentData)?equipmentData:[];
  const inventory=Array.isArray(inventoryData)?inventoryData:[];

  const head=journey[0]||genealogy[0]||recon[0]||{};
  const poCode=head.po_code||poFilter||null;
  const ebrNo=head.ebr_no||ebrFilter||null;
  const productName=head.product_name||head.material_name||null;

  const stageFlags={
    hasRecipe:Boolean(journey.some((r)=>r.has_recipe_link)),
    hasApoa:Boolean(journey.some((r)=>r.has_apoa)),
    hasEquipmentCleaning:Boolean(journey.some((r)=>r.has_equipment_cleaning)),
    hasLineClearance:Boolean(journey.some((r)=>r.has_line_clearance)),
    hasReservations:Boolean(journey.some((r)=>r.has_reservations)),
    hasPicking:Boolean(journey.some((r)=>r.has_picking)),
    hasStaging:Boolean(journey.some((r)=>r.has_staging)),
    hasDispensing:Boolean(journey.some((r)=>r.has_dispensing)),
    hasStageout:Boolean(journey.some((r)=>r.has_stageout)),
    hasIssue:Boolean(journey.some((r)=>r.has_issue))
  };

  const materialsMap=new Map();
  recon.forEach((r)=>{
    const key=`${r.material_code||""}||${r.item_batch_no||""}`;
    const m=materialsMap.get(key)||{
      material_code:r.material_code,
      material_name:r.material_name,
      item_batch_no:r.item_batch_no,
      uom:r.uom,
      planned:0,
      dispensed:0,
      issued:0
    };
    m.planned+=safeNum(r.planned_qty||r.planned);
    m.dispensed+=safeNum(r.dispensed_qty||r.dispensed);
    m.issued+=safeNum(r.issued_qty||r.issued);
    materialsMap.set(key,m);
  });
  const materials=Array.from(materialsMap.values());

  const openLots=genealogy.filter((g)=>safeNum(g.current_qty||g.remaining_qty)>0);

  const equipmentSummary=equipment.map((eq)=>{
    const active=safeNum(eq.active_minutes);
    const available=safeNum(eq.available_minutes||eq.planned_minutes||0);
    const utilisation=available>0?Math.round((active*100)/available):0;
    const cleaningStatus=(eq.cleaning_status||"UNKNOWN")||"UNKNOWN";
    const lineClearStatus=eq.line_clearance_status||"UNKNOWN";
    return {
      name:eq.equipment_code||eq.equipment_name||"Equipment",
      area:eq.area_uid||eq.area_code||"",
      cleaningStatus,
      lineClearStatus,
      utilisation
    };
  });

  const contextSummary={
    poCode,
    ebrNo,
    productName,
    stageFlags,
    materials,
    openLots,
    equipmentSummary,
    counts:{
      journey:journey.length,
      genealogy:genealogy.length,
      recon:recon.length,
      equipment:equipment.length,
      inventory:inventory.length
    }
  };

  const aiPayload={
    header:{
      poCode,
      ebrNo,
      productName,
      token:trimmed
    },
    stageFlags,
    materials:materials.slice(0,120),
    openLots:openLots.slice(0,120),
    equipment:equipmentSummary.slice(0,80),
    journeyRows:journey.slice(0,150),
    genealogyRows:genealogy.slice(0,150),
    reconRows:recon.slice(0,150),
    inventoryRows:inventory.slice(0,150)
  };

  return {contextSummary,aiPayload};
};

/* ---------- AI caller ---------- */
const sendToAI=async({userId,prompt})=>{
  let bearer=import.meta.env.VITE_SUPABASE_ANON_KEY;
  try{
    const {data:{session}}=await supabase.auth.getSession();
    if(session?.access_token)bearer=session.access_token;
  }catch{}

  const body={query:prompt,mode:"gen",topK:0,minSim:0.6,userId};
  const r=await fetch(AI_ENDPOINT,{
    method:"POST",
    headers:{"content-type":"application/json",authorization:`Bearer ${bearer}`},
    body:JSON.stringify(body)
  });

  let j={};
  try{
    j=await r.json();
  }catch{}

  if(!r.ok){
    const msg=j?.error||"AI call failed";
    if(msg.includes("OPENAI_API_KEY")){
      throw new Error("AI backend not configured (missing OPENAI_API_KEY in Supabase functions).");
    }
    throw new Error(msg);
  }

  const visible=stripMachinePayloads(j.answer||"");
  return {raw:j.answer||"",visible};
};

/* ---------- small bubble renderer ---------- */
const Bubble=({childrenHtml})=>(
  <div className="flex justify-start my-2">
    <div
      className="max-w-[92%] md:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-6 shadow bg-white text-slate-900 border"
      dangerouslySetInnerHTML={{__html:childrenHtml}}
    />
  </div>
);

/* ============================= main component ============================= */

const AIProcessOrderReport=({userId})=>{
  const location=useLocation();
  const navigate=useNavigate();

  const [token,setToken]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [context,setContext]=useState(null);
  const [lastMd,setLastMd]=useState("");
  const [lastHtml,setLastHtml]=useState("");

  const runReport=async(overrideToken)=>{
    const raw=String((overrideToken??token)||"").trim();
    if(!raw){
      setError("Enter a Process Order or EBR number.");
      return;
    }
    setToken(raw);
    setError("");
    setBusy(true);
    try{
      const {contextSummary,aiPayload}=await fetchProcessOrderContext(raw);
      setContext(contextSummary);

      const headerLine=[
        contextSummary.poCode?`Process Order ${contextSummary.poCode}`:"Process Order (code not found)",
        contextSummary.ebrNo?`EBR ${contextSummary.ebrNo}`:null,
        contextSummary.productName?`Product ${contextSummary.productName}`:null
      ].filter(Boolean).join(" • ");

      const promptLines=[
        `Write a GMP-style traceability report for ${headerLine}.`,
        "This is a manufacturing process order traceability reference used by QA, production, and planning.",
        "",
        "Tone:",
        "- Professional, concise, but human (avoid robotic phrasing).",
        "- Assume the reader is familiar with pharma manufacturing but not with the raw database tables.",
        "",
        "Structure the report with these sections:",
        "1) Executive Summary (120–180 words)",
        "2) Stage Readiness & GMP Controls (equipment cleaning, line clearance, reservations, dispensing, issue)",
        "3) Material & Label Traceability (per material: planned vs dispensed vs issued, open lots and locations, expiry/inspection risk)",
        "4) Equipment & Area Readiness (per main equipment/area: utilisation, cleaning/line-clear state)",
        "5) Exceptions & Recommendations (highlight variances, near-expiry lots, and any missing stages like cleaning or line clearance).",
        "",
        "Important formatting rules:",
        "- Use headings and bullet lists where helpful.",
        "- DO NOT include any JSON, code blocks, or machine payload in the visible answer.",
        "- Do not show raw table/column names; use friendly language (e.g., 'stage-out' instead of 'dx_ebr_batch_recon').",
        "",
        "Use the following structured data to ground your answer:",
        JSON.stringify(aiPayload)
      ];

      const prompt=promptLines.join("\n");
      const {raw:rawAnswer,visible}=await sendToAI({userId,prompt});
      const md=visible||rawAnswer||"";
      setLastMd(md);
      setLastHtml(mdToHtml(md));
    }catch(e){
      console.error(e);
      setError(e?.message||"Failed to generate process order report.");
    }finally{
      setBusy(false);
    }
  };

  const exportPdf=async()=>{
    const md=(lastMd||"").trim();
    if(!md){
      alert("No report to export yet.");
      return;
    }
    const plain=limitWords(mdToPlain(md),4000);
    try{
      const [{default:jsPDF}]=await Promise.all([
        import("jspdf")
      ]);
      const doc=new jsPDF({orientation:"p",unit:"pt",format:"a4"});
      const pageW=doc.internal.pageSize.getWidth();
      const pageH=doc.internal.pageSize.getHeight();
      const M=56;
      const lineH=14;
      let y=M;

      doc.setFont("helvetica","bold");
      doc.setFontSize(13);
      doc.text("DigitizerX – Process Order Traceability Report",M,y);
      y+=lineH;

      const ref=context?.poCode||context?.ebrNo||token||"Reference";
      doc.setFontSize(10);
      doc.text(`Reference: ${ref}`,M,y);
      const gen=`Generated: ${new Date().toLocaleString()}`;
      doc.text(gen,pageW-M-doc.getTextWidth(gen),y);
      y+=lineH;

      doc.setDrawColor(180);
      doc.setLineWidth(0.7);
      doc.line(M,y,pageW-M,y);
      y+=lineH;

      const ensurePage=(extra=0)=>{
        if(y+extra>pageH-M){
          doc.addPage();
          y=M;
        }
      };

      const paragraphs=plain.split(/(?=\n#|\n\d\)|\n-|\n\*)/g).filter((p)=>p.trim().length>0);
      paragraphs.forEach((p)=>{
        const txt=p.replace(/\n+/g," ").trim();
        if(!txt)return;
        const lines=doc.splitTextToSize(txt,pageW-2*M);
        ensurePage(lines.length*lineH+lineH);
        doc.text(lines,M,y);
        y+=lines.length*lineH+lineH/2;
      });

      const pageCount=doc.internal.getNumberOfPages();
      for(let i=1;i<=pageCount;i++){
        doc.setPage(i);
        doc.setFont("helvetica","normal");
        doc.setFontSize(8);
        const footer=`DigitizerX • Process Order Traceability • Page ${i} of ${pageCount}`;
        doc.text(footer,M,pageH-18);
      }

      const fname=`DigitizerX_ProcessOrderReport_${ref}.pdf`;
      doc.save(fname);
    }catch(err){
      console.error(err);
      const blob=new Blob([plain],{type:"text/plain"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=url;
      a.download="DigitizerX_ProcessOrderReport.txt";
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const renderStageChips=()=>{
    if(!context)return null;
    const f=context.stageFlags||{};
    const chips=[
      {k:"hasRecipe",label:"Recipe Linked"},
      {k:"hasApoa",label:"APOA Assigned"},
      {k:"hasEquipmentCleaning",label:"Equipment Cleaned"},
      {k:"hasLineClearance",label:"Line Cleared"},
      {k:"hasReservations",label:"Material Reserved"},
      {k:"hasPicking",label:"Picked"},
      {k:"hasStaging",label:"Staged"},
      {k:"hasDispensing",label:"Dispensing"},
      {k:"hasStageout",label:"Stageout"},
      {k:"hasIssue",label:"Issued to Production"}
    ];
    return (
      <div className="flex flex-wrap gap-1.5 mt-2">
        {chips.map((c)=>{
          const ok=!!f[c.k];
          return (
            <span
              key={c.k}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] ${
                ok
                  ?"bg-emerald-50 border-emerald-300 text-emerald-800"
                  :"bg-white border-slate-200 text-slate-700"
              }`}
            >
              <Layers className="w-3 h-3 text-blue-700"/>
              <span>{c.label}</span>
              {ok&&<CheckCircle2 className="w-3 h-3 text-emerald-500"/>}
            </span>
          );
        })}
      </div>
    );
  };

  const renderMiniContext=()=>{
    if(!context)return null;
    const m=context.materials||[];
    const lots=context.openLots||[];
    const eq=context.equipmentSummary||[];
    const counts=context.counts||{};
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-4 text-[11px] text-slate-800">
        <Card className="bg-white border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2 mb-1">
            <Layers className="w-3.5 h-3.5 text-blue-700"/>
            <span className="font-medium">Order Header</span>
          </div>
          <div className="space-y-1">
            <div>PO: <span className="font-semibold text-blue-800">{context.poCode||"—"}</span></div>
            <div>EBR: <span className="font-semibold text-blue-800">{context.ebrNo||"—"}</span></div>
            <div>Product: <span className="font-semibold text-emerald-700">{context.productName||"—"}</span></div>
            <div className="text-slate-500 mt-1">
              Rows – Journey: {counts.journey||0}, Genealogy: {counts.genealogy||0}, Recon: {counts.recon||0}
            </div>
          </div>
        </Card>
        <Card className="bg-white border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2 mb-1">
            <Beaker className="w-3.5 h-3.5 text-blue-700"/>
            <span className="font-medium">Materials & Lots</span>
          </div>
          {m.length===0?(
            <div className="text-slate-500">No BOM/reconciliation lines found.</div>
          ):(
            <div className="space-y-1">
              <div className="text-slate-700">
                Materials in scope: <span className="font-semibold">{m.length}</span>
              </div>
              <div className="max-h-24 overflow-auto pr-1 space-y-0.5">
                {m.slice(0,6).map((row,idx)=>(
                  <div key={idx}className="flex justify-between gap-2">
                    <span className="truncate max-w-[140px]">
                      {row.material_code} {row.material_name?"• "+row.material_name:""}
                    </span>
                    <span className="text-slate-500">
                      P:{row.planned.toFixed(3)} D:{row.dispensed.toFixed(3)} I:{row.issued.toFixed(3)}
                    </span>
                  </div>
                ))}
                {m.length>6&&(
                  <div className="text-[10px] text-slate-500">
                    +{m.length-6} more…
                  </div>
                )}
              </div>
              <div className="mt-1 text-slate-500">
                Open lots (remaining qty &gt; 0): <span className="font-semibold">{lots.length}</span>
              </div>
            </div>
          )}
        </Card>
        <Card className="bg-white border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2 mb-1">
            <Factory className="w-3.5 h-3.5 text-blue-700"/>
            <span className="font-medium">Equipment & Area</span>
          </div>
          {eq.length===0?(
            <div className="text-slate-500">No linked weighing/dispensing equipment found.</div>
          ):(
            <div className="max-h-24 overflow-auto pr-1 space-y-0.5">
              {eq.slice(0,6).map((e,idx)=>(
                <div key={idx}className="flex justify-between gap-2">
                  <div className="truncate max-w-[130px]">
                    <span className="font-semibold">{e.name}</span>
                    <span className="text-slate-500 text-[10px]"> • {e.area||"Area —"}</span>
                  </div>
                  <div className="text-right text-[10px]">
                    <div className="text-slate-700">{e.utilisation}% util</div>
                    <div className="text-slate-500">{e.cleaningStatus}</div>
                    <div className="text-slate-500">{e.lineClearStatus}</div>
                  </div>
                </div>
              ))}
              {eq.length>6&&(
                <div className="text-[10px] text-slate-500">
                  +{eq.length-6} more…
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    );
  };

  const renderExpiryWarning=()=>{
    if(!context)return null;
    const lots=context.openLots||[];
    const risky=lots.filter((g)=>{
      if(!g.exp_date)return false;
      const d=new Date(g.exp_date);
      const diff=Math.round((d-new Date())/86400000);
      return diff>=0&&diff<=90;
    });
    if(risky.length===0)return null;
    return (
      <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[10px] text-amber-800">
        <TriangleAlert className="w-3 h-3"/>
        {risky.length} open lot(s) within 90 days of expiry – check suitability for downstream operations.
      </div>
    );
  };

  /* ---- navigation back chip ---- */
  const goBack=()=>{
    navigate(-1);
  };

  /* ---- prefill from navigation: {state:{initialPo:activePoCode}} ---- */
  useEffect(()=>{
    try{
      const st=location.state||{};
      const initialPo=st.initialPo||"";
      if(initialPo){
        setToken(initialPo);
        runReport(initialPo);
      }
    }catch{}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  return(
    <div className="container mx-auto">
      {/* Back chip */}
      <div className="mb-3 flex justify-between">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 text-xs text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft size={12}className="mr-1"/>
          Back to EBR Intelligence
        </button>
      </div>

      {/* Header band – blue gradient branding */}
      <div className="rounded-xl mb-6 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-5 md:px-7 py-5 flex flex-wrap items-center gap-3">
          <div className="text-xl md:text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Bot size={18}className="opacity-90"/>
            <span>AI Process Order Report</span>
          </div>

          <div className="flex-1 flex justify-center">
            <div className="flex items-center gap-4">
              <img src={logo}alt="DigitizerX"className="w-16 h-auto"/>
              <h1 className="text-2xl font-bold text-white">DigitizerX</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-white text-blue-800 border border-white px-3 py-1 text-[11px] font-medium">
              <ShieldCheck size={12}/>
              EBR Process Order Intelligence
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/40 px-3 py-1 text-[11px]">
              Traceability • GMP • QA
            </span>
          </div>
        </div>
      </div>

      {/* Input + report area – light cards, blue accents */}
      <Card className="shadow-sm mb-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold text-blue-800 flex items-center gap-2">
            <FileText size={16}/>
            AI Process Order Traceability Report
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <FileText
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-600"
              />
              <input
                value={token}
                onChange={(e)=>setToken(e.target.value)}
                placeholder="Enter Process Order / EBR (e.g., MFG/25/PO/00123 or EBR-2025-00123)"
                className="text-sm border rounded-lg pl-8 pr-3 py-2 w-80 md:w-96 bg-white text-slate-900"
              />
            </div>
            <Button
              type="button"
              onClick={()=>runReport()}
              disabled={busy||!token.trim()}
              className="px-3"
            >
              {busy?(
                <>
                  <Loader2 size={14}className="animate-spin mr-1"/>
                  Generating…
                </>
              ):(
                <>
                  <Bot size={14}className="mr-1"/>
                  Generate Report
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={exportPdf}
              disabled={!lastMd}
              className="px-3"
            >
              <Download size={14}className="mr-1"/>
              Export PDF
            </Button>
            {error&&(
              <span className="text-[11px] text-red-600">
                {error}
              </span>
            )}
          </div>

          {context&&(
            <>
              {renderStageChips()}
              {renderMiniContext()}
              {renderExpiryWarning()}
            </>
          )}

          {/* Assistant preview */}
          <div className="mt-4">
            <Card className="p-3 md:p-4 bg-slate-50 border border-slate-200">
              {lastHtml?(
                <Bubble childrenHtml={lastHtml}/>
              ):(
                <div className="text-sm text-slate-600 flex items-center gap-2">
                  <Info size={14}className="text-blue-700"/>
                  <span>
                    Enter a Process Order or EBR above and click <b>Generate Report</b> to see a GMP-style narrative.
                  </span>
                </div>
              )}
            </Card>
          </div>

          <div className="mt-2 text-[11px] text-slate-500 flex items-center gap-1">
            <ShieldCheck size={11}className="text-blue-700"/>
            AI calls are logged in <code>ai_audit_logs</code> with user/session context to support Part 11–friendly audit trails.
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AIProcessOrderReport;
