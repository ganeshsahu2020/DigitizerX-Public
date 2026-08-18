import React,{useEffect,useMemo,useState}from "react";
import {
  RefreshCw,Settings,Eye,PackageOpen,ArrowRightCircle,
  CheckCircle2,Loader2,User,ClipboardList,ChevronsRight,
  Search,FileDown,FileText,X
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {saveStageOutRecord}from "../../../utils/dispensing.api";

import OrderPalletizationPanel from "./OrderPalletizationPanel";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* 🔗 Canonical Stage-Out dashboard view (per label_uid, per material/batch/PO) */
const STAGE_VIEW="vw_disp_stageout_dashboard";

/* ------------------------ helpers ------------------------- */
const fmt3=(v)=>{
  const n=Number(v);
  return Number.isFinite(n)?n.toFixed(3):"—";
};

const fmtDateTime=(v)=>{
  if(!v)return"—";
  try{return new Date(v).toLocaleString();}catch(_){return String(v);}
};

const groupBy=(rows,keyFn)=>{
  const map={};
  (rows||[]).forEach((r)=>{
    const k=keyFn(r);
    if(!map[k])map[k]=[];
    map[k].push(r);
  });
  return map;
};

const getStageInQty=(row)=>{
  if(row.staged_qty!=null)return Number(row.staged_qty)||0;
  if(row.stage_in_qty!=null)return Number(row.stage_in_qty)||0;
  if(row.picked_qty!=null)return Number(row.picked_qty)||0;
  if(row.recorded_qty!=null)return Number(row.recorded_qty)||0;
  return 0;
};

const getReconciledLeftover=(row)=>{
  if(row.left_over_qty!=null)return Number(row.left_over_qty)||0;

  const stageIn=getStageInQty(row);
  const disp=Number(row.dispensed_qty)||0;
  const loss=Number(row.loss_qty||0);
  const rejected=Number(row.rejected_qty||0);
  const extra=Number(row.overuse_qty||row.over_used_qty||0);

  return stageIn-(disp+loss+rejected+extra);
};

const hasLeftover=(row)=>{
  const base=getReconciledLeftover(row);
  return base>0.0005;
};

const labelKey=(r)=>[
  r.serial_code||"",
  r.apoa_no||"",
  r.po_code||"",
  r.material_code||"",
  r.item_batch_no||"",
  r.label_uid||""
].join("|");

/* ------------------------ instructions modal ------------------------- */
const InstructionsModal=({open,onClose})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Stage Out & Relocation</div>
            <div className="text-sm text-white/90">
              Handle leftover material after dispensing, complete stage-out, and relocate the remainder back to the correct RM location with GMP e-sign traceability.
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded bg-white/10 px-3 py-1.5 hover:bg-white/20"
          >
            <X className="w-4 h-4"/>Close
          </button>
        </div>

        <div className="max-h-[75vh] overflow-auto p-5 space-y-4 text-sm text-slate-700">
          <div className="rounded-xl border bg-slate-50 p-4">
            <div className="font-semibold text-slate-900 mb-1">Purpose</div>
            <div>
              This page manages leftover quantity after dispensing completion. The operator first records
              stage-out for the loose or remaining quantity, then relocates it back to the source RM location.
              Both actions are controlled with e-sign and retained in history for QA traceability.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Expected sequence</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select DAEC, APOA, and PO.</li>
                <li>Review leftover quantity for each material/batch/label.</li>
                <li>Perform <b>Stage Out</b> for labels with valid leftover quantity.</li>
                <li>Review stage location and source location carefully.</li>
                <li>Perform <b>Relocate</b> only after stage-out is complete.</li>
                <li>Verify relocation history under the History tab.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Operational rules</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Relocated rows are hidden from Manage to keep the queue action-focused.</li>
                <li>Only labels with meaningful leftover quantity can be processed.</li>
                <li>Stage Out must exist before relocation is allowed.</li>
                <li>Source location should represent the material’s RM home location.</li>
                <li>Preview and History are review surfaces and should not be used for entry.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Quantity meaning</div>
              <ul className="list-disc pl-5 space-y-1">
                <li><b>Stage In</b> = physically staged quantity brought into dispensing.</li>
                <li><b>Dispensed</b> = quantity consumed in dispensing transactions.</li>
                <li><b>Left Over</b> = Stage In − (Dispensed + Loss/Reject + Over-use).</li>
                <li>Very small balance within tolerance is treated as closed.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">GMP expectation</div>
              <div>
                By confirming the e-sign, the operator confirms that the leftover quantity,
                source location, and stage-out or relocation action are accurate and recorded
                as performed.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------ header -------------------------- */
const Header=({activeTab,setActiveTab,onRefresh,onOpenInstructions})=>(
  <div className="rounded-2xl overflow-hidden mb-4">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-white text-lg md:text-xl font-semibold tracking-wide">
            Dispensing • Stage Out &amp; Relocation
          </div>
          <div className="text-sky-100 text-xs md:text-sm">
            Stage out loose material after dispensing and relocate back to original RM locations.
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenInstructions}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center text-sm"
          >
            <FileText className="w-4 h-4 mr-1"/>Instructions
          </button>

          <CompleteLearningStepButton
            flowKey="dispensing"
            stepId="stage-out-relocate"
            className="bg-white/10 hover:bg-white/20 text-white border-white/20"
          />

          <div className="bg-white/10 rounded-lg p-0.5">
            <button
              className={`px-3 py-1.5 rounded text-sm ${activeTab==="manage"?"bg-white text-sky-700":"text-white hover:bg-white/10"}`}
              onClick={()=>setActiveTab("manage")}
            >
              <Settings className="inline w-4 h-4 mr-1"/>Manage
            </button>
            <button
              className={`px-3 py-1.5 rounded text-sm ${activeTab==="preview"?"bg-white text-sky-700":"text-white hover:bg-white/10"}`}
              onClick={()=>setActiveTab("preview")}
            >
              <Eye className="inline w-4 h-4 mr-1"/>Preview All
            </button>
            <button
              className={`px-3 py-1.5 rounded text-sm ${activeTab==="history"?"bg-white text-sky-700":"text-white hover:bg-white/10"}`}
              onClick={()=>setActiveTab("history")}
            >
              <ClipboardList className="inline w-4 h-4 mr-1"/>History
            </button>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center text-sm"
          >
            <RefreshCw className="w-4 h-4 mr-1"/>Refresh
          </button>
        </div>
      </div>
    </div>
  </div>
);

