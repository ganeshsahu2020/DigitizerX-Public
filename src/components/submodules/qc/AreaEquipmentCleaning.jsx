// src/components/submodules/qc/AreaEquipmentCleaning.jsx
import React,{useEffect,useMemo,useRef,useState,memo,useCallback} from 'react';
import toast from 'react-hot-toast';
import {
  RefreshCw,QrCode,ListChecks,CheckCheck,ShieldCheck,
  Play,StopCircle,Search,ChevronsRight,Loader2,BadgeCheck,
  ClipboardList,PlusCircle,Lock,Eye,Trash2,Printer,FileText,X
} from 'lucide-react';

import {supabase} from '../../../utils/supabaseClient';
import {useAuth} from '../../../contexts/AuthContext';
import logo from '../../../assets/logo.png';

import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* -------------------- small helpers -------------------- */
const cls=(...a)=>a.filter(Boolean).join(' ');
const todayYMD=()=>{const d=new Date(); const pad=(n)=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
const fmtDT=(v)=>{if(!v) return '-'; try{const d=new Date(v); const pad=(n)=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`}catch{return String(v)}};
const uniqBy=(arr,key)=>{const m=new Map(); for(const it of arr) if(!m.has(it[key])) m.set(it[key],it); return [...m.values()]};

/* ---- GMP-ish e-sign tags stored inside remarks (no DB schema change) ---- */
const ESIGN_KEYS={CLEANED:'CLEANED_ESIGN',CHECKED:'CHECKED_ESIGN'};
const appendEsignToRemarks=(remarks,kind,{fullName,initials,email})=>{
  const base=String(remarks??"").trim();
  const line=`${kind}: ${String(initials??"").trim()} | ${String(fullName??"").trim()} | ${String(email??"").trim()}`;
  if(!base) return line;
  // avoid duplicate lines of same kind
  const lines=base.split(/\r?\n/).filter(Boolean).filter((l)=>!l.trim().startsWith(`${kind}:`));
  return [...lines,line].join("\n").trim();
};
const readEsignFromRemarks=(remarks,kind)=>{
  const txt=String(remarks??"");
  const line=txt.split(/\r?\n/).find((l)=>l.trim().startsWith(`${kind}:`));
  if(!line) return null;
  const rest=line.split(":").slice(1).join(":").trim();
  const parts=rest.split("|").map((s)=>s.trim()).filter(Boolean);
  return {initials:parts[0]||"",fullName:parts[1]||"",email:parts[2]||""};
};

/* -------------------- UI constants -------------------- */
const TYPE_OPTIONS=[
  {value:'Type-A',label:'Type-A (Product → Product Changeover)'},
  {value:'Type-B',label:'Type-B (Batch → Batch Changeover)'},
  {value:'Type-C',label:'Type-C (Routine / Cycling Cleaning)'},
  {value:'CIP',label:'CIP - Clean-in-Place'},
  {value:'COP',label:'COP - Clean-out-Place'},
  {value:'MANUAL',label:'Manual Cleaning'},
  {value:'SANITIZATION',label:'Sanitization & Disinfection'},
];
const STATUS_COLORS={
  DRAFT:'bg-gray-100 text-gray-700',
  UNDER_PROCESS:'bg-blue-100 text-blue-800',
  CLEANED:'bg-amber-100 text-amber-800',
  CHECKED:'bg-indigo-100 text-indigo-800',
  SUBMITTED:'bg-purple-100 text-purple-800',
  CANCELLED:'bg-red-100 text-red-700',
};
const isAdminLike=(role)=>Array.isArray(role)?role.some((r)=>['Super Admin','Admin'].includes(r)):typeof role==='string'&&['Super Admin','Admin'].includes(role);

/* -------------------- Auto-checklist defaults -------------------- */
const DEFAULT_AREA_CHECKLIST=[
  'Personnel PPE (Safety Glasses, Gloves, Gown)',
  'Cleaning Agent Preparation (label: name, concentration, expiry)',
  'LAF/ISO Hood Work Surface - visibly clean (no residue/fibre)',
  'LAF/ISO Hood Interior (sides/top/diffuser) - smudge-free/no grime)',
  'Main Sampling Bench - clean & dry',
  'Sampling Tools (thieves/scoops/spatulas) clean, dry, lustrous',
  'Portable Equipment (scales/mixers) exterior clean',
  'Furniture (stools/chairs) all faces clean',
  'Walls/Doors/Handles clean; handles smudge-free (weekly/deep)',
  'Pass-Through Hatches interior/exterior & gaskets clean/dry',
  'Floor clean/dry; no streaks or wet patches',
  'Sinks/Drains clean; grate free of debris',
  'Waste Receptacles empty, clean, dry, fresh liner',
  'Final Visual Inspection: area tidy, non-essentials removed',
  'Documentation completed in real-time; deviations noted'
];
const buildChecklist=()=>DEFAULT_AREA_CHECKLIST.map((item)=>({item,ok:true,remarks:''}));

/* -------------------- gradient header -------------------- */
const Header=({onRefresh,onHelp})=>(
  <div className="rounded-2xl overflow-hidden mb-4 print:hidden">
    <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">
          Quality Control • Area ↔ Equipment Cleaning
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onHelp}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center border border-white/20"
            title="Area ↔ Equipment Cleaning Instructions"
          >
            <FileText className="w-4 h-4 mr-1"/> Instructions
          </button>

          <button onClick={onRefresh} className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center">
            <RefreshCw className="w-4 h-4 mr-1"/> Refresh
          </button>

          <CompleteLearningStepButton
            flowKey="quality-control"
            stepId="area-equipment-cleaning"
            className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
          />
          <span className="px-2 py-1 rounded bg-white/10 text-white text-xs">{todayYMD()}</span>
        </div>
      </div>
    </div>
  </div>
);

/* -------------------- Row: UNCONTROLLED inputs (no flicker, props = {r,i}) -------------------- */
const ChecklistRow = memo(function ChecklistRow({ r, i, onCommit, onRemove }) {
  // guard against undefined rows
  const safe = r || { item: "", ok: true, remarks: "" };

  const itemRef = React.useRef(null);
  const remarksRef = React.useRef(null);
  const okRef = React.useRef(safe.ok ?? true);

  // refresh DOM values when this row (index) changes or row content updates
  useEffect(() => {
    if (itemRef.current) itemRef.current.value = safe.item || "";
    if (remarksRef.current) remarksRef.current.value = safe.remarks || "";
    okRef.current = safe.ok ?? true;
  }, [i, safe.item, safe.remarks, safe.ok]);

  const commit = useCallback(() => {
    onCommit(i, {
      item: itemRef.current?.value ?? "",
      ok: !!okRef.current,
      remarks: remarksRef.current?.value ?? "",
    });
  }, [i, onCommit]);

  return (
    <tr>
      <td className="border p-2">
        <input
          ref={itemRef}
          defaultValue={safe.item || ""}
          className="border rounded px-2 py-1 w-full"
          onBlur={commit}
        />
      </td>
      <td className="border p-2 text-center">
        <input
          type="checkbox"
          defaultChecked={safe.ok === true}
          onChange={(e) => {
            okRef.current = e.target.checked;
            commit();
          }}
        />
      </td>
      <td className="border p-2">
        <textarea
          ref={remarksRef}
          defaultValue={safe.remarks || ""}
          placeholder="Optional notes"
          className="border rounded px-2 py-1 w-full min-h-[36px]"
          onBlur={commit}
          // optional: live-save while typing (debounced)
          // onInput={debouncedCommit}
        />
      </td>
      <td className="border p-2 text-center">
        <button className="text-red-600 text-xs" onClick={() => onRemove(i)}>
          Delete
        </button>
      </td>
    </tr>
  );
});

/* -------------------- main component -------------------- */
const AreaEquipmentCleaning=()=>{
  const {session,role}=useAuth()||{};
  const email=session?.user?.email||'';
  const canAdmin=isAdminLike(role);

  const printRef=useRef(null);
  const [companyName]=useState('DigitizerX Pharmaceuticals');

  // ✅ Instructions modal
  const [helpOpen,setHelpOpen]=useState(false);

  // ✅ tiny e-sign modal (GMP-style)
  const [esignOpen,setEsignOpen]=useState(false);
  const [esignKind,setEsignKind]=useState(null); // ESIGN_KEYS.CLEANED / ESIGN_KEYS.CHECKED
  const [esignFullName,setEsignFullName]=useState('');
  const [esignInitials,setEsignInitials]=useState('');
  const [esignBusy,setEsignBusy]=useState(false);

  /* ---------- Lookup (cascading) ---------- */
  const [lookupRows,setLookupRows]=useState([]);
  const [loadingLookup,setLoadingLookup]=useState(false);

  const [plantUid,setPlantUid]=useState(null);
  const [subplantUid,setSubplantUid]=useState(null);
  const [departmentUid,setDepartmentUid]=useState(null);
  const [areaUid,setAreaUid]=useState(null);
  const [equipmentUids,setEquipmentUids]=useState([]);

  const SELECT_LOOKUP=
    'equipment_uid,equipment_name,equipment_status,area_uid,area_id,area_name,'+
    'department_uid,department_id,department_name,subplant_uid,subplant_id,subplant_name,'+
    'plant_uid,plant_id,plant_name';

  const loadLookup=useCallback(async()=>{
  try{
    setLoadingLookup(true);
    const {data,error}=await supabase
      .from("vw_equipment_lookup")
      .select(SELECT_LOOKUP)
      .order("plant_name",{ascending:true})
      .order("subplant_name",{ascending:true})
      .order("department_name",{ascending:true})
      .order("area_name",{ascending:true})
      .order("equipment_name",{ascending:true});
    if(error){toast.error(`Lookup load failed: ${error.message}`);return;}
    setLookupRows(data||[]);
  }catch(e){
    // Supabase/auth can throw AbortError when components switch quickly
    if(e?.name!=="AbortError") toast.error(`Lookup: ${e.message||"failed"}`);
  }finally{setLoadingLookup(false);}
},[SELECT_LOOKUP]);

useEffect(()=>{loadLookup();},[loadLookup]);

  const plantOptions=useMemo(()=>uniqBy(lookupRows.map((r)=>({value:r.plant_uid,label:r.plant_name})),'value'),[lookupRows]);
  const subplantOptions=useMemo(()=>{
    const rows=plantUid?lookupRows.filter((r)=>r.plant_uid===plantUid):lookupRows;
    return uniqBy(rows.map((r)=>({value:r.subplant_uid,label:r.subplant_name,plant_uid:r.plant_uid})),'value');
  },[lookupRows,plantUid]);
  const departmentOptions=useMemo(()=>{
    const rows=subplantUid?lookupRows.filter((r)=>r.subplant_uid===subplantUid)
      :plantUid?lookupRows.filter((r)=>r.plant_uid===plantUid):lookupRows;
    return uniqBy(rows.map((r)=>({value:r.department_uid,label:r.department_name,subplant_uid:r.subplant_uid})),'value');
  },[lookupRows,plantUid,subplantUid]);
  const areaOptions=useMemo(()=>{
    const rows=departmentUid?lookupRows.filter((r)=>r.department_uid===departmentUid)
      :subplantUid?lookupRows.filter((r)=>r.subplant_uid===subplantUid)
      :plantUid?lookupRows.filter((r)=>r.plant_uid===plantUid):lookupRows;
    return uniqBy(rows.map((r)=>({value:r.area_uid,label:r.area_name,department_uid:r.department_uid})),'value');
  },[lookupRows,plantUid,subplantUid,departmentUid]);
  const equipmentOptions=useMemo(()=>{
    let rows=lookupRows;
    if(areaUid) rows=rows.filter((r)=>r.area_uid===areaUid);
    else if(departmentUid) rows=rows.filter((r)=>r.department_uid===departmentUid);
    else if(subplantUid) rows=rows.filter((r)=>r.subplant_uid===subplantUid);
    else if(plantUid) rows=rows.filter((r)=>r.plant_uid===plantUid);
    rows=rows.filter((r)=>((r.equipment_status||'').toLowerCase())==='active');
    return uniqBy(rows.map((r)=>({value:r.equipment_uid,label:r.equipment_name,area_uid:r.area_uid})),'value');
  },[lookupRows,plantUid,subplantUid,departmentUid,areaUid]);

  useEffect(()=>{setSubplantUid(null); setDepartmentUid(null); setAreaUid(null); setEquipmentUids([]);},[plantUid]);
  useEffect(()=>{setDepartmentUid(null); setAreaUid(null); setEquipmentUids([]);},[subplantUid]);
  useEffect(()=>{setAreaUid(null); setEquipmentUids([]);},[departmentUid]);
  useEffect(()=>{setEquipmentUids([]);},[areaUid]);

  const areaName=(uid)=>lookupRows.find((r)=>r.area_uid===uid)?.area_name||uid||'-';
  const equipmentName=(uid)=>lookupRows.find((r)=>r.equipment_uid===uid)?.equipment_name||uid||'-';

  /* ---------- Main state ---------- */
  const [typeOfCleaning,setTypeOfCleaning]=useState('');
  const [scanArea,setScanArea]=useState('');
  const [scanEquip,setScanEquip]=useState('');
  const [current,setCurrent]=useState(null);
  const [siblings,setSiblings]=useState([]);
  const [checklistRows,setChecklistRows]=useState([]);
  const [showAutoChecklist,setShowAutoChecklist]=useState(false);
  const [lineClearanceReq,setLineClearanceReq]=useState(null);

  const [tab,setTab]=useState('manage');
  const [q,setQ]=useState('');
  const [tableRows,setTableRows]=useState([]);
  const [searching,setSearching]=useState(false);

  /* ---------- Runs list ---------- */
const reloadTable=useCallback(async()=>{
  setSearching(true);
  try{
    let base=supabase.from("qc_area_equipment_cleaning").select("*").limit(200);
    if(q&&q.trim().length>1) base=base.or(`serial_code.ilike.%${q}%,type_of_cleaning.ilike.%${q}%`);
    let {data,error}=await base.order("created_at",{ascending:false});

    if(error){
      ({data,error}=await supabase
        .from("qc_area_equipment_cleaning")
        .select("*")
        .order("id",{ascending:false})
        .limit(200));
    }

    if(error) throw error;
    setTableRows(data||[]);
  }catch(err){
    if(err?.name!=="AbortError") toast.error(err.message||"Failed to load list");
    setTableRows([]);
  }
  setSearching(false);
},[q]);

useEffect(()=>{reloadTable();},[reloadTable]);

  /* ---------- QR helpers ---------- */
  const applyAreaScan=(code)=>{
    setScanArea(code);
    if(!code) return;
    const byId=lookupRows.find((r)=>String(r.area_uid)===String(code));
    const byName=byId?null:lookupRows.find((r)=>((r.area_name||'').toLowerCase())===String(code).toLowerCase());
    const row=byId||byName;
    if(!row) return;
    setPlantUid(row.plant_uid);
    setSubplantUid(row.subplant_uid);
    setDepartmentUid(row.department_uid);
    setAreaUid(row.area_uid);
  };
  const applyEquipScan=(code)=>{
    setScanEquip(code);
    if(!code) return;
    const byId=lookupRows.find((r)=>String(r.equipment_uid)===String(code));
    const byName=byId?null:lookupRows.find((r)=>((r.equipment_name||'').toLowerCase())===String(code).toLowerCase());
    const row=byId||byName;
    if(!row) return;
    setPlantUid(row.plant_uid);
    setSubplantUid(row.subplant_uid);
    setDepartmentUid(row.department_uid);
    setAreaUid(row.area_uid);
    setEquipmentUids((prev)=>Array.from(new Set([...(prev||[]),row.equipment_uid])));
  };

  /* ---------- Siblings: same serial_code ---------- */
  const loadSiblingsBySerial=async(serial)=>{
    if(!serial){setSiblings([]); return;}
    const {data,error}=await supabase
      .from('qc_area_equipment_cleaning')
      .select('*')
      .eq('serial_code',serial)
      .order('created_at',{ascending:true});
    if(!error) setSiblings(data||[]);
  };

  /* ---------- Start run (adds run_uid/run_code) ---------- */
  const startRun=async()=>{
    if(!areaUid||!equipmentUids.length||!typeOfCleaning){
      toast.error('Select Area, ≥1 Equipment and Type of Cleaning.');
      return;
    }
    const runUid=(typeof crypto!=='undefined'&&crypto.randomUUID)?crypto.randomUUID():`${Date.now()}-tmp`;
    const runCode=`AEC-${runUid.slice(0,8).toUpperCase()}`;

    const base={
      type_of_cleaning:typeOfCleaning,
      plant_uid:plantUid||null,
      subplant_uid:subplantUid||null,
      department_uid:departmentUid||null,
      area_uid:areaUid,
      status:'UNDER_PROCESS',
      started_at:new Date().toISOString(),
      started_by:email,
      stopped_at:null,
      cleaned_by:null,
      checked_at:null,
      checked_by:null,
      line_clearance_required:null,
      remarks:null,
      checklist:buildChecklist(),
      run_uid:runUid,
      run_code:runCode
    };

    try{
      // first insert to get serial
      const first=equipmentUids[0];
      const {data:firstIns,error:firstErr}=await supabase
        .from('qc_area_equipment_cleaning')
        .insert([{...base,equipment_uid:first}],{returning:'representation'}) // same behavior as before
        .select()
        .single();
      if(firstErr) throw firstErr;

      const serial=firstIns.serial_code;
      const rest=equipmentUids.slice(1).map((eu)=>({...base,equipment_uid:eu,serial_code:serial}));
      if(rest.length){
        const {error:restErr}=await supabase
          .from('qc_area_equipment_cleaning')
          .insert(rest,{returning:'minimal'});
        if(restErr) throw restErr;
      }

      setCurrent(firstIns);
      setChecklistRows(firstIns.checklist||buildChecklist());
      setShowAutoChecklist(true);
      setLineClearanceReq(null);

      await loadSiblingsBySerial(serial);
      await reloadTable();
      toast.success(`Run started: ${serial} • ${equipmentUids.length} equipment`);
    }catch(e){
      if(e?.name!=='AbortError') toast.error(e.message||'Start failed');
    }
  };

  /* ---------- Checklist editing ---------- */
  const addChecklistRow=()=>setChecklistRows((arr)=>[...arr,{item:'',ok:true,remarks:''}]);
  const onCommitRow=useCallback((i,patch)=>{setChecklistRows((arr)=>{const next=[...arr]; next[i]={...next[i],...patch}; return next})},[]);
  const removeRow=(i)=>setChecklistRows((arr)=>arr.filter((_,idx)=>idx!==i));

  /* ---------- GMP e-sign flow ---------- */
  const openEsign=(kind)=>{
    setEsignKind(kind);
    setEsignFullName('');
    setEsignInitials('');
    setEsignOpen(true);
  };
  const closeEsign=()=>{
    if(esignBusy) return;
    setEsignOpen(false);
    setEsignKind(null);
  };

  const saveCleanedCore=async(esign)=>{
    if(!current?.id) return;
    const nextRemarks=appendEsignToRemarks(current?.remarks,ESIGN_KEYS.CLEANED,{...esign,email});
    const payload={
      status:'CLEANED',
      stopped_at:new Date().toISOString(),
      cleaned_by:email,
      checklist:checklistRows,
      remarks:nextRemarks
    };
    // optimistic update
    setCurrent((c)=>({...c,...payload}));
    const {error}=await supabase
      .from('qc_area_equipment_cleaning')
      .update(payload,{returning:'minimal'})
      .eq('id',current.id);
    if(error){toast.error(error.message); return;}
    await reloadTable();
  };

  const setCheckedByCore=async(esign)=>{
    if(!current?.id) return;
    const nextRemarks=appendEsignToRemarks(current?.remarks,ESIGN_KEYS.CHECKED,{...esign,email});
    const payload={status:'CHECKED',checked_at:new Date().toISOString(),checked_by:email,remarks:nextRemarks};
    setCurrent((c)=>({...c,...payload}));
    const {error}=await supabase
      .from('qc_area_equipment_cleaning')
      .update(payload,{returning:'minimal'})
      .eq('id',current.id);
    if(error){toast.error(error.message); return;}
    setLineClearanceReq(null);
    await reloadTable();
  };

  const confirmEsign=async()=>{
    if(!esignKind||!current?.id) return;
    const fullName=String(esignFullName||"").trim();
    const initials=String(esignInitials||"").trim();
    if(!fullName){toast.error('Enter Full Name (e-sign).'); return;}
    if(!initials){toast.error('Enter Initials (e-sign).'); return;}
    if(initials.length>6){toast.error('Initials looks too long.'); return;}

    try{
      setEsignBusy(true);
      if(esignKind===ESIGN_KEYS.CLEANED){
        await saveCleanedCore({fullName,initials});
        toast.success('Cleaned recorded (e-signed).');
      }else if(esignKind===ESIGN_KEYS.CHECKED){
        await setCheckedByCore({fullName,initials});
        toast.success('Checked recorded (e-signed).');
      }
      setEsignOpen(false);
      setEsignKind(null);
    }finally{
      setEsignBusy(false);
    }
  };

  /* ---------- LC decision (AMA removed) ---------- */
  const chooseLC=async(val)=>{
    if(!current?.id) return;
    setLineClearanceReq(val);
    try{
      if(val===true){
        const {error}=await supabase
          .from('qc_area_equipment_cleaning')
          .update({status:'SUBMITTED',line_clearance_required:true},{returning:'minimal'})
          .eq('id',current.id);
        if(error) throw error;
        setCurrent((c)=>({...c,status:'SUBMITTED',line_clearance_required:true}));
        toast('Submitted (Pending Line Clearance).');
      }else{
        const {error}=await supabase
          .from('qc_area_equipment_cleaning')
          .update({line_clearance_required:false},{returning:'minimal'})
          .eq('id',current.id);
        if(error) throw error;
        setCurrent((c)=>({...c,line_clearance_required:false}));
        toast.success('Completed (No Line Clearance required).');
        setTab('report');
      }
      await reloadTable();
    }catch(e){
      if(e?.name!=='AbortError') toast.error(e.message||'Failed to update Line Clearance decision');
    }
  };

  const startRecleaning=async()=>{
    if(!current) return;
    const payload={
      type_of_cleaning:current.type_of_cleaning,
      plant_uid:current.plant_uid||null,
      subplant_uid:current.subplant_uid||null,
      department_uid:current.department_uid||null,
      area_uid:current.area_uid,
      equipment_uid:current.equipment_uid,
      status:'UNDER_PROCESS',
      started_at:new Date().toISOString(),
      started_by:email,
      stopped_at:null,
      cleaned_by:null,
      checked_at:null,
      checked_by:null,
      line_clearance_required:null,
      remarks:'Re-Cleaning',
      checklist:buildChecklist(),
      serial_code:current.serial_code,
      run_uid:current.run_uid,
      run_code:current.run_code
    };
    const {error}=await supabase.from('qc_area_equipment_cleaning').insert([payload],{returning:'minimal'});
    if(error){toast.error(error.message); return;}
    toast.success('Re-Cleaning started for same AEC.');
    await loadSiblingsBySerial(current.serial_code);
    await reloadTable();
  };

  const deleteRun=async(row)=>{
    if(!row?.id) return;
    if(!canAdmin){toast.error('Only Admin can delete runs.'); return;}
    if(!window.confirm(`Delete cleaning run ${row.serial_code||row.id}?`)) return;
    const p=supabase.from('qc_area_equipment_cleaning').delete().eq('id',row.id);
    await toast.promise(p,{loading:'Deleting…',success:'Deleted',error:(e)=>e.message||'Delete failed'});
    if(current?.id===row.id) setCurrent(null);
    await reloadTable();
  };

  /* -------------------- UI blocks -------------------- */
  const ManagePanel=()=>(
    <div className="space-y-4">
      {/* Selection */}
      <div className="border rounded-lg p-3">
        <div className="flex items-center gap-2 mb-2">
          <ClipboardList className="w-4 h-4"/>
          <div className="font-semibold">Area & Equipment Selection</div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {/* Area */}
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-700">Scan Area QR / Enter Code</span>
            <div className="flex gap-2">
              <input className="border rounded px-3 py-2 w-full" placeholder="Area UID or Name" value={scanArea} onChange={(e)=>applyAreaScan(e.target.value)}/>
              <button className="border rounded px-3 py-2 inline-flex items-center gap-1" onClick={()=>{const v=window.prompt('Enter scanned Area code',''); if(v) applyAreaScan(v);}}>
                <QrCode className="w-4 h-4"/> Scan
              </button>
            </div>
          </label>

          {/* Equipment */}
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-700">Scan Equipment QR / Enter Code</span>
            <div className="flex gap-2">
              <input className="border rounded px-3 py-2 w-full" placeholder="Equipment UID or Name" value={scanEquip} onChange={(e)=>applyEquipScan(e.target.value)}/>
              <button className="border rounded px-3 py-2 inline-flex items-center gap-1" onClick={()=>{const v=window.prompt('Enter scanned Equipment code',''); if(v) applyEquipScan(v);}}>
                <QrCode className="w-4 h-4"/> Scan
              </button>
            </div>
          </label>

          {/* Type */}
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-700">Type of Cleaning</span>
            <select className="border rounded px-3 py-2" value={typeOfCleaning} onChange={(e)=>setTypeOfCleaning(e.target.value)}>
              <option value="">— Select —</option>
              {TYPE_OPTIONS.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
            </select>
          </label>
        </div>

        {/* Cascades */}
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Plant</label>
            <select value={plantUid||''} onChange={(e)=>setPlantUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5">
              <option value="">— Select Plant —</option>
              {plantOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Subplant</label>
            <select value={subplantUid||''} onChange={(e)=>setSubplantUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5" disabled={!plantUid}>
              <option value="">— Select Subplant —</option>
              {subplantOptions.filter((o)=>!plantUid||o.plant_uid===plantUid).map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Department</label>
            <select value={departmentUid||''} onChange={(e)=>setDepartmentUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5" disabled={!subplantUid&&!plantUid}>
              <option value="">— Select Department —</option>
              {departmentOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Area</label>
            <select value={areaUid||''} onChange={(e)=>setAreaUid(e.target.value||null)} className="w-full border rounded px-2 py-1.5" disabled={!departmentUid&&!subplantUid&&!plantUid}>
              <option value="">— Select Area —</option>
              {areaOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Equipment (Active) — multi</label>
            <select multiple value={equipmentUids} onChange={(e)=>setEquipmentUids([...e.target.selectedOptions].map((o)=>o.value))} className="w-full border rounded px-2 py-1.5 min-h-[110px]" disabled={!areaUid&&!departmentUid&&!subplantUid&&!plantUid}>
              {equipmentOptions.map((o)=>(<option key={o.value} value={o.value}>{o.label}</option>))}
            </select>
            {!!equipmentUids.length&&(<div className="text-xs text-gray-500 mt-1">Selected: {equipmentUids.length}</div>)}
          </div>
        </div>

        <div className="mt-3">
          <button onClick={startRun} className="inline-flex items-center gap-2 px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">
            <Play className="w-4 h-4"/> Start
          </button>
        </div>
      </div>

      {/* Current run info + actions */}
      {current&&(
        <div className="border rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <BadgeCheck className="w-4 h-4"/>
            <div className="font-semibold">
              Run: <span className="font-mono">{current.serial_code||current.id}</span>
            </div>
            <span className={cls('text-xs px-2 py-0.5 rounded ml-2',STATUS_COLORS[current.status]||'bg-gray-100')}>
              {current.status}
            </span>
          </div>

          {/* All equipments sharing this AEC */}
          <div className="text-sm mb-2">
            <b>Area:</b> {areaName(current.area_uid)} &nbsp;•&nbsp; <b>Type:</b> {current.type_of_cleaning}
            {siblings?.length>1?(
              <div className="mt-1">
                <b>Equipment (all in this AEC):</b> {siblings.map((s)=>equipmentName(s.equipment_uid)).join(', ')}
              </div>
            ):(
              <div className="mt-1"><b>Equipment:</b> {equipmentName(current.equipment_uid)}</div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div>
              <div><b>Start:</b> {fmtDT(current.started_at)} ({current.started_by||'-'})</div>
              <div>
                <b>Cleaned (stopped):</b> {fmtDT(current.stopped_at)} ({current.cleaned_by||'-'})
                {readEsignFromRemarks(current.remarks,ESIGN_KEYS.CLEANED)?(
                  <div className="text-xs text-gray-600 mt-0.5">
                    e-sign: {readEsignFromRemarks(current.remarks,ESIGN_KEYS.CLEANED)?.initials} • {readEsignFromRemarks(current.remarks,ESIGN_KEYS.CLEANED)?.fullName}
                  </div>
                ):null}
              </div>
            </div>
            <div>
              <div>
                <b>Checked:</b> {fmtDT(current.checked_at)} ({current.checked_by||'-'})
                {readEsignFromRemarks(current.remarks,ESIGN_KEYS.CHECKED)?(
                  <div className="text-xs text-gray-600 mt-0.5">
                    e-sign: {readEsignFromRemarks(current.remarks,ESIGN_KEYS.CHECKED)?.initials} • {readEsignFromRemarks(current.remarks,ESIGN_KEYS.CHECKED)?.fullName}
                  </div>
                ):null}
              </div>
              <div><b>Updated:</b> {fmtDT(current.updated_at)}</div>
            </div>
          </div>

          {/* Checklist */}
          {current.status==='UNDER_PROCESS'&&(
            <div className="mt-4">
              <div className="flex items-center gap-2">
                <ListChecks className="w-4 h-4"/>
                <div className="font-semibold">Checklist</div>
                {!showAutoChecklist&&<div className="text-xs text-gray-500 ml-2">Hidden until finish</div>}
              </div>

              {showAutoChecklist&&(
                <div className="mt-2 overflow-auto">
                  <table className="min-w-[700px] w-full border rounded">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="border p-2 text-left">Check Item</th>
                        <th className="border p-2 text-center">OK</th>
                        <th className="border p-2 text-left">Remarks</th>
                        <th className="border p-2 w-20"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {checklistRows.map((r,i)=>(
                        <ChecklistRow key={`row-${i}`} r={r} i={i} onCommit={onCommitRow} onRemove={removeRow}/>
                      ))}
                      {checklistRows.length===0&&(
                        <tr>
                          <td colSpan={4} className="text-center p-3 text-gray-500">No checklist rows. Click &quot;Prepare Checklist&quot;.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mt-2 flex items-center gap-2">
               <button
                 className="border rounded px-3 py-1.5 text-sm inline-flex items-center"
                   onClick={()=>{
                   setShowAutoChecklist(true);
                   if (checklistRows.length === 0) {
                     setChecklistRows(DEFAULT_AREA_CHECKLIST.map((i)=>({item:i,ok:true,remarks:""})));
                   }
                 }}
               >
                <PlusCircle className="w-4 h-4 mr-1"/> Prepare Checklist
               </button>

               <button
                 className="border rounded px-3 py-1.5 text-sm"
                 type="button"
                 onClick={addChecklistRow}
                 disabled={!showAutoChecklist}
                 title={!showAutoChecklist ? "Prepare checklist first" : "Add a blank row"}
               >
                 <PlusCircle className="w-4 h-4"/>
               </button>

               <button onClick={()=>openEsign(ESIGN_KEYS.CLEANED)} className="inline-flex items-center gap-2 px-4 py-2 rounded bg-amber-600 text-white hover:bg-amber-700">
                <StopCircle className="w-4 h-4"/> Cleaned
              </button>
             </div>
            </div>
          )}

          {/* Checked By */}
          {current.status==='CLEANED'&&(
            <div className="mt-4">
              <div className="flex items-center gap-2">
                <CheckCheck className="w-4 h-4"/>
                <div className="font-semibold">Checked By</div>
              </div>
              <div className="mt-2">
                <button onClick={()=>openEsign(ESIGN_KEYS.CHECKED)} className="inline-flex items-center gap-2 px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700">
                  <ShieldCheck className="w-4 h-4"/> Checked By (record)
                </button>
              </div>
            </div>
          )}

          {/* LC decision (no AMA UI) */}
          {current.status==='CHECKED'&&(
            <div className="mt-4 border-t pt-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4"/>
                <div className="font-semibold">Line Clearance</div>
              </div>
              <div className="mt-2 flex items-center gap-4">
                <label className="inline-flex items-center gap-2">
                  <input type="radio" name="lc" checked={lineClearanceReq===false} onChange={()=>chooseLC(false)}/>
                  Not Required (Complete)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="radio" name="lc" checked={lineClearanceReq===true} onChange={()=>chooseLC(true)}/>
                  Required → Submit (Pending LC)
                </label>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="mt-3 flex items-center gap-2">
            <button className="border rounded px-3 py-1.5" onClick={startRecleaning}>
              Start Re-Cleaning (same AEC)
            </button>
            <button
              className="border rounded px-3 py-1.5 inline-flex items-center gap-2"
              onClick={async()=>{await loadSiblingsBySerial(current.serial_code); setTab('report');}}
            >
              <Printer className="w-4 h-4"/> Report / Print
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const derivedStatus=(r)=>{
    if(r.status==='SUBMITTED'&&r.line_clearance_required) return 'Pending Line Clearance';
    if(r.status==='CHECKED'&&r.line_clearance_required===false) return 'Completed';
    return r.status;
  };

  const PreviewPanel=()=>(
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Search className="w-4 h-4"/>
        <input className="border rounded px-3 py-2 w-full" placeholder="Search by Serial Code / Type" value={q} onChange={(e)=>setQ(e.target.value)} onKeyDown={(e)=>e.key==='Enter'&&reloadTable()}/>
        <button className="border rounded px-3 py-2 text-sm" onClick={reloadTable} disabled={searching}>
          {searching?'Searching…':'Search'}
        </button>
      </div>

      <div className="overflow-auto">
        <table className="min-w-[1100px] w-full border rounded">
          <thead className="bg-gray-50">
            <tr>
              <th className="border p-2">Serial</th>
              <th className="border p-2">Area</th>
              <th className="border p-2">Equipment</th>
              <th className="border p-2">Type</th>
              <th className="border p-2">Status</th>
              <th className="border p-2">Start</th>
              <th className="border p-2">Cleaned</th>
              <th className="border p-2">Checked</th>
              <th className="border p-2 w-44">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((r)=>(
              <tr key={r.id}>
                <td className="border p-2 font-mono">{r.serial_code||r.id}</td>
                <td className="border p-2">{areaName(r.area_uid)}</td>
                <td className="border p-2">{lookupRows.find((x)=>x.equipment_uid===r.equipment_uid)?.equipment_name||r.equipment_uid}</td>
                <td className="border p-2">{r.type_of_cleaning}</td>
                <td className="border p-2">
                  <span className={cls('text-xs px-2 py-0.5 rounded',STATUS_COLORS[r.status]||'bg-gray-100')}>
                    {derivedStatus(r)}
                  </span>
                  {r.line_clearance_required&&r.status==='SUBMITTED'&&(
                    <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-purple-100 text-purple-800">Pending LC</span>
                  )}
                </td>
                <td className="border p-2">{fmtDT(r.started_at)}</td>
                <td className="border p-2">
                  {fmtDT(r.stopped_at)}
                  {readEsignFromRemarks(r.remarks,ESIGN_KEYS.CLEANED)?(
                    <div className="text-[11px] text-gray-600 mt-0.5">
                      e-sign: {readEsignFromRemarks(r.remarks,ESIGN_KEYS.CLEANED)?.initials} • {readEsignFromRemarks(r.remarks,ESIGN_KEYS.CLEANED)?.fullName}
                    </div>
                  ):null}
                </td>
                <td className="border p-2">
                  {fmtDT(r.checked_at)}
                  {readEsignFromRemarks(r.remarks,ESIGN_KEYS.CHECKED)?(
                    <div className="text-[11px] text-gray-600 mt-0.5">
                      e-sign: {readEsignFromRemarks(r.remarks,ESIGN_KEYS.CHECKED)?.initials} • {readEsignFromRemarks(r.remarks,ESIGN_KEYS.CHECKED)?.fullName}
                    </div>
                  ):null}
                </td>
                <td className="border p-2">
                  <div className="flex items-center gap-2">
                    <button
                      className="text-blue-600 inline-flex items-center gap-1"
                      onClick={async()=>{
                        const {data,error}=await supabase.from('qc_area_equipment_cleaning').select('*').eq('id',r.id).single();
                        if(error){toast.error(error.message); return;}
                        setCurrent(data);
                        setTab('manage');
                        setShowAutoChecklist(true);
                        setChecklistRows(Array.isArray(data.checklist)?data.checklist:buildChecklist());
                        await loadSiblingsBySerial(data.serial_code);
                        window.scrollTo({top:0,behavior:'smooth'});
                      }}
                    >
                      <Eye className="w-4 h-4"/> Open
                    </button>
                    {canAdmin&&(
                      <button className="text-red-600 inline-flex items-center gap-1" onClick={()=>deleteRun(r)}>
                        <Trash2 className="w-4 h-4"/> Delete
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {tableRows.length===0&&(
              <tr>
                <td colSpan={9} className="text-center p-4 text-gray-500">
                  {searching?(<span className="inline-flex items-center gap-2"><Loader2 className="animate-spin w-4 h-4"/> Loading…</span>):'No runs found'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const ReportPanel=()=>{
    const onPrint=()=>window.print();
    const checklistSrc=Array.isArray(current?.checklist)?current.checklist:checklistRows;
    const cleanedSig=readEsignFromRemarks(current?.remarks,ESIGN_KEYS.CLEANED);
    const checkedSig=readEsignFromRemarks(current?.remarks,ESIGN_KEYS.CHECKED);

    return (
      <div ref={printRef} className="print-sheet hf-on bg-white text-black">
        {/* A4 print — tight borders; same alignment as SLC */}
        <style>{`
  /* ---------- GLOBAL PRESETS ---------- */
  :root { --pad: 6mm; }
  :root { --hf-top: 12mm; --hf-side: 10mm; --hf-bot: 12mm; }

  @page { size: 210mm 297mm; margin: 0; }

  @media print {
    html, body { margin: 0 !important; padding: 0 !important; }
    body * { visibility: hidden !important; }
    .print-sheet, .print-sheet * { visibility: visible !important; }

    .print-sheet {
      position: static !important;
      box-sizing: border-box;
      width: 210mm;
      min-height: 297mm;
      padding: var(--pad);
      margin: 0 auto !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .print-sheet.hf-on {
      width: calc(210mm - (2 * var(--hf-side)));
      min-height: calc(297mm - (var(--hf-top) + var(--hf-bot)));
      padding: 4mm;
      margin: var(--hf-top) auto var(--hf-bot) auto !important;
    }

    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    .report-section, tr { break-inside: avoid; page-break-inside: avoid; }
    .print-hide { display: none !important; }
  }

  .print-sheet {
    box-sizing: border-box;
    width: 210mm;
    min-height: 297mm;
    padding: var(--pad);
    margin: 0 auto;
    background: #fff;
    color: #000;
  }

  .report-table { width: 100%; table-layout: fixed; border-collapse: collapse; }
  .report-table th, .report-table td {
    border: 0.25mm solid #111;
    padding: 2.2mm 2mm;
    font-size: 10.5pt;
    word-break: break-word;
    vertical-align: top;
  }
  .report-section {
    border: 0.25mm solid #111;
    border-radius: 2mm;
    margin-bottom: 4mm;
    overflow: hidden;
  }
  .report-section-header {
    background: #f7f7f7;
    font-weight: 600;
    padding: 2.4mm 3mm;
    border-bottom: 0.25mm solid #111;
  }
  .report-row { padding: 3mm; }
`}</style>

        <div className="flex items-center justify-between mb-4 print-hide">
          <div className="flex items-center gap-3">
            <img src={logo} alt="logo" className="h-10 w-auto"/>
            <div className="text-lg font-semibold">{companyName}</div>
          </div>
          <button onClick={onPrint} className="inline-flex items-center gap-2 border rounded px-3 py-1.5">
            <Printer className="w-4 h-4"/> Print
          </button>
        </div>

        <div className="flex items-center gap-3 mb-2">
          <img src={logo} alt="logo" className="h-6 w-auto"/>
          <div className="text-base font-semibold">{companyName}</div>
        </div>
        <h2 className="text-base font-semibold mb-2">QC Area Equipment Cleaning Report</h2>

        {/* Run header */}
        <div className="report-section">
          <div className="report-row border-b border-black/90">
            <span className="font-medium">Run:&nbsp;</span>
            <span className="font-mono">{current?.serial_code||current?.id||'-'}</span>
          </div>
          <div className="report-row text-sm space-y-1">
            <div><b>Area:</b> {areaName(current?.area_uid)}</div>
            {siblings?.length>1?(
              <div><b>Equipment (all in this AEC):</b> {siblings.map((s)=>lookupRows.find((x)=>x.equipment_uid===s.equipment_uid)?.equipment_name||s.equipment_uid).join(', ')}</div>
            ):(
              <div><b>Equipment:</b> {lookupRows.find((x)=>x.equipment_uid===current?.equipment_uid)?.equipment_name||current?.equipment_uid}</div>
            )}
            <div><b>Type:</b> {current?.type_of_cleaning||'-'}</div>
            <div><b>Start:</b> {fmtDT(current?.started_at)} ({current?.started_by||'-'})</div>

            <div>
              <b>Cleaned (stopped):</b> {fmtDT(current?.stopped_at)} ({current?.cleaned_by||'-'})
              {cleanedSig?.fullName?(
                <div className="text-xs text-gray-700 mt-0.5">
                  e-sign: <b>{cleanedSig.initials}</b> • {cleanedSig.fullName}
                </div>
              ):null}
            </div>

            <div>
              <b>Checked:</b> {fmtDT(current?.checked_at)} ({current?.checked_by||'-'})
              {checkedSig?.fullName?(
                <div className="text-xs text-gray-700 mt-0.5">
                  e-sign: <b>{checkedSig.initials}</b> • {checkedSig.fullName}
                </div>
              ):null}
            </div>

            <div><b>Status:</b> {current?(current.status==='SUBMITTED'&&current.line_clearance_required?'Pending Line Clearance':(current.status==='CHECKED'&&current.line_clearance_required===false?'Completed':current.status)):'-'}</div>
          </div>
        </div>

        {/* Checklist */}
        <div className="report-section">
          <div className="report-section-header">Checklist</div>
          <table className="report-table">
            <thead>
              <tr>
                <th className="text-left w-[58%]">Item</th>
                <th className="text-center w-[10%]">OK</th>
                <th className="text-left w-[32%]">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {checklistSrc?.length?checklistSrc.map((r,i)=>(
                <tr key={i}>
                  <td>{r.item||'-'}</td>
                  <td className="text-center">{r.ok?'✓':''}</td>
                  <td>{r.remarks||''}</td>
                </tr>
              )):(
                <tr><td colSpan={3} className="text-center text-gray-600">No checklist captured.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="text-xs text-gray-600">
          Flow: <b>Start</b> → <b>Cleaned</b> → <b>Checked</b> → LC <i>Required?</i> <b>No</b>: Completed • <b>Yes</b>: <b>Submitted</b> (Pending LC).
        </div>
      </div>
    );
  };

  return (
    <div className="p-4">
      <Header onRefresh={async()=>{
        await loadLookup();
        await reloadTable();
        if(current){
          await loadSiblingsBySerial(current.serial_code);
        }
      }} onHelp={()=>setHelpOpen(true)}/>

      <InstructionModal open={helpOpen} onClose={()=>setHelpOpen(false)}/>
      <EsignModal
        open={esignOpen}
        kind={esignKind}
        busy={esignBusy}
        fullName={esignFullName}
        initials={esignInitials}
        onChangeFullName={setEsignFullName}
        onChangeInitials={setEsignInitials}
        onClose={closeEsign}
        onConfirm={confirmEsign}
        email={email}
      />

      {/* Tabs */}
      <div className="flex items-center gap-2 mb-3 print:hidden">
        <button className={cls('px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1',tab==='manage'?'bg-black text-white':'bg-white')} onClick={()=>setTab('manage')}>
          <ChevronsRight className="w-4 h-4"/> Manage
        </button>
        <button className={cls('px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1',tab==='preview'?'bg-black text-white':'bg-white')} onClick={()=>setTab('preview')}>
          <ListChecks className="w-4 h-4"/> Preview All
        </button>
        <button className={cls('px-3 py-1.5 rounded border text-sm inline-flex items-center gap-1',tab==='report'?'bg-black text-white':'bg-white')} onClick={async()=>{if(current){await loadSiblingsBySerial(current.serial_code);} setTab('report');}}>
          <Printer className="w-4 h-4"/> Report / Print
        </button>
      </div>

      {/* Panels */}
      {loadingLookup?(
        <div className="space-y-3">{[...Array(3)].map((_,i)=>(<div key={i} className="animate-pulse h-24 bg-gray-100 rounded"/>))}</div>
      ):tab==='manage'?(
        <ManagePanel/>
      ):tab==='preview'?(
        <PreviewPanel/>
      ):(
        <ReportPanel/>
      )}
    </div>
  );
};

/* ---------- Inline Instruction Modal (GMP-friendly) ---------- */
function InstructionModal({open,onClose}){
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}/>
      <div className="absolute left-1/2 top-1/2 w-[min(980px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white shadow-xl border overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5"/>
            <div>
              <div className="font-semibold">Area ↔ Equipment Cleaning Instructions</div>
              <div className="text-white/80 text-sm">AEC run creation + checklist + e-sign for Cleaned / Checked</div>
            </div>
          </div>

          <button
            type="button"
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center"
            onClick={onClose}
          >
            <X className="w-4 h-4 mr-1"/>Close
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-auto">
          <div className="rounded-xl border bg-slate-50 p-4">
            <div className="font-semibold">Purpose</div>
            <div className="text-sm text-slate-700 mt-1">
              This screen records <b>Area Equipment Cleaning (AEC)</b> as a controlled, audit-ready workflow:
              select the Area + one or more Equipment, capture a checklist in real time, then record <b>Cleaned</b> and <b>Checked</b>
              with GMP-style e-sign (initials + full name).
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 1 — Select Area & Equipment</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Use QR scan input or dropdown hierarchy (Plant → Subplant → Department → Area).</li>
                <li>Select <b>one or more Equipment</b> (Active).</li>
                <li>Choose <b>Type of Cleaning</b>.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 2 — Start AEC run</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Click <b>Start</b> to create the run.</li>
                <li>One serial code is created and shared across selected equipment for the same AEC.</li>
                <li>Status becomes <b>UNDER_PROCESS</b>.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 3 — Checklist completion</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Click <b>Prepare Checklist</b> if needed.</li>
                <li>Update OK/remarks per line while executing cleaning.</li>
                <li>Use <b>+ row</b> for additional checkpoints.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 4 — Cleaned and Checked (e-sign)</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Click <b>Cleaned</b> → enter <b>Initials</b> + <b>Full Name</b> to e-sign.</li>
                <li>Then <b>Checked By</b> records review with the same e-sign fields.</li>
                <li>E-sign details show in <b>Preview</b> and <b>Report</b>.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4 md:col-span-2">
              <div className="font-semibold">Step 5 — Line clearance decision</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>After Checked, select whether Line Clearance is required.</li>
                <li><b>Not Required</b> → Completed • <b>Required</b> → Submitted (Pending LC).</li>
              </ul>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="px-4 py-2 rounded border" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Tiny inline e-sign modal (no window.prompt) ---------- */
function EsignModal({open,kind,busy,fullName,initials,onChangeFullName,onChangeInitials,onClose,onConfirm,email}){
  if(!open)return null;

  const title=kind==="CLEANED_ESIGN"?"Confirm Cleaned (e-sign)":"Confirm Checked (e-sign)";
  const subtitle=kind==="CLEANED_ESIGN"
    ?"You are confirming the area/equipment cleaning is complete as recorded."
    :"You are confirming the cleaning record has been reviewed and found acceptable.";

  return(
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}/>
      <div className="absolute left-1/2 top-1/2 w-[min(520px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white shadow-xl border overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <div className="font-semibold">{title}</div>
            <div className="text-white/80 text-sm">{subtitle}</div>
          </div>
          <button
            type="button"
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center"
            onClick={onClose}
            disabled={busy}
          >
            <X className="w-4 h-4 mr-1"/>Close
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="text-xs text-slate-600">
            User: <span className="font-mono">{email||"-"}</span>
          </div>

          <label className="block">
            <div className="text-sm font-semibold text-slate-700">Initials</div>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="e.g., GS"
              value={initials}
              onChange={(e)=>onChangeInitials(e.target.value)}
              disabled={busy}
            />
          </label>

          <label className="block">
            <div className="text-sm font-semibold text-slate-700">Full Name</div>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="e.g., Ganesh Sahu"
              value={fullName}
              onChange={(e)=>onChangeFullName(e.target.value)}
              disabled={busy}
            />
          </label>

          <div className="rounded-lg border bg-slate-50 px-3 py-2 text-sm text-slate-700">
            By confirming, you acknowledge this action is recorded as an electronic signature for GMP traceability.
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" className="px-4 py-2 rounded border" onClick={onClose} disabled={busy}>Cancel</button>
            <button
              type="button"
              className="px-4 py-2 rounded bg-emerald-600 text-white disabled:opacity-60"
              onClick={onConfirm}
              disabled={busy}
            >
              {busy?'Recording…':'Confirm & Sign'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AreaEquipmentCleaning;