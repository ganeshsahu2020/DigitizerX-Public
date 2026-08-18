// src/components/submodules/qc/Picking.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import toast from"react-hot-toast";
import{
  RefreshCw,QrCode,MapPin,Save,Search,
  ChevronsRight,ClipboardList,Boxes,Loader2,X,Info
}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{useAuth}from"../../../contexts/AuthContext";

import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* -------------------- small helpers -------------------- */
const cls=(...a)=>a.filter(Boolean).join(" ");
const fmtDT=(v)=>{
  if(!v) return"-";
  try{
    const d=new Date(v);
    const pad=(n)=>String(n).padStart(2,"0");
    return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }catch{return String(v);}
};
const qty3=(v)=>(Number.isFinite(Number(v))?Number(v).toFixed(3):"-");

/* -------------------- constants -------------------- */
const PICK_HDR="qc_picking";
const PICK_LINES="qc_picking_labels";
const POLICY="FEFO";
const INV_VIEW="vw_inventory_available"; // uses avail_qty / avail_containers

/* -------------------- tiny modals -------------------- */
const ModalShell=({open,title,icon:Icon,onClose,children})=>{
  if(!open) return null;
  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {Icon?<Icon className="w-5 h-5 text-slate-700" />:null}
            <div className="font-semibold text-slate-900">{title}</div>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1 px-2 py-1 rounded border bg-white hover:bg-slate-50 text-sm"
            onClick={onClose}
          >
            <X className="w-4 h-4" /> Close
          </button>
        </div>
        <div className="p-5">
          {children}
        </div>
      </div>
    </div>
  );
};

const InstructionsModal=({open,onClose})=>(
  <ModalShell open={open} title="How to use • Picking (Sampling)" icon={Info} onClose={onClose}>
    <div className="space-y-4 text-sm text-slate-800">
      <div className="rounded-lg border bg-slate-50 p-3">
        <div className="font-semibold mb-1">Purpose</div>
        <div>
          Create a GMP-style picking session for QC sampling. The system enforces <b>FEFO</b> (earliest expiry first)
          and only allows picking from the <b>suggested location</b>.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border p-3">
          <div className="font-semibold mb-1">1) Select AEC + AMA</div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Pick an <b>AEC Serial</b> that has <b>SLC Completed</b>.</li>
            <li>Select the linked <b>AMA No.</b> for that AEC.</li>
            <li>AEC/AMA pairs already picked are hidden (use <b>Preview All</b> to review).</li>
          </ul>
        </div>

        <div className="rounded-lg border p-3">
          <div className="font-semibold mb-1">2) Material + Batch</div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Choose the <b>material</b> from the assignment.</li>
            <li>Choose the <b>batch</b> with available inventory.</li>
            <li>The system calculates a <b>Suggested Location</b> by FEFO.</li>
          </ul>
        </div>

        <div className="rounded-lg border p-3">
          <div className="font-semibold mb-1">3) Pick Location + Labels</div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Select the <b>Location</b> (must match the suggested location).</li>
            <li>Select a <b>Label UID</b> from that location.</li>
            <li>Choose the <b>container numbers</b> you want to pick, then <b>Add Label</b>.</li>
          </ul>
        </div>

        <div className="rounded-lg border p-3">
          <div className="font-semibold mb-1">4) Save & Continue (e-sign)</div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Review picked labels and totals.</li>
            <li>Click <b>Save & Continue</b> and complete the GMP e-sign (initials + full name).</li>
            <li>This records who performed the action and locks the session into history.</li>
          </ul>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
        <div className="font-semibold mb-1">GMP notes</div>
        <ul className="list-disc pl-5 space-y-1">
          <li>Only <b>IN</b> status inventory with available quantity is selectable.</li>
          <li>Expired / past retest / non-GOOD labels are blocked.</li>
          <li>Picking from a non-suggested location is not allowed (prevents FEFO bypass).</li>
        </ul>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700"
          onClick={onClose}
        >
          Got it
        </button>
      </div>
    </div>
  </ModalShell>
);