/* ------------------------ PO-level progress bar -------------------------- */
const PoProgress=({stat})=>{
  if(!stat||!stat.total)return null;
  const total=stat.total;
  const so=stat.stageOutDone;
  const rl=stat.relocated;
  const soPct=Math.min(100,(so/total)*100);
  const rlPct=Math.min(100,(rl/total)*100);
  return(
    <div className="space-y-1 text-xs">
      <div className="flex justify-between">
        <span>Stage Out: {so}/{total}</span>
        <span>Relocated: {rl}/{total}</span>
      </div>
      <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden relative">
        <div
          className="h-full bg-amber-500 absolute left-0 top-0"
          style={{width:`${soPct}%`}}
        />
        <div
          className="h-full bg-emerald-500 absolute left-0 top-0"
          style={{width:`${rlPct}%`}}
        />
      </div>
    </div>
  );
};

const stageStatusChip=(row)=>{
  if(row.stageout_status==="RELOCATED"){
    return(
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3 mr-1"/>Relocated
      </span>
    );
  }
  if(row.stageout_status==="STAGE_OUT"){
    return(
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200">
        <PackageOpen className="w-3 h-3 mr-1"/>Stage Out done
      </span>
    );
  }
  return(
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-50 text-slate-700 border border-slate-200">
      Pending
    </span>
  );
};

