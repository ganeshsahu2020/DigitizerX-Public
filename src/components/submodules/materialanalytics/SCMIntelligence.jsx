// src/components/submodules/materialanalytics/SCMIntelligence.jsx
// NOTE: requires `recharts` → npm install recharts
// NOTE: animated transitions use framer-motion → npm install framer-motion

import React,{useEffect,useMemo,useState,useRef}from "react";
import {useNavigate}from "react-router-dom";
import {motion,AnimatePresence}from "framer-motion";
import {
  AlertTriangle,
  Loader2,
  Factory,
  Filter,
  CalendarClock,
  Users,
  ChevronDown,
  LineChart,
  Network,
  Activity,
  ArrowRightCircle,
  X,
  ListChecks
}from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Sankey,
  AreaChart,
  Area,
  CartesianGrid
}from "recharts";

import {Card}from "../../ui/card";
import Button from "../../ui/button";
import {supabase}from "../../../utils/supabaseClient";

const STAGES=[
  "PO Created",
  "Gate Entry",
  "Vehicle QA",
  "Material QA",
  "Weighment",
  "GRN",
  "Labels",
  "Invoice"
];

// Short stage names for compact funnel/Sankey labels
const STAGE_SHORT={
  "PO Created":"PO",
  "Gate Entry":"Gate",
  "Vehicle QA":"V-QA",
  "Material QA":"M-QA",
  "Weighment":"Weigh",
  "GRN":"GRN",
  "Labels":"Lbl",
  "Invoice":"Inv"
};

const STAGE_FLAG_MAP={
  "Gate Entry":"has_gate_entry",
  "Vehicle QA":"has_vehicle_qa",
  "Material QA":"has_material_qa",
  "Weighment":"has_weighment",
  "GRN":"has_grn",
  "Invoice":"has_invoice"
};

// Compact help text per tab for the side info panel
const TAB_HELP={
  overview:{
    title:"Overview – Where are my POs right now?",
    body:"Bar chart shows how many POs reached each stage in the selected period and where backlog is building. Taller bars mean more workload; red dots and high backlog counts mark today’s likely bottlenecks."
  },
  funnel:{
    title:"Procurement Funnel – How many POs survive to Invoice?",
    body:"Shows how POs move between stages and where they drop off before invoicing. Thick links or long bars mean strong flow; big drops between two stages highlight systemic issues. Click a bar to see the exact POs affected."
  },
  vendors:{
    title:"Vendor Performance – Who is helping or hurting QA & lead time?",
    body:"Ranks vendors by PO volume and QA pass rate. High volume with low QA pass rate marks high-impact problem vendors; high volume with strong pass rate marks strategic partners. Use “Focus vendor” to filter the rest of the view."
  },
  quality:{
    title:"Quality Intelligence – Where does quality risk concentrate?",
    body:"Highlights materials, vendors or plants that repeatedly appear in non-OK MI forms. Use it to see where quality risk clusters and where to prioritise CAPA, audits or retraining."
  },
  recon:{
    title:"Financial-Physical Recon – Do labels, GRN and invoices agree?",
    body:"Compares label, GRN and invoice quantities. The chart shows how many POs fall into each discrepancy bucket; the list below explains direction and suspected cause for each PO and lets you jump into the AI PO report."
  }
};

const getTransitionLabels=(from,to)=>{
  const shortFrom=STAGE_SHORT[from]||from;
  const shortTo=STAGE_SHORT[to]||to;
  return{
    short:`${shortFrom} → ${shortTo}`,
    full:`${from} → ${to}`
  };
};

const formatNumber=(n)=>{
  if(n===null||n===undefined||Number.isNaN(Number(n))) return "--";
  return Number(n).toLocaleString(undefined,{maximumFractionDigits:2});
};

const SkeletonBlock=({className})=>(
  <div className={`w-full rounded-xl bg-slate-100/80 animate-pulse ${className||""}`}/>
);

/**
 * ✅ ChartFrame prevents Recharts width/height (-1 or 0) issues
 * - gives a real height
 * - enforces min-w-0 for flex/grid parents
 * - adds minWidth/minHeight to ResponsiveContainer
 */
const ChartFrame=({children,height=260})=>{
  const ref=useRef(null);
  const [ready,setReady]=useState(false);

  useEffect(()=>{
    let alive=true;
    let raf=0;
    let ro=null;

    const check=()=>{
      if(!alive) return;
      const el=ref.current;
      if(!el) return;

      const r=el.getBoundingClientRect();
      const ok=r.width>50&&r.height>50;
      setReady(ok);
    };

    check();
    raf=requestAnimationFrame(check);

    try{
      ro=new ResizeObserver(()=>check());
      if(ref.current) ro.observe(ref.current);
    }catch{}

    return()=>{
      alive=false;
      if(raf) cancelAnimationFrame(raf);
      try{ro?.disconnect?.();}catch{}
    };
  },[]);

  useEffect(()=>{
    if(!ready) return;
    try{window.dispatchEvent(new Event("resize"));}catch{}
  },[ready]);

  return(
    <div className="w-full min-w-0">
      <div ref={ref} className="w-full min-w-0" style={{height}}>
        {ready?(
          <ResponsiveContainer width="100%" height={height} minWidth={0} minHeight={height}>
            {children}
          </ResponsiveContainer>
        ):(
          <div className="w-full rounded-xl bg-slate-100/80 animate-pulse" style={{height}}/>
        )}
      </div>
    </div>
  );
};

