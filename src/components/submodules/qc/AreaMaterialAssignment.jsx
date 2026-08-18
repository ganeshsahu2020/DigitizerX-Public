// src/components/submodules/qc/AreaMaterialAssignment.jsx
// QC Area ↔ Material Assignment with multi-ref selection, robust UOM normalization, preview fixes,
// alert when selected refs already have open assignments, and filtering out ILs that already have sampling sessions.

import React,{useCallback,useEffect,useMemo,useState}from"react";
import toast from"react-hot-toast";
import{
  Building2,Factory,GitBranch,MapPin,Search,Filter,RefreshCcw,CheckCircle2,
  X,ShieldAlert,ListChecks,Eye,Info,Layers,FileText
}from"lucide-react";

import{useAuth}from"../../../contexts/AuthContext";
import{supabase}from"../../../utils/supabaseClient";
import Button from"../../ui/button";
import Input from"../../ui/input";
import Label from"../../ui/label";
import{Card}from"../../ui/card";
import{Skeleton}from"../../ui/skeleton";
import{Alert,AlertTitle,AlertDescription}from"../../ui/alert";
import CompleteLearningStepButton from"../../pro/CompleteLearningStepButton";

/* ---------- utils ---------- */
const fmt3=(n)=>Number(n||0).toFixed(3);
const sleep=(ms)=>new Promise((r)=>setTimeout(r,ms));
const todayYMD=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const makeAmaNo=()=>{
  const d=new Date();
  const y=d.getFullYear();
  const mm=String(d.getMonth()+1).padStart(2,"0");
  const dd=String(d.getDate()).padStart(2,"0");
  const rnd=Math.floor(Math.random()*9000+1000);
  return`AMA-${y}${mm}${dd}-${rnd}`;
};
const pgQuote=(v)=>`"${String(v??"").replaceAll('"','\\"')}"`;
const safeEq=(k,v)=>`${k}.eq.${encodeURIComponent(String(v??""))}`;

/* Minimal fallback map */
const FALLBACK_UOM={UOM001:"EA",UOM002:"L",UOM003:"KG",UOM004:"G",UOM005:"MG",UOM006:"ML",UOM007:"PC"};

