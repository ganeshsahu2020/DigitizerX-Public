// src/components/submodules/materialanalytics/EBRProcessOrderIntelligence.jsx
import React,{useEffect,useMemo,useState}from "react";
import {motion,AnimatePresence}from "framer-motion";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  ZAxis,
  Sankey
}from "recharts";
import {
  Activity,
  Beaker,
  Box,
  Boxes,
  Brain,
  CheckCircle2,
  ChevronRight,
  Factory,
  Filter,
  Gauge,
  HelpCircle,
  History,
  Layers,
  LineChart as LineChartIcon,
  Loader2,
  Map as MapIcon,
  PackageSearch,
  ShieldCheck,
  Target,
  ThermometerSun,
  TriangleAlert,
  Bot
}from "lucide-react";
import {useNavigate}from "react-router-dom";

import {Card}from "../../ui/card";
import Button from "../../ui/button";
import {supabase}from "../../../utils/supabaseClient";

/* ─────────── constants & helpers ─────────── */

const RANGE_PRESETS=[
  {key:"today",label:"Today",days:0},
  {key:"7d",label:"Last 7d",days:7},
  {key:"15d",label:"Last 15d",days:15},
  {key:"30d",label:"Last 30d",days:30},
  {key:"lifetime",label:"Lifetime",days:null}
];

const TABS=[
  {key:"overview",label:"Dispensing Control Tower"},
  {key:"genealogy",label:"Material Genealogy"},
  {key:"efficiency",label:"Efficiency Matrix"},
  {key:"recon",label:"Batch Reconciliation"},
  {key:"flow",label:"Warehouse → Production"},
  {key:"equipment",label:"Equipment & Area"}
];

const STAGES=[
  {key:"orderCreated",label:"Order Created",flag:null},
  {key:"recipeLinked",label:"Recipe Linked",flag:"has_recipe_link"},
  {key:"apoaAssigned",label:"APOA Assigned",flag:"has_apoa"},
  {key:"equipmentCleaned",label:"Equipment Cleaned",flag:"has_equipment_cleaning"},
  {key:"lineCleared",label:"Line Cleared",flag:"has_line_clearance"},
  {key:"materialReserved",label:"Material Reserved",flag:"has_reservations"},
  {key:"picked",label:"Picked",flag:"has_picking"},
  {key:"staged",label:"Staged",flag:"has_staging"},
  {key:"dispensing",label:"Dispensing",flag:"has_dispensing"},
  {key:"stageout",label:"Stageout",flag:"has_stageout"},
  {key:"issued",label:"Issued to Production",flag:"has_issue"}
];

const TAB_HELP={
  overview:{
    title:"Dispensing Control Tower – Where are my batches?",
    body:"This view tracks each manufacturing process order across the full dispensing journey. Use stage chips to focus on orders that have or have not reached specific milestones like APOA, line clearance, or issue to production. The bar chart shows workload and backlog by stage so you can spot bottlenecks."
  },
  genealogy:{
    title:"Material Genealogy – Where did this lot come from?",
    body:"Follow a single lot (material_code + batch + label UID) from warehouse GRN through reservation, picking, staging, dispensing, stageout, and issue. Use this view when QA or investigations ask: ‘Where is every gram of this lot right now?’"
  },
  efficiency:{
    title:"Efficiency Matrix – Accuracy vs speed",
    body:"Each bubble represents an operator/material/area combination. The x-axis is dosing accuracy vs plan, y-axis is cycle time, and bubble size is batch volume. Use it to balance speed with accuracy and to target coaching where needed."
  },
  recon:{
    title:"Reconciliation – Planned vs actual vs issued",
    body:"This compares BOM planned quantities with reserved, staged, dispensed, and issued quantities per PO + material. Use the variance toggle to focus on lines that breach tolerance and require investigation before batch release."
  },
  flow:{
    title:"Flow – Warehouse → Staging → Production",
    body:"Visualises material mass moving from storage locations into staging, through dispensing, and finally into production issue locations over time. Use this view to identify congested staging areas and fragile locations that feed many open POs."
  },
  equipment:{
    title:"Equipment & Area Utilisation",
    body:"Shows cleaning cycles, line clearance status, and active dispensing sessions by equipment and area. Use it to check GMP readiness before scheduling new POs and to spot over/under-utilised weighing and dispensing stations."
  }
};

const isoToday=()=>new Date().toISOString().slice(0,10);

const addDays=(baseIso,delta)=>{
  if(delta===null)return null;
  const d=new Date(baseIso);
  d.setDate(d.getDate()-delta);
  return d.toISOString().slice(0,10);
};

const safeNum=(v)=>Number.isFinite(Number(v))?Number(v):0;
const pct=(num,den)=>den>0?Math.round((num*1000)/den)/10:0;
const formatQtyCell=(v)=>{
  const n=Number(v);
  if(!Number.isFinite(n))return "—";
  return n.toFixed(3);
};
const isUuid=(v)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const formatWhen=(v)=>{
  if(!v)return "";
  try{
    const d=new Date(v);
    if(Number.isNaN(d.getTime()))return String(v);
    const iso=d.toISOString();
    const date=iso.slice(0,10);
    const time=iso.slice(11,16);
    return `${date} ${time}`;
  }catch(e){
    return String(v);
  }
};

const pickOrderCreatedTs=(row)=>{
  if(!row)return null;
  return (
    row.order_created_at||
    row.created_at||
    row.first_event_ts||
    row.min_created_at||
    row.event_ts||
    null
  );
};

/* Genealogy lot key helper */
const lotKeyFromRow=(row)=>{
  const m=row?.material_code||"";
  const b=row?.item_batch_no||"";
  const l=row?.label_uid||"";
  return `${m} | ${b} | ${l}`;
};

/* Heuristic phase label from location code if backend does not provide explicit phase */
const inferPhaseFromLocation=(locationCode)=>{
  const code=(locationCode||"").toUpperCase();
  if(!code)return "Warehouse";
  if(code.includes("STAGE"))return "Staging";
  if(code.includes("ISSUE")||code.includes("LINE")||code.includes("PROD"))return "Issue";
  if(code.includes("DISP"))return "Dispensing";
  return "Warehouse";
};

/* Simple modal animation */
const modalBackdropVariants={
  hidden:{opacity:0},
  visible:{opacity:1},
  exit:{opacity:0}
};
const modalPanelVariants={
  hidden:{opacity:0,y:20,scale:0.97},
  visible:{opacity:1,y:0,scale:1},
  exit:{opacity:0,y:10,scale:0.97}
};

/* Stage badge style helper for drilldown "Stage Ref" column */
const getStageBadgeStyle=(stageKey,stageRef,type)=>{
  const ref=(stageRef||"").toUpperCase();
  const key=(stageKey||"").toString();
  if(type==="recon"){
    return {
      label:stageRef||"Reconciliation",
      className:"bg-amber-50 text-amber-800 border-amber-200"
    };
  }
  if(key==="apoaAssigned"||ref.includes("APOA")){
    return {
      label:stageRef||"APOA",
      className:"bg-indigo-50 text-indigo-800 border-indigo-200"
    };
  }
  if(key==="equipmentCleaned"||ref.includes("CLEAN")){
    return {
      label:stageRef||"Cleaning",
      className:"bg-emerald-50 text-emerald-800 border-emerald-200"
    };
  }
  if(key==="lineCleared"||ref.includes("CLEAR")){
    return {
      label:stageRef||"Line Clearance",
      className:"bg-blue-50 text-blue-800 border-blue-200"
    };
  }
  if(key==="materialReserved"||ref.includes("RESERV")){
    return {
      label:stageRef||"Reserved",
      className:"bg-sky-50 text-sky-800 border-sky-200"
    };
  }
  if(key==="picked"||ref.includes("PICK")){
    return {
      label:stageRef||"Picked",
      className:"bg-cyan-50 text-cyan-800 border-cyan-200"
    };
  }
  if(key==="staged"||ref.includes("STAGE")){
    return {
      label:stageRef||"Staged",
      className:"bg-violet-50 text-violet-800 border-violet-200"
    };
  }
  if(key==="dispensing"||ref.includes("DISP")){
    return {
      label:stageRef||"Dispensing",
      className:"bg-teal-50 text-teal-800 border-teal-200"
    };
  }
  if(key==="stageout"||ref.includes("STAGEOUT")||ref.includes("ISSUE_PREP")){
    return {
      label:stageRef||"Stageout",
      className:"bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200"
    };
  }
  if(key==="issued"||ref.includes("ISSUED")){
    return {
      label:stageRef||"Issued",
      className:"bg-emerald-50 text-emerald-800 border-emerald-200"
    };
  }
  if(ref.includes("LINE CLEAR")){
    return {
      label:stageRef,
      className:"bg-blue-50 text-blue-800 border-blue-200"
    };
  }
  if(ref.includes("CLEAN")){
    return {
      label:stageRef,
      className:"bg-emerald-50 text-emerald-800 border-emerald-200"
    };
  }
  if(!stageRef)return null;
  return {
    label:stageRef,
    className:"bg-slate-50 text-slate-700 border-slate-200"
  };
};

/* ─────────── main component ─────────── */

