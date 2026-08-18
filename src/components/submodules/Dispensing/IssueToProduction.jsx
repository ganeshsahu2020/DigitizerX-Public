// src/components/submodules/dispensing/IssueToProduction.jsx
import React,{useEffect,useMemo,useState,useRef}from "react";
import {
  RefreshCw,Settings,Eye,ArrowRightCircle,Loader2,User,ClipboardList,BadgeCheck,Search,Download,FileText,X
}from "lucide-react";

import {
  loadIssueDashboard,
  issueToProductionRecord,
}from "../../../utils/dispensing.api";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

const fmt3=(v)=>{const n=Number(v);return Number.isFinite(n)?n.toFixed(3):"—";};
const fmtDateTime=(v)=>{if(!v)return "—";try{return new Date(v).toLocaleString();}catch(_){return String(v);}};

const Header=({activeTab,setActiveTab,onRefresh,onOpenInstructions})=>(
  <div className="rounded-2xl overflow-hidden mb-4">
    <div className="bg-gradient-to-r from-emerald-600 via-sky-600 to-indigo-600 px-5 py-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="text-white text-lg md:text-xl font-semibold tracking-wide">
            Dispensing • Issue to Production
          </div>
          <div className="text-emerald-50 text-xs md:text-sm">
            Issue dispensed containers for WIP/production processing after dispensing is completed.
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
            stepId="issue-to-production"
            className="bg-white/10 hover:bg-white/20 text-white border-white/20"
          />

          <div className="bg-white/10 rounded-lg p-0.5">
            <button
              className={`px-3 py-1.5 rounded text-sm ${activeTab==="manage"?"bg-white text-emerald-700":"text-white hover:bg-white/10"}`}
              onClick={()=>setActiveTab("manage")}
            >
              <Settings className="inline w-4 h-4 mr-1"/>Manage
            </button>
            <button
              className={`px-3 py-1.5 rounded text-sm ${activeTab==="preview"?"bg-white text-emerald-700":"text-white hover:bg-white/10"}`}
              onClick={()=>setActiveTab("preview")}
            >
              <Eye className="inline w-4 h-4 mr-1"/>Preview All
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

const InstructionsModal=({open,onClose})=>{
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-600 via-sky-600 to-indigo-600 px-5 py-4 text-white flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Instructions • Issue to Production</div>
            <div className="text-sm text-white/90">
              Issue the dispensed and approved containers from dispensing to production or WIP location with GMP e-sign traceability.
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
              This screen is used after dispensing completion. Each dispensed container or pack is issued to
              production against the correct DAEC, APOA, and PO context. Once issued, the container becomes part
              of production/WIP movement history.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Expected sequence</div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Select DAEC Serial.</li>
                <li>Review APOA and PO context.</li>
                <li>Confirm issue location for production or WIP.</li>
                <li>Review dispensed quantity and container/pack sequence.</li>
                <li>Perform Issue to Production with GMP e-sign.</li>
                <li>Review status in Preview All.</li>
              </ol>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Operational rules</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>Each dispensed label can be issued once.</li>
                <li>Completed PO entries appear as completed in the selector.</li>
                <li>The issue location should match your intended WIP or production destination.</li>
                <li>Preview is read-only and for operational review.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">Dispensed Ctn/Packs column</div>
              <div>
                This field displays normalized production-facing sequence values such as
                <b> Ctn 1 of 3</b> or <b>Pack 1 of 3 • 3 pk</b> so operators can clearly identify the issued unit.
              </div>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold text-slate-900 mb-2">GMP expectation</div>
              <div>
                By confirming the e-sign, the operator confirms that the selected dispensed container,
                quantity, issue destination, and transaction context are accurate.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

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

const groupBy=(rows,keyFn)=>{
  const map={};
  (rows||[]).forEach((r)=>{
    const k=keyFn(r);
    if(!map[k])map[k]=[];
    map[k].push(r);
  });
  return map;
};

const isCountUom=(uom)=>{
  if(!uom)return false;
  const u=uom.toUpperCase();
  return["PACKS","EA","EACH","NOS","PCS","PK"].includes(u);
};

const decorateContainerDisplay=(rows)=>{
  const list=rows||[];
  const groups={};

  list.forEach((r)=>{
    const key=[
      r.serial_code||"",
      r.apoa_no||"",
      r.po_code||"",
      r.material_code||"",
      r.item_batch_no||""
    ].join("|");
    if(!groups[key])groups[key]=[];
    groups[key].push(r);
  });

  const metaByKey={};

  Object.values(groups).forEach((rowsInGroup)=>{
    const sorted=[...rowsInGroup].sort((a,b)=>{
      const ca=Number(a.container_no||0);
      const cb=Number(b.container_no||0);
      if(ca&&cb&&ca!==cb)return ca-cb;
      const ta=a.disp_ended_at||"";
      const tb=b.disp_ended_at||"";
      if(ta!==tb)return String(ta).localeCompare(String(tb));
      return String(a.label_uid||"").localeCompare(String(b.label_uid||""));
    });
    const total=sorted.length||1;
    sorted.forEach((row,idx)=>{
      const containerIndex=row.container_no||idx+1;
      const uom=row.uom||"";
      const countUom=isCountUom(uom);
      const packs=Number(row.qty_packs??row.dispensed_packs??0);
      const seqText=`${containerIndex} of ${total}`;
      const label=countUom?"Pack":"Ctn";
      let displayText=`${label} ${seqText}`;
      if(countUom&&Number.isFinite(packs)&&packs>0){
        displayText=`${label} ${seqText} • ${packs} pk`;
      }
      const k=`${row.po_code||""}|${row.label_uid||""}`;
      metaByKey[k]={disp_ctn_packs:displayText,disp_ctn_seq:seqText};
    });
  });

  return list.map((r)=>{
    const k=`${r.po_code||""}|${r.label_uid||""}`;
    const meta=metaByKey[k]||null;
    return{
      ...r,
      disp_ctn_packs:meta?.disp_ctn_packs||r.dispensed_packs||"—",
      disp_ctn_seq:meta?.disp_ctn_seq||null,
    };
  });
};

export default function IssueToProduction(){
  const [activeTab,setActiveTab]=useState("manage");
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [userEmail,setUserEmail]=useState(null);
  const [helpOpen,setHelpOpen]=useState(false);

  const [selectedPo,setSelectedPo]=useState("");
  const [selectedSerial,setSelectedSerial]=useState("");
  const [selectedApoa,setSelectedApoa]=useState("");
  const [issueLocation,setIssueLocation]=useState("WIP-PROD-01");

  const [actionMsg,setActionMsg]=useState("");

  const [esignState,setEsignState]=useState({
    open:false,
    row:null,
    signedBy:"",
    remark:"",
    tsText:"",
  });
  const [esignSubmitting,setEsignSubmitting]=useState(false);

  const [previewSearch,setPreviewSearch]=useState("");
  const previewRef=useRef(null);

  const loadData=async()=>{
    setLoading(true);
    setActionMsg("");
    try{
      const {rows:data,userEmail:email}=await loadIssueDashboard();
      setRows(data||[]);
      setUserEmail(email||null);

      const serials=Array.from(new Set((data||[]).map((r)=>r.serial_code).filter(Boolean)));
      if(serials.length===1&&!selectedSerial){
        setSelectedSerial(serials[0]);
      }
    }catch(e){
      console.error("[IssueToProduction] load error",e);
      setActionMsg(`⚠️ ${e.message||"Failed to load issue data."}`);
    }finally{
      setLoading(false);
    }
  };

  useEffect(()=>{loadData();},[]);

  const rowsWithCtn=useMemo(()=>decorateContainerDisplay(rows),[rows]);

  const serialOptions=useMemo(()=>{
    return Array.from(new Set(rowsWithCtn.map((r)=>r.serial_code).filter(Boolean)));
  },[rowsWithCtn]);

  const apoaOptions=useMemo(()=>{
    return Array.from(
      new Set(
        rowsWithCtn
          .filter((r)=>!selectedSerial||r.serial_code===selectedSerial)
          .map((r)=>r.apoa_no)
          .filter(Boolean)
      )
    );
  },[rowsWithCtn,selectedSerial]);

  const poStats=useMemo(()=>{
    const byPo={};
    (rowsWithCtn||[]).forEach((r)=>{
      if(selectedSerial&&r.serial_code!==selectedSerial)return;
      if(selectedApoa&&r.apoa_no!==selectedApoa)return;
      const key=r.po_code;
      if(!byPo[key])byPo[key]={total:0,issued:0};
      byPo[key].total+=1;
      if(r.issue_status==="ISSUED")byPo[key].issued+=1;
    });
    return byPo;
  },[rowsWithCtn,selectedSerial,selectedApoa]);

  const poOptions=useMemo(()=>{
    const list=Object.entries(poStats).map(([po,stat])=>({po,stat}));
    return list.sort((a,b)=>a.po.localeCompare(b.po));
  },[poStats]);

  const filteredRows=useMemo(()=>{
    if(!selectedSerial)return[];
    return (rowsWithCtn||[]).filter((r)=>{
      if(selectedSerial&&r.serial_code!==selectedSerial)return false;
      if(selectedApoa&&r.apoa_no!==selectedApoa)return false;
      if(selectedPo&&r.po_code!==selectedPo)return false;
      return true;
    });
  },[rowsWithCtn,selectedSerial,selectedApoa,selectedPo]);

  const currentPoStat=selectedPo?poStats[selectedPo]||{total:0,issued:0}:null;

  const openEsignModal=(row)=>{
    if(!userEmail){
      alert("Session user not found. Please re-login.");
      return;
    }
    setEsignState({
      open:true,
      row,
      signedBy:"",
      remark:"",
      tsText:new Date().toLocaleString(),
    });
    setActionMsg("");
  };

  const handleEsignCancel=()=>{
    setEsignState((prev)=>({
      ...prev,
      open:false,
      row:null,
      signedBy:"",
      remark:"",
    }));
  };

  const handleEsignConfirm=async()=>{
    if(!esignState.row)return;
    const signedBy=esignState.signedBy.trim();
    if(!signedBy){
      setActionMsg("⚠️ Please enter your initials or full name to e-sign.");
      return;
    }
    setEsignSubmitting(true);
    setActionMsg("");
    try{
      await issueToProductionRecord({
        row:esignState.row,
        userEmail,
        issueLocation,
        signedBy,
        remark:esignState.remark.trim(),
      });
      setActionMsg("✅ Issue to Production recorded.");
      setEsignState((prev)=>({
        ...prev,
        open:false,
        row:null,
        signedBy:"",
        remark:"",
      }));
      await loadData();
    }catch(e){
      console.error("[IssueToProduction] issue error",e);
      setActionMsg(`⚠️ Issue to Production failed: ${e.message||"Unknown error"}`);
    }finally{
      setEsignSubmitting(false);
    }
  };

  const handleIssue=(row)=>{
    openEsignModal(row);
  };

  const issueStatusChip=(row)=>{
    if(row.issue_status==="ISSUED"){
      return(
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <BadgeCheck className="w-3 h-3 mr-1"/>Issued
        </span>
      );
    }
    return(
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-50 text-slate-700 border border-slate-200">
        Pending
      </span>
    );
  };

  const PoProgress=({stat})=>{
    if(!stat||!stat.total)return null;
    const total=stat.total;
    const issued=stat.issued;
    const pct=Math.min(100,(issued/total)*100);
    return(
      <div className="space-y-1 text-xs">
        <div className="flex justify-between">
          <span>Issued: {issued}/{total}</span>
        </div>
        <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500"
            style={{width:`${pct}%`}}
          />
        </div>
      </div>
    );
  };

  const previewRows=useMemo(()=>{
    const term=previewSearch.trim().toLowerCase();
    if(!term)return rowsWithCtn;
    return (rowsWithCtn||[]).filter((r)=>{
      const hay=[
        r.po_code,
        r.serial_code,
        r.apoa_no,
        r.material_code,
        r.material_name,
        r.item_batch_no,
        r.label_uid,
      ].join(" ").toLowerCase();
      return hay.includes(term);
    });
  },[rowsWithCtn,previewSearch]);

  const groupedPreview=useMemo(()=>{
    const grouped=groupBy(previewRows,(r)=>r.po_code||"(no PO)");
    return Object.entries(grouped).sort(([a],[b])=>String(a).localeCompare(String(b)));
  },[previewRows]);

  const handleExportPdf=()=>{
    if(previewRef.current){
      window.print();
    }else{
      window.print();
    }
  };

  const esignRow=esignState.row;

  return(
    <div className="p-4 space-y-6">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onRefresh={loadData}
        onOpenInstructions={()=>setHelpOpen(true)}
      />

      <InstructionsModal open={helpOpen} onClose={()=>setHelpOpen(false)}/>

      {activeTab==="manage"&&(
        <>
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            Select the dispensing context, review the dispensed label, confirm the production issue location,
            and complete the Issue to Production transaction with GMP e-sign.
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              {serialOptions.length>1?(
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
                    <option value="">Select DAEC</option>
                    {serialOptions.map((s)=>(
                      <option key={s}value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              ):serialOptions.length===1&&(
                <div className="space-y-1">
                  <div className="text-xs font-medium text-slate-600">DAEC Serial No.</div>
                  <div className="px-3 py-2 rounded-md bg-slate-50 text-sm border border-slate-200 font-mono">
                    {serialOptions[0]}
                  </div>
                </div>
              )}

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
                    const completed=stat.total>0&&stat.issued===stat.total;
                    const label=completed
                      ?`${po} (completed ${stat.issued}/${stat.total})`
                      :`${po} (${stat.issued}/${stat.total} issued)`;
                    return(
                      <option key={po}value={completed?"":po}disabled={completed}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-600">Issue To Location</div>
                <input
                  className="border rounded-md px-3 py-2 text-sm min-w-[200px]"
                  value={issueLocation}
                  onChange={(e)=>setIssueLocation(e.target.value)}
                  placeholder="WIP-PROD-01"
                />
              </div>

              {userEmail&&(
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <User className="w-3 h-3"/>
                  <span>Issue Done By: <span className="font-medium">{userEmail}</span></span>
                </div>
              )}
            </div>

            {selectedPo&&currentPoStat&&currentPoStat.total>0&&(
              <div className="p-3 border rounded-xl bg-slate-50 flex items-start gap-3">
                <ClipboardList className="w-5 h-5 text-slate-500 mt-0.5"/>
                <div className="flex-1 space-y-1">
                  <div className="text-sm font-medium text-slate-800">
                    PO {selectedPo} • Issue to Production progress
                  </div>
                  <PoProgress stat={currentPoStat}/>
                </div>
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
                    <Th>Product</Th>
                    <Th>Material</Th>
                    <Th>Batch</Th>
                    <Th>Label</Th>
                    <Th>Dispensed Qty</Th>
                    <Th>Dispensed Ctn/Packs</Th>
                    <Th>Issue Status</Th>
                    <Th>Issue By / At</Th>
                    <Th>Actions</Th>
                  </tr>
                </thead>
                <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                  {filteredRows.map((r)=>(
                    <tr key={`${r.po_code}|${r.label_uid}`}className="border-t">
                      <Td className="font-mono text-xs">{r.serial_code}</Td>
                      <Td className="font-mono text-xs">{r.apoa_no}</Td>
                      <Td className="font-mono text-xs">{r.po_code}</Td>
                      <Td>
                        <div className="truncate max-w-[180px]">{r.product_name||"—"}</div>
                        <div className="text-[11px] text-slate-500">{r.ebr_no||"—"}</div>
                      </Td>
                      <Td>
                        <div className="font-mono text-xs">{r.material_code}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                          {r.material_name}
                        </div>
                      </Td>
                      <Td className="font-mono text-xs">{r.item_batch_no}</Td>
                      <Td className="font-mono text-xs">{r.label_uid}</Td>
                      <Td>{fmt3(r.dispensed_qty)} {r.uom}</Td>
                      <Td>{r.disp_ctn_packs||"—"}</Td>
                      <Td>{issueStatusChip(r)}</Td>
                      <Td className="text-[11px]">
                        <div>{r.issued_by||"—"}</div>
                        <div className="text-slate-500">{fmtDateTime(r.issued_at)}</div>
                      </Td>
                      <Td>
                        <button
                          type="button"
                          className="px-2 py-1 rounded border text-xs inline-flex items-center justify-center disabled:opacity-40 bg-emerald-600 text-white"
                          disabled={r.issue_status==="ISSUED"}
                          onClick={()=>handleIssue(r)}
                        >
                          <ArrowRightCircle className="w-3 h-3 mr-1"/>Issue to Production
                        </button>
                      </Td>
                    </tr>
                  ))}
                  {filteredRows.length===0&&(
                    <tr>
                      <Td colSpan={12}className="text-center text-xs text-slate-500 py-6">
                        {selectedSerial
                          ?"No materials found for current filters."
                          :"Select a DAEC Serial No. to view materials."}
                      </Td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {loading&&(
              <div className="flex items-center gap-2 text-emerald-700 text-sm mt-2">
                <Loader2 className="w-4 h-4 animate-spin"/>Loading…
              </div>
            )}
          </section>
        </>
      )}

      {activeTab==="preview"&&(
        <section className="space-y-4"ref={previewRef}>
          <div className="rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
            Preview is read-only and intended for operational review of issued dispensed containers by PO.
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <Eye className="w-4 h-4"/>Preview All • PO-wise Issue to Production
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center border rounded-md px-2 py-1 bg-white">
                <Search className="w-3 h-3 text-slate-400 mr-1"/>
                <input
                  className="text-xs outline-none bg-transparent w-44"
                  placeholder="Search PO / material / label"
                  value={previewSearch}
                  onChange={(e)=>setPreviewSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-md border bg-slate-50 hover:bg-slate-100"
              >
                <Download className="w-3 h-3"/>Export PDF
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {groupedPreview.map(([po,poRows])=>{
              const stat=poStats[po]||{total:0,issued:0};
              return(
                <div key={po}className="border rounded-2xl overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-slate-50 flex items-center justify-between">
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-slate-800">
                        PO {po}
                      </div>
                      <div className="text-xs text-slate-600">
                        Issued {stat.issued}/{stat.total} labels
                      </div>
                    </div>
                    <div className="w-56">
                      <PoProgress stat={stat}/>
                    </div>
                  </div>
                  <div className="overflow-auto max-h-[48vh]"style={{scrollbarWidth:"thin"}}>
                    <table className="min-w-[1100px] text-xs">
                      <thead className="bg-slate-50 sticky top-0 z-10">
                        <tr>
                          <Th>DAEC</Th>
                          <Th>APOA</Th>
                          <Th>Material</Th>
                          <Th>Batch</Th>
                          <Th>Label</Th>
                          <Th>Dispensed Qty</Th>
                          <Th>Dispensed Ctn/Packs</Th>
                          <Th>Issue Status</Th>
                          <Th>Issue By / At</Th>
                        </tr>
                      </thead>
                      <tbody className="[&>tr:nth-child(odd)]:bg-white [&>tr:nth-child(even)]:bg-slate-50/40">
                        {poRows.map((r)=>(
                          <tr key={`${po}|${r.label_uid}`}className="border-t">
                            <Td className="font-mono">{r.serial_code}</Td>
                            <Td className="font-mono">{r.apoa_no}</Td>
                            <Td>
                              <div className="font-mono">{r.material_code}</div>
                              <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                                {r.material_name}
                              </div>
                            </Td>
                            <Td className="font-mono">{r.item_batch_no}</Td>
                            <Td className="font-mono">{r.label_uid}</Td>
                            <Td>{fmt3(r.dispensed_qty)} {r.uom}</Td>
                            <Td>{r.disp_ctn_packs||"—"}</Td>
                            <Td>{issueStatusChip(r)}</Td>
                            <Td>
                              <div>{r.issued_by||"—"}</div>
                              <div className="text-slate-500">{fmtDateTime(r.issued_at)}</div>
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
            {groupedPreview.length===0&&(
              <div className="text-xs text-slate-500 text-center py-6 border rounded-xl bg-white">
                No data available for preview. Try adjusting filters or search.
              </div>
            )}
          </div>
        </section>
      )}

      {esignState.open&&esignRow&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
            <div className="mb-3">
              <div className="text-sm font-semibold text-slate-800">
                GMP e-sign • Issue to Production
              </div>
              <div className="text-[11px] text-slate-500">
                Confirm Issue to Production with your initials and timestamp.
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
                <span className="text-slate-500">Quantity</span>
                <span className="font-mono text-right">
                  {fmt3(esignRow.dispensed_qty)} {esignRow.uom}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Issue To Location</span>
                <span className="font-mono text-right">
                  {issueLocation}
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