const SCMIntelligence=()=>{
  const [activeTab,setActiveTab]=useState("overview");
  const [enableSankey,setEnableSankey]=useState(false); // toggle for Sankey vs bar funnel

  // filters
  const [datePreset,setDatePreset]=useState("30d"); // today|7d|15d|30d|lifetime|custom
  const [customDays,setCustomDays]=useState(30);
  const [selectedVendor,setSelectedVendor]=useState("all"); // "all" or vendor_id
  const [selectedStage,setSelectedStage]=useState("ALL"); // stage filter for charts/narrative
  const [reconPoFilter,setReconPoFilter]=useState(""); // PO filter for Recon tab
  const [reconMode,setReconMode]=useState("mismatch"); // "mismatch" | "all"

  // modal for PO drilldown per funnel link
  const [modalLink,setModalLink]=useState(null); // {stage_from,stage_to}

  const navigate=useNavigate();

  // raw data from RPCs
  const [journeyRows,setJourneyRows]=useState([]);
  const [sankeyLinks,setSankeyLinks]=useState([]);
  const [vendorPerf,setVendorPerf]=useState([]);
  const [reconRows,setReconRows]=useState([]);
  const [qualityRows,setQualityRows]=useState([]);

  // UI state
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");

  const dateLabel=useMemo(()=>{
    if(datePreset==="today") return "today";
    if(datePreset==="7d") return "last 7 days";
    if(datePreset==="15d") return "last 15 days";
    if(datePreset==="30d") return "last 30 days";
    if(datePreset==="lifetime") return "lifetime";
    if(datePreset==="custom") return `last ${customDays||1} days`;
    return "last 30 days";
  },[datePreset,customDays]);

  const getRange=()=>{
    const now=new Date();
    let from=null;

    if(datePreset==="today"){
      from=new Date(now);
      from.setHours(0,0,0,0);
    }else if(datePreset==="7d"){
      from=new Date(now.getTime()-7*24*60*60*1000);
    }else if(datePreset==="15d"){
      from=new Date(now.getTime()-15*24*60*60*1000);
    }else if(datePreset==="30d"){
      from=new Date(now.getTime()-30*24*60*60*1000);
    }else if(datePreset==="lifetime"){
      from=new Date(now.getTime()-3650*24*60*60*1000);
    }else if(datePreset==="custom"){
      const d=parseInt(String(customDays||"30"),10);
      const days=isNaN(d)||d<=0?30:d;
      from=new Date(now.getTime()-days*24*60*60*1000);
    }else{
      from=new Date(now.getTime()-30*24*60*60*1000);
    }

    return{from,to:now};
  };

  /* ---------------- Data loading (RPCs) ---------------- */

  useEffect(()=>{
    const loadData=async()=>{
      setLoading(true);
      setError("");

      const {from,to}=getRange();
      const p_from_ts=from.toISOString();
      const p_to_ts=to.toISOString();
      const p_vendor_id=selectedVendor==="all"?null:selectedVendor;

      let firstErr=null;

      const callRpc=async(name,params,setter)=>{
        const {data,error:rpcErr}=await supabase.rpc(name,params);
        if(rpcErr){
          console.error(`[SCMIntelligence] ${name} error`,rpcErr);
          if(!firstErr) firstErr=rpcErr;
          setter([]);
        }else{
          setter(data||[]);
          console.log(`[SCMIntelligence] ${name} rows`,data?.length);
        }
      };

      try{
        await callRpc("dx_procure_to_pay_flow",{
          p_from_ts,
          p_to_ts,
          p_vendor_id,
          p_po_no:null
        },setJourneyRows);

        await callRpc("dx_procure_sankey_aggregates",{
          p_from_ts,
          p_to_ts,
          p_vendor_id
        },setSankeyLinks);

        await callRpc("dx_vendor_performance",{
          p_from_ts,
          p_to_ts
        },setVendorPerf);

        await callRpc("dx_fin_physical_recon",{
          p_from_ts,
          p_to_ts,
          p_vendor_id
        },setReconRows);

        await callRpc("dx_quality_corr",{
          p_from_ts,
          p_to_ts
        },setQualityRows);

        if(firstErr) throw firstErr;
      }catch(e){
        console.error("SCMIntelligence load error",e);
        setError(e?.message||"Failed to load supply chain data");
      }finally{
        setLoading(false);
      }
    };

    loadData();
  },[datePreset,customDays,selectedVendor]);

  /* -------- Vendor labels directly from dx_vendor_performance -------- */

  const vendorOptions=useMemo(()=>{
    if(!vendorPerf?.length) return [];
    const seen=new Set();
    const opts=[];
    for(const v of vendorPerf){
      if(!v.vendor_id||seen.has(v.vendor_id)) continue;
      seen.add(v.vendor_id);
      const label=v.vendor_name||`${v.vendor_id.slice(0,8)}…`;
      opts.push({id:v.vendor_id,label});
    }
    return opts;
  },[vendorPerf]);

  const getVendorLabel=(id)=>{
    if(!id) return "Unknown vendor";
    const match=(vendorPerf||[]).find((v)=> v.vendor_id===id);
    if(match&&match.vendor_name) return match.vendor_name;
    return `${String(id).slice(0,8)}…`;
  };

  // 🔗 PO drilldown → AI Report route
  const goToMaterialInwardWithPo=(poNo)=>{
    if(!poNo) return;
    navigate("/app/ai-report",{
      state:{initialPo:poNo}
    });
  };

  /* ---------------- Derived KPIs ---------------- */

  const summary=useMemo(()=>{
    const base={
      totalPos:0,
      perfectOrderRate:null,
      avgCycleDays:null,
      firstPassYield:null,
      docAccuracy:null,
      invoicesUnderReview:null,
      qualityCostIndex:null,
      projectedBottleneck:"--"
    };

    if(!journeyRows?.length&&!vendorPerf?.length&&!reconRows?.length){
      return base;
    }

    if(journeyRows?.length){
      const totalPos=journeyRows.length;
      base.totalPos=totalPos;

      const perfectOrders=journeyRows.filter((r)=>
        r.has_gate_entry
        &&r.has_vehicle_qa
        &&r.has_material_qa
        &&r.has_weighment
        &&r.has_grn
        &&r.has_invoice
      ).length;
      base.perfectOrderRate=Math.round((perfectOrders*100)/totalPos);

      const withMi=journeyRows.filter((r)=> r.mi_forms>0);
      base.firstPassYield=withMi.length
        ?Math.round(100*withMi.filter((r)=> r.mi_not_ok===0).length/withMi.length)
        :null;

      const withGrn=journeyRows.filter((r)=> r.has_grn);
      base.docAccuracy=withGrn.length
        ?Math.round(100*withGrn.filter((r)=> r.has_invoice).length/withGrn.length)
        :null;

      try{
        const backlog={
          "Gate Entry":journeyRows.filter((r)=> !r.has_gate_entry).length,
          "Vehicle QA":journeyRows.filter((r)=> r.has_gate_entry&&!r.has_vehicle_qa).length,
          "Material QA":journeyRows.filter((r)=> r.has_vehicle_qa&&!r.has_material_qa).length,
          "Weighment":journeyRows.filter((r)=> r.has_material_qa&&!r.has_weighment).length,
          "GRN":journeyRows.filter((r)=> r.has_weighment&&!r.has_grn).length,
          "Invoice":journeyRows.filter((r)=> r.has_grn&&!r.has_invoice).length
        };
        const entries=Object.entries(backlog);
        if(entries.length){
          entries.sort((a,b)=> b[1]-a[1]);
          if(entries[0][1]>0) base.projectedBottleneck=entries[0][0];
        }
      }catch{
        base.projectedBottleneck="--";
      }
    }

    if(vendorPerf?.length){
      const withCycle=vendorPerf.filter((v)=> v.avg_cycle_days!==null&&v.avg_cycle_days!==undefined);
      if(withCycle.length){
        const avg=withCycle.reduce((sum,v)=> sum+Number(v.avg_cycle_days)||0,0)/withCycle.length;
        base.avgCycleDays=avg;
      }

      const withQa=vendorPerf.filter((v)=> v.qa_pass_rate!==null&&v.qa_pass_rate!==undefined);
      if(withQa.length){
        const avgQa=withQa.reduce((sum,v)=> sum+Number(v.qa_pass_rate)||0,0)/withQa.length;
        base.qualityCostIndex=Math.round(100*(1-avgQa));
      }
    }

    if(reconRows?.length){
      const underReview=reconRows.filter((r)=>{
        const diff=Number(r.qty_diff)||0;
        return Math.abs(diff)>0.0001;
      }).length;
      base.invoicesUnderReview=underReview;
    }

    return base;
  },[journeyRows,vendorPerf,reconRows]);

  const kpiText=(v,suffix)=>{
    if(v===null||v===undefined) return `--${suffix||""}`;
    return `${v}${suffix||""}`;
  };

  /* ---------------- Stage workload summary ---------------- */

  const stageSummary=useMemo(()=>{
    const base={
      "PO Created":0,
      "Gate Entry":0,
      "Vehicle QA":0,
      "Material QA":0,
      "Weighment":0,
      "GRN":0,
      "Labels":0,
      "Invoice":0
    };

    if(!journeyRows?.length) return base;

    for(const r of journeyRows){
      base["PO Created"]++;
      if(r.has_gate_entry) base["Gate Entry"]++;
      if(r.has_vehicle_qa) base["Vehicle QA"]++;
      if(r.has_material_qa) base["Material QA"]++;
      if(r.has_weighment) base["Weighment"]++;
      if(r.has_grn) base["GRN"]++;
      if(r.has_grn) base["Labels"]++;
      if(r.has_invoice) base["Invoice"]++;
    }
    return base;
  },[journeyRows]);

  // Backlog per stage for badges (simplified)
  const stageBacklog=useMemo(()=>{
    if(!journeyRows?.length) return {};
    const backlog={
      "PO Created":0,
      "Gate Entry":journeyRows.filter((r)=> !r.has_gate_entry).length,
      "Vehicle QA":journeyRows.filter((r)=> r.has_gate_entry&&!r.has_vehicle_qa).length,
      "Material QA":journeyRows.filter((r)=> r.has_vehicle_qa&&!r.has_material_qa).length,
      "Weighment":journeyRows.filter((r)=> r.has_material_qa&&!r.has_weighment).length,
      "GRN":journeyRows.filter((r)=> r.has_weighment&&!r.has_grn).length,
      "Invoice":journeyRows.filter((r)=> r.has_grn&&!r.has_invoice).length,
      "Labels":0
    };
    return backlog;
  },[journeyRows]);

  /* ---------------- Funnel narrative (human readable) ---------------- */

  const funnelLinksOrdered=useMemo(()=>{
    if(!sankeyLinks?.length) return [];
    const idx=(stage)=> STAGES.indexOf(stage);
    return [...sankeyLinks].sort((a,b)=>{
      const ia=idx(a.stage_from);
      const ib=idx(b.stage_from);
      if(ia===ib) return idx(a.stage_to)-idx(b.stage_to);
      return ia-ib;
    });
  },[sankeyLinks]);

  const funnelDropSummary=useMemo(()=>{
    const start=funnelLinksOrdered.find((l)=> l.stage_from==="PO Created"&&l.stage_to==="Gate Entry");
    const end=funnelLinksOrdered.find((l)=> l.stage_from==="GRN"&&l.stage_to==="Invoice");
    if(!start||!end||!start.po_count) return null;
    const lost=start.po_count-end.po_count;
    const pct=lost>0?Math.round((lost*100)/start.po_count):0;
    return{
      start:start.po_count,
      end:end.po_count,
      lost,
      pct
    };
  },[funnelLinksOrdered]);

  // Apply stage filter to funnel links (for charts + narrative)
  const filteredFunnelLinks=useMemo(()=>{
    if(selectedStage==="ALL") return funnelLinksOrdered;
    return funnelLinksOrdered.filter((l)=> l.stage_from===selectedStage||l.stage_to===selectedStage);
  },[funnelLinksOrdered,selectedStage]);

  /* -------- Map link → PO list, derived from journeyRows -------- */

  const linkPoLookup=useMemo(()=>{
    if(!journeyRows?.length||!funnelLinksOrdered.length) return {};
    const map={};

    const getPosForLink=(from,to)=>{
      const toFlag=STAGE_FLAG_MAP[to];
      const fromFlag=STAGE_FLAG_MAP[from];
      return journeyRows.filter((r)=>{
        if(toFlag&&!r[toFlag]) return false;
        if(fromFlag&&!r[fromFlag]) return false;
        return true;
      });
    };

    for(const link of funnelLinksOrdered){
      const key=`${link.stage_from}|${link.stage_to}`;
      if(!map[key]){
        map[key]=getPosForLink(link.stage_from,link.stage_to);
      }
    }
    return map;
  },[journeyRows,funnelLinksOrdered]);

  const modalPoList=useMemo(()=>{
    if(!modalLink) return [];
    const key=`${modalLink.stage_from}|${modalLink.stage_to}`;
    return linkPoLookup[key]||[];
  },[modalLink,linkPoLookup]);

  /* ---------------- Simple derived lists for tabs ---------------- */

  const filteredVendorPerf=useMemo(()=>{
    if(selectedVendor==="all") return vendorPerf||[];
    return (vendorPerf||[]).filter((v)=> v.vendor_id===selectedVendor);
  },[vendorPerf,selectedVendor]);

  const topVendorIssues=useMemo(()=>{
    if(!filteredVendorPerf?.length) return [];
    return [...filteredVendorPerf]
      .filter((v)=> v.qa_pass_rate!==null&&v.qa_pass_rate!==undefined)
      .sort((a,b)=> (a.qa_pass_rate||0)-(b.qa_pass_rate||0))
      .slice(0,5);
  },[filteredVendorPerf]);

  const topReconIssues=useMemo(()=>{
    if(!reconRows?.length) return [];
    let rows=[...reconRows].map((r)=>({
      ...r,
      abs_diff:Math.abs(Number(r.qty_diff)||0)
    }));

    // Mode filter
    if(reconMode==="mismatch"){
      rows=rows.filter((r)=> r.abs_diff>0.0001); // only true discrepancies
    }

    // PO text filter
    if(reconPoFilter.trim()){
      const q=reconPoFilter.trim().toUpperCase();
      rows=rows.filter((r)=> String(r.po_no||"").toUpperCase().includes(q));
    }

    return rows
      .sort((a,b)=> b.abs_diff-a.abs_diff)
      .slice(0,10);
  },[reconRows,reconPoFilter,reconMode]);

  const topQualitySignals=useMemo(()=>{
    if(!qualityRows?.length) return [];
    return qualityRows.slice(0,5);
  },[qualityRows]);

  const describeReconRow=(r)=>{
    const rawDiff=Number(r.qty_diff??r.abs_diff??0);
    const absDiff=Math.abs(rawDiff);

    const labelQtyRaw=r.label_total_qty;
    const invoiceQtyRaw=r.invoice_total_qty;
    const hasLabelQty=labelQtyRaw!==null&&labelQtyRaw!==undefined&&!Number.isNaN(Number(labelQtyRaw));
    const hasInvoiceQty=invoiceQtyRaw!==null&&invoiceQtyRaw!==undefined&&!Number.isNaN(Number(invoiceQtyRaw));
    const labelQty=hasLabelQty?Number(labelQtyRaw):null;
    const invoiceQty=hasInvoiceQty?Number(invoiceQtyRaw):null;

    let direction;
    if(absDiff<=0.0001){
      direction="balanced between labels and invoice";
    }else if(rawDiff>0){
      direction="more on labels than invoice";
    }else{
      direction="more on invoice than labels";
    }

    const qtyBits=[];
    if(hasLabelQty||hasInvoiceQty){
      qtyBits.push(`labels: ${hasLabelQty?formatNumber(labelQty):"--"}`);
      qtyBits.push(`invoice: ${hasInvoiceQty?formatNumber(invoiceQty):"--"}`);
    }

    const hasGrnText=r.has_grn?"GRN posted":"GRN not yet posted";
    const invoiceText=r.invoice_id?"invoice posted":"invoice not yet posted";

    let reason="";
    if(absDiff<=0.0001){
      if(hasLabelQty&&hasInvoiceQty){
        reason="Balanced: label and invoice totals match within tolerance.";
      }else if(hasInvoiceQty&&!hasLabelQty){
        reason="Invoice shows quantity but no label quantity captured yet – check label printing/scan.";
      }else if(hasLabelQty&&!hasInvoiceQty){
        reason="Labels exist but invoice is missing – check invoice posting.";
      }else{
        reason="No label or invoice quantity captured yet.";
      }
    }else{
      if(hasLabelQty&&hasInvoiceQty){
        if(rawDiff>0){
          reason="More labels than invoiced – potential over-labelling or short-invoice.";
        }else{
          reason="Invoice quantity exceeds labels – potential under-labelling or over-invoice.";
        }
      }else if(hasInvoiceQty&&!hasLabelQty){
        reason="Invoice exists but no labels – material may have been invoiced without label capture.";
      }else if(hasLabelQty&&!hasInvoiceQty){
        reason="Labels exist but invoice not posted – GRN may be pending invoice link.";
      }else{
        reason="Qty mismatch flagged but quantities are not fully captured.";
      }
    }

    const diffText=formatNumber(absDiff);

    return `PO ${r.po_no} – qty difference ${diffText} (${direction}). ${qtyBits.join(" · ")}${
      qtyBits.length?" · ":""
    }${hasGrnText}, ${invoiceText}. Reason: ${reason}`;
  };

  // Debug hook for a specific PO
  const debugPoNo="MFI/25/PO/00117";
  const debugReconRow=useMemo(
    ()=> (reconRows||[]).find((r)=> r.po_no===debugPoNo),
    [reconRows]
  );

  /* ---------------- Chart data transforms ---------------- */

  const overviewChartData=useMemo(()=>{
    const baseData=STAGES.map((stage)=>({
      stage,
      count:stageSummary[stage]||0
    }));
    if(selectedStage==="ALL") return baseData;
    return baseData.filter((row)=> row.stage===selectedStage);
  },[stageSummary,selectedStage]);

  const vendorChartData=useMemo(()=>{
    return filteredVendorPerf
      .map((v)=>({
        name:getVendorLabel(v.vendor_id),
        poCount:v.po_count||0,
        qaPass:Math.round((v.qa_pass_rate||0)*100)
      }))
      .sort((a,b)=> b.poCount-a.poCount)
      .slice(0,6);
  },[filteredVendorPerf]);

  const reconChartData=useMemo(()=>{
    if(!reconRows?.length) return [];
    const buckets=[
      {label:"≤25",min:0,max:25},
      {label:"25–50",min:25,max:50},
      {label:"50–100",min:50,max:100},
      {label:"100–250",min:100,max:250},
      {label:"250–500",min:250,max:500},
      {label:">500",min:500,max:Infinity}
    ];
    return buckets.map((b)=>({
      bucket:b.label,
      count:reconRows.filter((r)=>{
        const d=Math.abs(Number(r.qty_diff)||0);
        return d>=b.min&&d<(b.max===Infinity?1e12:b.max);
      }).length
    }));
  },[reconRows]);

  // Sankey data with short node labels and stage filter
  const sankeyData=useMemo(()=>{
    if(!filteredFunnelLinks.length) return{nodes:[],links:[]};
    const nodes=STAGES.map((stage)=>({
      name:STAGE_SHORT[stage]||stage,
      fullName:stage
    }));
    const stageIndex=(stage)=> STAGES.indexOf(stage);
    const links=filteredFunnelLinks
      .map((l)=>({
        source:stageIndex(l.stage_from),
        target:stageIndex(l.stage_to),
        value:l.po_count||0
      }))
      .filter((x)=> x.source>=0&&x.target>=0&&x.value>0);
    return{nodes,links};
  },[filteredFunnelLinks]);

  // Bar-style funnel using compact labels
  const funnelBarData=useMemo(()=>{
    if(!filteredFunnelLinks.length) return [];
    return filteredFunnelLinks.map((l)=>{
      const labels=getTransitionLabels(l.stage_from,l.stage_to);
      return{
        labelShort:labels.short,
        labelFull:labels.full,
        poCount:l.po_count||0
      };
    });
  },[filteredFunnelLinks]);

  /* ---------------- Handlers for funnel drilldown ---------------- */

  const handleFunnelBarClick=(barData)=>{
    const payload=barData&&barData.payload;
    if(!payload||!payload.labelFull) return;
    const parts=payload.labelFull.split("→");
    if(parts.length!==2) return;
    const from=parts[0].trim();
    const to=parts[1].trim();
    setModalLink({stage_from:from,stage_to:to});
  };

  const closeModal=()=>{
    setModalLink(null);
  };

  /* ---------------- Render ---------------- */

  const activeHelp=TAB_HELP[activeTab];

  return(
    <div
      className="flex flex-col gap-4 h-full text-slate-900"
      style={{
        fontFamily:'Inter,"IBM Plex Sans",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
      }}
    >
      {/* Branded header with gradient */}
      <Card className="rounded-2xl overflow-hidden border-none shadow-md p-0">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-white/10 flex items-center justify-center shadow-sm">
              <Factory className="w-5 h-5 text-blue-100"/>
            </div>
            <div>
              <h1 className="text-sm md:text-base font-semibold tracking-tight">
                DigitizerX Supply Chain Intelligence Hub
              </h1>
              <p className="text-[11px] md:text-xs text-blue-100/90">
                Unified view of PO → Gate → QA → Weighment → GRN → Labels → Invoice
              </p>
            </div>
          </div>

          {/* Filters with icons */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] md:text-xs">
            {loading&&(
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/10 text-blue-50 border border-blue-300/40">
                <Loader2 className="w-3 h-3 animate-spin"/> Loading {dateLabel}…
              </div>
            )}
            {error&&(
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                <AlertTriangle className="w-3 h-3"/> {error}
              </div>
            )}

            {/* Date filter – dark select */}
            <div className="flex items-center gap-1">
              <CalendarClock className="w-3 h-3 text-blue-100 mr-1"/>
              <div className="relative">
                <select
                  value={datePreset}
                  onChange={(e)=>setDatePreset(e.target.value)}
                  className="bg-slate-800 text-white text-[11px] outline-none border border-white/20 rounded-full px-2 pr-6 py-1 appearance-none"
                >
                  <option value="today">Today</option>
                  <option value="7d">Last 7 days</option>
                  <option value="15d">Last 15 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="lifetime">Lifetime</option>
                  <option value="custom">Custom…</option>
                </select>
                <ChevronDown className="w-3 h-3 text-blue-100 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"/>
              </div>
              {datePreset==="custom"&&(
                <div className="flex items-center gap-1 ml-1">
                  <input
                    type="number"
                    min={1}
                    value={customDays}
                    onChange={(e)=>setCustomDays(parseInt(e.target.value||"0",10)||0)}
                    className="w-14 bg-slate-900 text-white border border-white/20 rounded-full px-2 py-0.5 text-[11px] outline-none"
                  />
                  <span className="text-[10px] text-blue-100">days</span>
                </div>
              )}
            </div>

            {/* Vendor filter – dark select */}
            <div className="flex items-center gap-1">
              <Users className="w-3 h-3 text-blue-100 mr-1"/>
              <div className="relative">
                <select
                  value={selectedVendor}
                  onChange={(e)=>setSelectedVendor(e.target.value)}
                  className="bg-slate-800 text-white text-[11px] outline-none border border-white/20 rounded-full px-2 pr-6 py-1 appearance-none"
                >
                  <option value="all">All Vendors</option>
                  {vendorOptions.map((v)=>(
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-blue-100 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"/>
              </div>
            </div>

            {/* Plant filter label */}
            <div className="hidden sm:flex items-center gap-1 bg-white/5 px-2 py-1 rounded-full border border-white/20">
              <Filter className="w-3 h-3 text-blue-100 mr-1"/>
              <span className="text-[11px] text-blue-50">All Plants</span>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">Perfect Order Rate</div>
            <LineChart className="w-3.5 h-3.5 text-blue-500"/>
          </div>
          <div className="text-lg font-semibold">
            {kpiText(summary.perfectOrderRate,"%")}
          </div>
        </Card>
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">End-to-End Cycle Time</div>
            <Activity className="w-3.5 h-3.5 text-emerald-500"/>
          </div>
          <div className="text-lg font-semibold">
            {summary.avgCycleDays===null
              ?"-- days"
              :`${Number(summary.avgCycleDays).toFixed(1)} days`}
          </div>
        </Card>
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">Quality Cost Index</div>
            <Network className="w-3.5 h-3.5 text-rose-500"/>
          </div>
          <div className="text-lg font-semibold">
            {kpiText(summary.qualityCostIndex,"%")}
          </div>
        </Card>
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">First-Pass Yield</div>
            <ArrowRightCircle className="w-3.5 h-3.5 text-emerald-500"/>
          </div>
          <div className="text-lg font-semibold">
            {kpiText(summary.firstPassYield,"%")}
          </div>
        </Card>
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">Doc Accuracy</div>
            <LineChart className="w-3.5 h-3.5 text-indigo-500"/>
          </div>
          <div className="text-lg font-semibold">
            {kpiText(summary.docAccuracy,"%")}
          </div>
        </Card>
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">Invoices Under Review</div>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500"/>
          </div>
          <div className="text-lg font-semibold">
            {summary.invoicesUnderReview??"--"}
          </div>
        </Card>
        <Card className="p-3 rounded-xl shadow-sm border border-slate-200 bg-white">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-slate-500">Projected Bottleneck</div>
            <Factory className="w-3.5 h-3.5 text-sky-500"/>
          </div>
          <div className="text-xs font-semibold truncate">
            {summary.projectedBottleneck||"--"}
          </div>
        </Card>
      </div>

      {/* Journey pipeline */}
      <Card className="p-3 rounded-2xl shadow-sm border border-slate-200 bg-white">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-semibold tracking-wide flex items-center gap-1">
            <LineChart className="w-3 h-3 text-blue-500"/>
            End-to-End Journey
          </div>
          <div className="text-[11px] text-slate-500">
            Flow snapshot · POs in range: {summary.totalPos||0}
          </div>
        </div>
        <div className="flex flex-wrap items-stretch justify-between gap-2 text-[11px]">
          {STAGES.map((stage)=>{
            const isActive=selectedStage===stage;
            const backlogCount=stageBacklog[stage]||0;
            return(
              <button
                key={stage}
                type="button"
                onClick={()=>setSelectedStage((prev)=> prev===stage?"ALL":stage)}
                className={`flex-1 min-w-[80px] flex flex-col items-center gap-1 focus:outline-none ${
                  isActive?"scale-[1.02]":""
                }`}
              >
                <div
                  className={`relative rounded-full px-3 py-1 border text-[11px] font-medium transition-colors ${
                    isActive
                      ?"bg-blue-50 border-blue-500 text-blue-800"
                      :"bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  <span>{stage}</span>
                  <span
                    className={`ml-2 inline-block h-2 w-2 rounded-full ${
                      backlogCount>0?"bg-rose-500":"bg-emerald-500"
                    }`}
                    title={
                      backlogCount>0
                        ?`${backlogCount} POs pending at this stage`
                        :"Flowing – no backlog"
                    }
                  />
                </div>
                <div className="text-[10px] text-slate-500">
                  Cnt: {stageSummary[stage]??0} · Backlog: {backlogCount}
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-3 h-1 rounded-full bg-gradient-to-r from-blue-100 via-emerald-100 to-indigo-100"/>
      </Card>

      {/* Tabs */}
      <div className="flex gap-2 text-xs border-b pb-1">
        {[
          {id:"overview",label:"Overview"},
          {id:"funnel",label:"Procurement Funnel"},
          {id:"vendors",label:"Vendor Performance"},
          {id:"quality",label:"Quality Intelligence"},
          {id:"recon",label:"Financial-Physical Recon"}
        ].map((tab)=>(
          <Button
            key={tab.id}
            variant={activeTab===tab.id?"default":"ghost"}
            size="sm"
            onClick={()=>setActiveTab(tab.id)}
            className="text-xs px-3 py-1 rounded-full"
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* Main content area with side info panel */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)] gap-3 overflow-auto min-h-0">
        {/* Left column: charts + narrative */}
        <div className="flex flex-col gap-3 min-h-0">
          {/* Charts panel */}
          <Card className="p-3 min-h-[220px] rounded-2xl shadow-sm border border-slate-200 bg-white min-w-0 min-h-0">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-semibold flex items-center gap-1">
                {activeTab==="overview"&&(<LineChart className="w-3 h-3 text-blue-500"/>)}
                {activeTab==="funnel"&&(<Network className="w-3 h-3 text-indigo-500"/>)}
                {activeTab==="vendors"&&(<Users className="w-3 h-3 text-emerald-500"/>)}
                {activeTab==="quality"&&(<Activity className="w-3 h-3 text-rose-500"/>)}
                {activeTab==="recon"&&(<AlertTriangle className="w-3 h-3 text-amber-500"/>)}
                <span>
                  {activeTab==="overview"&&"Stage Workload & Trends"}
                  {activeTab==="funnel"&&"Procurement Funnel"}
                  {activeTab==="vendors"&&"Vendor Performance Snapshot"}
                  {activeTab==="quality"&&"Quality Signals Overview"}
                  {activeTab==="recon"&&"Discrepancy Horizon View"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedStage!=="ALL"&&(
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Stage: {selectedStage}
                  </span>
                )}
                <span className="text-[10px] text-slate-400">
                  Chart view · {dateLabel}
                </span>
                {activeTab==="funnel"&&(
                  <button
                    type="button"
                    onClick={()=>setEnableSankey((v)=>!v)}
                    className="text-[10px] px-2 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  >
                    {enableSankey?"Sankey: On":"Sankey: Off"}
                  </button>
                )}
              </div>
            </div>

            {loading&&(
              <div className="h-[220px] flex flex-col gap-2">
                <SkeletonBlock className="h-6"/>
                <SkeletonBlock className="flex-1"/>
              </div>
            )}

            {!loading&&(
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeTab}-${enableSankey?"s":"b"}-${selectedStage}`}
                  initial={{opacity:0,scale:0.98}}
                  animate={{opacity:1,scale:1}}
                  exit={{opacity:0,scale:0.98}}
                  transition={{duration:0.18}}
                  className="w-full min-w-0"
                >
                  {activeTab==="overview"&&(
                    <ChartFrame height={260}>
                      <BarChart
                        data={overviewChartData}
                        margin={{top:10,right:16,left:0,bottom:20}}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                        <XAxis dataKey="stage" angle={-25} textAnchor="end" height={40}/>
                        <YAxis/>
                        <Tooltip/>
                        <Bar dataKey="count" radius={[6,6,0,0]} fill="#3b82f6"/>
                      </BarChart>
                    </ChartFrame>
                  )}

                  {activeTab==="funnel"&&(
                    enableSankey
                      ?(
                        sankeyData.nodes.length>0
                          ?(
                            <ChartFrame height={260}>
                              <Sankey
                                data={sankeyData}
                                nodePadding={24}
                                margin={{top:10,right:16,left:16,bottom:10}}
                                link={{stroke:"#60a5fa"}}
                                node={{
                                  fill:"#1d4ed8",
                                  stroke:"#1d4ed8"
                                }}
                              >
                                <Tooltip/>
                              </Sankey>
                            </ChartFrame>
                          )
                          :(
                            <div className="h-[260px] w-full min-w-0 flex items-center justify-center text-[11px] text-slate-500">
                              No funnel data yet for the selected range.
                            </div>
                          )
                      )
                      :(
                        funnelBarData.length>0
                          ?(
                            <ChartFrame height={260}>
                              <BarChart
                                data={funnelBarData}
                                layout="vertical"
                                margin={{top:5,right:16,left:80,bottom:5}}
                              >
                                <CartesianGrid strokeDasharray="3 3" horizontal={false}/>
                                <XAxis type="number"/>
                                <YAxis
                                  dataKey="labelShort"
                                  type="category"
                                  tick={{fontSize:10}}
                                  width={80}
                                />
                                <Tooltip
                                  formatter={(value)=>[value,"POs"]}
                                  labelFormatter={(_,payload)=>payload?.[0]?.payload?.labelFull||""}
                                />
                                <Bar
                                  dataKey="poCount"
                                  radius={[0,6,6,0]}
                                  fill="#60a5fa"
                                  name="POs"
                                  onClick={handleFunnelBarClick}
                                />
                              </BarChart>
                            </ChartFrame>
                          )
                          :(
                            <div className="h-[260px] w-full min-w-0 flex items-center justify-center text-[11px] text-slate-500">
                              No funnel data yet for the selected range.
                            </div>
                          )
                      )
                  )}

                  {activeTab==="vendors"&&(
                    vendorChartData.length>0
                      ?(
                        <ChartFrame height={260}>
                          <BarChart
                            data={vendorChartData}
                            layout="vertical"
                            margin={{top:5,right:16,left:80,bottom:5}}
                          >
                            <CartesianGrid strokeDasharray="3 3" horizontal={false}/>
                            <XAxis type="number"/>
                            <YAxis dataKey="name" type="category"/>
                            <Tooltip/>
                            <Bar
                              dataKey="poCount"
                              radius={[0,6,6,0]}
                              fill="#22c55e"
                              name="POs"
                            />
                          </BarChart>
                        </ChartFrame>
                      )
                      :(
                        <div className="h-[260px] w-full min-w-0 flex items-center justify-center text-[11px] text-slate-500">
                          No vendor rows yet. Check dx_vendor_performance in SQL.
                        </div>
                      )
                  )}

                  {activeTab==="recon"&&(
                    reconChartData.length>0
                      ?(
                        <ChartFrame height={260}>
                          <AreaChart
                            data={reconChartData}
                            margin={{top:10,right:16,left:0,bottom:20}}
                          >
                            <CartesianGrid strokeDasharray="3 3"/>
                            <XAxis dataKey="bucket"/>
                            <YAxis allowDecimals={false}/>
                            <Tooltip/>
                            <Area
                              type="monotone"
                              dataKey="count"
                              stroke="#f97316"
                              fill="url(#reconGradient)"
                            />
                            <defs>
                              <linearGradient id="reconGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#fed7aa" stopOpacity={0.9}/>
                                <stop offset="95%" stopColor="#fed7aa" stopOpacity={0.1}/>
                              </linearGradient>
                            </defs>
                          </AreaChart>
                        </ChartFrame>
                      )
                      :(
                        <div className="h-[260px] w-full min-w-0 flex items-center justify-center text-[11px] text-slate-500">
                          No discrepancies detected in dx_fin_physical_recon.
                        </div>
                      )
                  )}

                  {activeTab==="quality"&&(
                    topQualitySignals.length>0
                      ?(
                        <div className="h-[260px] w-full min-w-0 flex flex-col gap-2 text-[11px] text-slate-600">
                          <p>
                            Top {topQualitySignals.length} quality correlation rows returned by{" "}
                            <code className="text-[10px] bg-slate-50 px-1 py-0.5 rounded">
                              dx_quality_corr
                            </code>.
                          </p>
                          <pre className="flex-1 text-[9px] bg-slate-50 rounded-md p-2 overflow-auto">
                            {JSON.stringify(topQualitySignals.slice(0,3),null,2)}
                          </pre>
                        </div>
                      )
                      :(
                        <div className="h-[260px] w-full min-w-0 flex items-center justify-center text-[11px] text-slate-500">
                          No quality correlation data yet (dx_quality_corr empty).
                        </div>
                      )
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </Card>

          {/* Details / narrative panel */}
          <Card className="p-3 min-h-[220px] rounded-2xl shadow-sm border border-slate-200 bg-white">
            <div className="text-xs font-semibold mb-2 flex items-center gap-1">
              <Filter className="w-3 h-3 text-blue-500"/>
              {activeTab==="overview"&&"Bottlenecks & Alerts"}
              {activeTab==="funnel"&&"Stage Drop-offs & Drilldown"}
              {activeTab==="vendors"&&"Vendor Detail / Recent Shipments"}
              {activeTab==="quality"&&"High-Risk Patterns & Scores"}
              {activeTab==="recon"&&"Discrepancy List & Invoice Audit"}
            </div>
            <div className="h-full text-[11px] text-slate-600 space-y-2 overflow-auto leading-snug">
              {/* Vendors tab narrative */}
              {activeTab==="vendors"&&topVendorIssues.length>0&&(
                <ul className="space-y-1">
                  {topVendorIssues.map((v)=>(
                    <li key={v.vendor_id}>
                      <span className="font-medium">{getVendorLabel(v.vendor_id)}</span>
                      {" – "}
                      {v.po_count} POs in range, QA pass rate{" "}
                      <span className="font-medium">
                        {kpiText(Math.round((v.qa_pass_rate||0)*100),"%")}
                      </span>.
                      {/* For now just jump to that vendor in the charts */}
                      <button
                        type="button"
                        onClick={()=>{
                          setSelectedVendor(v.vendor_id);
                          setActiveTab("overview");
                        }}
                        className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full border border-slate-200 text-[10px] text-slate-600 hover:bg-slate-50"
                      >
                        Focus vendor
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {/* Recon tab narrative, controls + list */}
              {activeTab==="recon"&&(
                <>
                  <p className="text-[10px] text-slate-400 mb-1">
                    Debug · PO {debugPoNo}: {debugReconRow?"present in reconRows":"not present in reconRows"}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-[10px] text-slate-500">Mode:</span>
                    <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 overflow-hidden">
                      <button
                        type="button"
                        onClick={()=>setReconMode("mismatch")}
                        className={`px-2 py-0.5 text-[10px] ${
                          reconMode==="mismatch"
                            ?"bg-slate-800 text-white"
                            :"text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Only mismatches
                      </button>
                      <button
                        type="button"
                        onClick={()=>setReconMode("all")}
                        className={`px-2 py-0.5 text-[10px] border-l border-slate-200 ${
                          reconMode==="all"
                            ?"bg-slate-800 text-white"
                            :"text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Show all POs
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Filter by PO:</span>
                      <input
                        value={reconPoFilter}
                        onChange={(e)=>setReconPoFilter(e.target.value)}
                        placeholder="e.g. MFI/25/PO/00117"
                        className="text-[10px] px-2 py-0.5 border border-slate-200 rounded-full outline-none"
                      />
                    </div>
                  </div>

                  {topReconIssues.length>0?(
                    <>
                      <p className="text-[11px] text-slate-500">
                        {reconMode==="mismatch"
                          ?`Showing top ${topReconIssues.length} POs where label quantity and invoice quantity do not match.`
                          :`Showing top ${topReconIssues.length} POs from recon view (including balanced rows).`}
                      </p>
                      <ul className="space-y-1">
                        {topReconIssues.map((r,idx)=>{
                          const absDiff=Math.abs(Number(r.qty_diff??r.abs_diff??0));
                          const isBalanced=absDiff<=0.0001;
                          return(
                            <li
                              key={r.po_id||`${r.po_no||"PO"}-${idx}`}
                              className="flex flex-wrap items-start gap-1"
                            >
                              <span
                                className={`mt-[1px] inline-flex items-center px-1.5 py-[1px] rounded-full text-[9px] font-semibold border ${
                                  isBalanced
                                    ?"bg-emerald-100 text-emerald-800 border-emerald-200"
                                    :"bg-rose-100 text-rose-800 border-rose-200"
                                }`}
                              >
                                {isBalanced?"OK":"Mismatch"}
                              </span>
                              <span className="flex-1">
                                {describeReconRow(r)}
                                <button
                                  type="button"
                                  onClick={()=>goToMaterialInwardWithPo(r.po_no)}
                                  className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full border border-slate-200 text-[10px] text-slate-600 hover:bg-slate-50"
                                >
                                  View PO report
                                </button>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  ):(
                    <p className="text-[11px] text-slate-500">
                      {reconRows.length===0
                        ?"No rows returned from dx_fin_physical_recon for this period."
                        :reconMode==="mismatch"
                          ?"No quantity mismatches for the current filters. Try 'Show all POs' or clear the PO filter."
                          :"No POs match the current PO filter. Clear the PO filter to see all rows."}
                    </p>
                  )}
                </>
              )}

              {/* Quality tab */}
              {activeTab==="quality"&&topQualitySignals.length>0&&(
                <p className="text-[11px] text-slate-500">
                  Use this panel to narrate which materials, vendors, or plants appear most
                  frequently in non-OK MI forms and link back to line-clearance dashboards.
                </p>
              )}

              {/* Overview tab */}
              {activeTab==="overview"&&(
                <div>
                  <p>
                    Focus on POs currently stuck at{" "}
                    <span className="font-semibold">
                      {summary.projectedBottleneck}
                    </span>{" "}
                    and review whether additional capacity or approvals are needed to clear
                    the queue.
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    Tip: use funnel drilldown and AI auto-reports to brief QA/Stores teams
                    on delayed POs.
                  </p>
                </div>
              )}

              {/* Funnel tab narrative */}
              {activeTab==="funnel"&&(
                <div className="space-y-2">
                  {selectedStage!=="ALL"&&(
                    <p className="text-[10px] text-slate-500">
                      Filtering funnel to links touching{" "}
                      <span className="font-semibold">{selectedStage}</span>.
                    </p>
                  )}
                  {funnelDropSummary&&(
                    <p>
                      In this period,{" "}
                      <span className="font-semibold">
                        {funnelDropSummary.start} POs
                      </span>{" "}
                      were created and{" "}
                      <span className="font-semibold">
                        {funnelDropSummary.end} POs
                      </span>{" "}
                      reached invoicing. That means{" "}
                      <span className="font-semibold">
                        {funnelDropSummary.lost} POs
                      </span>{" "}
                      ({funnelDropSummary.pct}% of created POs) are still sitting somewhere
                      between GRN and Invoice.
                    </p>
                  )}
                  {filteredFunnelLinks.length>0&&(
                    <ul className="space-y-1">
                      {filteredFunnelLinks.slice(0,10).map((l,idx)=>(
                        <li key={`${l.stage_from}-${l.stage_to}-${idx}`}>
                          <span className="font-medium">
                            {l.stage_from} → {l.stage_to}
                          </span>
                          {": "}
                          {l.po_count} POs
                          {l.total_value!==null&&l.total_value!==undefined&&(
                            <> (total value {formatNumber(l.total_value)})</>
                          )}{" "}
                          moved through this transition in the selected period.
                        </li>
                      ))}
                    </ul>
                  )}
                  {filteredFunnelLinks.length===0&&(
                    <p>No funnel data yet for the selected range.</p>
                  )}
                </div>
              )}

              {/* Empty states for other tabs */}
              {topVendorIssues.length===0&&activeTab==="vendors"&&(
                <div>No vendor rows yet. Check dx_vendor_performance in SQL.</div>
              )}
              {topQualitySignals.length===0&&activeTab==="quality"&&(
                <div>No quality correlation data yet (dx_quality_corr empty).</div>
              )}
            </div>
          </Card>
        </div>

        {/* Right column: Side Info Panel */}
        <Card className="p-3 rounded-2xl shadow-sm border border-slate-200 bg-slate-50/80 text-[11px] text-slate-700">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-800">
              {activeHelp?.title||"How to read this view"}
            </span>
            <span className="text-[9px] uppercase tracking-wide text-slate-400">
              View guide
            </span>
          </div>
          <p className="leading-snug whitespace-normal">
            {activeHelp?.body||"Select a tab above to see guidance for that view."}
          </p>
          <div className="mt-3 text-[10px] text-slate-500 space-y-1">
            {activeTab==="overview"&&(
              <p>
                Tip: Click a stage in the journey strip above to focus both charts and
                narrative on that bottleneck.
              </p>
            )}
            {activeTab==="funnel"&&(
              <p>
                Tip: Use the vertical funnel bars or Sankey to see where POs are dropping;
                click a bar to open the detailed PO list.
              </p>
            )}
            {activeTab==="vendors"&&(
              <p>
                Tip: Combine this with the vendor issues list below to decide which vendor
                to focus in the overview and funnel views.
              </p>
            )}
            {activeTab==="quality"&&(
              <p>
                Tip: Pair this with MI forms and CAPA logs to decide which materials,
                plants or vendors need deeper investigation.
              </p>
            )}
            {activeTab==="recon"&&(
              <p>
                Tip: Start with &quot;Only mismatches&quot;, then filter by PO or vendor
                and jump straight into the AI PO report for root-cause.
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* Modal for funnel link → PO drilldown */}
      {modalLink&&(
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-blue-50 flex items-center justify-center">
                  <ListChecks className="w-4 h-4 text-blue-600"/>
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-slate-800">
                    PO list for {modalLink.stage_from} → {modalLink.stage_to}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {modalPoList.length} POs matched this transition in the selected
                    window
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="h-7 w-7 inline-flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4"/>
              </button>
            </div>
            <div className="flex-1 overflow-auto text-[11px]">
              {modalPoList.length>0?(
                <table className="min-w-full text-left border-separate border-spacing-y-1 px-4 py-3">
                  <thead className="sticky top-0 bg-white z-10">
                    <tr className="text-[10px] text-slate-500">
                      <th className="px-4 py-1 font-medium">PO No</th>
                      <th className="px-2 py-1 font-medium">Vendor</th>
                      <th className="px-2 py-1 font-medium">Gate/QA/GRN</th>
                      <th className="px-2 py-1 font-medium">Invoice</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalPoList.map((r,idx)=>(
                      <tr
                        key={`${r.po_id||r.po_no||idx}`}
                        className="bg-slate-50 hover:bg-slate-100/80 cursor-pointer"
                      >
                        <td className="px-4 py-1 whitespace-nowrap font-medium text-slate-800">
                          <button
                            type="button"
                            onClick={()=>goToMaterialInwardWithPo(r.po_no||r.po_number)}
                            className="text-blue-700 hover:underline"
                          >
                            {r.po_no||r.po_number||"PO-?"}
                          </button>
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-slate-700">
                          {r.vendor_name||getVendorLabel(r.vendor_id)||"—"}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[10px] text-slate-600">
                          GE:{r.has_gate_entry?"✓":"–"} · VQA:{r.has_vehicle_qa?"✓":"–"} ·
                          MQA:{r.has_material_qa?"✓":"–"} · GRN:{r.has_grn?"✓":"–"}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap text-[10px] text-slate-600">
                          Invoice:{r.has_invoice?"✓":"–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ):(
                <div className="h-full flex items-center justify-center text-[11px] text-slate-500">
                  No POs found for this transition in the current range.
                </div>
              )}
            </div>
            <div className="px-4 py-2 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[10px] text-slate-500">
                Tip: Click a PO to open its AI auto-report with full movement and QC
                history.
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={closeModal}
                className="text-[11px] px-3 py-1 rounded-full"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SCMIntelligence;