const EBRProcessOrderIntelligence=()=>{
  const navigate=useNavigate();

  /* default to Lifetime so old data is visible */
  const [rangePreset,setRangePreset]=useState("lifetime");
  const [fromDate,setFromDate]=useState(null);
  const [toDate,setToDate]=useState(null);

  const [productFilter,setProductFilter]=useState("");
  const [poFilter,setPoFilter]=useState("");
  const [ebrFilter,setEbrFilter]=useState("");
  const [areaFilter,setAreaFilter]=useState("");

  const [activeTab,setActiveTab]=useState("overview");
  const [selectedStage,setSelectedStage]=useState("dispensing");
  const [selectedLotKey,setSelectedLotKey]=useState("");

  const [journeyRows,setJourneyRows]=useState([]);
  const [genealogyRows,setGenealogyRows]=useState([]);
  const [efficiencyRows,setEfficiencyRows]=useState([]);
  const [reconRows,setReconRows]=useState([]);
  const [equipmentRows,setEquipmentRows]=useState([]);
  const [inventoryRows,setInventoryRows]=useState([]);

  const [areaLookup,setAreaLookup]=useState({});
  const [equipmentLookup,setEquipmentLookup]=useState({});

  const [isLoading,setIsLoading]=useState(false);
  const [loadError,setLoadError]=useState(null);

  const [drilldownOpen,setDrilldownOpen]=useState(false);
  const [drilldownContext,setDrilldownContext]=useState({type:null,label:null,stageKey:null,rows:[]});
  const [drilldownLoading,setDrilldownLoading]=useState(false);
  const [drilldownError,setDrilldownError]=useState(null);
  const [drilldownPoFilter,setDrilldownPoFilter]=useState("");

  const [activePoCode,setActivePoCode]=useState("");
  const [showExtraDetails,setShowExtraDetails]=useState(true);

  /* ─────────── effects: range & data loading ─────────── */

  useEffect(()=>{
    const preset=RANGE_PRESETS.find((p)=>p.key===rangePreset);
    const today=isoToday();
    if(!preset){
      setFromDate(addDays(today,7));
      setToDate(today);
      return;
    }
    if(preset.key==="lifetime"){
      setFromDate(null);
      setToDate(null);
    }else if(preset.key==="today"){
      setFromDate(today);
      setToDate(today);
    }else{
      setFromDate(addDays(today,preset.days));
      setToDate(today);
    }
  },[rangePreset]);

  useEffect(()=>{
    let isCancelled=false;
    const load=async()=>{
      setIsLoading(true);
      setLoadError(null);
      try{
        const rpcParams={
          from_ts:fromDate||null,
          to_ts:toDate||null,
          product_filter:productFilter||null,
          po_filter:poFilter||null,
          ebr_filter:ebrFilter||null,
          area_filter:areaFilter||null
        };
        const [
          {data:journeyData,error:journeyError},
          {data:genealogyData,error:genealogyError},
          {data:efficiencyData,error:efficiencyError},
          {data:reconData,error:reconError},
          {data:equipmentData,error:equipmentError},
          {data:inventoryData,error:inventoryError}
        ]=await Promise.all([
          supabase.rpc("dx_ebr_dispense_journey",rpcParams),
          supabase.rpc("dx_ebr_material_genealogy",rpcParams),
          supabase.rpc("dx_ebr_dispense_efficiency",rpcParams),
          supabase.rpc("dx_ebr_batch_recon",rpcParams),
          supabase.rpc("dx_ebr_equipment_status",rpcParams),
          supabase.rpc("dx_ebr_inventory_positions",rpcParams)
        ]);

        if(journeyError||genealogyError||efficiencyError||reconError||equipmentError||inventoryError){
          const firstError=journeyError||genealogyError||efficiencyError||reconError||equipmentError||inventoryError;
          console.error("EBRProcessOrderIntelligence RPC error",firstError);
          if(!isCancelled)setLoadError(firstError.message||"Failed to load dispensing intelligence data");
        }

        if(!isCancelled){
          setJourneyRows(Array.isArray(journeyData)?journeyData:[]);
          setGenealogyRows(Array.isArray(genealogyData)?genealogyData:[]);
          setEfficiencyRows(Array.isArray(efficiencyData)?efficiencyData:[]);
          setReconRows(Array.isArray(reconData)?reconData:[]);
          setEquipmentRows(Array.isArray(equipmentData)?equipmentData:[]);
          setInventoryRows(Array.isArray(inventoryData)?inventoryData:[]);
        }
      }catch(e){
        console.error("EBRProcessOrderIntelligence load error",e);
        if(!isCancelled)setLoadError(e?.message||"Unexpected error while loading data");
      }finally{
        if(!isCancelled)setIsLoading(false);
      }
    };
    load();
    return ()=>{isCancelled=true;};
  },[fromDate,toDate,productFilter,poFilter,ebrFilter,areaFilter]);

  /* lookup: area_master + equipment_master -> maps */

  useEffect(()=>{
    let cancelled=false;
    const loadLookups=async()=>{
      try{
        const [
          {data:areas,error:areaErr},
          {data:equips,error:eqErr}
        ]=await Promise.all([
          supabase.from("area_master").select("id,area_id,area_name"),
          supabase.from("equipment_master").select("id,equipment_id,equipment_name")
        ]);
        if(areaErr)console.warn("area_master lookup error",areaErr.message);
        if(eqErr)console.warn("equipment_master lookup error",eqErr.message);

        if(cancelled)return;

        const areaMap={};
        (areas||[]).forEach((a)=>{
          if(!a?.id)return;
          const label=a.area_name||a.area_id||a.id;
          areaMap[a.id]=label;
        });
        const equipMap={};
        (equips||[]).forEach((e)=>{
          if(!e?.id)return;
          const label=e.equipment_name||e.equipment_id||e.id;
          equipMap[e.id]=label;
        });
        setAreaLookup(areaMap);
        setEquipmentLookup(equipMap);
      }catch(err){
        console.warn("lookup load failed",err?.message);
      }
    };
    loadLookups();
    return ()=>{cancelled=true;};
  },[]);

  const resolveArea=(raw)=>{
    if(!raw)return "";
    if(isUuid(raw))return areaLookup[raw]||raw;
    return raw;
  };

  const resolveEquipment=(raw)=>{
    if(!raw)return "";
    if(isUuid(raw))return equipmentLookup[raw]||raw;
    return raw;
  };

  /* ─────────── derived: stage metrics ─────────── */

  const filteredJourneyRows=useMemo(()=>{
    if(!selectedStage||selectedStage==="orderCreated")return journeyRows||[];
    const stageCfg=STAGES.find((s)=>s.key===selectedStage);
    if(!stageCfg||!stageCfg.flag)return journeyRows||[];
    return (journeyRows||[]).filter((row)=>row?.[stageCfg.flag]);
  },[journeyRows,selectedStage]);

  const overviewOrders=useMemo(()=>{
    const rows=filteredJourneyRows||[];
    const byPo=new Map();
    rows.forEach((r)=>{
      const po=(r.po_code||"").toString().trim();
      if(!po)return;
      const existing=byPo.get(po);
      if(!existing){
        byPo.set(po,r);
        return;
      }
      const score=(row)=>{
        if(!row)return 0;
        let s=0;
        if(row.product_name)s++;
        if(row.ebr_no||row.bmr_no||row.bpr_no)s++;
        if(row.status)s++;
        return s;
      };
      if(score(r)>score(existing))byPo.set(po,r);
    });
    return Array.from(byPo.values());
  },[filteredJourneyRows]);

  const stageSummary=useMemo(()=>{
    const rows=journeyRows||[];
    const total=rows.length;
    return STAGES.map((stage)=>{
      if(stage.flag===null){
        return {key:stage.key,label:stage.label,completed:total,backlog:0};
      }
      let completed=0;
      rows.forEach((r)=>{
        if(r?.[stage.flag])completed++;
      });
      const backlog=Math.max(total-completed,0);
      return {key:stage.key,label:stage.label,completed,backlog};
    });
  },[journeyRows]);

  const projectedBottleneck=useMemo(()=>{
    if(!stageSummary.length)return null;
    const candidates=stageSummary.filter((s)=>s.key!=="orderCreated");
    if(!candidates.length)return null;
    let max=candidates[0];
    candidates.forEach((s)=>{
      if(s.backlog>max.backlog)max=s;
    });
    if(!max||max.backlog<=0)return null;
    return max;
  },[stageSummary]);

  /* ─────────── derived: genealogy lot options ─────────── */

  const lotOptions=useMemo(()=>{
    const rows=genealogyRows||[];
    const seen=new Set();
    const options=[];
    rows.forEach((row)=>{
      const key=lotKeyFromRow(row);
      if(!key.trim())return;
      if(seen.has(key))return;
      seen.add(key);
      options.push({key,label:key,row});
    });
    return options;
  },[genealogyRows]);

  useEffect(()=>{
    if(!selectedLotKey&&lotOptions.length>0){
      setSelectedLotKey(lotOptions[0].key);
    }
  },[lotOptions,selectedLotKey]);

  const selectedLotRow=useMemo(()=>{
    if(!selectedLotKey)return null;
    return (genealogyRows||[]).find((r)=>lotKeyFromRow(r)===selectedLotKey)||null;
  },[genealogyRows,selectedLotKey]);

  const genealogySankeyData=useMemo(()=>{
    if(!selectedLotRow)return null;
    const qtyIn=safeNum(selectedLotRow.qty_in);
    const qtyReserved=safeNum(selectedLotRow.qty_reserved);
    const qtyPicked=safeNum(selectedLotRow.qty_picked);
    const qtyStaged=safeNum(selectedLotRow.qty_staged);
    const qtyDispensed=safeNum(selectedLotRow.qty_dispensed);
    const qtyIssued=safeNum(selectedLotRow.qty_issued);

    const nodes=[
      {name:"Warehouse"},
      {name:"Reserved"},
      {name:"Picked"},
      {name:"Staged"},
      {name:"Dispensed"},
      {name:"Issued"}
    ];
    const links=[
      {source:0,target:1,value:Math.max(0.0001,qtyReserved||qtyIn)},
      {source:1,target:2,value:Math.max(0.0001,qtyPicked||qtyReserved)},
      {source:2,target:3,value:Math.max(0.0001,qtyStaged||qtyPicked)},
      {source:3,target:4,value:Math.max(0.0001,qtyDispensed||qtyStaged)},
      {source:4,target:5,value:Math.max(0.0001,qtyIssued||qtyDispensed)}
    ];
    return {nodes,links};
  },[selectedLotRow]);

  /* ─────────── derived: efficiency matrix ─────────── */

  const efficiencyPoints=useMemo(()=>{
    const rows=efficiencyRows||[];
    return rows.map((r)=>{
      const planned=safeNum(r.planned_qty);
      const dispensed=safeNum(r.dispensed_qty);
      const batchQty=safeNum(r.batch_qty||r.planned_qty);
      const started=r.disp_started_at?new Date(r.disp_started_at):null;
      const ended=r.disp_ended_at?new Date(r.disp_ended_at):null;
      const cycleMinutes=started&&ended?Math.max((ended-started)/60000,0):safeNum(r.cycle_minutes);
      let accuracy=0;
      if(planned>0){
        const variance=Math.abs(dispensed-planned)/planned;
        const tolerance=safeNum(r.tolerance_pct)/100||0.02;
        accuracy=Math.max(0,Math.min(100,Math.round((1-variance)*100)));
      }
      return {
        x:accuracy,
        y:cycleMinutes,
        z:batchQty,
        operator:r.dispensed_by_name||r.dispensed_by||"Unknown",
        material:r.material_code||"",
        po:r.po_code||"",
        area:resolveArea(r.area_uid||r.location_code||"")
      };
    });
  },[efficiencyRows,areaLookup]);

  /* ─────────── derived: reconciliation ─────────── */

  const reconWithVariance=useMemo(()=>{
    const rows=reconRows||[];
    return rows.map((r)=>{
      const planned=safeNum(r.planned_qty);
      const dispensed=safeNum(r.dispensed_qty);
      const issued=safeNum(r.issued_qty);
      const varianceQty=dispensed-planned;
      const variancePct=planned>0?(varianceQty/planned)*100:0;
      const yieldPercent=safeNum(r.yield_percent||(planned>0?(issued/planned)*100:0));
      return {
        ...r,
        planned,
        dispensed,
        issued,
        varianceQty,
        variancePct,
        yieldPercent
      };
    });
  },[reconRows]);

  const [reconVarianceOnly,setReconVarianceOnly]=useState(true);

  const reconFiltered=useMemo(()=>{
    const rows=reconWithVariance||[];
    const filteredByBatch=(poFilter||ebrFilter)?rows.filter((r)=>{
      const poMatch=poFilter?String(r.po_code||"").includes(poFilter):true;
      const ebrMatch=ebrFilter?String(r.ebr_no||"").includes(ebrFilter):true;
      return poMatch&&ebrMatch;
    }):rows;
    if(!reconVarianceOnly)return filteredByBatch;
    return filteredByBatch.filter((r)=>Math.abs(r.variancePct)>=2);
  },[reconWithVariance,reconVarianceOnly,poFilter,ebrFilter]);

  /* ─────────── derived: flow aggregates ─────────── */

  const flowAggregates=useMemo(()=>{
    const rows=inventoryRows||[];
    const buckets={
      Warehouse:{label:"Warehouse",qty:0,containers:0},
      Staging:{label:"Staging",qty:0,containers:0},
      Dispensing:{label:"Dispensing",qty:0,containers:0},
      Issue:{label:"Issue/Production",qty:0,containers:0}
    };
    rows.forEach((r)=>{
      const qty=safeNum(r.current_qty||r.qty||r.available_qty);
      const containers=safeNum(r.container_count||1);
      const phase=r.flow_stage||inferPhaseFromLocation(r.location_code);
      if(phase==="Staging"){
        buckets.Staging.qty+=qty;
        buckets.Staging.containers+=containers;
      }else if(phase==="Dispensing"){
        buckets.Dispensing.qty+=qty;
        buckets.Dispensing.containers+=containers;
      }else if(phase==="Issue"){
        buckets.Issue.qty+=qty;
        buckets.Issue.containers+=containers;
      }else{
        buckets.Warehouse.qty+=qty;
        buckets.Warehouse.containers+=containers;
      }
    });
    return Object.values(buckets);
  },[inventoryRows]);

  /* ─────────── derived: equipment utilisation & status ─────────── */

  const equipmentSummary=useMemo(()=>{
    const rows=equipmentRows||[];
    return rows.map((r)=>{
      const active=safeNum(r.active_minutes);
      const available=safeNum(r.available_minutes||r.planned_minutes||0);
      const utilisation=available>0?Math.round((active*100)/available):0;
      const cleaningStatus=(r.cleaning_status||r.cleaning_state||"UNKNOWN")||"UNKNOWN";
      const lineClearStatus=r.line_clearance_status||"UNKNOWN";
      const name=resolveEquipment(r.equipment_uid||r.equipment_code||r.equipment_name||"Equipment");
      const area=resolveArea(r.area_uid||r.area_code||"");
      return {
        ...r,
        utilisation,
        cleaningStatus,
        cleaningState:cleaningStatus,
        lineClearState:lineClearStatus,
        name,
        area
      };
    });
  },[equipmentRows,areaLookup,equipmentLookup]);

  /* ─────────── KPIs ─────────── */

  const kpis=useMemo(()=>{
    const effRows=efficiencyRows||[];
    const genRows=genealogyRows||[];
    const eqRows=equipmentSummary||[];
    const jRows=journeyRows||[];
    const reconRowsLocal=reconWithVariance||[];

    /* First-Time Right Dispensing */
    let ftrNumerator=0;
    let ftrDenominator=0;
    effRows.forEach((r)=>{
      const planned=safeNum(r.planned_qty);
      const dispensed=safeNum(r.dispensed_qty);
      if(planned>0){
        ftrDenominator++;
        const variance=Math.abs(dispensed-planned)/planned;
        const tolerance=safeNum(r.tolerance_pct)/100||0.02;
        if(variance<=tolerance)ftrNumerator++;
      }
    });
    const firstTimeRightPct=pct(ftrNumerator,ftrDenominator);

    /* Material Traceability Index – GRN → Dispense → Issue */
    let traceNumerator=0;
    const traceDenominator=genRows.length;
    genRows.forEach((r)=>{
      const grnOk=safeNum(r.qty_in)>0;
      const dispOk=safeNum(r.qty_dispensed)>0;
      const issueOk=safeNum(r.qty_issued)>0;
      if(grnOk&&dispOk&&issueOk)traceNumerator++;
    });
    const traceabilityPct=pct(traceNumerator,traceDenominator||0);

    /* Cleaning Readiness – equipment cleaned & checked */
    const cleaningTotal=eqRows.length;
    let cleaningReady=0;
    eqRows.forEach((r)=>{
      const status=String(r.cleaningStatus||"").toUpperCase();
      if(status==="CLEANED"||status==="CLEANED_AND_CHECKED")cleaningReady++;
    });
    const cleaningReadinessPct=pct(cleaningReady,cleaningTotal||0);

    /* GMP Compliance Rate – orders with cleaning + line clearance + dispensing */
    let gmpNumerator=0;
    let gmpDenominator=0;
    jRows.forEach((r)=>{
      if(r.po_code){
        gmpDenominator++;
        const okCleaning=!!r.has_equipment_cleaning;
        const okLine=!!r.has_line_clearance;
        const okDispensing=!!r.has_dispensing;
        if(okCleaning&&okLine&&okDispensing)gmpNumerator++;
      }
    });
    const gmpPct=pct(gmpNumerator,gmpDenominator);

    /* Batch Material Variance */
    let varianceAbsSum=0;
    let varianceCount=0;
    reconRowsLocal.forEach((r)=>{
      const planned=safeNum(r.planned);
      const dispensed=safeNum(r.dispensed);
      if(planned>0){
        const variance=Math.abs(dispensed-planned)/planned;
        varianceAbsSum+=variance;
        varianceCount++;
      }
    });
    const batchVariancePct=varianceCount>0?Math.round((varianceAbsSum*1000)/varianceCount)/10:0;

    /* Expiration Risk Score */
    let riskWeighted=0;
    let riskLines=0;
    genRows.forEach((r)=>{
      if(!r.exp_date)return;
      const exp=new Date(r.exp_date);
      const baseTs=r.dispensing_ts?new Date(r.dispensing_ts):new Date();
      const diffDays=Math.round((exp-baseTs)/86400000);
      if(diffDays<90){
        const qty=safeNum(r.dispensed_qty||r.current_qty||1);
        const weight=Math.max(1,90-diffDays);
        riskWeighted+=qty*weight;
        riskLines++;
      }
    });
    const expirationRiskScore=riskLines>0?Math.round(riskWeighted/riskLines):0;

    /* Equipment Utilisation */
    let utilSum=0;
    let utilCount=0;
    eqRows.forEach((r)=>{
      if(r.utilisation>=0){
        utilSum+=r.utilisation;
        utilCount++;
      }
    });
    const equipmentUtilisationPct=utilCount>0?Math.round(utilSum/utilCount):0;

    /* Open Dispensing Batches */
    const openBatches=jRows.filter((r)=>r.has_dispensing&&!r.has_issue).length;

    const bottleneckLabel=projectedBottleneck?projectedBottleneck.label:"None";

    return [
      {
        key:"ftr",
        label:"First-Time Right Dispensing",
        value:`${firstTimeRightPct.toFixed(1)}%`,
        icon:CheckCircle2,
        hint:"Lines within tolerance on first attempt"
      },
      {
        key:"traceability",
        label:"Material Traceability Index",
        value:`${traceabilityPct.toFixed(1)}%`,
        icon:MapIcon,
        hint:"Lots with GRN → Dispense → Issue traceability"
      },
      {
        key:"gmpCompliance",
        label:"GMP Compliance Rate",
        value:`${gmpPct.toFixed(1)}%`,
        icon:ShieldCheck,
        hint:"POs with cleaning + line clearance before first dispense"
      },
      {
        key:"cleaningReadiness",
        label:"Cleaning Readiness",
        value:`${cleaningReadinessPct.toFixed(1)}%`,
        icon:Beaker,
        hint:"Equipment with recent CLEANED / CHECKED status"
      },
      {
        key:"variance",
        label:"Batch Material Variance",
        value:`${batchVariancePct.toFixed(1)}%`,
        icon:Activity,
        hint:"Average absolute variance between planned and dispensed"
      },
      {
        key:"expiryRisk",
        label:"Expiration Risk Score",
        value:expirationRiskScore.toString(),
        icon:ThermometerSun,
        hint:"Weighted score of dispensed materials expiring <90 days"
      },
      {
        key:"equipUtil",
        label:"Equipment Utilisation",
        value:`${equipmentUtilisationPct.toFixed(0)}%`,
        icon:Gauge,
        hint:"Average ACTIVE time vs available window"
      },
      {
        key:"openBatches",
        label:"Open Dispensing Batches",
        value:openBatches.toString(),
        icon:Boxes,
        hint:"POs with dispensing started but not fully issued"
      },
      {
        key:"bottleneck",
        label:"Projected Bottleneck Stage",
        value:bottleneckLabel,
        icon:Target,
        hint:"Stage with highest backlog across open orders"
      }
    ];
  },[efficiencyRows,genealogyRows,equipmentSummary,journeyRows,reconWithVariance,projectedBottleneck]);

  /* ─────────── alerts ─────────── */
const alertBadges=useMemo(()=>{
  const alerts=[];
  const highVarianceCount=(reconWithVariance||[]).filter((r)=>Math.abs(r.variancePct)>=5).length;
  const nearExpiryLots=(genealogyRows||[]).filter((r)=>{
    if(!r.exp_date)return false;
    const exp=new Date(r.exp_date);
    const diffDays=Math.round((exp-new Date())/86400000);
    return diffDays>=0&&diffDays<=30;
  }).length;
  const lineClearIssues=(equipmentSummary||[]).filter((eq)=>{
    const state=String(eq.lineClearState||"").toUpperCase();
    return state==="REQUIRED"||state==="NOT_CLEARED"||state==="OVERDUE";
  }).length;

  if(highVarianceCount>0)alerts.push({type:"variance",label:`${highVarianceCount} lines >5% variance`});
  if(nearExpiryLots>0)alerts.push({type:"expiry",label:`${nearExpiryLots} lots within 30d of expiry`});
  if(lineClearIssues>0)alerts.push({type:"lineClear",label:`${lineClearIssues} equipment with pending line clearance`});

  return alerts;
},[reconWithVariance,genealogyRows,equipmentSummary]);

  /* ─────────── AI Auto Report navigation helper ─────────── */

  const openAiReport=(poCode)=>{
    const finalPo=(poCode||activePoCode||poFilter||"").toString().trim();
    if(!finalPo){
      window.alert("Please select a Process Order (PO) first, e.g. via the source screen or by clicking a PO in the drilldown.");
      return;
    }
    setActivePoCode(finalPo);
    navigate("/materialanalytics/ai-process-order-report",{state:{initialPo:finalPo}});
  };

  /* ─────────── drilldown helpers ─────────── */

  const buildDateRangeTs=()=>{
    const fromTs=fromDate?`${fromDate}T00:00:00+00:00`:null;
    const toTs=toDate?`${toDate}T23:59:59.999+00:00`:null;
    return {fromTs,toTs};
  };

  const fetchStageDrilldownRows=async(stageKey)=>{
    const {fromTs,toTs}=buildDateRangeTs();
    try{
      switch(stageKey){
        case "orderCreated":{
          let q=supabase
            .from("manufacturing_process_orders")
            .select("id,po_code,kind,product_name,batch_qty,batch_uom,status,created_at,ebr_no,bmr_no,bpr_no")
            .order("created_at",{ascending:false});
          if(fromTs)q=q.gte("created_at",fromTs);
          if(toTs)q=q.lte("created_at",toTs);
          if(productFilter)q=q.ilike("product_name",`%${productFilter}%`);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter){
            q=q.or(`ebr_no.ilike.%${ebrFilter}%,bmr_no.ilike.%${ebrFilter}%,bpr_no.ilike.%${ebrFilter}%`);
          }
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "recipeLinked":{
          let q=supabase
            .from("recipe_order_links")
            .select("id,link_code,order_id,po_code,recipe_id,recipe_no,product_code,batch_no,ebr_kind,ebr_no,created_at")
            .order("created_at",{ascending:false});
          if(fromTs)q=q.gte("created_at",fromTs);
          if(toTs)q=q.lte("created_at",toTs);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter)q=q.ilike("ebr_no",`%${ebrFilter}%`);
          if(productFilter)q=q.ilike("product_code",`%${productFilter}%`);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "apoaAssigned":{
          let q=supabase
            .from("disp_area_po_assignment_history")
            .select("id,assignment_uid,apoa_no,event_type,event_ts,actor_email,actor_esign,reason,snapshot")
            .eq("event_type","ASSIGN")
            .order("event_ts",{ascending:false});
          if(fromTs)q=q.gte("event_ts",fromTs);
          if(toTs)q=q.lte("event_ts",toTs);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "equipmentCleaned":{
          let q=supabase
            .from("disp_area_equipment_cleaning")
            .select("id,serial_code,run_code,type_of_cleaning,area_uid,equipment_uid,status,started_at,stopped_at,cleaned_by,checked_at,checked_by,created_at")
            .in("status",["CLEANED","CHECKED"])
            .order("created_at",{ascending:false});
          if(fromTs)q=q.gte("created_at",fromTs);
          if(toTs)q=q.lte("created_at",toTs);
          if(areaFilter)q=q.eq("area_uid",areaFilter);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "lineCleared":{
          let q=supabase
            .from("disp_line_clearance_history")
            .select("id,serial_code,area_uid,equipment_uid,event_type,status,apoa_list,po_list,ebr_list,remark,signed_by,signed_initials,signed_email,signed_at,payload,created_at")
            .order("created_at",{ascending:false});
          if(fromTs)q=q.gte("created_at",fromTs);
          if(toTs)q=q.lte("created_at",toTs);
          if(areaFilter)q=q.eq("area_uid",areaFilter);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "materialReserved":{
          let q=supabase
            .from("manufacturing_material_reservations")
            .select("id,order_id,order_line_id,label_uid,material_code,qty_reserved,reserved_at,order:manufacturing_process_orders(po_code,product_name,batch_qty,batch_uom)")
            .order("reserved_at",{ascending:false});
          if(fromTs)q=q.gte("reserved_at",fromTs);
          if(toTs)q=q.lte("reserved_at",toTs);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "picked":{
          let q=supabase
            .from("disp_picking_events")
            .select("*")
            .order("event_ts",{ascending:false});
          if(fromTs)q=q.gte("event_ts",fromTs);
          if(toTs)q=q.lte("event_ts",toTs);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter)q=q.ilike("ebr_no",`%${ebrFilter}%`);
          if(productFilter)q=q.ilike("material_code",`%${productFilter}%`);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "staged":{
          let q=supabase
            .from("disp_staging_events")
            .select("*")
            .order("event_ts",{ascending:false});
          if(fromTs)q=q.gte("event_ts",fromTs);
          if(toTs)q=q.lte("event_ts",toTs);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter)q=q.ilike("ebr_no",`%${ebrFilter}%`);
          if(productFilter)q=q.ilike("material_code",`%${productFilter}%`);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "dispensing":{
          let q=supabase
            .from("disp_dispensing")
            .select("*")
            .order("disp_ended_at",{ascending:false});
          if(fromTs)q=q.gte("disp_ended_at",fromTs);
          if(toTs)q=q.lte("disp_ended_at",toTs);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter)q=q.ilike("ebr_no",`%${ebrFilter}%`);
          if(productFilter)q=q.ilike("material_code",`%${productFilter}%`);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "stageout":{
          let q=supabase
            .from("disp_stageout")
            .select("*")
            .order("stage_out_at",{ascending:false});
          if(fromTs)q=q.gte("stage_out_at",fromTs);
          if(toTs)q=q.lte("stage_out_at",toTs);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter)q=q.ilike("ebr_no",`%${ebrFilter}%`);
          if(productFilter)q=q.ilike("material_code",`%${productFilter}%`);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        case "issued":{
          let q=supabase
            .from("disp_issue_to_production")
            .select("*")
            .order("issued_at",{ascending:false});
          if(fromTs)q=q.gte("issued_at",fromTs);
          if(toTs)q=q.lte("issued_at",toTs);
          if(poFilter)q=q.ilike("po_code",`%${poFilter}%`);
          if(ebrFilter)q=q.ilike("ebr_no",`%${ebrFilter}%`);
          if(productFilter)q=q.ilike("material_code",`%${productFilter}%`);
          const {data,error}=await q;
          if(error)throw error;
          return data||[];
        }
        default:{
          const stageCfg=STAGES.find((s)=>s.key===stageKey);
          let rows=journeyRows||[];
          if(stageCfg&&stageCfg.flag){
            rows=rows.filter((r)=>r?.[stageCfg.flag]);
          }
          return rows;
        }
      }
    }catch(err){
      console.error("Stage drilldown load error",stageKey,err);
      throw err;
    }
  };

  const openStageDrilldown=async(stageKey)=>{
    const stageCfg=STAGES.find((s)=>s.key===stageKey)||STAGES[0];
    setDrilldownError(null);
    setDrilldownLoading(true);
    setDrilldownOpen(true);
    setDrilldownPoFilter("");
    setDrilldownContext({type:"stage",label:stageCfg.label,stageKey:stageKey,rows:[]});
    try{
      const rows=await fetchStageDrilldownRows(stageKey);
      setDrilldownContext({type:"stage",label:stageCfg.label,stageKey:stageKey,rows:rows||[]});
    }catch(err){
      setDrilldownError(err?.message||"Failed to load drilldown data");
    }finally{
      setDrilldownLoading(false);
    }
  };

  const openReconDrilldown=()=>{
    setDrilldownPoFilter("");
    setDrilldownContext({type:"recon",label:"High Variance Lines",stageKey:null,rows:reconFiltered});
    setDrilldownError(null);
    setDrilldownLoading(false);
    setDrilldownOpen(true);
  };

  /* ─────────── drilldown row normaliser ─────────── */

  const normaliseDrilldownRow=(raw,ctx)=>{
    if(ctx.type==="recon"){
      return {
        po_code:raw.po_code||"",
        ebr_no:raw.ebr_no||"",
        product:raw.product_name||"",
        material:raw.material_name||raw.material_code||"",
        material_code:raw.material_code||"",
        item_batch_no:raw.item_batch_no||"",
        area:resolveArea(raw.area_uid||""),
        equipment:resolveEquipment(raw.equipment_code||raw.equipment_uid||""),
        stageRef:raw.leg||raw.flow_stage||raw.stage||"Recon",
        labelUid:raw.label_uid||"",
        containerNo:raw.container_no||"",
        whenText:formatWhen(raw.last_movement_ts||raw.updated_at||raw.created_at),
        whoText:raw.last_actor||raw.last_updated_by||""
      };
    }

    const stageKey=ctx.stageKey;
    switch(stageKey){
      case "orderCreated":{
        const ebr=raw.ebr_no||raw.bmr_no||raw.bpr_no||"";
        const stageRef=[raw.kind,raw.status].filter(Boolean).join(" / ");
        return {
          po_code:raw.po_code||"",
          ebr_no:ebr,
          product:raw.product_name||"",
          material:"",
          material_code:"",
          item_batch_no:"",
          area:"",
          equipment:"",
          stageRef,
          labelUid:"",
          containerNo:"",
          whenText:formatWhen(raw.created_at),
          whoText:""
        };
      }
      case "recipeLinked":{
        const stageRef=raw.recipe_no||raw.recipe_id||"";
        return {
          po_code:raw.po_code||"",
          ebr_no:raw.ebr_no||"",
          product:raw.recipe_no||raw.product_code||"",
          material:"",
          material_code:raw.product_code||"",
          item_batch_no:raw.batch_no||"",
          area:"",
          equipment:"",
          stageRef,
          labelUid:"",
          containerNo:"",
          whenText:formatWhen(raw.created_at),
          whoText:""
        };
      }
      case "apoaAssigned":{
        const snap=raw.snapshot||{};
        const items=snap.selected_items||[];
        const firstItem=items[0]||{};
        const poCode=firstItem.po_code||(snap.grouped_po_codes&&snap.grouped_po_codes[0])||"";
        const materialCode=firstItem.material_code||"";
        const labelUid=firstItem.label_uid||"";
        const stageRef=raw.apoa_no||raw.assignment_uid||"";
        const whoText=raw.actor_esign||raw.actor_email||"";
        return {
          po_code:poCode,
          ebr_no:firstItem.ebr_no||"",
          product:raw.apoa_no||"",
          material:"",
          material_code:materialCode,
          item_batch_no:firstItem.batch_no||"",
          area:resolveArea(snap.area_uid||""),
          equipment:resolveEquipment(snap.equipment_uid||""),
          stageRef,
          labelUid,
          containerNo:"",
          whenText:formatWhen(raw.event_ts),
          whoText
        };
      }
      case "equipmentCleaned":{
        const stageRef=raw.type_of_cleaning||raw.status||"Cleaning";
        const whoText=raw.checked_by||raw.cleaned_by||"";
        return {
          po_code:"",
          ebr_no:"",
          product:`Cleaning ${raw.type_of_cleaning||""}`,
          material:"",
          material_code:"",
          item_batch_no:"",
          area:resolveArea(raw.area_uid||""),
          equipment:resolveEquipment(raw.equipment_uid||""),
          stageRef,
          labelUid:"",
          containerNo:"",
          whenText:formatWhen(raw.checked_at||raw.stopped_at||raw.started_at||raw.created_at),
          whoText
        };
      }
      case "lineCleared":{
        const po=(raw.po_list&&raw.po_list[0])||"";
        const ebr=(raw.ebr_list&&raw.ebr_list[0])||"";
        const stageRef=raw.status||raw.event_type||"Line Clearance";
        const whoText=raw.signed_initials||raw.signed_by||raw.signed_email||"";
        return {
          po_code:po,
          ebr_no:ebr,
          product:"Line Clearance",
          material:"",
          material_code:"",
          item_batch_no:"",
          area:resolveArea(raw.area_uid||""),
          equipment:resolveEquipment(raw.equipment_uid||""),
          stageRef,
          labelUid:"",
          containerNo:"",
          whenText:formatWhen(raw.signed_at||raw.created_at),
          whoText
        };
      }
      case "materialReserved":{
        const order=raw.order||{};
        return {
          po_code:order.po_code||"",
          ebr_no:"",
          product:order.product_name||"",
          material:"",
          material_code:raw.material_code||"",
          item_batch_no:"",
          area:"",
          equipment:"",
          stageRef:"Reserved",
          labelUid:raw.label_uid||"",
          containerNo:"",
          whenText:formatWhen(raw.reserved_at),
          whoText:""
        };
      }
      case "picked":{
        const labels=Array.isArray(raw.label_uids)
          ?raw.label_uids
          :raw.label_uid
            ?[raw.label_uid]
            :[];
        const primaryLabel=labels[0]||"";
        const containerNo=labels.length>1?`${labels.length} containers`:labels.length===1?"1 container":"";
        const stageRef=raw.event_type||"Picked";
        const whoText=raw.picked_by_name||raw.picked_by||raw.signed_by_name||raw.signed_by_email||"";
        const pickedQty=raw.total_qty??raw.picked_qty??raw.total_picked_qty??raw.required_qty??null;
        return {
          po_code:raw.po_code||"",
          ebr_no:raw.ebr_no||"",
          product:"",
          material:"",
          material_code:raw.material_code||"",
          item_batch_no:raw.item_batch_no||"",
          area:resolveArea(raw.area_uid||""),
          equipment:resolveEquipment(raw.equipment_uid||""),
          stageRef,
          labelUid:primaryLabel,
          containerNo,
          whenText:formatWhen(raw.event_ts),
          whoText,
          pickedQty
        };
      }
      case "staged":{
        const stageRef=raw.event_type||"Staged";
        const whoText=raw.staged_by_name||raw.staged_by||"";
        const physicalQty=raw.physical_qty??raw.recorded_qty??null;
        const containerNo=raw.containers??raw.container_no??raw.total_containers??"";
        const labelUid=raw.label_uid||raw.staging_label_uid||"";
        return {
          po_code:raw.po_code||"",
          ebr_no:raw.ebr_no||"",
          product:"",
          material:"",
          material_code:raw.material_code||"",
          item_batch_no:raw.item_batch_no||"",
          area:resolveArea(raw.area_uid||""),
          equipment:resolveEquipment(raw.equipment_uid||raw.staging_location||""),
          stageRef,
          labelUid,
          containerNo,
          whenText:formatWhen(raw.event_ts),
          whoText,
          physicalQty
        };
      }
      case "dispensing":{
        const stageRef=raw.mode||"Dispensing";
        const whoText=raw.dispensed_by_name||raw.dispensed_by||"";
        const dispensedQty=raw.net_qty??null;
        const lossQty=raw.rejected_qty??null;
        const overuseQty=raw.overuse_qty??raw.over_weigh_qty??null;
        const diffReason=raw.diff_reason||"";
        return {
          po_code:raw.po_code||"",
          ebr_no:raw.ebr_no||"",
          product:raw.product_name||"",
          material:raw.material_name||"",
          material_code:raw.material_code||"",
          item_batch_no:raw.item_batch_no||"",
          area:"",
          equipment:resolveEquipment(raw.balance_code||raw.staged_location||""),
          stageRef,
          labelUid:raw.label_uid||"",
          containerNo:raw.container_no||"",
          whenText:formatWhen(raw.disp_ended_at||raw.disp_started_at),
          whoText,
          dispensedQty,
          lossQty,
          overuseQty,
          diffReason
        };
      }
      case "stageout":{
        const stageRef="Stageout";
        const whoText=raw.stageout_by_name||raw.stageout_by||raw.stage_out_by||"";
        const leftoverQty=raw.leftover_qty??null;
        const stageoutUom=raw.uom||"";
        const sourceLocation=raw.source_location||"";
        return {
          po_code:raw.po_code||"",
          ebr_no:raw.ebr_no||"",
          product:"",
          material:raw.material_name||"",
          material_code:raw.material_code||"",
          item_batch_no:raw.item_batch_no||"",
          area:"",
          equipment:resolveEquipment(raw.target_location||raw.staging_location||""),
          stageRef,
          labelUid:raw.label_uid||"",
          containerNo:(raw.containers??raw.no_of_packs??raw.container_no)||"",
          whenText:formatWhen(raw.stage_out_at),
          whoText,
          leftoverQty,
          stageoutUom,
          sourceLocation
        };
      }
      case "issued":{
        const stageRef="Issued";
        const whoText=raw.issued_by_name||raw.issued_by||"";
        const issuedQty=raw.dispensed_qty??null;
        return {
          po_code:raw.po_code||"",
          ebr_no:raw.ebr_no||"",
          product:raw.product_name||"",
          material:raw.material_name||"",
          material_code:raw.material_code||"",
          item_batch_no:raw.item_batch_no||"",
          area:"",
          equipment:resolveEquipment(raw.issue_location||""),
          stageRef,
          labelUid:raw.label_uid||"",
          containerNo:(raw.dispensed_containers??raw.no_of_packs??raw.container_no)||"",
          whenText:formatWhen(raw.issued_at),
          whoText,
          issuedQty
        };
      }
      default:{
        return {
          po_code:raw.po_code||raw.order_code||"",
          ebr_no:raw.ebr_no||"",
          product:raw.product_name||raw.material_name||"",
          material:raw.material_name||"",
          material_code:raw.material_code||"",
          item_batch_no:raw.item_batch_no||"",
          area:resolveArea(raw.area_uid||raw.area_code||""),
          equipment:resolveEquipment(raw.equipment_code||raw.staging_location||raw.issue_location||raw.target_location||""),
          stageRef:raw.stage_name||raw.stage||raw.event_type||"",
          labelUid:raw.label_uid||"",
          containerNo:raw.container_no||"",
          whenText:formatWhen(raw.event_ts||raw.created_at),
          whoText:raw.actor||raw.actor_email||""
        };
      }
    }
  };

  /* ─────────── render helpers ─────────── */

  const renderHeaderFilters=()=>((


    <div className="flex flex-wrap gap-2 items-center justify-end text-xs">
      <div className="flex items-center gap-1 text-slate-100">
        <Filter className="w-3 h-3 opacity-80"/>
        <span className="uppercase tracking-wide opacity-90">Range</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {RANGE_PRESETS.map((p)=>(
          <button
            key={p.key}
            type="button"
            onClick={()=>setRangePreset(p.key)}
            className={`px-2.5 py-0.5 rounded-full border text-[11px] ${
              rangePreset===p.key
                ?"bg-white text-blue-800 border-white"
                :"bg-blue-700/30 border-blue-200/60 text-blue-50 hover:bg-blue-600/60"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="w-px h-6 bg-blue-200/60 mx-1"/>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          {isLoading&&(
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2 py-0.5 text-[10px] text-amber-800">
              <Loader2 className="w-3 h-3 animate-spin"/>
              Loading
            </span>
          )}
          {!isLoading&&!loadError&&(
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-2 py-0.5 text-[10px] text-emerald-800">
              <ShieldCheck className="w-3 h-3"/>
              Synced
            </span>
          )}
          {loadError&&(
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-300 px-2 py-0.5 text-[10px] text-red-700">
              <TriangleAlert className="w-3 h-3"/>
              Error
            </span>
          )}
        </div>
        <Button
          size="xs"
          variant="outline"
          onClick={()=>openAiReport()}
          className="bg-white text-blue-700 border-blue-200 hover:bg-blue-50"
        >
          <Bot className="w-3 h-3 mr-1"/>
          AI Auto Report
        </Button>
      </div>
      {loadError&&(
        <div className="w-full text-right text-[10px] text-red-100 mt-1">
          {loadError}
        </div>
      )}
    </div>
  ));

  const renderKpiStrip=()=>((


    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 mt-3">
      {kpis.map((k)=>(
        <Card
          key={k.key}
          className="bg-white border border-slate-200 px-3 py-2 rounded-xl flex flex-col gap-1 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="p-1.5 rounded-lg bg-blue-50">
                <k.icon className="w-3.5 h-3.5 text-blue-700"/>
              </div>
              <span className="text-[11px] text-slate-800 font-medium leading-tight">
                {k.label}
              </span>
            </div>
            <span className="text-[13px] font-semibold text-slate-900">
              {k.value}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {k.hint}
          </div>
        </Card>
      ))}
    </div>
  ));

  const renderStageStrip=()=>((


    <Card className="mt-3 bg-white border border-slate-200 px-3 py-2 rounded-xl shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 text-[11px] text-slate-800">
          <Layers className="w-3.5 h-3.5 text-blue-700"/>
          <span className="font-medium tracking-wide uppercase">Dispensing Journey</span>
          <span className="text-slate-500">Tap a stage to focus analytics</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="xs"
            onClick={()=>openStageDrilldown(selectedStage||"dispensing")}
            className="border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <History className="w-3 h-3 mr-1"/>
            Stage Drilldown
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {stageSummary.map((s)=>{
          const active=selectedStage===s.key;
          const total=s.completed+s.backlog;
          const completedPct=total>0?(s.completed*100)/total:0;
          return (
            <button
              key={s.key}
              type="button"
              onClick={()=>setSelectedStage(s.key)}
              className={`group flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] transition ${
                active
                  ?"bg-blue-50 border-blue-300 text-blue-800"
                  :"bg-white border-slate-200 text-slate-700 hover:border-blue-300"
              }`}
            >
              <span className="truncate max-w-[110px]">{s.label}</span>
              <span className="inline-flex items-center gap-0.5 text-[9px] text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/80"/>
                {s.completed}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[9px] text-red-700">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400/80"/>
                {s.backlog}
              </span>
              {total>0&&(
                <span className="text-[9px] text-slate-500">
                  {pct(completedPct,100).toFixed(0)}%
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  ));

  const renderTabButtons=()=>((


    <div className="mt-3 flex flex-wrap gap-1.5">
      {TABS.map((t)=>(
        <Button
          key={t.key}
          size="xs"
          variant={activeTab===t.key?"default":"outline"}
          onClick={()=>setActiveTab(t.key)}
          className={
            activeTab===t.key
              ?"bg-blue-700 text-white border-blue-700 hover:bg-blue-800"
              :"bg-white text-blue-700 border-blue-200 hover:bg-blue-50"
          }
        >
          {t.label}
        </Button>
      ))}
    </div>
  ));

  /* ─────────── tab content renderers ─────────── */

  const renderOverviewTab=()=>{
    const chartData=stageSummary.map((s)=>({
      stage:s.label,
      completed:s.completed,
      backlog:s.backlog
    }));
    const hasData=chartData.some((d)=>d.completed>0||d.backlog>0);
    const rows=overviewOrders.slice(0,40);

    return (
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)] gap-3">
        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-[11px] text-slate-800">
              <LineChartIcon className="w-4 h-4 text-blue-700"/>
              <span className="font-medium">Stage Workload & Backlog</span>
            </div>
          </div>
          {hasData?(
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={chartData}
                margin={{top:24,right:16,left:0,bottom:80}}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                <XAxis
                  dataKey="stage"
                  angle={-35}
                  textAnchor="end"
                  interval={0}
                  height={60}
                />
                <YAxis allowDecimals={false}/>
                <Tooltip/>
                <Legend
                  verticalAlign="bottom"
                  align="center"
                  wrapperStyle={{paddingTop:8}}
                />
                <Bar
                  dataKey="completed"
                  stackId="a"
                  name="Completed"
                  fill="#22c55e"
                  radius={[4,4,0,0]}
                />
                <Bar
                  dataKey="backlog"
                  stackId="a"
                  name="Backlog"
                  fill="#f97316"
                  radius={[4,4,0,0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ):(
            <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
              No journey data in this range. Try a different range or check upstream RPC.
            </div>
          )}
        </Card>

        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-[11px] text-slate-800">
              <Boxes className="w-4 h-4 text-blue-700"/>
              <span className="font-medium">Orders at selected stage</span>
            </div>
          </div>
          {rows.length===0?(
            <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
              No orders found for the selected stage in this range.
            </div>
          ):(
            <div className="max-h-64 overflow-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="text-left py-1 px-1.5">PO</th>
                    <th className="text-left py-1 px-1.5">EBR</th>
                    <th className="text-left py-1 px-1.5">Product</th>
                    <th className="text-left py-1 px-1.5">Status</th>
                    <th className="text-left py-1 px-1.5">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r,idx)=>(
                    <tr key={r.id||idx} className="border-b border-slate-100 hover:bg-slate-50/70">
                      <td className="py-1 px-1.5 text-slate-800">
                        {r.po_code||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        {r.ebr_no||r.bmr_no||r.bpr_no||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        <div className="truncate max-w-[150px]">
                          {r.product_name||"—"}
                        </div>
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        {r.status||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        {formatWhen(pickOrderCreatedTs(r))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
  };

  const renderGenealogyTab=()=>{
    if((genealogyRows||[]).length===0){
      return (
        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] text-slate-800 mb-2">
            <MapIcon className="w-4 h-4 text-blue-700"/>
            <span className="font-medium">Material Genealogy</span>
          </div>
          <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
            No genealogy rows for this range/filter. Once dx_ebr_material_genealogy returns data, the graph will populate.
          </div>
        </Card>
      );
    }

    return (
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)] gap-3">
        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-[11px] text-slate-800">
              <PackageSearch className="w-4 h-4 text-blue-700"/>
              <span className="font-medium">Select Lot (Material | Batch | Label)</span>
            </div>
          </div>
          <div className="max-h-72 overflow-auto text-[11px]">
            {lotOptions.map((o)=>(
              <button
                key={o.key}
                type="button"
                onClick={()=>setSelectedLotKey(o.key)}
                className={`w-full text-left px-2 py-1 rounded-md mb-1 border ${
                  selectedLotKey===o.key
                    ?"bg-blue-50 border-blue-300 text-blue-800"
                    :"bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="truncate">{o.label}</div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-[11px] text-slate-800">
              <FlowIcon/>
              <span className="font-medium">Warehouse → Reserved → Picked → Staged → Dispensed → Issued</span>
            </div>
          </div>
          {!genealogySankeyData?(
            <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
              Select a lot on the left to see genealogy.
            </div>
          ):(
            <ResponsiveContainer width="100%" height={260}>
              <Sankey
                data={genealogySankeyData}
                nodePadding={18}
                nodeWidth={12}
                margin={{top:10,right:20,left:20,bottom:10}}
                node={{stroke:"#0f172a",fill:"#0f172a"}}
                link={{stroke:"#38bdf8",strokeOpacity:0.4}}
              />
            </ResponsiveContainer>
          )}
          {selectedLotRow&&(
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-700">
              <div>Qty In: {safeNum(selectedLotRow.qty_in).toFixed(3)}</div>
              <div>Reserved: {safeNum(selectedLotRow.qty_reserved).toFixed(3)}</div>
              <div>Dispensed: {safeNum(selectedLotRow.qty_dispensed).toFixed(3)}</div>
              <div>Issued: {safeNum(selectedLotRow.qty_issued).toFixed(3)}</div>
            </div>
          )}
        </Card>
      </div>
    );
  };

  const renderEfficiencyTab=()=>{
    if((efficiencyPoints||[]).length===0){
      return (
        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] text-slate-800 mb-2">
            <Activity className="w-4 h-4 text-blue-700"/>
            <span className="font-medium">Efficiency Matrix</span>
          </div>
          <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
            No efficiency datapoints yet. Once dx_ebr_dispense_efficiency returns rows, this matrix will fill.
          </div>
        </Card>
      );
    }

    return (
      <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-800">
            <Activity className="w-4 h-4 text-blue-700"/>
            <span className="font-medium">Accuracy vs Cycle Time vs Batch Size</span>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <ScatterChart margin={{top:10,right:20,left:0,bottom:25}}>
            <CartesianGrid strokeDasharray="3 3"/>
            <XAxis
              type="number"
              dataKey="x"
              name="Accuracy"
              unit="%"
              domain={[0,100]}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="Cycle Time"
              unit=" min"
            />
            <ZAxis type="number" dataKey="z" range={[60,400]} name="Batch Qty"/>
            <Tooltip cursor={{strokeDasharray:"3 3"}}/>
            <Scatter data={efficiencyPoints} name="Dispense Ops" fill="#0f766e"/>
          </ScatterChart>
        </ResponsiveContainer>
      </Card>
    );
  };

  const renderReconTab=()=>{
    const rows=reconFiltered||[];
    const chartData=rows.slice(0,20).map((r)=>({
      key:`${r.po_code||"?"}-${r.material_code||""}`,
      variancePct:r.variancePct
    }));

    return (
      <div className="flex flex-col gap-3">
        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-[11px] text-slate-800">
              <LineChartIcon className="w-4 h-4 text-blue-700"/>
              <span className="font-medium">Variance by PO + Material</span>
            </div>
            <div className="flex items-center gap-2 text-[10px]">
              <label className="inline-flex items-center gap-1 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-3 h-3"
                  checked={reconVarianceOnly}
                  onChange={(e)=>setReconVarianceOnly(e.target.checked)}
                />
                <span>Only ≥2%</span>
              </label>
              <Button
                size="xs"
                variant="outline"
                onClick={openReconDrilldown}
                className="border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <History className="w-3 h-3 mr-1"/>
                View lines
              </Button>
            </div>
          </div>
          {chartData.length===0?(
            <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
              No reconciliation variance in the current scope.
            </div>
          ):(
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={chartData}
                margin={{top:8,right:16,left:0,bottom:60}}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                <XAxis
                  dataKey="key"
                  angle={-40}
                  textAnchor="end"
                  interval={0}
                  height={70}
                />
                <YAxis/>
                <Tooltip/>
                <Bar
                  dataKey="variancePct"
                  name="Variance %"
                  fill="#f97316"
                  radius={[4,4,0,0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>
    );
  };

  const renderFlowTab=()=>{
    const hasFlow=(flowAggregates||[]).some((b)=>b.qty>0);

    return (
      <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
        <div className="flex items-center gap-2 text-[11px] text-slate-800 mb-2">
          <Factory className="w-4 h-4 text-blue-700"/>
          <span className="font-medium">Stock by Flow Stage</span>
        </div>
        {!hasFlow?(
          <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
            No inventory positions returned for this range. Once dx_ebr_inventory_positions is populated, this view will reflect movement.
          </div>
        ):(
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={flowAggregates} margin={{top:8,right:16,left:0,bottom:24}}>
              <CartesianGrid strokeDasharray="3 3" vertical={false}/>
              <XAxis dataKey="label"/>
              <YAxis/>
              <Tooltip/>
              <Legend/>
              <Bar
                dataKey="qty"
                name="Qty"
                fill="#22c55e"
                radius={[4,4,0,0]}
              />
              <Bar
                dataKey="containers"
                name="Containers"
                fill="#0ea5e9"
                radius={[4,4,0,0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
    );
  };

  const renderEquipmentTab=()=>{
    const rows=equipmentSummary||[];
    const hasData=rows.length>0;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)] gap-3">
        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] text-slate-800 mb-2">
            <Gauge className="w-4 h-4 text-blue-700"/>
            <span className="font-medium">Equipment Utilisation</span>
          </div>
          {!hasData?(
            <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
              No equipment rows in this range. Once dx_ebr_equipment_status returns data, utilisation will appear here.
            </div>
          ):(
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={rows}
                margin={{top:8,right:16,left:0,bottom:60}}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                <XAxis
                  dataKey="name"
                  angle={-35}
                  textAnchor="end"
                  interval={0}
                  height={70}
                />
                <YAxis domain={[0,100]}/>
                <Tooltip/>
                <Bar
                  dataKey="utilisation"
                  name="Utilisation %"
                  fill="#6366f1"
                  radius={[4,4,0,0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] text-slate-800 mb-2">
            <Beaker className="w-4 h-4 text-blue-700"/>
            <span className="font-medium">Cleaning & Line Clearance</span>
          </div>
          {!hasData?(
            <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
              No equipment rows to display.
            </div>
          ):(
            <div className="max-h-64 overflow-auto text-[11px]">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="text-left py-1 px-1.5">Area</th>
                    <th className="text-left py-1 px-1.5">Equipment</th>
                    <th className="text-left py-1 px-1.5">Cleaning</th>
                    <th className="text-left py-1 px-1.5">Line Clear</th>
                    <th className="text-right py-1 px-1.5">Util %</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0,40).map((r,idx)=>(
                    <tr key={r.id||idx} className="border-b border-slate-100 hover:bg-slate-50/70">
                      <td className="py-1 px-1.5 text-slate-700">
                        {r.area||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        {r.name||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        {r.cleaningStatus||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-slate-700">
                        {r.lineClearState||"—"}
                      </td>
                      <td className="py-1 px-1.5 text-right text-slate-700">
                        {r.utilisation.toFixed(0)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    );
  };

  const renderActiveTab=()=>{
    switch(activeTab){
      case "overview":return renderOverviewTab();
      case "genealogy":return renderGenealogyTab();
      case "efficiency":return renderEfficiencyTab();
      case "recon":return renderReconTab();
      case "flow":return renderFlowTab();
      case "equipment":return renderEquipmentTab();
      default:return renderOverviewTab();
    }
  };

  const renderSidePanel=()=>((


    <Card className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col gap-3 h-full shadow-sm">
      <div className="flex items-center gap-2">
        <HelpCircle className="w-4 h-4 text-blue-700"/>
        <div className="flex flex-col">
          <span className="text-[11px] text-slate-900 font-medium">
            {TAB_HELP[activeTab]?.title||"How to read this view"}
          </span>
          <span className="text-[10px] text-slate-500">Interaction guide</span>
        </div>
      </div>
      <div className="text-[11px] text-slate-700 leading-relaxed">
        {TAB_HELP[activeTab]?.body||"Use the tabs to switch between control tower, genealogy, efficiency, reconciliation, flow, and equipment readiness views."}
      </div>
      <div className="border-t border-slate-200 pt-2">
        <div className="flex items-center gap-1 text-[10px] text-slate-500 mb-1">
          <ChevronRight className="w-3 h-3"/>
          <span className="uppercase tracking-wide">Tips</span>
        </div>
        <ul className="text-[11px] text-slate-500 space-y-1 list-disc list-inside">
          <li>Click a stage chip to focus analytics on orders that have reached that stage.</li>
          <li>Drill into a single PO/EBR by opening this view from the relevant batch or EBR screen.</li>
          <li>Use Material Genealogy to answer “where is every gram of this lot?”.</li>
          <li>Use Reconciliation before batch release to confirm no unexplained mass loss or gain.</li>
        </ul>
      </div>
    </Card>
  ));

  /* ─────────── column visibility logic for drilldown ─────────── */

  const isStageDrill=drilldownContext.type==="stage";
  const stageKeyForCols=drilldownContext.stageKey;

  const hidePoColumn=isStageDrill&&stageKeyForCols==="equipmentCleaned";
  const hideEbrColumn=isStageDrill&&(stageKeyForCols==="equipmentCleaned"||stageKeyForCols==="materialReserved");
  const hideLabelContainerColumn=isStageDrill&&(
    stageKeyForCols==="orderCreated"||
    stageKeyForCols==="recipeLinked"||
    stageKeyForCols==="equipmentCleaned"||
    stageKeyForCols==="lineCleared"
  );
  const hideAreaEquipColumn=isStageDrill&&(
    stageKeyForCols==="orderCreated"||
    stageKeyForCols==="recipeLinked"||
    stageKeyForCols==="materialReserved"
  );

  const showPickedQtyColumn=isStageDrill&&stageKeyForCols==="picked";
  const showStagedQtyColumn=isStageDrill&&stageKeyForCols==="staged";
  const showDispensingQtyColumns=isStageDrill&&stageKeyForCols==="dispensing";
  const showStageoutQtyColumns=isStageDrill&&stageKeyForCols==="stageout";
  const showIssuedQtyColumn=isStageDrill&&stageKeyForCols==="issued";
  const isDispensingStageForCols=isStageDrill&&stageKeyForCols==="dispensing";

  /* ─────────── main render ─────────── */

  return (
    <div className="flex flex-col gap-3">
      {/* header card */}
      <Card className="bg-gradient-to-r from-blue-700 to-blue-800 border border-blue-800 shadow-lg rounded-2xl p-4 text-white">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-start md:items-center gap-3 flex-1 min-w-0">
            <div className="p-2 rounded-xl bg-white/10 border border-white/30 flex-shrink-0">
              <Brain className="w-6 h-6 text-white"/>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <div className="hidden md:flex flex-wrap items-center gap-2 text-[11px]">
                <h2 className="text-sm md:text-base font-semibold whitespace-nowrap">
                  DigitizerX PharmaDispense Intelligence Hub
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-white text-blue-800 border border-white px-2 py-0.5 text-[10px] font-medium">
                  <ShieldCheck className="w-3 h-3"/>
                  EBR Process Order Intelligence
                </span>
                <span className="text-blue-50/95 truncate">
                  • End-to-end view: Process Order → Area Readiness → Reservation → Picking → Staging → Dispensing → Stageout → Issue to Production. Designed to answer: “For this PO/EBR, where is every gram and every label?”.
                </span>
              </div>
              <div className="flex md:hidden flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold">
                    DigitizerX PharmaDispense Intelligence Hub
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white text-blue-800 border border-white px-2 py-0.5 text-[10px] font-medium">
                    <ShieldCheck className="w-3 h-3"/>
                    EBR Process Order Intelligence
                  </span>
                </div>
                <p className="text-[11px] text-blue-50/95">
                  End-to-end view: Process Order → Area Readiness → Reservation → Picking → Staging → Dispensing → Stageout → Issue to Production. Designed to answer: “For this PO/EBR, where is every gram and every label?”.
                </p>
              </div>
            </div>
          </div>
          <div className="md:flex-none">
            {renderHeaderFilters()}
          </div>
        </div>
        {alertBadges.length>0&&(
          <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
            {alertBadges.map((a)=>(
              <span
                key={a.type}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 bg-white text-xs ${
                  a.type==="variance"
                    ?"border-amber-300 text-amber-800"
                    :a.type==="expiry"
                      ?"border-red-300 text-red-700"
                      :"border-amber-300 text-amber-800"
                }`}
              >
                <TriangleAlert className="w-3 h-3"/>
                {a.label}
              </span>
            ))}
          </div>
        )}
      </Card>

      {renderKpiStrip()}
      {renderStageStrip()}
      {renderTabButtons()}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(260px,1.2fr)] gap-3 items-start">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{opacity:0,y:8}}
            animate={{opacity:1,y:0}}
            exit={{opacity:0,y:-8}}
            transition={{duration:0.18}}
          >
            {renderActiveTab()}
          </motion.div>
        </AnimatePresence>
        {renderSidePanel()}
      </div>

      {/* Drilldown modal */}
      <AnimatePresence>
        {drilldownOpen&&(
          <motion.div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/60"
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <motion.div
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-4xl w-full mx-4 max-h-[80vh] overflow-hidden flex flex-col"
              variants={modalPanelVariants}
            >
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-700"/>
                  <span className="text-[13px] text-slate-900 font-semibold">
                    Drilldown – {drilldownContext.label||"Details"}
                  </span>
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={()=>setDrilldownOpen(false)}
                  className="border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  Close
                </Button>
              </div>
              <div className="px-4 py-2 text-[11px] text-slate-700 border-b border-slate-100 bg-white flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    {drilldownContext.type==="stage"&&(
                      <>Showing all process orders that have reached the selected stage under the current filter set.</>
                    )}
                    {drilldownContext.type==="recon"&&(
                      <>Showing reconciliation lines (often with variance) for the current PO/EBR scope.</>
                    )}
                  </span>
                  {drilldownPoFilter&&(
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] text-blue-700">
                      <span>PO filter: {drilldownPoFilter}</span>
                      <button
                        type="button"
                        onClick={()=>setDrilldownPoFilter("")}
                        className="text-[10px] underline underline-offset-2"
                      >
                        Clear
                      </button>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 text-[10px] text-slate-600">
                    <Filter className="w-3 h-3"/>
                    <span>Columns</span>
                  </div>
                  <label className="inline-flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-3 h-3"
                      checked={showExtraDetails}
                      onChange={(e)=>setShowExtraDetails(e.target.checked)}
                    />
                    <span>Show extra detail columns</span>
                  </label>
                  {drilldownLoading&&(
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-600">
                      <Loader2 className="w-3 h-3 animate-spin"/>
                      Loading
                    </span>
                  )}
                  {drilldownError&&(
                    <span className="inline-flex items-center gap-1 text-[10px] text-red-600">
                      <TriangleAlert className="w-3 h-3"/>
                      {drilldownError}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-auto px-4 py-3 bg-white">
                {(drilldownContext.rows||[]).length===0&&!drilldownLoading?(
                  <div className="h-40 flex items-center justify-center text-[11px] text-slate-500">
                    No rows to display for this drilldown.
                  </div>
                ):(
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="text-slate-700 border-b border-slate-200 bg-slate-50">
                        {!hidePoColumn&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">PO</th>
                        )}
                        {!hideEbrColumn&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">EBR</th>
                        )}
                        <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Stage Ref</th>
                        <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Product / Material</th>
                        {showPickedQtyColumn&&showExtraDetails&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Picked Qty</th>
                        )}
                        {showStagedQtyColumn&&showExtraDetails&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Physical Qty</th>
                        )}
                        {showDispensingQtyColumns&&showExtraDetails&&(
                          <>
                            <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Dispensed Qty</th>
                            <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Loss Qty</th>
                            <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Overuse Qty</th>
                          </>
                        )}
                        {showStageoutQtyColumns&&showExtraDetails&&(
                          <>
                            <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Leftover Qty</th>
                            <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">UOM</th>
                            <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Source Location</th>
                          </>
                        )}
                        {showIssuedQtyColumn&&showExtraDetails&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Issued Qty</th>
                        )}
                        {showExtraDetails&&!hideLabelContainerColumn&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Label / Container</th>
                        )}
                        {!hideAreaEquipColumn&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">Area / Equip</th>
                        )}
                        {showExtraDetails&&(
                          <th className="text-left py-1 px-1.5 sticky top-0 bg-slate-50">When / Who</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {(()=>{
                        const normalised=(drilldownContext.rows||[])
                          .map((r)=>normaliseDrilldownRow(r,drilldownContext))
                          .sort((a,b)=>{
                            const ap=(a.po_code||"").toString();
                            const bp=(b.po_code||"").toString();
                            if(ap!==bp)return ap.localeCompare(bp);
                            const aw=a.whenText||"";
                            const bw=b.whenText||"";
                            return aw.localeCompare(bw);
                          });
                        const filtered=drilldownPoFilter
                          ?normalised.filter((n)=>(n.po_code||"").toString()===drilldownPoFilter)
                          :normalised;
                        return filtered.slice(0,200).map((n,idx)=>{
                          const poCode=n.po_code;
                          const badge=getStageBadgeStyle(drilldownContext.stageKey,n.stageRef,drilldownContext.type);
                          return (
                            <tr
                              key={`${n.po_code||"no-po"}-${n.labelUid||idx}-${idx}`}
                              className="border-b border-slate-100 hover:bg-slate-50/80"
                            >
                              {!hidePoColumn&&(
                                <td className="py-1 px-1.5 text-slate-800">
                                  <div className="flex items-center gap-2">
                                    {poCode?(
                                      <button
                                        type="button"
                                        className="text-blue-700 hover:text-blue-900 underline underline-offset-2 text-[11px]"
                                        onClick={()=>setDrilldownPoFilter((prev)=>prev===poCode?"":poCode)}
                                      >
                                        {poCode}
                                      </button>
                                    ):(
                                      <span className="text-slate-500">—</span>
                                    )}
                                    {poCode&&(
                                      <button
                                        type="button"
                                        onClick={()=>openAiReport(poCode)}
                                        className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] text-blue-700 hover:bg-blue-100"
                                      >
                                        <Bot className="w-3 h-3 opacity-80"/>
                                        <span>AI Report</span>
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                              {!hideEbrColumn&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  {n.ebr_no||"—"}
                                </td>
                              )}
                              <td className="py-1 px-1.5 text-slate-700">
                                {badge?(
                                  <span className={`inline-flex items-center max-w-[150px] truncate gap-1 px-2 py-0.5 rounded-full border text-[10px] ${badge.className}`}>
                                    {badge.label}
                                  </span>
                                ):(
                                  n.stageRef||"—"
                                )}
                              </td>
                              <td className="py-1 px-1.5 text-slate-700">
                                <div className="truncate max-w-[160px]">
                                  {n.product||n.material||"—"}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate max-w-[160px]">
                                  {n.material_code||""}{n.item_batch_no?` / ${n.item_batch_no}`:""}
                                </div>
                              </td>
                              {showPickedQtyColumn&&showExtraDetails&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  {formatQtyCell(n.pickedQty)}
                                </td>
                              )}
                              {showStagedQtyColumn&&showExtraDetails&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  {formatQtyCell(n.physicalQty)}
                                </td>
                              )}
                              {showDispensingQtyColumns&&showExtraDetails&&(
                                <>
                                  <td className="py-1 px-1.5 text-slate-700">
                                    {formatQtyCell(n.dispensedQty)}
                                  </td>
                                  <td className="py-1 px-1.5 text-slate-700">
                                    {formatQtyCell(n.lossQty)}
                                  </td>
                                  <td className="py-1 px-1.5 text-slate-700">
                                    {formatQtyCell(n.overuseQty)}
                                  </td>
                                </>
                              )}
                              {showStageoutQtyColumns&&showExtraDetails&&(
                                <>
                                  <td className="py-1 px-1.5 text-slate-700">
                                    {formatQtyCell(n.leftoverQty)}
                                  </td>
                                  <td className="py-1 px-1.5 text-slate-700">
                                    {n.stageoutUom||"—"}
                                  </td>
                                  <td className="py-1 px-1.5 text-slate-700">
                                    {n.sourceLocation||"—"}
                                  </td>
                                </>
                              )}
                              {showIssuedQtyColumn&&showExtraDetails&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  {formatQtyCell(n.issuedQty)}
                                </td>
                              )}
                              {showExtraDetails&&!hideLabelContainerColumn&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  <div className="truncate max-w-[140px]">
                                    {n.labelUid||"—"}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
                                    {n.containerNo||""}
                                  </div>
                                </td>
                              )}
                              {!hideAreaEquipColumn&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  <div>{n.area||"—"}</div>
                                  <div className="text-[10px] text-slate-500 truncate max-w-[120px]">
                                    {n.equipment||""}
                                  </div>
                                </td>
                              )}
                              {showExtraDetails&&(
                                <td className="py-1 px-1.5 text-slate-700">
                                  <div>{n.whenText||"—"}</div>
                                  <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
                                    {n.whoText||""}
                                    {isDispensingStageForCols&&n.diffReason&&(
                                      <span>
                                        {n.whoText?" | ":""}
                                        Diff: {n.diffReason}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* small icon helper so we don't import extra */
const FlowIcon=()=>(<Box className="w-4 h-4 text-blue-700"/>);

export default EBRProcessOrderIntelligence;