const EsignModal=({open,onClose,onConfirm,defaultName,defaultEmail,summary})=>{
  const[initials,setInitials]=useState("");
  const[fullName,setFullName]=useState(defaultName||"");
  const[ack,setAck]=useState(false);
  const[busy,setBusy]=useState(false);

  useEffect(()=>{
    if(open){
      setInitials("");
      setFullName(defaultName||"");
      setAck(false);
      setBusy(false);
    }
  },[open,defaultName]);

  const validate=()=>{
    const ini=String(initials||"").trim();
    const nm=String(fullName||"").trim();
    if(ini.length<2) return"Enter initials (min 2 characters).";
    if(ini.length>6) return"Initials look too long (max 6 characters).";
    if(!/^[a-z0-9]+$/i.test(ini)) return"Initials can only contain letters/numbers.";
    if(nm.length<3) return"Enter your full name.";
    if(!ack) return"Please confirm the statement.";
    return"";
  };

  const submit=async()=>{
    const err=validate();
    if(err){toast.error(err);return;}
    try{
      setBusy(true);
      await onConfirm({
        initials:String(initials||"").trim().toUpperCase(),
        full_name:String(fullName||"").trim(),
        signed_by:defaultEmail||"-",
        signed_at:new Date().toISOString(),
      });
      onClose();
    }finally{
      setBusy(false);
    }
  };

  return(
    <ModalShell open={open} title="GMP e-sign confirmation" icon={Save} onClose={()=>!busy&&onClose()}>
      <div className="space-y-4 text-sm text-slate-800">
        <div className="rounded-lg border bg-slate-50 p-3">
          <div className="font-semibold mb-1">You are about to save this picking session</div>
          <div className="text-slate-700">{summary}</div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm">
            <div className="text-xs font-semibold mb-1">Initials</div>
            <input
              className="border rounded px-3 py-2 w-full"
              value={initials}
              onChange={(e)=>setInitials(e.target.value)}
              placeholder="e.g., GS"
              disabled={busy}
            />
          </label>

          <label className="text-sm">
            <div className="text-xs font-semibold mb-1">Full name</div>
            <input
              className="border rounded px-3 py-2 w-full"
              value={fullName}
              onChange={(e)=>setFullName(e.target.value)}
              placeholder="Enter full name"
              disabled={busy}
            />
          </label>
        </div>

        <div className="text-xs text-slate-600">
          Signed as: <b>{defaultEmail||"-"}</b> • Time: <b>{fmtDT(new Date().toISOString())}</b>
        </div>

        <label className="flex items-start gap-2 text-sm select-none">
          <input type="checkbox" className="mt-1" checked={ack} onChange={(e)=>setAck(e.target.checked)} disabled={busy} />
          <span>
            I confirm the above picking details are accurate, follow FEFO, and were performed as per SOP.
          </span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 rounded border bg-white hover:bg-slate-50"
            onClick={()=>!busy&&onClose()}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={submit}
            disabled={busy}
          >
            {busy?<Loader2 className="w-4 h-4 animate-spin" />:<Save className="w-4 h-4" />}
            {busy?"Signing…":"Sign & Save"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* -------------------- header -------------------- */
const Header=({onRefresh,onHelp})=>(
  <div className="rounded-2xl overflow-hidden mb-4">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">
          Quality Control • Picking (Sampling)
        </h1>

        <div className="flex items-center gap-2">
          <button
            onClick={onHelp}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
            title="How to use"
            type="button"
          >
            <Info className="w-4 h-4 mr-1" /> Instructions
          </button>

          <button
            onClick={onRefresh}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center"
            type="button"
          >
            <RefreshCw className="w-4 h-4 mr-1" /> Refresh
          </button>

          <CompleteLearningStepButton
            flowKey="quality-control"
            stepId="picking"
            className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
          />
        </div>
      </div>
    </div>
  </div>
);

export default function Picking(){
  const{session}=useAuth()||{};
  const email=session?.user?.email||"-";

  /* ---------- inline instruction modal ---------- */
  const[showHelp,setShowHelp]=useState(false);

  /* ---------- e-sign modal ---------- */
  const[showEsign,setShowEsign]=useState(false);
  const pendingSaveRef=useState(null)[0]; // placeholder for lint-free pattern; we store via closure below

  /* ---------- tabs ---------- */
  const[tab,setTab]=useState("manage"); // 'manage' | 'preview'

  /* ---------- lookups (area) ---------- */
  const[lookupRows,setLookupRows]=useState([]);
  useEffect(()=>{
    supabase
      .from("vw_equipment_lookup")
      .select("area_uid,area_name")
      .order("area_name",{ascending:true})
      .then(({data,error})=>error?toast.error(error.message):setLookupRows(data||[]));
  },[]);
  const areaName=(uid)=>lookupRows.find((r)=>r.area_uid===uid)?.area_name||uid||"-";

  /* ---------- sessions already created (for filtering) ---------- */
  const[usedPairs,setUsedPairs]=useState(new Set()); // `${serial_code}|${ama_no}` pairs already used

  const loadUsedSessions=async()=>{
    try{
      const{data,error}=await supabase
        .from(PICK_HDR)
        .select("serial_code,ama_no")
        .limit(5000);

      if(error) throw error;

      const p=new Set();
      for(const r of(data||[])){
        if(r?.serial_code&&r?.ama_no) p.add(`${r.serial_code}|${r.ama_no}`);
      }
      setUsedPairs(p);
    }catch(e){
      toast.error(e?.message||"Failed to load existing sessions");
      setUsedPairs(new Set());
    }
  };

  useEffect(()=>{loadUsedSessions();},[]);

  /* ---------- SLC-completed AEC (hide ones that already have a session) ---------- */
  const[aecOptions,setAecOptions]=useState([]);
  const[selectedSerial,setSelectedSerial]=useState("");
  const[selectedAreaUid,setSelectedAreaUid]=useState(null);

  const loadAecFromSLC=async()=>{
    try{
      // Load SLC-completed AECs and already-created sessions concurrently
      const[{data:slc,error:e1},{data:picks,error:e2}]=await Promise.all([
        supabase
          .from("qc_sampling_line_clearance")
          .select("serial_code,area_uid,verified_at,status")
          .eq("status","COMPLETED")
          .order("verified_at",{ascending:false})
          .limit(500),
        supabase
          .from(PICK_HDR)
          .select("serial_code")
          .limit(5000)
      ]);
      if(e1) throw e1;
      if(e2) throw e2;
      const taken=new Set((picks||[]).map((x)=>x.serial_code).filter(Boolean));
      const filtered=(slc||[]).filter((r)=>!taken.has(r.serial_code));
      setAecOptions(filtered);
    }catch(e){
      toast.error(e.message||"Failed to load AEC list");
      setAecOptions([]);
    }
  };
  useEffect(()=>{loadAecFromSLC();},[]);
  useEffect(()=>{
    if(!selectedSerial){setSelectedAreaUid(null);return;}
    const row=aecOptions.find((r)=>r.serial_code===selectedSerial);
    setSelectedAreaUid(row?.area_uid||null);
  },[selectedSerial,aecOptions]);

  /* ---------- AMA for the AEC (hide ones that already have a session for that AEC) ---------- */
  const[amaList,setAmaList]=useState([]);
  const[selectedAma,setSelectedAma]=useState("");
  useEffect(()=>{
    setAmaList([]);setSelectedAma("");
    if(!selectedSerial) return;
    (async()=>{
      try{
        const{data,error}=await supabase
          .from("qc_cleaning_ama_link")
          .select("ama_no,area_uid")
          .eq("serial_code",selectedSerial);
        if(error) throw error;
        // hide any AMA with an existing (serial, ama) session
        const filtered=(data||[])
          .filter((r)=>!usedPairs.has(`${selectedSerial}|${r.ama_no}`))
          .map((r)=>({ama_no:r.ama_no,area_uid:r.area_uid}))
          .sort((a,b)=>a.ama_no.localeCompare(b.ama_no));
        setAmaList(filtered);
      }catch(e){
        toast.error(e.message||"Failed to load AMA list");
        setAmaList([]);
      }
    })();
  },[selectedSerial,usedPairs]);

  /* ---------- materials from assignment ---------- */
  const[materials,setMaterials]=useState([]);
  const[selectedMaterial,setSelectedMaterial]=useState("");

  useEffect(()=>{
    setMaterials([]);
    setSelectedMaterial("");
    if(!selectedAma) return;

    (async()=>{
      const{data:hdr,error:hdrErr}=await supabase
        .from("qc_area_assignment")
        .select("assignment_uid,ama_no,ref_type,ref_no,area_uid")
        .eq("ama_no",selectedAma)
        .maybeSingle();

      if(hdrErr) return toast.error(hdrErr.message);
      if(!hdr) return;

      const{data:it,error:itErr}=await supabase
        .from("qc_area_assignment_items")
        .select("material_code")
        .eq("assignment_uid",hdr.assignment_uid)
        .eq("status","ASSIGNED");

      if(itErr) return toast.error(itErr.message);

      const codes=Array.from(new Set((it||[]).map((r)=>r.material_code).filter(Boolean)));
      if(!codes.length){setMaterials([]);return;}

      const{data:pv}=await supabase
        .from(INV_VIEW)
        .select("material_code,material_desc,uom")
        .in("material_code",codes)
        .limit(1000);

      const first=new Map((pv||[]).map((r)=>[r.material_code,r]));
      setMaterials(
        codes
          .map((c)=>({
            material_code:c,
            material_desc:first.get(c)?.material_desc||"",
            uom:first.get(c)?.uom||"",
          }))
          .sort((a,b)=>a.material_code.localeCompare(b.material_code))
      );
    })();
  },[selectedAma]);

  /* ---------- batches & uom (respect availability) ---------- */
  const[batches,setBatches]=useState([]);
  const[selectedBatch,setSelectedBatch]=useState("");
  const[uom,setUom]=useState("");
  useEffect(()=>{
    setBatches([]);setSelectedBatch("");setUom("");
    if(!selectedMaterial) return;
    (async()=>{
      const{data,error}=await supabase
        .from(INV_VIEW)
        .select("item_batch_no,uom")
        .eq("material_code",selectedMaterial)
        .eq("status","IN")
        .gt("avail_qty",0);
      if(error) return toast.error(error.message);
      const arr=(data||[]).filter((r)=>r.item_batch_no);
      setBatches(Array.from(new Set(arr.map((r)=>r.item_batch_no))));
      const first=arr.find((r)=>r.uom);
      if(first) setUom(first.uom);
    })();
  },[selectedMaterial]);

  /* ---------- inventory rows for material+batch (available only) ---------- */
  const[invRows,setInvRows]=useState([]);
  const[cardByUid,setCardByUid]=useState(new Map());
  useEffect(()=>{
    setInvRows([]);setCardByUid(new Map());
    if(!selectedMaterial||!selectedBatch) return;

    (async()=>{
      try{
        const{data,error}=await supabase
          .from(INV_VIEW)
          .select(
            "uid,location_code,qty,containers,avail_qty,avail_containers,"+
            "material_code,material_desc,item_batch_no,status,uom"
          )
          .eq("material_code",selectedMaterial)
          .eq("item_batch_no",selectedBatch)
          .eq("status","IN")
          .gt("avail_qty",0)
          .limit(5000);
        if(error) throw error;

        setInvRows(data||[]);

        const uids=(data||[]).map((r)=>r.uid).filter(Boolean);
        if(uids.length){
          const{data:cards,error:e2}=await supabase
            .from("vw_palletize_cards")
            .select("uid,exp_date,next_inspection_date,label_net_qty,label_containers,kind")
            .in("uid",uids);
          if(e2) throw e2;
          const map=new Map();
          for(const c of cards||[]) map.set(c.uid,c);
          setCardByUid(map);
        }
      }catch(e){
        toast.error(e.message||"Failed to load inventory for selection");
      }
    })();
  },[selectedMaterial,selectedBatch]);

  /* ---------- FEFO location suggestion (expiry → avail qty → UID) ---------- */
  const[suggestedLoc,setSuggestedLoc]=useState("");
  useEffect(()=>{
    if(!invRows.length){setSuggestedLoc("");return;}
    const byLoc=new Map();
    for(const r of invRows){
      const arr=byLoc.get(r.location_code||"")||[];
      arr.push(r);
      byLoc.set(r.location_code||"",arr);
    }
    let best=null;
    for(const[loc,arr]of byLoc){
      let minExp=null,minUid=null,totalQty=0;
      for(const x of arr){
        totalQty+=Number((x.avail_qty??x.qty)||0);
        const c=cardByUid.get(x.uid);
        if(c?.exp_date){
          const ts=new Date(c.exp_date).getTime();
          if(minExp===null||ts<minExp) minExp=ts;
        }
        if(minUid===null||String(x.uid).localeCompare(String(minUid))<0) minUid=x.uid;
      }
      const candidate={loc,minExp,minUid,totalQty};
      if(!best){best=candidate;continue;}
      if(best.minExp!==null||candidate.minExp!==null){
        if(best.minExp===null) best=candidate;
        else if(candidate.minExp===null){/* keep best */}
        else if(candidate.minExp<best.minExp) best=candidate;
        else if(candidate.minExp===best.minExp){
          if(candidate.totalQty>best.totalQty) best=candidate;
          else if(candidate.totalQty===best.totalQty&&
            String(candidate.minUid).localeCompare(String(best.minUid))<0) best=candidate;
        }
      }else{
        if(candidate.totalQty>best.totalQty) best=candidate;
        else if(candidate.totalQty===best.totalQty&&
          String(candidate.minUid).localeCompare(String(best.minUid))<0) best=candidate;
      }
    }
    setSuggestedLoc(best?.loc||"");
  },[invRows,cardByUid]);

  /* ---------- Select & Add (with container chooser) ---------- */
  const[scanLoc,setScanLoc]=useState("");
  const[selectedLabelUid,setSelectedLabelUid]=useState("");
  const[pendingMaxCtn,setPendingMaxCtn]=useState(0);
  const[pendingContainers,setPendingContainers]=useState([]); // [1,3,5] etc.

  const[scanned,setScanned]=useState([]);
  const[totQty,setTotQty]=useState(0);
  const[totCtn,setTotCtn]=useState(0);

  useEffect(()=>{
    if(suggestedLoc&&!scanLoc) setScanLoc(suggestedLoc);
  },[suggestedLoc]); // eslint-disable-line react-hooks/exhaustive-deps

  const locOptions=useMemo(()=>{
    const m=new Map();
    for(const r of invRows){
      const k=r.location_code||"-";
      if(!m.has(k)) m.set(k,{location_code:k,total_qty:0,total_containers:0});
      const rec=m.get(k);
      rec.total_qty+=Number((r.avail_qty??r.qty)||0);
      rec.total_containers+=Number((r.avail_containers??r.containers)||0);
    }
    return Array.from(m.values()).sort((a,b)=>
      b.total_qty-a.total_qty||String(a.location_code).localeCompare(String(b.location_code))
    );
  },[invRows]);

  const labelOptions=useMemo(
    ()=>invRows.filter((r)=>scanLoc&&r.location_code===scanLoc),
    [invRows,scanLoc]
  );

  // when label changes, compute max containers available and reset chip selection
  useEffect(()=>{
    if(!selectedLabelUid){setPendingMaxCtn(0);setPendingContainers([]);return;}
    const r=labelOptions.find((x)=>x.uid===selectedLabelUid);
    const c=cardByUid.get(selectedLabelUid);
    const labelC=Number(c?.label_containers??r?.avail_containers??r?.containers??1);
    const liveC=Number((r?.avail_containers??r?.containers)??labelC);
    const maxC=Math.max(1,Math.min(liveC||1,labelC||1));
    setPendingMaxCtn(maxC);
    setPendingContainers([]); // no default; user chooses freely
  },[selectedLabelUid,labelOptions,cardByUid]);

  const toggleContainer=(i)=>{
    setPendingContainers((prev)=>
      prev.includes(i)?prev.filter((n)=>n!==i):[...prev,i].sort((a,b)=>a-b)
    );
  };

  const resetScan=()=>{
    setScanLoc("");setSelectedLabelUid("");
    setPendingMaxCtn(0);setPendingContainers([]);
    setScanned([]);setTotQty(0);setTotCtn(0);
  };

  const validateLocation=()=>{
    if(!scanLoc) return false;
    if(!suggestedLoc){toast.error("No suggested location yet. Pick material + batch first.");return false;}
    if(scanLoc.trim()!==suggestedLoc.trim()){
      toast.error("Chosen location must match the suggested location.");
      return false;
    }
    return true;
  };

  const recomputeTotals=(rows)=>{
    setTotQty(rows.reduce((s,r)=>s+Number(r._pick_qty||0),0));
    setTotCtn(rows.reduce((s,r)=>s+Number(r._pick_containers||0),0));
  };

  const addLabelByUid=async(uidInput)=>{
    if(!validateLocation()) return;

    const uid=String(uidInput||"").trim();
    if(!uid){toast.error("Pick a label UID");return;}
    if(!pendingContainers.length){toast.error("Choose at least one container.");return;}
    if(scanned.some((s)=>s.uid===uid)) return toast("Label already added. Remove and re-add if you need to change containers.");

    try{
      // use already-fetched row or get from INV_VIEW
      let mapRow=invRows.find((r)=>r.uid===uid)||null;
      if(!mapRow){
        const{data:fetched,error:mapErr}=await supabase
          .from(INV_VIEW)
          .select("uid,location_code,qty,avail_qty,containers,avail_containers,material_code,item_batch_no,uom,material_desc,status")
          .eq("uid",uid)
          .maybeSingle();
        if(mapErr) throw mapErr;
        mapRow=fetched||null;
      }
      if(!mapRow) return toast.error("Label not found IN inventory.");

      const{data:cardRow}=await supabase
        .from("vw_palletize_cards")
        .select("uid,label_net_qty,label_containers,location_code,kind,exp_date,next_inspection_date")
        .eq("uid",uid)
        .maybeSingle();

      // validations
      if(String(mapRow.location_code||"").trim()!==String(scanLoc||"").trim())
        return toast.error("Label is not IN the chosen location.");
      if((mapRow.status||"").toUpperCase()!=="IN")
        return toast.error("Label is not IN inventory.");
      if((mapRow.material_code||"")!==selectedMaterial)
        return toast.error("Label material mismatch.");
      if((mapRow.item_batch_no||"")!==selectedBatch)
        return toast.error("Label batch mismatch.");
      const now=new Date();
      if(cardRow?.exp_date&&new Date(cardRow.exp_date)<now) return toast.error("Label expired.");
      if(cardRow?.next_inspection_date&&new Date(cardRow.next_inspection_date)<now)
        return toast.error("Label past retest date.");
      if(cardRow?.kind&&String(cardRow.kind).toUpperCase()!=="GOOD")
        return toast.error("Label kind is not GOOD.");

      // per-ctn qty (cap by *available*)
      const labelQty=Number(cardRow?.label_net_qty??mapRow.avail_qty??mapRow.qty??0);
      const liveQtyCap=Number((mapRow.avail_qty??mapRow.qty)??labelQty);
      const countQty=Math.min(liveQtyCap,labelQty);

      const labelC=Number(cardRow?.label_containers??mapRow.avail_containers??mapRow.containers??1);
      const liveCcap=Number((mapRow.avail_containers??mapRow.containers)??labelC);
      const countC=Math.min(liveCcap||0,labelC||0)||1;

      const perCtnQty=countC>0?(countQty/countC):countQty;

      const pickedCtn=pendingContainers.length;
      const pickedQty=perCtnQty*pickedCtn;

      const row={
        ...mapRow,
        _count_qty_total:countQty,
        _count_containers_total:countC,
        _per_ctn_qty:perCtnQty,
        _pick_containers:pickedCtn,
        _pick_qty:pickedQty,
        _pick_container_nos:[...pendingContainers], // keep for later persistence if needed
        label_net_qty:cardRow?.label_net_qty??null,
        label_containers:cardRow?.label_containers??null,
        exp_date:cardRow?.exp_date??null,
        next_inspection_date:cardRow?.next_inspection_date??null,
      };

      const next=[...scanned,row];
      setScanned(next);
      recomputeTotals(next);
      toast.success("Label added with selected containers.");
      setSelectedLabelUid("");
      setPendingContainers([]);
      setPendingMaxCtn(0);
    }catch(e){
      toast.error(e.message||"Add failed");
    }
  };

  const removeScanned=(uid)=>{
    setScanned((prev)=>{
      const next=prev.filter((r)=>r.uid!==uid);
      recomputeTotals(next);
      return next;
    });
  };

  /* ---------- save ---------- */
  const[saving,setSaving]=useState(false);  

  const savePickingCore=async(esign)=>{
    if(!selectedSerial||!selectedAma||!selectedMaterial||!selectedBatch)
      return toast.error("Pick AEC, AMA, material and batch.");
    if(!scanLoc||scanLoc!==suggestedLoc) return toast.error("Chosen location must match suggested location.");
    if(!scanned.length) return toast.error("Pick at least one label.");

    try{
      setSaving(true);

      const hdr={
        serial_code:selectedSerial,
        ama_no:selectedAma,
        area_uid:selectedAreaUid,
        material_code:selectedMaterial,
        item_batch_no:selectedBatch,
        uom:uom||null,
        policy:POLICY,
        suggested_location:suggestedLoc,
        scanned_location:scanLoc,
        total_qty:totQty,
        total_containers:totCtn,

        // ✅ GMP e-sign capture (only if columns exist; harmless otherwise if your DB ignores unknown keys)
        esign_initials:esign?.initials||null,
        esign_full_name:esign?.full_name||null,
        esigned_by:esign?.signed_by||email,
        esigned_at:esign?.signed_at||new Date().toISOString(),

        // keep original behavior for created_by/created_at if your table uses defaults/triggers
        created_by:email,
      };

      const{data:ins,error:e1}=await supabase.from(PICK_HDR).insert(hdr).select("pick_uid").single();
      if(e1) throw e1;

      const lines=scanned.map((s)=>({
        pick_uid:ins.pick_uid,
        label_uid:s.uid,
        location_code:scanLoc,
        qty:s._pick_qty||0,
        containers:s._pick_containers||0,
        container_nos:Array.isArray(s._pick_container_nos)
          ? s._pick_container_nos.map((n)=>Number(n)).filter((n)=>Number.isFinite(n)&&n>0)
          : [],
        exp_date:s.exp_date?String(s.exp_date).substring(0,10):null,
        next_inspection_date:s.next_inspection_date?String(s.next_inspection_date).substring(0,10):null
      }));

      // ✅ DEBUG (prove what is being sent)
      console.log("[qc_picking] lines payload sample:",lines?.[0]);
      console.log("[qc_picking] container_nos check:",lines?.map((x)=>({label_uid:x.label_uid,container_nos:x.container_nos})));

      // ✅ IMPORTANT: actually insert lines (you are missing this right now)
      const {error:e2}=await supabase.from(PICK_LINES).insert(lines);
      if(e2) throw e2;

      toast.success("Picking saved.");

      // refresh the AEC / AMA lists with the new filters
      await loadAecFromSLC();

      setPreviewRows((prev)=>[{
        id:ins.pick_uid,
        serial_code:hdr.serial_code,
        ama_no:hdr.ama_no,
        area_uid:hdr.area_uid,
        material_code:hdr.material_code,
        item_batch_no:hdr.item_batch_no,
        uom:hdr.uom,
        location_code:hdr.scanned_location,
        picked_by:email,
        picked_at:new Date().toISOString(),
        picked_qty:hdr.total_qty,
        picked_containers:hdr.total_containers,
      },...prev]);

      setScanned([]);setTotQty(0);setTotCtn(0);
      setSelectedLabelUid("");setPendingContainers([]);setPendingMaxCtn(0);
      setTab("preview");
    }catch(e){
      toast.error(e.message||"Save failed");
    }finally{
      setSaving(false);
    }
  };

  const requestSaveWithEsign=()=>{
    // quick pre-checks before opening modal (so user knows what to fix first)
    if(!selectedSerial||!selectedAma||!selectedMaterial||!selectedBatch)
      return toast.error("Pick AEC, AMA, material and batch.");
    if(!scanLoc||scanLoc!==suggestedLoc) return toast.error("Chosen location must match suggested location.");
    if(!scanned.length) return toast.error("Pick at least one label.");

    setShowEsign(true);
  };

  /* ---------- preview ---------- */
  const[previewRows,setPreviewRows]=useState([]);
  const[q,setQ]=useState("");
  const[loadingPrev,setLoadingPrev]=useState(false);

  const loadPreview=useCallback(async()=>{
    setLoadingPrev(true);
    try{
      let base=supabase
        .from(PICK_HDR)
        .select("pick_uid,serial_code,ama_no,area_uid,material_code,item_batch_no,uom,scanned_location,created_by,created_at,total_qty,total_containers")
        .order("created_at",{ascending:false})
        .limit(300);

      if(q&&q.trim().length>1){
        base=base.or(`serial_code.ilike.%${q}%,ama_no.ilike.%${q}%`);
      }

      const{data,error}=await base;
      if(error) throw error;

      setPreviewRows((data||[]).map((r)=>({
        id:r.pick_uid,
        serial_code:r.serial_code,
        ama_no:r.ama_no,
        area_uid:r.area_uid,
        material_code:r.material_code,
        item_batch_no:r.item_batch_no,
        uom:r.uom,
        location_code:r.scanned_location,
        picked_by:r.created_by,
        picked_at:r.created_at,
        picked_qty:r.total_qty,
        picked_containers:r.total_containers,
      })));
    }catch(e){
      toast.error(e?.message||"Preview load failed");
    }finally{
      setLoadingPrev(false);
    }
  },[q]);

  useEffect(()=>{loadPreview();},[loadPreview]);

  const[expanded,setExpanded]=useState(new Set());
  const[linesByPick,setLinesByPick]=useState(new Map());
  const[loadingLinesUid,setLoadingLinesUid]=useState("");
  const loadLinesForPick=async(pick_uid)=>{
    setLoadingLinesUid(pick_uid);
    try{
      const{data,error}=await supabase
        .from(PICK_LINES)
        .select("id,label_uid,location_code,qty,containers,container_nos,exp_date,next_inspection_date")
        .eq("pick_uid",pick_uid)
        .order("id",{ascending:true});
      if(error) throw error;
      setLinesByPick((prev)=>{
        const next=new Map(prev);
        next.set(pick_uid,data||[]);
        return next;
      });
    }catch(e){
      toast.error(e.message||"Failed to load lines");
    }finally{
      setLoadingLinesUid("");
    }
  };
  const toggleExpand=async(pick_uid)=>{
    const next=new Set(expanded);
    const willExpand=!next.has(pick_uid);
    if(willExpand&&!linesByPick.has(pick_uid)) await loadLinesForPick(pick_uid);
    if(willExpand) next.add(pick_uid); else next.delete(pick_uid);
    setExpanded(next);
  };

  /* ---------- UI ---------- */
  return(
    <div className="p-4">
      <Header
        onHelp={()=>setShowHelp(true)}
        onRefresh={async()=>{
          await Promise.all([loadUsedSessions(),loadAecFromSLC(),loadPreview()]);
          toast.success("Refreshed");
        }}
      />

      <InstructionsModal open={showHelp} onClose={()=>setShowHelp(false)} />

      <EsignModal
        open={showEsign}
        onClose={()=>setShowEsign(false)}
        defaultName=""
        defaultEmail={email}
        summary={
          `AEC ${selectedSerial||"-"} • AMA ${selectedAma||"-"} • Material ${selectedMaterial||"-"} • Batch ${selectedBatch||"-"} • Location ${scanLoc||"-"} • ${totCtn} container(s) • ${qty3(totQty)} ${uom||""}`
        }
        onConfirm={async(esign)=>{
          // keep modal-confirm action isolated
          await savePickingCore(esign);
          pendingSaveRef; // no-op (keeps "pendingSaveRef" intentionally used)
        }}
      />

      {/* Tabs */}
      <div className="mb-4 flex gap-2">
        <button className={cls("px-4 py-2 rounded border text-sm",tab==="manage"?"bg-indigo-600 text-white border-indigo-600":"bg-white")} onClick={()=>setTab("manage")}>Manage</button>
        <button className={cls("px-4 py-2 rounded border text-sm",tab==="preview"?"bg-indigo-600 text-white border-indigo-600":"bg-white")} onClick={()=>setTab("preview")}>Preview All</button>
      </div>

      {tab==="manage"&&(
        <>
          {/* AEC + AMA */}
          <div className="border rounded-lg p-3 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <ClipboardList className="w-4 h-4" />
              <div className="font-semibold">Select AEC (SLC Completed) & AMA</div>
            </div>
            <div className="text-xs text-gray-600 mb-2">
              AEC/AMA that already have a picking session are hidden. Manage those via <b>Preview All</b>.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">AEC Serial</div>
                <select className="border rounded px-3 py-2 w-full" value={selectedSerial} onChange={(e)=>setSelectedSerial(e.target.value)}>
                  <option value="">— Pick AEC —</option>
                  {aecOptions.map((o)=>(<option key={o.serial_code} value={o.serial_code}>{o.serial_code} — {areaName(o.area_uid)}</option>))}
                </select>
              </label>

              <label className="text-sm">
                <div className="text-xs font-semibold mb-1">AMA No.</div>
                <select className="border rounded px-3 py-2 w-full" value={selectedAma} onChange={(e)=>setSelectedAma(e.target.value)} disabled={!selectedSerial}>
                  <option value="">— Pick AMA —</option>
                  {amaList.map((a)=>(<option key={a.ama_no} value={a.ama_no}>{a.ama_no}</option>))}
                </select>
              </label>

              <div className="text-xs text-gray-600 flex items-end">Area: <span className="ml-1 font-medium">{areaName(selectedAreaUid)}</span></div>
            </div>
          </div>

          {/* Material / Batch */}
          {!!selectedAma&&(
            <div className="border rounded-lg p-3 mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Boxes className="w-4 h-4" />
                <div className="font-semibold">Material & Batch</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Material</div>
                  <select className="border rounded px-3 py-2 w-full" value={selectedMaterial} onChange={(e)=>setSelectedMaterial(e.target.value)}>
                    <option value="">— Select Material —</option>
                    {materials.map((m)=>(<option key={m.material_code} value={m.material_code}>{m.material_code}{m.material_desc?` — ${m.material_desc}`:""}</option>))}
                  </select>
                </label>

                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Item Batch No.</div>
                  <select className="border rounded px-3 py-2 w-full" value={selectedBatch} onChange={(e)=>setSelectedBatch(e.target.value)} disabled={!selectedMaterial}>
                    <option value="">— Select Batch —</option>
                    {batches.map((b)=>(<option key={b} value={b}>{b}</option>))}
                  </select>
                </label>

                <div className="text-xs text-gray-600 flex items-end">
                  UOM: <span className="ml-1 font-medium">{uom||"-"}</span>
                </div>
              </div>

              {!!selectedBatch&&(
                <div className="mt-3 p-3 border rounded bg-gray-50">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    <div>Suggested Location (FEFO by expiry; else avail qty/UID): <b>{suggestedLoc||"—"}</b></div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Select & Add */}
          {!!selectedBatch&&(
            <div className="border rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <QrCode className="w-4 h-4" />
                <div className="font-semibold">Select Location & Labels</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Location */}
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Location</div>
                  <select className="border rounded px-3 py-2 w-full" value={scanLoc} onChange={(e)=>setScanLoc(e.target.value)}>
                    <option value="">— Choose Location —</option>
                    {locOptions.map((loc)=>(
                      <option key={loc.location_code} value={loc.location_code}>
                        {loc.location_code} — {qty3(loc.total_qty)} ({loc.total_containers} ctn)
                      </option>
                    ))}
                  </select>
                  {!!scanLoc&&(
                    <div className="text-xs mt-1">
                      Selected: <span className={cls("px-1 rounded",scanLoc===suggestedLoc?"bg-emerald-100":"bg-red-100")}>{scanLoc}</span>
                      {scanLoc!==suggestedLoc&&<span className="ml-1 text-rose-600"> (must match suggested)</span>}
                    </div>
                  )}
                </label>

                {/* Label UID */}
                <label className="text-sm">
                  <div className="text-xs font-semibold mb-1">Label UID in this Location</div>
                  <select className="border rounded px-3 py-2 w-full" value={selectedLabelUid} onChange={(e)=>setSelectedLabelUid(e.target.value)} disabled={!scanLoc}>
                    <option value="">— Choose Label —</option>
                    {labelOptions.map((r)=>{
                      const c=cardByUid.get(r.uid);
                      const availQty=Number((r.avail_qty??r.qty)??0);
                      const availCtn=Number((r.avail_containers??r.containers)??1);
                      const labelQty=Math.min(Number(c?.label_net_qty??availQty),availQty);
                      const labelCtn=Math.min(Number(c?.label_containers??availCtn),availCtn);
                      const perCtn=labelCtn?(labelQty/labelCtn):labelQty;
                      const exp=c?.exp_date?` • Exp: ${fmtDT(c.exp_date)}`:"";
                      return(
                        <option key={r.uid} value={r.uid}>
                          {r.uid} — {qty3(labelQty)} {uom||""} ({labelCtn} ctn @ {qty3(perCtn)} each){exp}
                        </option>
                      );
                    })}
                  </select>
                </label>

                {/* Totals panel */}
                <div className="flex items-end">
                  <div className="text-sm bg-gray-50 border rounded p-2 w-full">
                    <div>Containers: <b>{totCtn}</b></div>
                    <div>Quantity: <b>{qty3(totQty)} {uom||""}</b></div>
                  </div>
                </div>
              </div>

              {/* Container chooser */}
              {!!selectedLabelUid&&(
                <div className="mt-3">
                  <div className="text-xs font-semibold mb-1">Choose containers for <span className="font-mono">{selectedLabelUid}</span></div>
                  <div className="flex flex-wrap gap-2">
                    {Array.from({length:pendingMaxCtn},(_,i)=>i+1).map((n)=>(
                      <button
                        key={n}
                        type="button"
                        onClick={()=>toggleContainer(n)}
                        className={cls(
                          "px-3 py-1 rounded border text-sm",
                          pendingContainers.includes(n)?"bg-indigo-600 text-white border-indigo-600":"bg-white"
                        )}
                      >
                        {n}
                      </button>
                    ))}
                    <button type="button" className="px-3 py-1 rounded border text-sm" onClick={()=>setPendingContainers(Array.from({length:pendingMaxCtn},(_,i)=>i+1))}>All</button>
                    <button type="button" className="px-3 py-1 rounded border text-sm" onClick={()=>setPendingContainers([])}>None</button>
                    <div className="text-xs text-gray-600 self-center">Picked: {pendingContainers.length} / {pendingMaxCtn}</div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="mt-3 flex items-center gap-2">
                <button className="inline-flex items-center gap-2 px-4 py-2 rounded border" onClick={()=>addLabelByUid(selectedLabelUid)} disabled={!selectedLabelUid||!scanLoc}>
                  <QrCode className="w-4 h-4" /> Add Label
                </button>

                <button className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700" onClick={requestSaveWithEsign} disabled={saving}>
                  <Save className="w-4 h-4" /> {saving?"Saving…":"Save & Continue"}
                </button>

                <button className="inline-flex items-center gap-2 px-4 py-2 rounded border" onClick={resetScan}>Reset</button>
              </div>

              {/* Picked labels list */}
              <div className="mt-3 overflow-auto">
                <table className="min-w-[920px] w-full border rounded">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="border p-2">Label</th>
                      <th className="border p-2">Location</th>
                      <th className="border p-2">Per Ctn Qty</th>
                      <th className="border p-2">Pick Ctn</th>
                      <th className="border p-2">Qty (picked)</th>
                      <th className="border p-2">Expiry</th>
                      <th className="border p-2">Retest</th>
                      <th className="border p-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scanned.map((r)=>(
                      <tr key={r.uid}>
                        <td className="border p-2 font-mono">{r.uid}</td>
                        <td className="border p-2">{r.location_code}</td>
                        <td className="border p-2">{qty3(r._per_ctn_qty)} {uom||""}</td>
                        <td className="border p-2">
                          {r._pick_containers}
                          {Array.isArray(r._pick_container_nos)&&r._pick_container_nos.length>0&&(
                            <div className="text-xs text-gray-500">ctn: {r._pick_container_nos.join(", ")}</div>
                          )}
                          <div className="text-xs text-gray-500">of {r._count_containers_total} avail</div>
                        </td>
                        <td className="border p-2">{qty3(r._pick_qty)} {uom||""}</td>
                        <td className="border p-2">{r.exp_date?fmtDT(r.exp_date):"-"}</td>
                        <td className="border p-2">{r.next_inspection_date?fmtDT(r.next_inspection_date):"-"}</td>
                        <td className="border p-2">
                          <button className="inline-flex items-center gap-1 px-2 py-1 rounded border text-sm" onClick={()=>removeScanned(r.uid)}>
                            <X className="w-4 h-4" /> Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                    {scanned.length===0&&(
                      <tr><td colSpan={8} className="text-center p-3 text-gray-500">No labels picked yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {tab==="preview"&&(
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4" />
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="Search by AEC Serial or AMA No."
              value={q}
              onChange={(e)=>setQ(e.target.value)}
              onKeyDown={(e)=>e.key==="Enter"&&loadPreview()}
            />
            <button className="border rounded px-3 py-2 text-sm" onClick={loadPreview} disabled={loadingPrev}>
              {loadingPrev?"Loading…":"Search"}
            </button>
          </div>

          <div className="overflow-auto">
            <table className="min-w-[1000px] w-full border rounded">
              <thead className="bg-gray-50">
                <tr>
                  <th className="border p-2">AEC Serial</th>
                  <th className="border p-2">AMA No.</th>
                  <th className="border p-2">Area</th>
                  <th className="border p-2">Material</th>
                  <th className="border p-2">Batch</th>
                  <th className="border p-2">Qty</th>
                  <th className="border p-2">Ctn</th>
                  <th className="border p-2">UOM</th>
                  <th className="border p-2">Location</th>
                  <th className="border p-2">By</th>
                  <th className="border p-2">At</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((r)=>{
                  const pickUid=r.id;
                  const isOpen=expanded.has(pickUid);
                  const lines=linesByPick.get(pickUid)||[];
                  return(
                    <React.Fragment key={pickUid}>
                      <tr>
                        <td className="border p-2 font-mono">{r.serial_code}</td>
                        <td className="border p-2">{r.ama_no}</td>
                        <td className="border p-2">{areaName(r.area_uid)}</td>
                        <td className="border p-2">{r.material_code}</td>
                        <td className="border p-2">{r.item_batch_no}</td>
                        <td className="border p-2">{qty3(r.picked_qty)}</td>
                        <td className="border p-2">{r.picked_containers}</td>
                        <td className="border p-2">{r.uom||"-"}</td>
                        <td className="border p-2">{r.location_code}</td>
                        <td className="border p-2">{r.picked_by}</td>
                        <td className="border p-2">
                          <div className="flex items-center justify-between">
                            <span>{fmtDT(r.picked_at)}</span>
                            <button
                              className="ml-3 inline-flex items-center gap-1 text-indigo-700 hover:underline"
                              onClick={()=>toggleExpand(pickUid)}
                              title={isOpen?"Hide labels":"Show labels"}
                            >
                              {loadingLinesUid===pickUid?(
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ):(
                                <ChevronsRight className={cls("w-4 h-4 transition-transform",isOpen&&"rotate-90")} />
                              )}
                              <span className="text-xs">{isOpen?"Hide":"Details"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isOpen&&(
                        <tr>
                          <td colSpan={11} className="border-l border-r border-b bg-gray-50 p-0">
                            <div className="p-3">
                              <div className="text-xs font-semibold mb-2">Picked Labels</div>
                              <div className="overflow-auto">
                                <table className="min-w-[820px] w-full text-sm border rounded">
                                  <thead className="bg-white">
                                    <tr>
                                      <th className="border p-2 text-left">Label UID</th>
                                      <th className="border p-2 text-left">Location</th>
                                      <th className="border p-2 text-left">Qty</th>
                                      <th className="border p-2 text-left">Containers</th>
                                      <th className="border p-2 text-left">Container Nos</th>
                                      <th className="border p-2 text-left">Expiry</th>
                                      <th className="border p-2 text-left">Retest</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {lines.length?lines.map((ln)=>(
                                      <tr key={ln.id}>
                                        <td className="border p-2 font-mono text-xs">{ln.label_uid}</td>
                                        <td className="border p-2">{ln.location_code}</td>
                                        <td className="border p-2">{qty3(ln.qty)}</td>
                                        <td className="border p-2">{ln.containers}</td>
                                        <td className="border p-2 text-xs">
                                          {Array.isArray(ln.container_nos)&&ln.container_nos.length?ln.container_nos.join(", "):"-"}
                                        </td>
                                        <td className="border p-2">{ln.exp_date?fmtDT(ln.exp_date):"-"}</td>
                                        <td className="border p-2">{ln.next_inspection_date?fmtDT(ln.next_inspection_date):"-"}</td>
                                      </tr>
                                    )):(
                                      <tr><td colSpan={7} className="border p-3 text-center text-gray-500">No lines.</td></tr>
                                    )}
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
                {previewRows.length===0&&(
                  <tr><td colSpan={11} className="text-center p-4 text-gray-500">No picks yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}