/* ------------------------ main ---------------------------- */
export default function StageOutRelocate(){
  const [activeTab,setActiveTab]=useState("manage");
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [userEmail,setUserEmail]=useState(null);
  const [helpOpen,setHelpOpen]=useState(false);

  const [selectedSerial,setSelectedSerial]=useState("");
  const [selectedApoa,setSelectedApoa]=useState("");
  const [selectedPo,setSelectedPo]=useState("");

  const [previewSearch,setPreviewSearch]=useState("");
  const [actionMsg,setActionMsg]=useState("");

  const [expanded,setExpanded]=useState(()=>new Set());

  const [historyRows,setHistoryRows]=useState([]);
  const [historyLoading,setHistoryLoading]=useState(false);
  const [historyMsg,setHistoryMsg]=useState("");
  const [historyLabelFilter,setHistoryLabelFilter]=useState("");

  const [relocatingId,setRelocatingId]=useState(null);

  const [esignState,setEsignState]=useState({
    open:false,
    mode:null,
    row:null,
    signedBy:"",
    remark:"",
    tsText:""
  });
  const [esignSubmitting,setEsignSubmitting]=useState(false);

  const loadData=async()=>{
    setLoading(true);
    setActionMsg("");
    try{
      const {data,error}=await supabase
        .from(STAGE_VIEW)
        .select("*");
      if(error)throw error;

      const {data:userRes,error:userErr}=await supabase.auth.getUser();
      if(userErr)console.warn("[StageOutRelocate] auth getUser error",userErr);
      const email=userRes?.user?.email||null;
      setUserEmail(email);

      const raw=data||[];

      const byKey=new Map();
      const statusRank={PENDING:0,STAGE_OUT:1,RELOCATED:2};

      for(const r of raw){
        const key=labelKey(r);
        const existing=byKey.get(key);
        if(!existing){
          byKey.set(key,r);
        }else{
          const currRank=statusRank[existing.stageout_status||"PENDING"]??0;
          const nextRank=statusRank[r.stageout_status||"PENDING"]??0;
          if(nextRank>currRank){
            byKey.set(key,{...existing,...r});
          }
        }
      }

      const safe=Array.from(byKey.values());
      setRows(safe);
    }catch(e){
      console.error("[StageOutRelocate] load error",e);
      setActionMsg(`⚠️ ${e.message||"Failed to load stage-out data."}`);
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{loadData();},[]);

  const serialStats=useMemo(()=>{
    const map={};
    (rows||[]).forEach((r)=>{
      const s=r.serial_code;
      if(!s)return;
      if(!map[s])map[s]={hasAny:false,hasOpen:false};
      map[s].hasAny=true;
      if(hasLeftover(r)&&r.stageout_status!=="RELOCATED"){
        map[s].hasOpen=true;
      }
    });
    return map;
  },[rows]);

  const serialOptions=useMemo(()=>{
    return Object.keys(serialStats).sort();
  },[serialStats]);

  const activeSerials=useMemo(()=>{
    return serialOptions.filter((s)=>serialStats[s]?.hasOpen);
  },[serialOptions,serialStats]);

  useEffect(()=>{
    if(selectedSerial&&serialStats[selectedSerial]&&!serialStats[selectedSerial].hasOpen){
      setSelectedSerial("");
      setSelectedApoa("");
      setSelectedPo("");
    }
  },[selectedSerial,serialStats]);

  useEffect(()=>{
    if(!selectedSerial&&activeSerials.length===1){
      setSelectedSerial(activeSerials[0]);
    }
  },[selectedSerial,activeSerials]);

  const poRollup=useMemo(()=>{
    if(!selectedSerial||!selectedApoa||!selectedPo)return null;
    let stageIn=0;
    let disp=0;
    let left=0;

    (rows||[]).forEach((r)=>{
      if(r.serial_code!==selectedSerial)return;
      if(r.apoa_no!==selectedApoa)return;
      if((r.po_code||"(no PO)")!==selectedPo)return;

      stageIn+=getStageInQty(r);
      disp+=Number(r.dispensed_qty)||0;
      left+=getReconciledLeftover(r);
    });

    if(stageIn===0&&disp===0&&left===0)return null;
    return{
      required_sum:null,
      picked_sum:stageIn,
      dispensed_sum:disp,
      left_over_sum:left
    };
  },[rows,selectedSerial,selectedApoa,selectedPo]);

  const loadHistory=async()=>{
    setHistoryLoading(true);
    setHistoryMsg("");
    try{
      let q=supabase
        .from("vw_disp_stageout_relocate_history")
        .select("*")
        .order("event_at",{ascending:false})
        .limit(500);

      if(selectedSerial)q=q.eq("serial_code",selectedSerial);
      if(selectedApoa)q=q.eq("apoa_no",selectedApoa);
      if(selectedPo)q=q.eq("po_code",selectedPo);
      if(historyLabelFilter)q=q.eq("label_uid",historyLabelFilter);

      const {data,error}=await q;
      if(error)throw error;
      const safe=data||[];
      setHistoryRows(safe);
      if(!safe.length){
        setHistoryMsg("No history found for current filters.");
      }
    }catch(e){
      console.error("[StageOutRelocate] history load error",e);
      setHistoryMsg(`⚠️ Failed to load history: ${e.message||"Unknown error"}`);
      setHistoryRows([]);
    }finally{
      setHistoryLoading(false);
    }
  };

  useEffect(()=>{
    if(activeTab==="history"){
      loadHistory();
    }
  },[activeTab,selectedSerial,selectedApoa,selectedPo,historyLabelFilter]);

  const apoaOptions=useMemo(()=>{
    return Array.from(
      new Set(
        rows
          .filter((r)=>!selectedSerial||r.serial_code===selectedSerial)
          .map((r)=>r.apoa_no)
          .filter(Boolean)
      )
    );
  },[rows,selectedSerial]);

  const poStats=useMemo(()=>{
    const byPo={};
    (rows||[]).forEach((r)=>{
      if(selectedSerial&&r.serial_code!==selectedSerial)return;
      if(selectedApoa&&r.apoa_no!==selectedApoa)return;
      const key=r.po_code||"(no PO)";
      if(!byPo[key])byPo[key]={total:0,stageOutDone:0,relocated:0};
      byPo[key].total+=1;
      if(r.stageout_status==="STAGE_OUT"||r.stageout_status==="RELOCATED")byPo[key].stageOutDone+=1;
      if(r.stageout_status==="RELOCATED")byPo[key].relocated+=1;
    });
    return byPo;
  },[rows,selectedSerial,selectedApoa]);

  const poOptions=useMemo(()=>{
    const list=Object.entries(poStats).map(([po,stat])=>({po,stat}));
    return list.sort((a,b)=>a.po.localeCompare(b.po));
  },[poStats]);

  const filteredRows=useMemo(()=>{
    return(rows||[]).filter((r)=>{
      if(selectedSerial&&r.serial_code!==selectedSerial)return false;
      if(selectedApoa&&r.apoa_no!==selectedApoa)return false;
      if(selectedPo&&(r.po_code||"(no PO)")!==selectedPo)return false;
      if(r.stageout_status==="RELOCATED")return false;
      return true;
    });
  },[rows,selectedSerial,selectedApoa,selectedPo]);

  const currentPoStat=selectedPo?poStats[selectedPo]||{total:0,stageOutDone:0,relocated:0}:null;

  const previewRows=useMemo(()=>{
    const term=previewSearch.trim().toLowerCase();
    if(!term)return rows||[];
    return(rows||[]).filter((r)=>{
      const fields=[
        r.serial_code,
        r.apoa_no,
        r.po_code,
        r.material_code,
        r.material_name,
        r.item_batch_no,
        r.label_uid,
        r.staging_location,
        r.source_location,
        r.stageout_status
      ];
      return fields.some((v)=>String(v||"").toLowerCase().includes(term));
    });
  },[rows,previewSearch]);

  const groupedByPo=useMemo(()=>{
    const mapped=groupBy(previewRows,(r)=>`${r.serial_code||""}|${r.apoa_no||""}|${r.po_code||""}`);
    return Object.entries(mapped).map(([poKey,items])=>({
      poKey,
      header:items[0],
      items
    }));
  },[previewRows]);

  const groupByMaterial=(items)=>{
    const map=new Map();
    for(const r of items){
      const key=`${r.material_code||""}|${r.item_batch_no||""}`;
      let g=map.get(key);
      if(!g){
        g={
          material_code:r.material_code,
          material_name:r.material_name,
          item_batch_no:r.item_batch_no,
          uom:r.uom,
          labels:[],
          totalLabels:0,
          totalStageOut:0,
          totalRelocated:0,
          totalStageIn:0,
          totalDispensed:0,
          totalLeftOver:0
        };
        map.set(key,g);
      }
      g.labels.push(r);
      g.totalLabels+=1;
      if(r.stageout_status==="STAGE_OUT"||r.stageout_status==="RELOCATED")g.totalStageOut+=1;
      if(r.stageout_status==="RELOCATED")g.totalRelocated+=1;
      g.totalStageIn+=getStageInQty(r);
      g.totalDispensed+=Number(r.dispensed_qty)||0;
      g.totalLeftOver+=getReconciledLeftover(r);
    }
    return Array.from(map.values()).sort((a,b)=>{
      if(a.material_code===b.material_code){
        return String(a.item_batch_no||"").localeCompare(String(b.item_batch_no||""));
      }
      return String(a.material_code||"").localeCompare(String(b.material_code||""));
    });
  };

  const openEsignModalForStageOut=(row)=>{
    if(!userEmail){
      alert("Session user not found. Please re-login.");
      return;
    }
    if(!hasLeftover(row)){
      alert("No leftover quantity to stage out.");
      return;
    }

    setEsignState({
      open:true,
      mode:"STAGE_OUT",
      row,
      signedBy:"",
      remark:"",
      tsText:new Date().toLocaleString()
    });
    setActionMsg("");
  };

  const openEsignModalForRelocate=(row)=>{
    if(!userEmail){
      alert("Session user not found. Please re-login.");
      return;
    }
    if(!row.stageout_id){
      alert("Stage Out record not found for this label. Please perform Stage Out first.");
      return;
    }
    if(row.stageout_status!=="STAGE_OUT"&&row.stageout_status!=="RELOCATED"){
      const ok=confirm("Stage Out is not done for this material. Continue to relocate anyway?");
      if(!ok)return;
    }
    if(!row.source_location){
      alert("Source location not found (RM home / stage-out source). Please check masters.");
      return;
    }
    const qty=getReconciledLeftover(row);
    if(!(qty>0.0005)){
      alert("Leftover quantity is zero (or within tolerance). Nothing to relocate.");
      return;
    }

    setEsignState({
      open:true,
      mode:"RELOCATE",
      row,
      signedBy:"",
      remark:"",
      tsText:new Date().toLocaleString()
    });
    setActionMsg("");
  };

  const handleEsignCancel=()=>{
    setEsignState((prev)=>({
      ...prev,
      open:false,
      row:null,
      mode:null,
      signedBy:"",
      remark:""
    }));
  };

  const handleEsignConfirm=async()=>{
    if(!esignState.row||!esignState.mode)return;
    const signedBy=esignState.signedBy.trim();
    if(!signedBy){
      setActionMsg("⚠️ Please enter your initials or full name to e-sign.");
      return;
    }

    setEsignSubmitting(true);
    setActionMsg("");
    try{
      if(esignState.mode==="STAGE_OUT"){
        await saveStageOutRecord({
          row:esignState.row,
          userEmail,
          signedBy
        });
        setActionMsg("✅ Stage Out recorded.");
      }else if(esignState.mode==="RELOCATE"){
        const stageoutId=esignState.row.stageout_id;
        if(!stageoutId){
          throw new Error("Stage-out record not found for this label (no stageout_id).");
        }
        setRelocatingId(stageoutId);
        const {error}=await supabase.rpc("dx_disp_stageout_relocate",{
          p_stageout_id:stageoutId,
          p_user_email:userEmail
        });
        if(error)throw error;
        setActionMsg("✅ Relocation completed.");
      }
      setEsignState((prev)=>({
        ...prev,
        open:false,
        row:null,
        mode:null,
        signedBy:"",
        remark:""
      }));
      await loadData();
      if(activeTab==="history"){
        await loadHistory();
      }
    }catch(e){
      console.error("[StageOutRelocate] e-sign confirm error",e);
      const baseMsg=esignState.mode==="STAGE_OUT"?"Stage Out failed":"Relocation failed";
      setActionMsg(`⚠️ ${baseMsg}: ${e.message||"Unknown error"}`);
    }finally{
      setEsignSubmitting(false);
      setRelocatingId(null);
    }
  };

  const handleStageOut=(row)=>{
    openEsignModalForStageOut(row);
  };

  const handleRelocate=(row)=>{
    openEsignModalForRelocate(row);
  };

  const handleViewHistory=(row)=>{
    setSelectedSerial(row.serial_code||"");
    setSelectedApoa(row.apoa_no||"");
    setSelectedPo(row.po_code||"");
    setHistoryLabelFilter(row.label_uid||"");
    setActiveTab("history");
  };

  const handleExportPreviewPdf=()=>{
    try{
      const root=document.getElementById("stageout-preview-root");
      if(!root){
        alert("Preview content not found.");
        return;
      }
      const win=window.open("","_blank","noopener,noreferrer");
      if(!win){
        alert("Popup blocked. Please allow popups to export.");
        return;
      }
      win.document.write(
        `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>Stage Out / Relocation Preview</title>
<style>
body{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:11px;padding:12px;color:#020617;}
table{border-collapse:collapse;width:100%;}
th,td{border:1px solid #e2e8f0;padding:4px 6px;font-size:11px;}
th{background:#f1f5f9;font-weight:600;text-align:left;}
</style>
</head>
<body>${root.innerHTML}</body>
</html>`
      );
      win.document.close();
      win.focus();
      win.print();
    }catch(e){
      console.error("[StageOutRelocate] export preview error",e);
      alert("Export to PDF failed. See console for details.");
    }
  };

  const esignRow=esignState.row;
  const isStageOutMode=esignState.mode==="STAGE_OUT";
  const actionLabel=isStageOutMode
    ?"Stage Out (Leftover)"
    :"Relocate leftover back to RM location";
  const qtyLabel=esignRow
    ?`${fmt3(getReconciledLeftover(esignRow))} ${esignRow.uom||""}`
    :"";

  return(
    <div className="p-4 space-y-6">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onRefresh={loadData}
        onOpenInstructions={()=>setHelpOpen(true)}
      />

      <InstructionsModal open={helpOpen} onClose={()=>setHelpOpen(false)}/>

      <div className="mb-2 text-[11px] text-slate-600 bg-slate-50 border rounded px-2 py-1">
        <span className="font-semibold">Legend:</span>{" "}
        <span className="ml-1">
          <b>Stage In</b> = Physically staged quantity from GRN/picking,
        </span>{" "}
        <span>
          <b>Dispensed</b> = Quantity consumed in dispensing (from disp_dispensing),
        </span>{" "}
        <span>
          <b>Left Over</b> = Stage In − (Dispensed + Loss/Reject + Over-use).
        </span>
      </div>

      {activeTab==="manage"&&(
        <>
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            This page is operating in action-focused mode. Select the valid DAEC/APOA/PO context,
            complete stage-out for leftover quantities, and relocate those quantities back to the
            correct RM source location. Fully relocated rows are hidden from Manage.
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-600">DAEC Serial No.</div>
                <select
                  className="border rounded-md px-3 py-2 text-sm min-w-[220px]"
                  value={selectedSerial}
                  onChange={(e)=>{
                    setSelectedSerial(e.target.value);
                    setSelectedApoa("");
                    setSelectedPo("");
                  }}
                >
                  <option value="">All active</option>
                  {activeSerials.map((s)=>(
                    <option key={s}value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-600">APOA No.</div>
                <select
                  className="border rounded-md px-3 py-2 text-sm min-w-[220px]"
                  value={selectedApoa}
                  onChange={(e)=>{
                    setSelectedApoa(e.target.value);
                    setSelectedPo("");
                  }}
                >
                  <option value="">All</option>
                  {apoaOptions.map((a)=>(
                    <option key={a}value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-600">PO / Process Order</div>
                <select
                  className="border rounded-md px-3 py-2 text-sm min-w-[260px]"
                  value={selectedPo}
                  onChange={(e)=>setSelectedPo(e.target.value)}
                >
                  <option value="">All</option>
                  {poOptions.map(({po,stat})=>{
                    const completed=stat.total>0&&stat.relocated===stat.total;
                    const label=completed
                      ?`${po} (completed ${stat.relocated}/${stat.total})`
                      :`${po} (${stat.relocated}/${stat.total} relocated)`;
                    return(
                      <option key={po}value={completed?"":po}disabled={completed}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              </div>

              {userEmail&&(
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <User className="w-3 h-3"/>
                  <span>Session user: <span className="font-medium">{userEmail}</span></span>
                </div>
              )}
            </div>

            {selectedPo&&currentPoStat&&currentPoStat.total>0&&(
              <div className="p-3 border rounded-xl bg-slate-50 flex flex-col md:flex-row md:items-center gap-3">
                <ClipboardList className="w-5 h-5 text-slate-500 mt-0.5"/>
                <div className="flex-1 space-y-1">
                  <div className="text-sm font-medium text-slate-800">
                    PO {selectedPo} • Stage Out / Relocation progress
                  </div>
                  <PoProgress stat={currentPoStat}/>
                </div>
                {poRollup&&(
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] text-slate-700">
                    <div className="px-2 py-1 rounded bg-white border border-slate-200">
                      <div className="font-semibold">Required</div>
                      <div>{fmt3(poRollup.required_sum)} (sum)</div>
                    </div>
                    <div className="px-2 py-1 rounded bg-white border border-slate-200">
                      <div className="font-semibold">Stage In</div>
                      <div>{fmt3(poRollup.picked_sum)} (sum)</div>
                    </div>
                    <div className="px-2 py-1 rounded bg-white border border-slate-200">
                      <div className="font-semibold">Dispensed</div>
                      <div>{fmt3(poRollup.dispensed_sum)} (sum)</div>
                    </div>
                    <div className="px-2 py-1 rounded bg-white border border-slate-200">
                      <div className="font-semibold">Left Over</div>
                      <div>{fmt3(poRollup.left_over_sum)} (sum)</div>
                    </div>
                  </div>
                )}
                {selectedPo&&!poRollup&&(
                  <div className="text-[11px] text-slate-500">
                    No quantity rollup found for this PO.
                  </div>
                )}
              </div>
            )}

            {selectedSerial&&selectedApoa&&selectedPo&&(
              <div className="mt-2">
                <OrderPalletizationPanel
                  serialCode={selectedSerial}
                  apoaNo={selectedApoa}
                  poCode={selectedPo}
                />
              </div>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium text-slate-700">
                Materials ({filteredRows.length})
              </div>
              {actionMsg&&(
                <div className="text-xs text-slate-600">{actionMsg}</div>
              )}
            </div>

            <div className="overflow-auto rounded-xl border max-h-[60vh]"style={{scrollbarWidth:"thin"}}>
              <table className="min-w-[1200px] text-sm">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr>
                    <Th>DAEC</Th>
                    <Th>APOA</Th>
                    <Th>PO</Th>
                    <Th>Material</Th>
                    <Th>Batch</Th>
                    <Th>Label</Th>
                    <Th>Stage In (UOM)</Th>
                    <Th>Dispensed</Th>
                    <Th>Left Over</Th>
                    <Th>Stage Loc</Th>
                    <Th>Source Loc</Th>
                    <Th>Status</Th>
                    <Th>By / At</Th>
                    <Th>Actions</Th>
                  </tr>
                </thead>
                <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                  {filteredRows.map((r,idx)=>(
                    <tr
                      key={`${r.serial_code}|${r.apoa_no}|${r.po_code}|${r.material_code}|${r.item_batch_no}|${r.label_uid||"nolabel"}|${idx}`}
                      className="border-t"
                    >
                      <Td className="font-mono text-xs">{r.serial_code}</Td>
                      <Td className="font-mono text-xs">{r.apoa_no}</Td>
                      <Td className="font-mono text-xs">{r.po_code}</Td>
                      <Td>
                        <div className="font-mono text-xs">{r.material_code}</div>
                        <div className="text-xs text-slate-500 truncate max-w-[220px]">
                          {r.material_name}
                        </div>
                      </Td>
                      <Td className="font-mono text-xs">{r.item_batch_no}</Td>
                      <Td className="font-mono text-xs">{r.label_uid}</Td>

                      <Td className="text-right font-mono text-xs">
                        {fmt3(getStageInQty(r))} {r.uom||""}
                      </Td>

                      <Td className="text-right font-mono text-xs">
                        {fmt3(r.dispensed_qty)} {r.uom||""}
                      </Td>

                      <Td className="text-right font-mono text-xs">
                        {fmt3(getReconciledLeftover(r))} {r.uom||""}
                      </Td>

                      <Td className="text-xs">
                        {r.staging_location||"—"}
                      </Td>
                      <Td className="text-xs">
                        {r.source_location||"—"}
                      </Td>
                      <Td>{stageStatusChip(r)}</Td>
                      <Td className="text-xs">
                        {r.stageout_status==="RELOCATED"?(
                          <>
                            <div>{r.relocated_by||"—"}</div>
                            <div className="text-[10px] text-slate-500">
                              {fmtDateTime(r.relocated_at)}
                            </div>
                          </>
                        ):r.stageout_status==="STAGE_OUT"?(
                          <>
                            <div>{r.stage_out_by||"—"}</div>
                            <div className="text-[10px] text-slate-500">
                              {fmtDateTime(r.stage_out_at)}
                            </div>
                          </>
                        ):(
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </Td>
                      <Td>
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            className="px-2 py-1 rounded border text-xs inline-flex items-center justify-center disabled:opacity-40"
                            disabled={r.stageout_status==="STAGE_OUT"||r.stageout_status==="RELOCATED"||!hasLeftover(r)}
                            onClick={()=>handleStageOut(r)}
                          >
                            <PackageOpen className="w-3 h-3 mr-1"/>Stage Out
                          </button>
                          <button
                            type="button"
                            className="px-2 py-1 rounded border text-xs inline-flex items-center justify-center disabled:opacity-40 bg-emerald-600 text-white"
                            disabled={
                              !r.stageout_id||
                              r.stageout_status==="RELOCATED"||
                              !hasLeftover(r)||
                              relocatingId===r.stageout_id
                            }
                            onClick={()=>handleRelocate(r)}
                          >
                            {relocatingId===r.stageout_id?(
                              <>
                                <Loader2 className="w-3 h-3 mr-1 animate-spin"/>Relocating…
                              </>
                            ):(
                              <>
                                <ArrowRightCircle className="w-3 h-3 mr-1"/>Relocate
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            className="px-2 py-1 rounded border text-xs inline-flex items-center justify-center text-slate-700 bg-slate-50 hover:bg-slate-100"
                            onClick={()=>handleViewHistory(r)}
                          >
                            <ClipboardList className="w-3 h-3 mr-1"/>View history
                          </button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                  {filteredRows.length===0&&(
                    <tr>
                      <Td colSpan={14}className="text-center text-xs text-slate-500 py-6">
                        No materials found for current filters.
                      </Td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {loading&&(
              <div className="flex items-center gap-2 text-sky-700 text-sm mt-2">
                <Loader2 className="w-4 h-4 animate-spin"/>Loading…
              </div>
            )}
          </section>
        </>
      )}

      {activeTab==="preview"&&(
        <section className="space-y-4"id="stageout-preview-root">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            Preview is read-only and intended for PO-wise review of stage-out and relocation progress by material, batch, and label.
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <Eye className="w-4 h-4"/>Preview All • PO-wise Stage Out / Relocation
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1 border rounded px-2 py-1 bg-white">
                <Search className="w-3 h-3 text-slate-400"/>
                <input
                  type="text"
                  className="outline-none text-xs min-w-[170px]"
                  placeholder="Search DAEC / PO / material…"
                  value={previewSearch}
                  onChange={(e)=>setPreviewSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={handleExportPreviewPdf}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border bg-slate-900 text-white hover:bg-slate-800"
              >
                <FileDown className="w-3 h-3"/>Export PDF
              </button>
            </div>
          </div>

          <div className="overflow-auto rounded-xl border"style={{scrollbarWidth:"thin"}}>
            <table className="min-w-[1100px] text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <Th>DAEC</Th>
                  <Th>APOA</Th>
                  <Th>PO</Th>
                  <Th>Materials</Th>
                  <Th>Stage Out / Relocation</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                {groupedByPo.map(({poKey,header,items})=>{
                  const isOpen=expanded.has(poKey);
                  const matGroups=groupByMaterial(items);

                  const totalLabels=items.length;
                  const totalSo=items.filter((r)=>r.stageout_status==="STAGE_OUT"||r.stageout_status==="RELOCATED").length;
                  const totalRl=items.filter((r)=>r.stageout_status==="RELOCATED").length;
                  const poStat={total:totalLabels,stageOutDone:totalSo,relocated:totalRl};

                  return(
                    <React.Fragment key={poKey}>
                      <tr>
                        <Td className="font-mono">{header.serial_code}</Td>
                        <Td className="font-mono">{header.apoa_no}</Td>
                        <Td className="font-mono">{header.po_code}</Td>
                        <Td>
                          <div>{matGroups.length} material(s)</div>
                          <div className="text-[11px] text-slate-600">
                            {totalLabels} label(s) total
                          </div>
                        </Td>
                        <Td>
                          <PoProgress stat={poStat}/>
                        </Td>
                        <Td>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                            onClick={()=>{
                              setExpanded((prev)=>{
                                const next=new Set(prev);
                                if(next.has(poKey))next.delete(poKey);else next.add(poKey);
                                return next;
                              });
                            }}
                          >
                            <ChevronsRight className={`w-4 h-4 transition-transform ${isOpen?"rotate-90":""}`}/>
                            {isOpen?"Hide materials":"View materials"}
                          </button>
                        </Td>
                      </tr>

                      {isOpen&&(
                        <tr>
                          <Td colSpan={6}className="border-t bg-slate-50 p-0">
                            <div className="p-3 space-y-2">
                              <div className="text-[11px] text-slate-600 mb-1">
                                DAEC <b>{header.serial_code}</b> • APOA <b>{header.apoa_no}</b> • PO <b>{header.po_code}</b>
                              </div>
                              <div className="overflow-auto border rounded bg-white">
                                <table className="min-w-[1000px] w-full text-[11px]">
                                  <thead className="bg-slate-50">
                                    <tr>
                                      <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Material</th>
                                      <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Batch</th>
                                      <th className="text-right text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Stage In (sum)</th>
                                      <th className="text-right text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Dispensed (sum)</th>
                                      <th className="text-right text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Left Over (sum)</th>
                                      <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Status</th>
                                      <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">UOM</th>
                                      <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                                    {matGroups.map((m)=>{
                                      const matKey=`${poKey}::${m.material_code||""}|${m.item_batch_no||""}`;
                                      const matOpen=expanded.has(matKey);

                                      const allRelocated=m.totalRelocated>0&&m.totalRelocated===m.totalLabels;
                                      const anyStageOut=m.totalStageOut>0;
                                      let statusNode=null;
                                      if(allRelocated){
                                        statusNode=(
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                            <CheckCircle2 className="w-3 h-3 mr-1"/>Relocated
                                          </span>
                                        );
                                      }else if(anyStageOut){
                                        statusNode=(
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                                            Stage Out in progress
                                          </span>
                                        );
                                      }else{
                                        statusNode=(
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                            Pending
                                          </span>
                                        );
                                      }

                                      return(
                                        <React.Fragment key={matKey}>
                                          <tr>
                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                              <div className="font-mono text-[11px]">{m.material_code}</div>
                                              <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                                                {m.material_name||"—"}
                                              </div>
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                              {m.item_batch_no}
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-right text-xs text-slate-700">
                                              {fmt3(m.totalStageIn)} {m.uom||""}
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-right text-xs text-slate-700">
                                              {fmt3(m.totalDispensed)} {m.uom||""}
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-right text-xs text-slate-700">
                                              {fmt3(m.totalLeftOver)} {m.uom||""}
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                              {statusNode}
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                              {m.uom||"—"}
                                            </td>
                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                              <button
                                                type="button"
                                                className="inline-flex items-center gap-1 text-blue-700 border px-2 py-0.5 rounded"
                                                onClick={()=>{
                                                  setExpanded((prev)=>{
                                                    const next=new Set(prev);
                                                    if(next.has(matKey))next.delete(matKey);else next.add(matKey);
                                                    return next;
                                                  });
                                                }}
                                              >
                                                <ChevronsRight className={`w-3 h-3 transition-transform ${matOpen?"rotate-90":""}`}/>
                                                {matOpen?"Hide labels":"View labels"}
                                              </button>
                                            </td>
                                          </tr>

                                          {matOpen&&(
                                            <tr>
                                              <td colSpan={8}className="bg-slate-50 border-t p-0">
                                                <div className="p-2">
                                                  <div className="text-[11px] text-slate-600 mb-1">
                                                    Labels for <b>{m.material_code}</b> / <b>{m.item_batch_no}</b>
                                                  </div>
                                                  <div className="overflow-auto border rounded bg-white">
                                                    <table className="min-w-[900px] w-full text-[11px]">
                                                      <thead className="bg-slate-50">
                                                        <tr>
                                                          <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Label</th>
                                                          <th className="text-right text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Stage In</th>
                                                          <th className="text-right text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Dispensed</th>
                                                          <th className="text-right text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Left Over</th>
                                                          <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Stage Loc</th>
                                                          <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Source Loc</th>
                                                          <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Status</th>
                                                          <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Stage Out By / At</th>
                                                          <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">Relocated By / At</th>
                                                        </tr>
                                                      </thead>
                                                      <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                                                        {m.labels.map((r,idx)=>(
                                                          <tr
                                                            key={`${r.serial_code}|${r.apoa_no}|${r.po_code}|${r.material_code}|${r.item_batch_no}|${r.label_uid||"nolabel"}|${idx}`}
                                                            className="border-t"
                                                          >
                                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700 font-mono">
                                                              {r.label_uid}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-right text-xs text-slate-700">
                                                              {fmt3(getStageInQty(r))} {r.uom||""}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-right text-xs text-slate-700">
                                                              {fmt3(r.dispensed_qty)} {r.uom||""}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-right text-xs text-slate-700">
                                                              {fmt3(getReconciledLeftover(r))} {r.uom||""}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                                              {r.staging_location||"—"}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                                              {r.source_location||"—"}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                                              {stageStatusChip(r)}
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                                              <div>{r.stage_out_by||"—"}</div>
                                                              <div className="text-slate-500">
                                                                {r.stage_out_at?fmtDateTime(r.stage_out_at):"—"}
                                                              </div>
                                                            </td>
                                                            <td className="px-2 py-1.5 align-top text-xs text-slate-700">
                                                              <div>{r.relocated_by||"—"}</div>
                                                              <div className="text-slate-500">
                                                                {r.relocated_at?fmtDateTime(r.relocated_at):"—"}
                                                              </div>
                                                            </td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                </div>
                                              </td>
                                            </tr>
                                          )}
                                        </React.Fragment>
                                      );
                                    })}
                                    {matGroups.length===0&&(
                                      <tr>
                                        <td colSpan={8}className="px-2 py-3 text-center text-[11px] text-slate-500">
                                          No materials found for this PO.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </Td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {groupedByPo.length===0&&(
                  <tr>
                    <Td colSpan={6}className="text-center text-xs text-slate-500 py-6">
                      No stage-out data available yet. Perform Stage Out in the Manage tab first.
                    </Td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab==="history"&&(
        <section className="space-y-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            History is read-only and intended for audit review of relocation events and quantity movement.
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <ClipboardList className="w-4 h-4"/>
              <span>Stage Out / Relocate History</span>
            </div>
            <div className="flex items-center gap-3">
              {historyLabelFilter&&(
                <div className="text-[11px] text-slate-600 bg-slate-100 border border-slate-200 px-2 py-1 rounded-full">
                  Filter: label <span className="font-mono">{historyLabelFilter}</span>
                  <button
                    type="button"
                    className="ml-2 text-slate-500 hover:text-slate-700"
                    onClick={()=>setHistoryLabelFilter("")}
                  >
                    × Clear
                  </button>
                </div>
              )}
              {historyMsg&&(
                <div className="text-xs text-slate-600">{historyMsg}</div>
              )}
            </div>
          </div>

          <div className="overflow-auto rounded-xl border max-h-[60vh]"style={{scrollbarWidth:"thin"}}>
            <table className="min-w-[1100px] text-xs">
              <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                  <Th>Time</Th>
                  <Th>Event</Th>
                  <Th>DAEC / APOA / PO</Th>
                  <Th>Material / Batch</Th>
                  <Th>Label</Th>
                  <Th>From → To Location</Th>
                  <Th>Relocated Qty</Th>
                  <Th>Left Over (before → after)</Th>
                  <Th>By</Th>
                  <Th>Remark</Th>
                </tr>
              </thead>
              <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                {historyRows.map((h)=>(
                  <tr key={h.event_id}className="border-t">
                    <Td className="text-[11px]">
                      {fmtDateTime(h.event_at)}
                    </Td>
                    <Td className="text-[11px]">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Relocate
                      </span>
                    </Td>
                    <Td className="text-[11px]">
                      <div className="font-mono">{h.serial_code}</div>
                      <div className="font-mono">{h.apoa_no}</div>
                      <div className="font-mono">{h.po_code}</div>
                    </Td>
                    <Td className="text-[11px]">
                      <div className="font-mono">{h.material_code}</div>
                      <div>{h.material_name}</div>
                      <div className="font-mono text-slate-500">{h.item_batch_no}</div>
                    </Td>
                    <Td className="text-[11px]">
                      <div className="font-mono">{h.label_uid}</div>
                    </Td>
                    <Td className="text-[11px]">
                      <div className="font-mono">
                        {h.from_location||"—"}
                      </div>
                      <div className="font-mono">
                        → {h.to_location||"—"}
                      </div>
                    </Td>
                    <Td className="text-[11px] text-right font-mono">
                      {fmt3(h.moved_qty||h.qty)} {h.uom||""}
                    </Td>
                    <Td className="text-[11px] text-right font-mono">
                      {fmt3(h.before_left_over_qty)} → {fmt3(h.after_left_over_qty)} {h.uom||""}
                    </Td>
                    <Td className="text-[11px]">
                      <div>{h.done_by||"—"}</div>
                    </Td>
                    <Td className="text-[11px]">
                      {h.remark||"—"}
                    </Td>
                  </tr>
                ))}
                {!historyRows.length&&!historyLoading&&(
                  <tr>
                    <Td colSpan={10}className="text-center text-xs text-slate-500 py-6">
                      No history available yet for current filters.
                    </Td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {historyLoading&&(
            <div className="flex items-center gap-2 text-sky-700 text-sm mt-2">
              <Loader2 className="w-4 h-4 animate-spin"/>Loading history…
            </div>
          )}
        </section>
      )}

      {esignState.open&&esignRow&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
            <div className="mb-3">
              <div className="text-sm font-semibold text-slate-800">
                GMP e-sign • {actionLabel}
              </div>
              <div className="text-[11px] text-slate-500">
                Confirm action with your initials and timestamp.
              </div>
            </div>

            <div className="space-y-2 text-xs mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">DAEC / APOA</span>
                <span className="font-mono text-right">
                  {esignRow.serial_code} • {esignRow.apoa_no}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">PO</span>
                <span className="font-mono text-right">
                  {esignRow.po_code}
                </span>
              </div>
              <div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Material / Batch</span>
                  <span className="font-mono text-right">
                    {esignRow.material_code} • {esignRow.item_batch_no}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {esignRow.material_name}
                </div>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Label</span>
                <span className="font-mono text-right">
                  {esignRow.label_uid}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Quantity (leftover)</span>
                <span className="font-mono text-right">
                  {qtyLabel}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Stage Loc</span>
                <span className="font-mono text-right">
                  {esignRow.staging_location||"—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Source Loc</span>
                <span className="font-mono text-right">
                  {esignRow.source_location||"—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Timestamp</span>
                <span className="font-mono text-right">
                  {esignState.tsText}
                </span>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Your initials / full name <span className="text-red-500">*</span>
                </label>
                <input
                  className="w-full border rounded-md px-2 py-1.5 text-xs"
                  placeholder="Type your initials or full name to e-sign"
                  value={esignState.signedBy}
                  onChange={(e)=>setEsignState((prev)=>({...prev,signedBy:e.target.value}))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Remark (optional)
                </label>
                <textarea
                  className="w-full border rounded-md px-2 py-1.5 text-xs min-h-[60px] resize-y"
                  placeholder="Short remark / reason (optional)"
                  value={esignState.remark}
                  onChange={(e)=>setEsignState((prev)=>({...prev,remark:e.target.value}))}
                />
                <div className="text-[10px] text-slate-500">
                  Remark will be stored only for Relocate action (Stage Out uses e-sign only).
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded-md border text-xs bg-white hover:bg-slate-50"
                onClick={handleEsignCancel}
                disabled={esignSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-md text-xs bg-emerald-600 text-white inline-flex items-center gap-1 disabled:opacity-50"
                onClick={handleEsignConfirm}
                disabled={esignSubmitting||!esignState.signedBy.trim()}
              >
                {esignSubmitting&&<Loader2 className="w-3 h-3 animate-spin"/>}
                <span>Confirm &amp; e-sign</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* small presentational bits */
const Th=({children})=>(
  <th className="text-left text-[11px] font-semibold px-2 py-1.5 border-b border-slate-200 text-slate-600">
    {children}
  </th>
);
const Td=({children,className,...rest})=>(
  <td
    className={`px-2 py-1.5 align-top text-xs text-slate-700 ${className||""}`}
    {...rest}
  >
    {children}
  </td>
);