const Badge=({children,variant="default"})=>{
  const map={default:"bg-slate-200 text-slate-800",success:"bg-emerald-100 text-emerald-700",warn:"bg-amber-100 text-amber-700",danger:"bg-rose-100 text-rose-700",info:"bg-blue-100 text-blue-700"};
  return<span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${map[variant]||map.default}`}>{children}</span>;
};

const SectionTitle=({icon:Icon,title,desc})=>(
  <div className="flex items-center gap-2 mb-2">
    {Icon?<Icon className="w-4 h-4 text-slate-500"/>:null}
    <h3 className="text-sm font-semibold tracking-wide text-slate-700">{title}</h3>
    {desc?<span className="text-xs text-slate-500">{desc}</span>:null}
  </div>
);

/* ---------- UOM helpers ---------- */
const normalizeUom=(raw,uomMap)=>{
  const s=String(raw||"").trim();
  if(!s) return"";
  const upper=s.toUpperCase();
  if(uomMap.has(upper)) return uomMap.get(upper);
  if(/^[a-z]{1,4}$/i.test(s)) return upper; // already human
  if(FALLBACK_UOM[upper]) return FALLBACK_UOM[upper];
  return upper;
};

async function loadUomMapFromCandidates(){
  const candidates=["vw_uom_master","uom_master","vw_uom","uom","uoms"];
  for(const table of candidates){
    try{
      const {data,error}=await supabase.from(table).select("*").limit(1000);
      if(error||!Array.isArray(data)||data.length===0) continue;

      const sample=data[0]||{};
      const codeKey=["uom_code","code"].find((k)=>k in sample);
      const idKey=["uom_id","id"].find((k)=>k in sample);
      const dispKey=["uom_symbol","symbol","abbr","uom_name","name","description","uom_desc","base_uom","base_unit","unit","unit_symbol"].find((k)=>k in sample);
      const statusKey=["uom_status","status","state","is_active"].find((k)=>k in sample);

      const rows=statusKey?data.filter((r)=>{
        const v=String(r[statusKey]??"").toLowerCase();
        return v===""||v==="active"||v==="1"||v==="true";
      }):data;

      const map=new Map(Object.entries(FALLBACK_UOM));
      for(const r of rows){
        const disp=String(r[dispKey]??"").trim().toUpperCase();
        const code=(codeKey&&r[codeKey])?String(r[codeKey]).toUpperCase():"";
        const id=(idKey&&r[idKey]!=null)?String(r[idKey]).padStart(3,"0"):"";

        if(code) map.set(code,disp||code);
        if(id) map.set(`UOM${id}`,disp||`UOM${id}`);
      }
      if(map.size>0) return map;
    }catch{/* try next */}
  }
  return new Map(Object.entries(FALLBACK_UOM));
}

/* ---------- component ---------- */
const AreaMaterialAssignment=()=>{
  const {user}=useAuth();

  const [tab,setTab]=useState("manage");
  const [loading,setLoading]=useState(true);

  // ✅ Instructions modal
  const [helpOpen,setHelpOpen]=useState(false);

  // hierarchy
  const [plants,setPlants]=useState([]); const [plantUid,setPlantUid]=useState("");
  const [subplants,setSubplants]=useState([]); const [subplantUid,setSubplantUid]=useState("");
  const [departments,setDepartments]=useState([]); const [deptUid,setDeptUid]=useState("");
  const [areas,setAreas]=useState([]); const [areaUid,setAreaUid]=useState("");

  // refs
  const [refType,setRefType]=useState("INSPECTION_LOT"); // or "AR_NO"
  const [refOptions,setRefOptions]=useState([]);         // {value,label,eligible_count}
  const [selectedRefs,setSelectedRefs]=useState([]);     // multi-select
  const [hiddenLotsCount,setHiddenLotsCount]=useState(0);

  // materials
  const [rows,setRows]=useState([]);
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState(()=>new Set());
  const [selectAll,setSelectAll]=useState(false);

  // preview
  const [previewItems,setPreviewItems]=useState([]);
  const [pSearch,setPSearch]=useState("");
  const [pLoading,setPLoading]=useState(false);

  // UOM map
  const [uomMap,setUomMap]=useState(new Map());

  // alerts for already-assigned refs
  const [refAlerts,setRefAlerts]=useState([]); // [{ref_no, count, amas: []}]

  const resetDownstream=useCallback(()=>{
    setSubplants([]); setSubplantUid("");
    setDepartments([]); setDeptUid("");
    setAreas([]); setAreaUid("");
    setRefOptions([]); setSelectedRefs([]);
    setRows([]); setSelected(new Set()); setSelectAll(false);
    setRefAlerts([]);
    setHiddenLotsCount(0);
  },[]);

  /* ---------- masters ---------- */
  const loadPlants=useCallback(async()=>{
    const {data,error}=await supabase
      .from("vw_plant_master")
      .select("plant_uid,plant_id,plant_description,plant_status")
      .eq("plant_status","Active")
      .order("plant_id");
    if(error) throw error;
    setPlants(data||[]);
  },[]);

  const loadSubplants=useCallback(async(puid)=>{
    if(!puid){setSubplants([]);return;}
    const {data,error}=await supabase
      .from("vw_subplant_master")
      .select("subplant_uid,subplant_id,subplant_name,subplant_status,plant_uid")
      .eq("plant_uid",puid)
      .eq("subplant_status","Active")
      .order("subplant_id");
    if(error){toast.error("Load subplants failed");console.error(error);return;}
    setSubplants(data||[]);
  },[]);

  const loadDepartments=useCallback(async(puid,spuid)=>{
    if(!puid||!spuid){setDepartments([]);return;}
    const {data,error}=await supabase
      .from("vw_department_hierarchy_v2")
      .select("department_uid,department_id,department_name,department_status,subplant_uid,plant_uid")
      .eq("plant_uid",puid)
      .eq("subplant_uid",spuid)
      .eq("department_status","Active")
      .order("department_id");
    if(error){toast.error("Load departments failed");console.error(error);return;}
    setDepartments(data||[]);
  },[]);

  const loadAreas=useCallback(async(duid)=>{
    if(!duid){setAreas([]);return;}
    const {data,error}=await supabase
      .from("vw_area_master")
      .select("area_uid,area_id,area_name,area_status,department_uid")
      .eq("department_uid",duid)
      .eq("area_status","Active")
      .order("area_id");
    if(error){toast.error("Load areas failed");console.error(error);return;}
    setAreas(data||[]);
  },[]);

  /* ---------- refs & materials ---------- */
  const loadRefOptions=useCallback(async()=>{
    setRefOptions([]); setSelectedRefs([]);
    setHiddenLotsCount(0);
    if(!plantUid||!subplantUid||!deptUid||!areaUid){return;}

    const {data,error}=await supabase
      .from("vw_qc_assignment_ref_options")
      .select("ref_type,ref_no,eligible_count")
      .eq("ref_type",refType)
      .order("ref_no",{ascending:false});

    if(error){toast.error("Load references failed");console.error(error);return;}

    let filtered=(data||[]).filter((r)=>Number(r.eligible_count)>0);

    // Hide IL No. that already have a sampling session.
    // IMPORTANT: your vw_qc_sampling_dashboard DOES NOT expose inspection_lot/ref_no,
    // so we compute "has session" based on qc_sampling_session.ama_no -> qc_area_assignment.ref_no.
    if(refType==="INSPECTION_LOT"){
      try{
        const {data:sess,error:se}=await supabase
          .from("qc_sampling_session")
          .select("ama_no,status")
          .limit(5000);
        if(se) throw se;

        const amaNos=Array.from(new Set((sess||[]).map((s)=>String(s?.ama_no||"").trim()).filter(Boolean)));
        if(amaNos.length){
          // Pull corresponding ref_no for those AMA numbers
          const {data:hdrs,error:he}=await supabase
            .from("qc_area_assignment")
            .select("ama_no,ref_no,status")
            .in("ama_no",amaNos.slice(0,2000)); // safety cap; increase if you need
          if(he) throw he;

          const withSessions=new Set((hdrs||[]).map((h)=>String(h?.ref_no||"").trim()).filter(Boolean));
          const before=filtered.length;
          filtered=filtered.filter((r)=>!withSessions.has(String(r.ref_no).trim()));
          setHiddenLotsCount(Math.max(0,before-filtered.length));
        }
      }catch(e){
        console.warn("Could not filter ILs with existing sessions:",e);
        setHiddenLotsCount(0);
      }
    }

    setRefOptions(filtered.map((r)=>({value:r.ref_no,label:r.ref_no,eligible_count:r.eligible_count})));
  },[plantUid,subplantUid,deptUid,areaUid,refType]);

  const loadMaterialsForRefs=useCallback(async(type,refList)=>{
    setRows([]); setSelected(new Set()); setSelectAll(false);
    if(!type||!refList?.length){return;}

    const base=()=>supabase
      .from("vw_qc_assignment_materials")
      .select("*")
      .eq("ref_type",type)
      .neq("quality_status","QC_RELEASED")
      .eq("is_locked",false)
      .order("label_uid",{ascending:true});

    let q=base();
    if(refList.length===1){
      q=q.eq("ref_no",refList[0]);
    }else{
      q=q.or(refList.map((v)=>`ref_no.eq.${pgQuote(v)}`).join(","));
    }

    const {data,error}=await q;
    if(error){toast.error(`Load materials failed: ${error.message}`);console.error(error);return;}

    const shaped=(data||[]).map((r)=>{
      const rawUom=
        r.uom_symbol??r.uom_base??r.base_uom??r.unit_symbol??
        r.unit_name??r.unit??r.iso_code??r.display_uom??r.uom??"";
      return{
        key:r.label_uid,
        label_uid:r.label_uid,
        material_code:r.material_code||"",
        item_code:r.item_code||"",
        item_batch_no:r.item_batch_no||"",
        qty_to_sample:fmt3(r.qty_to_sample||0),
        uom:normalizeUom(rawUom,uomMap),
        quality_status:r.quality_status||"UNKNOWN",
        ref_no:r.ref_no,
        ref_type:r.ref_type
      };
    });

    setRows(shaped);
  },[uomMap]);

  // 🔔 Check which selected refs already have open assignments
  const checkRefsAssigned=useCallback(async(type,refs)=>{
    if(!type||!refs?.length){setRefAlerts([]);return;}

    // NOTE: PostgREST doesn't like nested alias filters + "or" in some setups.
    // So we do it in 2 lightweight queries:
    // 1) get active headers by ref
    // 2) count items per assignment_uid for those headers (ASSIGNED lines)
    try{
      const {data:hdrs,error:he}=await supabase
        .from("qc_area_assignment")
        .select("assignment_uid,ama_no,ref_no,ref_type,status")
        .eq("status","ASSIGNED")
        .eq("ref_type",type)
        .in("ref_no",refs);

      if(he){console.warn("checkRefsAssigned hdr:",he);setRefAlerts([]);return;}
      if(!hdrs?.length){setRefAlerts([]);return;}

      const uids=hdrs.map((h)=>h.assignment_uid);

      const {data:items,error:ie}=await supabase
        .from("qc_area_assignment_items")
        .select("assignment_uid,status")
        .eq("status","ASSIGNED")
        .in("assignment_uid",uids);

      if(ie){console.warn("checkRefsAssigned items:",ie);setRefAlerts([]);return;}

      const countsByUid=new Map();
      for(const it of (items||[])){
        const uid=it.assignment_uid;
        countsByUid.set(uid,(countsByUid.get(uid)||0)+1);
      }

      const countsByRef=new Map();
      const amaByRef=new Map();

      for(const h of hdrs){
        const ref=String(h.ref_no||"").trim();
        const ama=String(h.ama_no||"").trim();
        const c=countsByUid.get(h.assignment_uid)||0;

        if(!ref||c<=0) continue;
        countsByRef.set(ref,(countsByRef.get(ref)||0)+c);

        if(ama){
          const s=amaByRef.get(ref)||new Set();
          s.add(ama);
          amaByRef.set(ref,s);
        }
      }

      const alerts=Array.from(countsByRef.entries()).map(([ref_no,count])=>({
        ref_no,
        count,
        amas:Array.from(amaByRef.get(ref_no)||[])
      }));

      setRefAlerts(alerts);
    }catch(e){
      console.warn("checkRefsAssigned:",e);
      setRefAlerts([]);
    }
  },[]);

  // Preview (embed + correct alias hdr_status:status)
  const refreshPreview=useCallback(async()=>{
    setPLoading(true);
    const {data,error}=await supabase
      .from("qc_area_assignment_items")
      .select("id,label_uid,material_code,item_code,qty_to_sample,status,assigned_at,deassigned_at,assignment:qc_area_assignment(assignment_uid,ama_no,ref_type,ref_no,area_uid,department_uid,subplant_uid,plant_uid,hdr_status:status,created_at,created_by,cancelled_at,cancelled_by,cancel_reason)")
      .order("assigned_at",{ascending:false})
      .limit(500);

    if(error){toast.error("Preview load failed");console.error(error);}
    else{setPreviewItems(data||[]);}
    setPLoading(false);
  },[]);

  /* ---------- effects ---------- */
  useEffect(()=>{(async()=>{
    try{
      setLoading(true);
      await loadPlants();
      setUomMap(await loadUomMapFromCandidates());
    }finally{
      setLoading(false);
    }
  })();},[loadPlants]);

  useEffect(()=>{resetDownstream();if(plantUid){loadSubplants(plantUid);} },[plantUid,loadSubplants,resetDownstream]);
  useEffect(()=>{setDepartments([]);setDeptUid("");setAreas([]);setAreaUid("");if(plantUid&&subplantUid){loadDepartments(plantUid,subplantUid);} },[subplantUid,plantUid,loadDepartments]);
  useEffect(()=>{setAreas([]);setAreaUid("");if(deptUid){loadAreas(deptUid);} },[deptUid,loadAreas]);
  useEffect(()=>{if(plantUid&&subplantUid&&deptUid&&areaUid){loadRefOptions();}},[plantUid,subplantUid,deptUid,areaUid,refType,loadRefOptions]);
  useEffect(()=>{if(selectedRefs.length){loadMaterialsForRefs(refType,selectedRefs);} },[selectedRefs,refType,loadMaterialsForRefs]);
  useEffect(()=>{if(tab==="preview"){refreshPreview();}},[tab,refreshPreview]);

  useEffect(()=>{
    if(selectedRefs.length){checkRefsAssigned(refType,selectedRefs);}
    else{setRefAlerts([]);}
  },[selectedRefs,refType,checkRefsAssigned]);

  /* ---------- filters & selection ---------- */
  const filteredRows=useMemo(()=>{
    const qv=search.trim().toLowerCase();
    if(!qv) return rows;
    return rows.filter((r)=>
      r.material_code.toLowerCase().includes(qv)||
      r.item_code.toLowerCase().includes(qv)||
      (r.item_batch_no||"").toLowerCase().includes(qv)||
      r.label_uid.toLowerCase().includes(qv)||
      (r.uom||"").toLowerCase().includes(qv)
    );
  },[rows,search]);

  const toggleAll=useCallback(()=>{
    const next=!selectAll; setSelectAll(next);
    setSelected(next?new Set(filteredRows.map((r)=>r.label_uid)):new Set());
  },[filteredRows,selectAll]);

  const toggleOne=useCallback((uid)=>{
    setSelected((prev)=>{
      const n=new Set(prev);
      n.has(uid)?n.delete(uid):n.add(uid);
      return n;
    });
  },[]);

  /* ---------- actions ---------- */
  const doAssign=useCallback(async()=>{
    if(!areaUid){toast.error("Select an Area first");return;}
    if(selectedRefs.length===0){toast.error("Pick at least one IL No. / AR No.");return;}
    if(selected.size===0){toast.error("Select at least one material");return;}

    // conflict check: labels already assigned in any open header
    const labelList=Array.from(selected);
    let conflict=[];
    try{
      const {data:assn}=await supabase
        .from("qc_area_assignment_items")
        .select("label_uid,assignment:qc_area_assignment!inner(status)")
        .eq("assignment.status","ASSIGNED")
        .in("label_uid",labelList);
      conflict=(assn||[]).map((x)=>x.label_uid);
    }catch(_){}

    if(conflict.length>0){
      toast.error(`Already assigned: ${conflict.slice(0,5).join(", ")}${conflict.length>5?"…":""}`);
      return;
    }

    // group by ref_no → one AMA per ref
    const rowsByRef=new Map();
    for(const r of filteredRows){
      if(selected.has(r.label_uid)){
        const arr=rowsByRef.get(r.ref_no)||[];
        arr.push(r);
        rowsByRef.set(r.ref_no,arr);
      }
    }

    const p=(async()=>{
      const created=[];
      for(const [refNo,rowsForRef]of rowsByRef.entries()){
        const assignment_uid=crypto.randomUUID();
        const ama_no=makeAmaNo();
        const hdr={
          assignment_uid,ama_no,ref_type:refType,ref_no:refNo,
          plant_uid:plantUid,subplant_uid:subplantUid,department_uid:deptUid,area_uid:areaUid,
          status:"ASSIGNED",
          created_by:user?.email||"unknown"
        };
        const lines=rowsForRef.map((r)=>({
          assignment_uid,
          label_uid:r.label_uid,
          material_code:r.material_code,
          item_code:r.item_code,
          qty_to_sample:Number((r._edit??r.qty_to_sample)||0),
          status:"ASSIGNED",
          assigned_by:user?.email||"unknown"
        }));

        const {error:he}=await supabase.from("qc_area_assignment").insert(hdr);
        if(he) throw he;

        if(lines.length){
          const {error:ie}=await supabase.from("qc_area_assignment_items").insert(lines);
          if(ie) throw ie;
        }
        created.push(ama_no);
      }

      await sleep(200);
      await loadMaterialsForRefs(refType,selectedRefs);
      setSelected(new Set()); setSelectAll(false);
      return created;
    })();

    await toast.promise(p,{
      loading:"Assigning…",
      success:(ids)=>`Assigned • ${ids.join(", ")}`,
      error:(e)=>`Assign failed: ${e.message||e}`
    });
  },[areaUid,deptUid,filteredRows,plantUid,refType,selected,selectedRefs,subplantUid,user,loadMaterialsForRefs,areaUid,plantUid,subplantUid]);

  const doDeassignItem=useCallback(async(itemId)=>{
    if(!itemId){return;}
    const p=(async()=>{
      const {error}=await supabase
        .from("qc_area_assignment_items")
        .update({status:"DEASSIGNED",deassigned_at:new Date().toISOString(),deassigned_by:user?.email||"unknown"})
        .eq("id",itemId);
      if(error) throw error;
      await refreshPreview();
    })();

    await toast.promise(p,{loading:"De-assigning…",success:"De-assigned",error:(e)=>`Failed: ${e.message||e}`});
  },[refreshPreview,user]);

  const doCancelAssignment=useCallback(async(assignment_uid)=>{
    if(!assignment_uid){return;}
    const reason=window.prompt("Enter reason to cancel this assignment:");
    if(reason===null){return;}

    const p=(async()=>{
      const {error}=await supabase
        .from("qc_area_assignment")
        .update({status:"CANCELLED",cancelled_at:new Date().toISOString(),cancelled_by:user?.email||"unknown",cancel_reason:reason})
        .eq("assignment_uid",assignment_uid);
      if(error) throw error;
      await refreshPreview();
    })();

    await toast.promise(p,{loading:"Cancelling…",success:"Assignment cancelled",error:(e)=>`Cancel failed: ${e.message||e}`});
  },[refreshPreview,user]);

  const reload=useCallback(async()=>{
    setLoading(true);
    try{
      await loadPlants();
      if(uomMap.size===0) setUomMap(await loadUomMapFromCandidates());
      if(plantUid) await loadSubplants(plantUid);
      if(plantUid&&subplantUid) await loadDepartments(plantUid,subplantUid);
      if(deptUid) await loadAreas(deptUid);
      if(plantUid&&subplantUid&&deptUid&&areaUid) await loadRefOptions();
      if(selectedRefs.length) await loadMaterialsForRefs(refType,selectedRefs);
    }finally{
      setLoading(false);
    }
  },[deptUid,loadAreas,loadDepartments,loadMaterialsForRefs,loadPlants,loadRefOptions,loadSubplants,plantUid,selectedRefs,refType,subplantUid,areaUid,uomMap.size]);

  /* ---------- render ---------- */
  const renderHeader=()=>(
    <div className="rounded-2xl overflow-hidden mb-4">
      <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-emerald-600 px-5 py-6">
        <div className="flex items-center justify-between">
          <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">Quality Control • Area ↔ Material Assignment</h1>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={()=>setHelpOpen(true)}
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
              title="Area ↔ Material Assignment Instructions"
            >
              <FileText className="w-4 h-4 mr-1"/>Instructions
            </Button>

            <Button onClick={reload} className="bg-white/10 hover:bg-white/20 text-white">
              <RefreshCcw className="w-4 h-4 mr-1"/>Refresh
            </Button>

            <CompleteLearningStepButton
              flowKey="quality-control"
              stepId="area-material-assignment"
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
            />

            <Badge variant="info">{todayYMD()}</Badge>
          </div>
        </div>
      </div>
    </div>
  );

  const renderTabs=()=>(
    <div className="mb-3 flex gap-2">
      <Button onClick={()=>setTab("manage")} className={`px-3 ${tab==="manage"?"bg-indigo-600 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
        <ListChecks className="w-4 h-4 mr-1"/>Manage
      </Button>
      <Button onClick={()=>setTab("preview")} className={`px-3 ${tab==="preview"?"bg-indigo-600 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
        <Eye className="w-4 h-4 mr-1"/>Preview All
      </Button>
    </div>
  );

  const renderManage=()=>(
    <Card className="p-4">
      {/* hierarchy */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <SectionTitle icon={Building2} title="Plant"/>
          <select className="w-full border rounded-lg px-3 py-2" value={plantUid} onChange={(e)=>setPlantUid(e.target.value)}>
            <option value="">Select Plant…</option>
            {plants.map((p)=>(
              <option key={p.plant_uid} value={p.plant_uid}>{p.plant_id} — {p.plant_description}</option>
            ))}
          </select>
        </div>

        <div>
          <SectionTitle icon={Factory} title="Sub-Plant"/>
          <select className="w-full border rounded-lg px-3 py-2" value={subplantUid} onChange={(e)=>setSubplantUid(e.target.value)} disabled={!plantUid}>
            <option value="">Select Sub-Plant…</option>
            {subplants.map((s)=>(
              <option key={s.subplant_uid} value={s.subplant_uid}>{s.subplant_id} — {s.subplant_name}</option>
            ))}
          </select>
        </div>

        <div>
          <SectionTitle icon={Layers} title="Department"/>
          <select className="w-full border rounded-lg px-3 py-2" value={deptUid} onChange={(e)=>setDeptUid(e.target.value)} disabled={!subplantUid}>
            <option value="">Select Department…</option>
            {departments.map((d)=>(
              <option key={d.department_uid} value={d.department_uid}>{d.department_id} — {d.department_name}</option>
            ))}
          </select>
        </div>

        <div>
          <SectionTitle icon={MapPin} title="Area"/>
          <select className="w-full border rounded-lg px-3 py-2" value={areaUid} onChange={(e)=>setAreaUid(e.target.value)} disabled={!deptUid}>
            <option value="">Select Area…</option>
            {areas.map((a)=>(
              <option key={a.area_uid} value={a.area_uid}>{a.area_id} — {a.area_name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* refs */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <div className="md:col-span-2">
          <SectionTitle icon={GitBranch} title="Reference Type"/>
          <div className="flex items-center gap-2">
            <Button onClick={()=>setRefType("INSPECTION_LOT")} className={`px-3 ${refType==="INSPECTION_LOT"?"bg-emerald-600 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>IL No.</Button>
            <Button onClick={()=>setRefType("AR_NO")} className={`px-3 ${refType==="AR_NO"?"bg-emerald-600 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>AR No.</Button>
          </div>
        </div>

        <div className="md:col-span-3">
          <SectionTitle icon={Filter} title={refType==="INSPECTION_LOT"?"Select IL No.(s)":"Select AR No.(s)"} desc="Use Ctrl/Cmd click to multi-select"/>
          <select
            className="w-full border rounded-lg px-3 py-2"
            multiple
            size={Math.min(8,Math.max(4,refOptions.length))}
            value={selectedRefs}
            onChange={(e)=>setSelectedRefs(Array.from(e.target.selectedOptions).map((o)=>o.value))}
            disabled={!areas.length}
          >
            {refOptions.map((o)=>(
              <option key={o.value} value={o.value}>{o.label} ({o.eligible_count})</option>
            ))}
          </select>

          <div className="mt-1 flex flex-wrap gap-2 items-center">
            <Badge variant="info">{selectedRefs.length} selected</Badge>
            {!!selectedRefs.length&&(
              <Button onClick={()=>setSelectedRefs([])} className="bg-slate-100 text-slate-700 hover:bg-slate-200 px-2 py-1 text-xs">Clear</Button>
            )}
            {hiddenLotsCount>0&&(
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Info className="w-3 h-3"/> {hiddenLotsCount} IL No.{hiddenLotsCount>1?"s":""} hidden — already have sampling sessions (manage via <b>Preview All</b>).
              </span>
            )}
          </div>

          {refAlerts.length>0&&(
            <div className="mt-2">
              <Alert className="bg-amber-50 border-amber-300">
                <AlertTitle>Some selected references are already assigned</AlertTitle>
                <AlertDescription>
                  We’ll show only <strong>unassigned</strong> labels for assignment. De-assigned items become eligible again automatically.
                  <div className="mt-2 text-xs">
                    {refAlerts.map((a)=>(
                      <div key={a.ref_no} className="mt-1">
                        <span className="font-medium">{a.ref_no}</span>{" — "}
                        {a.count} line(s) already assigned
                        {a.amas?.length?<> (AMA No.: {a.amas.join(", ")})</>:null}
                      </div>
                    ))}
                  </div>
                </AlertDescription>
              </Alert>
            </div>
          )}
        </div>

        <div className="md:col-span-1">
          <SectionTitle icon={Search} title="Search"/>
          <Input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="code, item, batch, label…"/>
        </div>
      </div>

      {/* table */}
      <div className="mt-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Label>Materials</Label>
            <Badge variant="info">{filteredRows.length}</Badge>
            {!!selectedRefs.length&&<Badge variant="default">{selectedRefs.length} ref(s)</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={selectAll} onChange={toggleAll}/> Select All
            </label>
            <Button onClick={doAssign} className="bg-emerald-600 text-white">
              <CheckCircle2 className="w-4 h-4 mr-1"/>Assign
            </Button>
          </div>
        </div>

        <div className="overflow-auto border rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left">Pick</th>
                <th className="px-3 py-2 text-left">Label UID</th>
                <th className="px-3 py-2 text-left">Material</th>
                <th className="px-3 py-2 text-left">Item Code</th>
                <th className="px-3 py-2 text-left">Batch</th>
                <th className="px-3 py-2 text-left">Qty to Sample</th>
                <th className="px-3 py-2 text-left">UOM</th>
                <th className="px-3 py-2 text-left">QC</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r)=>(
                <tr key={r.key} className="odd:bg-white even:bg-slate-50">
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={selected.has(r.label_uid)} onChange={()=>toggleOne(r.label_uid)}/>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{r.label_uid}</td>
                  <td className="px-3 py-2"><div className="font-medium">{r.material_code}</div></td>
                  <td className="px-3 py-2">{r.item_code||"—"}</td>
                  <td className="px-3 py-2">{r.item_batch_no||"—"}</td>
                  <td className="px-3 py-2 w-[160px]">
                    <input
                      type="text"
                      inputMode="decimal"
                      pattern="\d*\.?\d{0,3}"
                      className="w-36 border rounded px-2 py-1 text-right"
                      placeholder="0.000"
                      value={r._edit??r.qty_to_sample}
                      onFocus={(e)=>e.target.select()}
                      onWheel={(e)=>e.currentTarget.blur()}
                      onChange={(e)=>{
                        const next=e.target.value.replace(/,/g,"");
                        if(next===""||/^\d*\.?\d{0,3}$/.test(next)){
                          setRows((prev)=>prev.map((x)=>x.key===r.key?{...x,_edit:next}:x));
                        }
                      }}
                      onBlur={(e)=>{
                        const v=e.target.value;
                        const num=Number(v||0);
                        setRows((prev)=>prev.map((x)=>x.key===r.key?{...x,qty_to_sample:fmt3(num),_edit:undefined}:x));
                      }}
                    />
                  </td>
                  <td className="px-3 py-2">{r.uom||"—"}</td>
                  <td className="px-3 py-2">
                    {r.quality_status==="QUARANTINE"?<Badge variant="warn">QUARANTINE</Badge>:
                     r.quality_status==="UNDER_TEST"?<Badge variant="info">UNDER TEST</Badge>:
                     r.quality_status==="QC_RELEASED"?<Badge variant="success">RELEASED</Badge>:
                     <Badge variant="default">{r.quality_status||"?"}</Badge>}
                  </td>
                </tr>
              ))}

              {filteredRows.length===0?(
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    {selectedRefs.length?"No materials available (QC filter & assignment locks).":"Select Plant ▸ Sub-Plant ▸ Department ▸ Area ▸ Reference(s) to load."}
                  </td>
                </tr>
              ):null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-3 text-xs text-slate-500 flex items-start gap-2">
        <Info className="w-4 h-4 mt-0.5"/>
        While assigning, we validate labels aren’t already assigned. One AMA header is created <em>per selected reference</em>.
      </div>
    </Card>
  );

  const renderPreview=()=>{
    const qv=pSearch.trim().toLowerCase();
    const list=!qv?previewItems:previewItems.filter((it)=>{
      return(
        it.label_uid.toLowerCase().includes(qv)||
        (it.material_code||"").toLowerCase().includes(qv)||
        (it.assignment?.ama_no||"").toLowerCase().includes(qv)||
        (it.assignment?.ref_no||"").toLowerCase().includes(qv)
      );
    });

    return(
      <Card className="p-4">
        <div className="mb-3 flex items-end justify-between gap-2">
          <div className="w-full md:w-80">
            <SectionTitle icon={Search} title="Live search"/>
            <Input value={pSearch} onChange={(e)=>setPSearch(e.target.value)} placeholder="Label, material, AMA No., ref…"/>
          </div>
          <div className="text-sm text-slate-500">Total: <Badge variant="info">{list.length}</Badge></div>
        </div>

        <div className="overflow-auto border rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left">AMA No.</th>
                <th className="px-3 py-2 text-left">Ref</th>
                <th className="px-3 py-2 text-left">Label</th>
                <th className="px-3 py-2 text-left">Material</th>
                <th className="px-3 py-2 text-left">Qty</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pLoading?(
                Array.from({length:6}).map((_,i)=>(
                  <tr key={i}><td colSpan={7} className="px-3 py-2"><Skeleton className="h-6 w-full"/></td></tr>
                ))
              ):(
                list.map((it)=>{
                  const hdr=it.assignment;
                  const s=it.status||hdr?.hdr_status||"";
                  const b=(s==="ASSIGNED"?<Badge variant="info">ASSIGNED</Badge>:
                           s==="DEASSIGNED"?<Badge variant="warn">DE-ASSIGNED</Badge>:
                           hdr?.hdr_status==="CANCELLED"?<Badge variant="danger">CANCELLED</Badge>:
                           <Badge>{s||""}</Badge>);

                  return(
                    <tr key={`${it.id}`} className="odd:bg-white even:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-xs">{hdr?.ama_no||"—"}</td>
                      <td className="px-3 py-2">
                        <div className="text-xs">{hdr?.ref_type||""}</div>
                        <div className="font-medium">{hdr?.ref_no||""}</div>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{it.label_uid}</td>
                      <td className="px-3 py-2">{it.material_code||"—"}</td>
                      <td className="px-3 py-2">{fmt3(it.qty_to_sample)}</td>
                      <td className="px-3 py-2">{b}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          {s==="ASSIGNED"&&hdr?.hdr_status!=="CANCELLED"?(
                            <Button onClick={()=>doDeassignItem(it.id)} className="bg-amber-600 text-white">
                              <X className="w-4 h-4 mr-1"/>De-Assign
                            </Button>
                          ):null}
                          {hdr?.hdr_status!=="CANCELLED"?(
                            <Button onClick={()=>doCancelAssignment(hdr.assignment_uid)} className="bg-rose-600 text-white">
                              <ShieldAlert className="w-4 h-4 mr-1"/>Cancel
                            </Button>
                          ):null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}

              {(!pLoading&&list.length===0)?<tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No assignments yet.</td></tr>:null}
            </tbody>
          </table>
        </div>

        <div className="mt-3 text-xs text-slate-500">
          Cancel keeps an audit trail (reason + timestamps). De-Assign affects only the selected line.
        </div>
      </Card>
    );
  };

  return(
    <div className="p-3 md:p-4">
      {renderHeader()}
      <InstructionModal open={helpOpen} onClose={()=>setHelpOpen(false)}/>
      {renderTabs()}
      {loading?(
        <Card className="p-4">
          <Skeleton className="h-8 w-1/2 mb-3"/>
          <Skeleton className="h-10 w-full mb-2"/>
          <Skeleton className="h-64 w-full"/>
        </Card>
      ):(tab==="manage"?renderManage():renderPreview())}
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
              <div className="font-semibold">Area ↔ Material Assignment Instructions</div>
              <div className="text-white/80 text-sm">Create AMA No. against IL No. / AR No. with audit-ready traceability</div>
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
              This screen assigns eligible QC materials to a selected Area using reference keys from the database:
              <b> IL No.</b> (ref_type <b>INSPECTION_LOT</b>) or <b>AR No.</b> (ref_type <b>AR_NO</b>).
              On assignment, the system generates an <b>AMA No.</b> and links all selected label lines for traceability.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 1 — Select hierarchy</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Select <b>Plant → Sub-Plant → Department → Area</b>.</li>
                <li>IL/AR options load only after Area selection.</li>
                <li>If masters look empty, click <b>Refresh</b>.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 2 — Choose IL No. / AR No.</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Choose <b>IL No.</b> or <b>AR No.</b> using the Reference Type buttons.</li>
                <li>Use Ctrl/Cmd click to select multiple refs.</li>
                <li>Only refs with <b>eligible_count &gt; 0</b> are shown.</li>
              </ul>
              <div className="mt-3 text-xs text-slate-600">
                When IL No. is selected, ILs with existing sampling sessions may be hidden; the count is shown on-screen.
              </div>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 3 — Review lines & Qty to Sample</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Review eligible <b>Label UID</b> lines returned from <b>vw_qc_assignment_materials</b>.</li>
                <li>Edit <b>Qty to Sample</b> (up to 3 decimals) before assignment.</li>
                <li>UOM is normalized for display (EA/KG/L/etc.).</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 4 — Assign (creates AMA No.)</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Select rows (or <b>Select All</b> for the current filtered list).</li>
                <li>Click <b>Assign</b>.</li>
                <li>The system creates <b>one AMA header per ref_no</b> and inserts line items under it.</li>
              </ul>
              <div className="mt-3 text-xs text-slate-600">
                Duplicate protection: labels already in an open assignment (status <b>ASSIGNED</b>) are blocked.
              </div>
            </div>

            <div className="rounded-xl border p-4 md:col-span-2">
              <div className="font-semibold">Step 5 — Preview, De-Assign, Cancel</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Open <b>Preview All</b> to view assignment history with <b>AMA No.</b>, ref, and line status.</li>
                <li><b>De-Assign</b> updates only the selected line (status <b>DEASSIGNED</b>), making it eligible again.</li>
                <li><b>Cancel</b> updates the full header (status <b>CANCELLED</b>) and records the cancel reason.</li>
              </ul>
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                Next step: proceed to QC sampling against the generated <b>AMA No.</b> (where applicable).
              </div>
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

export default AreaMaterialAssignment;