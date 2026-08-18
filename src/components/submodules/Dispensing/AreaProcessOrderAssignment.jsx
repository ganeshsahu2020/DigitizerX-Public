import React,{useCallback,useEffect,useMemo,useState}from "react";
import toast from "react-hot-toast";
import {
  Building2,Factory,Layers,MapPin,
  ListChecks,Eye,Search,Filter,RefreshCcw,
  Package,Boxes,BadgeCheck,Link2,GitBranch,
  CheckCircle2,Plus,X,ShieldAlert,Info,Loader2,History,
  FileText
}from "lucide-react";

import {supabase}from "../../../utils/supabaseClient";
import {useAuth}from "../../../contexts/AuthContext";
import Button from "../../ui/button";
import Input from "../../ui/input";
import Label from "../../ui/label";
import {Card}from "../../ui/card";
import {Skeleton}from "../../ui/skeleton";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* ---------------- utils ---------------- */
const fmt3=(n)=>Number(n||0).toFixed(3);
const todayYMD=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const FALLBACK_UOM={UOM001:"EA",UOM002:"L",UOM003:"KG",UOM004:"G",UOM005:"MG",UOM006:"ML",UOM007:"PC"};
const normalizeUom=(raw)=>{const s=String(raw||"").trim(); if(!s)return""; const up=s.toUpperCase(); return FALLBACK_UOM[up]||up;};
const makeAPOANo=()=>{const d=new Date(); const y=d.getFullYear(); const mm=String(d.getMonth()+1).padStart(2,"0"); const dd=String(d.getDate()).padStart(2,"0"); const rnd=Math.floor(Math.random()*9000+1000); return`APOA-${y}${mm}${dd}-${rnd}`;};
const isSlcCompleted=(v)=>{
  const s=String(v||"").toUpperCase();
  return s==="SLC_COMPLETED"||s==="SLC COMPLETE"||s==="SLC-COMPLETED"||s==="COMPLETED"||s.includes("COMPLETE");
};
const isAdminLike=(role)=>{
  if(Array.isArray(role)){
    return role.some((r)=>["Super Admin","Admin"].includes(String(r||"").trim()));
  }
  return ["Super Admin","Admin"].includes(String(role||"").trim());
};

/* ------------- component ------------- */
const AreaProcessOrderAssignment=()=>{
  const auth=useAuth()||{};
  const user=auth?.user;
  const role=auth?.role;
  const canAdmin=isAdminLike(role);

  const [tab,setTab]=useState("manage");
  const [loading,setLoading]=useState(true);
  const [helpOpen,setHelpOpen]=useState(false);

  // hierarchy
  const [plants,setPlants]=useState([]); const [plantUid,setPlantUid]=useState("");
  const [subplants,setSubplants]=useState([]); const [subplantUid,setSubplantUid]=useState("");
  const [departments,setDepartments]=useState([]); const [deptUid,setDeptUid]=useState("");
  const [areas,setAreas]=useState([]); const [areaUid,setAreaUid]=useState("");

  // PO/EBR
  const [poOptions,setPoOptions]=useState([]);
  const [poCode,setPoCode]=useState("");
  const [poInfo,setPoInfo]=useState(null);
  const [ebrOptions,setEbrOptions]=useState([]);
  const [ebrChoice,setEbrChoice]=useState("");

  // grouping same product POs
  const [addMode,setAddMode]=useState(false);
  const [sameProductPOs,setSameProductPOs]=useState([]);
  const [addSelection,setAddSelection]=useState([]);
  const [grouped,setGrouped]=useState([]);

  // materials
  const [rows,setRows]=useState([]);
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState(()=>new Set());
  const [selectAll,setSelectAll]=useState(false);

  // preview & de-assign
  const [preview,setPreview]=useState([]);
  const [pSearch,setPSearch]=useState("");
  const [pLoading,setPLoading]=useState(false);

  // selections inside Preview
  const [selApoa,setSelApoa]=useState("");
  const [selHeaderUid,setSelHeaderUid]=useState("");
  const [selPo,setSelPo]=useState("");

  // GMP e-sign for new APOA
  const [assignEsign,setAssignEsign]=useState({
    open:false,
    signedBy:"",
    remark:"",
    tsText:"",
  });
  const [assignSubmitting,setAssignSubmitting]=useState(false);

  // GMP e-sign for APOA cancellation
  const [cancelEsign,setCancelEsign]=useState({
    open:false,
    headerUid:"",
    apoaNo:"",
    signedBy:"",
    reason:"",
    tsText:"",
  });
  const [cancelSubmitting,setCancelSubmitting]=useState(false);

  // history
  const [history,setHistory]=useState([]);
  const [historySearch,setHistorySearch]=useState("");
  const [historyLoading,setHistoryLoading]=useState(false);
  const [historySelApoa,setHistorySelApoa]=useState("");
  const [historySelPo,setHistorySelPo]=useState("");

  /* -------- APOA history helper -------- */
  const logApoaHistory=useCallback(async({assignment_uid,apoa_no,event_type,actor_esign,reason,snapshot})=>{
    try{
      const safeApoa=apoa_no||"UNKNOWN";
      const payload={
        assignment_uid,
        apoa_no:safeApoa,
        event_type,
        actor_email:user?.email||"unknown",
        actor_esign:actor_esign||null,
        event_source:"AreaProcessOrderAssignment",
        reason:reason||null,
        snapshot:snapshot||null
      };
      const {error}=await supabase.from("disp_area_po_assignment_history").insert(payload);
      if(error){
        console.error("[APOA history] insert failed",error);
      }
    }catch(e){
      console.error("[APOA history] unexpected",e);
    }
  },[user]);

  /* -------- masters -------- */
  const loadPlants=useCallback(async()=>{
    try{
      const {data,error}=await supabase.from("vw_plant_master")
        .select("plant_uid,plant_id,plant_description,plant_status")
        .eq("plant_status","Active").order("plant_id");
      if(error)throw error;
      setPlants(data||[]);
    }catch(e){toast.error("Load plants failed"); console.error(e);}
  },[]);

  const loadSubplants=useCallback(async(puid)=>{
    if(!puid){setSubplants([]);return;}
    try{
      const {data,error}=await supabase.from("vw_subplant_master")
        .select("subplant_uid,subplant_id,subplant_name,subplant_status,plant_uid")
        .eq("plant_uid",puid).eq("subplant_status","Active").order("subplant_id");
      if(error)throw error;
      setSubplants(data||[]);
    }catch(e){toast.error("Load sub-plants failed"); console.error(e);}
  },[]);

  const loadDepartments=useCallback(async(puid,spuid)=>{
    if(!puid||!spuid){setDepartments([]);return;}
    try{
      const {data,error}=await supabase.from("vw_department_hierarchy_v2")
        .select("department_uid,department_id,department_name,department_status,subplant_uid,plant_uid")
        .eq("plant_uid",puid).eq("subplant_uid",spuid).eq("department_status","Active").order("department_id");
      if(error)throw error;
      setDepartments(data||[]);
    }catch(e){toast.error("Load departments failed"); console.error(e);}
  },[]);

  const loadAreas=useCallback(async(duid)=>{
    if(!duid){setAreas([]);return;}
    try{
      const {data,error}=await supabase.from("vw_area_master")
        .select("area_uid,area_id,area_name,area_status,department_uid")
        .eq("department_uid",duid).eq("area_status","Active").order("area_id");
      if(error)throw error;
      setAreas(data||[]);
    }catch(e){toast.error("Load areas failed"); console.error(e);}
  },[]);

  /* -------- POs & EBR -------- */
  const fetchBusyPOCodes=useCallback(async()=>{
    const {data,error}=await supabase
      .from("disp_area_po_assignment_items")
      .select("po_code")
      .limit(50000);
    if(error)throw error;
    const set=new Set();
    (data||[]).forEach((r)=>{if(r?.po_code)set.add(r.po_code);});
    return set;
  },[]);

  const loadPOOptions=useCallback(async()=>{
    try{
      const {data:mpo,error:errMpo}=await supabase
        .from("manufacturing_process_orders")
        .select("id,po_code,product_sku,product_name,ebr_no,created_at,status")
        .eq("status","ACTIVE")
        .order("created_at",{ascending:false})
        .limit(2000);
      if(errMpo)throw errMpo;

      const busy=await fetchBusyPOCodes();

      const filtered=(mpo||[]).filter((r)=>{
        const hideSLC=isSlcCompleted(r.status);
        const hideBusy=busy.has(r.po_code);
        return !hideSLC&&!hideBusy;
      });

      setPoOptions(filtered);
    }catch(e){
      toast.error("Load POs failed");
      console.error(e);
      setPoOptions([]);
    }
  },[fetchBusyPOCodes]);

  const loadPoInfo=useCallback(async(code)=>{
    if(!code){setPoInfo(null); setEbrOptions([]); setEbrChoice(""); return;}
    try{
      const {data:mpo,error}=await supabase.from("manufacturing_process_orders")
        .select("id,po_code,product_sku,product_name,ebr_no").eq("po_code",code).single();
      if(error)throw error;

      const ebrSet=new Set();
      if(mpo?.ebr_no){ebrSet.add(mpo.ebr_no);}
      try{
        const {data:rol}=await supabase.from("recipe_order_links")
          .select("ebr_no").eq("po_code",code).order("created_at",{ascending:false});
        (rol||[]).forEach((r)=>{if(r?.ebr_no){ebrSet.add(r.ebr_no);}});
      }catch{}

      const list=Array.from(ebrSet);
      setEbrOptions(list);
      setEbrChoice(list[0]||"");
      setPoInfo({order_id:mpo.id,po_code:mpo.po_code,product_sku:mpo.product_sku,product_name:mpo.product_name,ebr_no:list[0]||mpo.ebr_no||""});
    }catch(e){
      toast.error("Read PO info failed");
      console.error(e);
      setPoInfo(null); setEbrOptions([]); setEbrChoice("");
    }
  },[]);

  const loadSameProductPOs=useCallback(async(sku,name,excludePo)=>{
    if(!sku||!name){setSameProductPOs([]);return;}
    try{
      const {data,error}=await supabase.from("manufacturing_process_orders")
        .select("id,po_code,product_sku,product_name,ebr_no,created_at,status")
        .eq("status","ACTIVE").eq("product_sku",sku).eq("product_name",name).neq("po_code",excludePo||"")
        .order("created_at",{ascending:false});
      if(error)throw error;

      const busy=await fetchBusyPOCodes();

      const withEbr=await Promise.all((data||[]).map(async(r)=>{
        if(r.ebr_no)return r;
        try{
          const {data:rol}=await supabase.from("recipe_order_links")
            .select("ebr_no").eq("po_code",r.po_code).order("created_at",{ascending:false}).limit(1);
          return{...r,ebr_no:(rol&&rol[0]?.ebr_no)||""};
        }catch{return r;}
      }));

      const filtered=withEbr.filter((r)=>!isSlcCompleted(r.status)&&!busy.has(r.po_code));
      setSameProductPOs(filtered);
    }catch(e){toast.error("Load same-product POs failed"); console.error(e);}
  },[fetchBusyPOCodes]);

  /* -------- materials -------- */
  const loadMaterialsForGroup=useCallback(async(group)=>{
    if(!group?.length){setRows([]); return;}

    const poCodes=group.map((g)=>g.po_code);
    const {data:orders,error:oErr}=await supabase
      .from("manufacturing_process_orders")
      .select("id,po_code,product_sku,product_name,ebr_no")
      .in("po_code",poCodes);
    if(oErr){toast.error("Read POs failed"); console.error(oErr); setRows([]); return;}
    if(!orders?.length){setRows([]); return;}

    const {data:links}=await supabase
      .from("recipe_order_links")
      .select("po_code,ebr_no")
      .in("po_code",poCodes);
    const rolByPo=new Map((links||[]).map((r)=>[String(r.po_code),String(r.ebr_no||"")]));

    const poById=new Map();
    for(const o of orders){
      const chosenEBR=
        (group.find((g)=>g.po_code===o.po_code)?.ebr_no)||
        (o.ebr_no||rolByPo.get(o.po_code)||"");
      poById.set(o.id,{
        order_id:o.id,
        po_code:o.po_code,
        product_sku:o.product_sku||"",
        product_name:o.product_name||"",
        ebr_no:chosenEBR
      });
    }

    const orderIds=orders.map((o)=>o.id);

    const {data:lines,error:lErr}=await supabase
      .from("manufacturing_process_order_lines")
      .select("order_id,line_no,material_code,material_name,uom,qty")
      .in("order_id",orderIds)
      .order("order_id",{ascending:true})
      .order("line_no",{ascending:true});

    if(lErr){toast.error("Load materials failed"); console.error(lErr); setRows([]); return;}

    const shaped=(lines||[]).map((r)=>{
      const po=poById.get(r.order_id)||{};
      return{
        key:`${r.order_id}:${r.line_no}`,
        order_id:r.order_id,
        po_code:po.po_code||"",
        product_sku:po.product_sku||"",
        product_name:po.product_name||"",
        ebr_no:po.ebr_no||"",
        line_no:r.line_no,
        material_code:r.material_code,
        material_name:r.material_name,
        uom:normalizeUom(r.uom),
        qty:fmt3(r.qty)
      };
    });

    setRows(shaped);
    if(shaped.length===0){
      toast.error("No materials found in manufacturing_process_order_lines for the selected PO(s).");
    }
  },[]);

  /* -------- preview -------- */
  const refreshPreview=useCallback(async()=>{
    setPLoading(true);
    try{
      const {data,error}=await supabase
        .from("disp_area_po_assignment_items")
        .select("id,po_code,ebr_no,product_sku,product_name,material_code,material_name,qty,uom,status,assignment:disp_area_po_assignment(apoa_no,assignment_uid,status,area_uid,created_at)")
        .order("id",{ascending:false}).limit(1000);
      if(error)throw error;
      const list=(data||[]).map((it)=>({
        id:it.id,
        apoa_no:it.assignment?.apoa_no||"",
        status:it.status||it.assignment?.status||"",
        po_code:it.po_code||"",
        ebr_no:it.ebr_no||"",
        product_sku:it.product_sku||"",
        product_name:it.product_name||"",
        area_uid:it.assignment?.area_uid||"",
        qty:Number(it.qty||0),
        uom:normalizeUom(it.uom||""),
        material_code:it.material_code||"",
        material_name:it.material_name||"",
        header_uid:it.assignment?.assignment_uid||"",
        created_at:it.assignment?.created_at||null
      }));
      setPreview(list);

      if(list.length>0){
        const firstApoa=list[0].apoa_no;
        setSelApoa((prev)=>prev||firstApoa);
        const firstHeader=list.find((x)=>x.apoa_no===firstApoa)?.header_uid||"";
        setSelHeaderUid((prev)=>prev||firstHeader);
        const firstPo=list.find((x)=>x.apoa_no===firstApoa)?.po_code||"";
        setSelPo((prev)=>prev||firstPo);
      }else{
        setSelApoa(""); setSelHeaderUid(""); setSelPo("");
      }
    }catch(e){toast.error("Preview load failed"); console.error(e); setPreview([]);}
    setPLoading(false);
  },[]);

  /* -------- history loader -------- */
  const loadHistory=useCallback(async()=>{
    setHistoryLoading(true);
    try{
      const {data,error}=await supabase
        .from("disp_area_po_assignment_history")
        .select("id,assignment_uid,apoa_no,event_type,actor_email,actor_esign,event_source,reason,snapshot,created_at")
        .order("created_at",{ascending:false})
        .limit(1000);
      if(error)throw error;
      setHistory(data||[]);
      if((data||[]).length>0){
        setHistorySelApoa((prev)=>prev||data[0].apoa_no||"");
      }else{
        setHistorySelApoa("");
      }
    }catch(e){
      console.error(e);
      toast.error("Load history failed");
      setHistory([]);
      setHistorySelApoa("");
    }
    setHistoryLoading(false);
  },[]);

  /* -------- effects -------- */
  useEffect(()=>{(async()=>{try{setLoading(true); await loadPlants(); await loadPOOptions();}finally{setLoading(false);}})();},[loadPlants,loadPOOptions]);

  useEffect(()=>{setSubplants([]); setSubplantUid(""); setDepartments([]); setDeptUid(""); setAreas([]); setAreaUid("");},[plantUid]);
  useEffect(()=>{loadSubplants(plantUid);},[plantUid,loadSubplants]);
  useEffect(()=>{setDepartments([]); setDeptUid(""); setAreas([]); setAreaUid(""); if(plantUid&&subplantUid){loadDepartments(plantUid,subplantUid);} },[subplantUid,plantUid,loadDepartments]);
  useEffect(()=>{setAreas([]); setAreaUid(""); if(deptUid){loadAreas(deptUid);} },[deptUid,loadAreas]);

  useEffect(()=>{
    loadPoInfo(poCode);
    setGrouped([]);
    setRows([]);
    setAddMode(false);
    setSameProductPOs([]);
    setAddSelection([]);
  },[poCode,loadPoInfo]);

  useEffect(()=>{if(poInfo?.product_sku&&poInfo?.product_name){loadSameProductPOs(poInfo.product_sku,poInfo.product_name,poInfo.po_code);} },[poInfo,loadSameProductPOs]);
  useEffect(()=>{if(poInfo){setPoInfo((prev)=>({...prev,ebr_no:ebrChoice||prev.ebr_no||""}));}},[ebrChoice]);

  useEffect(()=>{
    if(poInfo&&(ebrChoice||poInfo.ebr_no)&&grouped.length===0){
      setGrouped([{...poInfo,ebr_no:ebrChoice||poInfo.ebr_no||""}]);
    }
  },[poInfo,ebrChoice,grouped.length]);

  useEffect(()=>{if(grouped.length){loadMaterialsForGroup(grouped);}else{setRows([]);} },[grouped,loadMaterialsForGroup]);
  useEffect(()=>{if(tab==="preview"){refreshPreview();}},[tab,refreshPreview]);
  useEffect(()=>{if(tab==="history"){loadHistory();}},[tab,loadHistory]);

  /* -------- filters & selection -------- */
  const filteredRows=useMemo(()=>{
    const q=search.trim().toLowerCase();
    if(!q)return rows;
    return rows.filter((r)=>
      r.material_code.toLowerCase().includes(q)||
      (r.material_name||"").toLowerCase().includes(q)||
      r.po_code.toLowerCase().includes(q)||
      (r.ebr_no||"").toLowerCase().includes(q)
    );
  },[rows,search]);

  const toggleAll=useCallback(()=>{
    const next=!selectAll; setSelectAll(next);
    setSelected(next?new Set(filteredRows.map((r)=>r.key)):new Set());
  },[filteredRows,selectAll]);

  const toggleOne=useCallback((key)=>{
    setSelected((prev)=>{const n=new Set(prev); n.has(key)?n.delete(key):n.add(key); return n;});
  },[]);

  const plantLabel=useMemo(()=>{
    const p=plants.find((x)=>x.plant_uid===plantUid);
    return p?`${p.plant_id} — ${p.plant_description}`:"";
  },[plants,plantUid]);

  const subplantLabel=useMemo(()=>{
    const s=subplants.find((x)=>x.subplant_uid===subplantUid);
    return s?`${s.subplant_id} — ${s.subplant_name}`:"";
  },[subplants,subplantUid]);

  const deptLabel=useMemo(()=>{
    const d=departments.find((x)=>x.department_uid===deptUid);
    return d?`${d.department_id} — ${d.department_name}`:"";
  },[departments,deptUid]);

  const areaLabel=useMemo(()=>{
    const a=areas.find((x)=>x.area_uid===areaUid);
    return a?`${a.area_id} — ${a.area_name}`:"";
  },[areas,areaUid]);

  const totalMaterials=rows.length;
  const selectedCount=selected.size;
  const groupedPoCodes=grouped.map((g)=>g.po_code);

  /* -------- group & write -------- */
  const onGroup=useCallback(()=>{
    if(!poInfo){toast.error("Select a Process Order first"); return;}
    const base=[{...poInfo,ebr_no:ebrChoice||poInfo.ebr_no||""}];
    const addons=sameProductPOs.filter((r)=>addSelection.includes(r.po_code))
      .map((r)=>({order_id:r.id,po_code:r.po_code,product_sku:r.product_sku,product_name:r.product_name,ebr_no:r.ebr_no||""}));
    const group=[...base,...addons];
    setGrouped(group);
    toast.success(`Grouped ${group.length} process order(s).`);
    setAddMode(false);
  },[poInfo,sameProductPOs,addSelection,ebrChoice]);

  const insertAPOA=useCallback(async({area_uid,lines})=>{
    const apoa_no=makeAPOANo();
    const assignment_uid=crypto.randomUUID();
    const hdr={assignment_uid,apoa_no,area_uid,status:lines.isComplete?"COMPLETE":"OPEN",created_by:user?.email||"unknown",plant_uid:plantUid,subplant_uid:subplantUid,department_uid:deptUid};
    const itemRows=lines.items.map((x)=>({assignment_uid,po_code:x.po_code,ebr_no:x.ebr_no,product_sku:x.product_sku,product_name:x.product_name,material_code:x.material_code,material_name:x.material_name,qty:Number(x.qty),uom:x.uom,status:"ASSIGNED"}));

    const {error:he}=await supabase.from("disp_area_po_assignment").insert(hdr);
    if(he)throw he;
    if(itemRows.length){
      const {error:ie}=await supabase.from("disp_area_po_assignment_items").insert(itemRows);
      if(ie)throw ie;
    }
    return{apoa_no,assignment_uid};
  },[deptUid,plantUid,subplantUid,user]);

  const doAssign=useCallback(async({signedBy,remark}={})=>{
    if(!areaUid){toast.error("Select an Area first"); return;}
    if(!grouped.length){toast.error("Group at least one Process Order"); return;}
    if(selected.size===0){toast.error("Select at least one material"); return;}

    const allKeys=new Set(rows.map((r)=>r.key));
    const isComplete=selected.size===allKeys.size;

    const pick=rows.filter((r)=>selected.has(r.key));
    const payloadItems=pick.map((r)=>({po_code:r.po_code,ebr_no:r.ebr_no,product_sku:r.product_sku,product_name:r.product_name,material_code:r.material_code,material_name:r.material_name,qty:r.qty,uom:r.uom}));

    const snapshot={
      plant_uid:plantUid,
      subplant_uid:subplantUid,
      department_uid:deptUid,
      area_uid:areaUid,
      grouped_po_codes:grouped.map((g)=>g.po_code),
      total_material_lines:rows.length,
      selected_material_lines:selected.size,
      selected_items:pick.map((r)=>({
        po_code:r.po_code,
        ebr_no:r.ebr_no,
        material_code:r.material_code,
        qty:r.qty,
        uom:r.uom
      }))
    };

    const p=(async()=>{
      const res=await insertAPOA({area_uid:areaUid,lines:{isComplete,items:payloadItems}});
      await logApoaHistory({
        assignment_uid:res.assignment_uid,
        apoa_no:res.apoa_no,
        event_type:"ASSIGN",
        actor_esign:signedBy||null,
        reason:remark||null,
        snapshot:{...snapshot,status:isComplete?"COMPLETE":"OPEN"}
      });
      await refreshPreview();
      return res.apoa_no;
    })();

    await toast.promise(p,{loading:"Assigning to Area…",success:(no)=>`APOA created • ${no}`,error:(e)=>`Assign failed: ${e.message||e}`});
    setSelected(new Set()); setSelectAll(false);
  },[areaUid,grouped,rows,selected,insertAPOA,logApoaHistory,plantUid,subplantUid,deptUid,refreshPreview]);

  const handleAssignClick=useCallback(()=>{
    if(!areaUid){toast.error("Select an Area first"); return;}
    if(!grouped.length){toast.error("Group at least one Process Order"); return;}
    if(selected.size===0){toast.error("Select at least one material"); return;}

    setAssignEsign({
      open:true,
      signedBy:"",
      remark:"",
      tsText:new Date().toLocaleString()
    });
  },[areaUid,grouped,selected.size]);

  const doDeassignItem=useCallback(async(itemId)=>{
    if(!canAdmin){
      toast.error("Only Admin can de-assign lines.");
      return;
    }

    const p=(async()=>{
      const {data:itemRows,error:readErr}=await supabase
        .from("disp_area_po_assignment_items")
        .select("id,assignment_uid,po_code,material_code,material_name,qty,uom,status,ebr_no,assignment:disp_area_po_assignment(apoa_no)")
        .eq("id",itemId)
        .limit(1);
      if(readErr)throw readErr;
      const item=itemRows?.[0];

      const {error}=await supabase.from("disp_area_po_assignment_items")
        .update({status:"DEASSIGNED",deassigned_at:new Date().toISOString(),deassigned_by:user?.email||"unknown"})
        .eq("id",itemId);
      if(error)throw error;

      if(item){
        await logApoaHistory({
          assignment_uid:item.assignment_uid,
          apoa_no:item.assignment?.apoa_no||"UNKNOWN",
          event_type:"DEASSIGN_LINE",
          actor_esign:null,
          reason:"Line de-assigned from Area",
          snapshot:{
            po_code:item.po_code,
            material_code:item.material_code,
            material_name:item.material_name,
            qty:item.qty,
            uom:item.uom,
            ebr_no:item.ebr_no,
            line_status_after:"DEASSIGNED",
            line_id:item.id
          }
        });
      }

      await refreshPreview();
    })();
    await toast.promise(p,{loading:"De-assigning…",success:"De-assigned",error:(e)=>`Failed: ${e.message||e}`});
  },[refreshPreview,user,logApoaHistory,canAdmin]);

  const openCancelEsign=useCallback((assignment_uid,apoa_no)=>{
    if(!canAdmin){
      toast.error("Only Admin can cancel APOA.");
      return;
    }
    if(!assignment_uid)return;
    setCancelEsign({
      open:true,
      headerUid:assignment_uid,
      apoaNo:apoa_no||"",
      signedBy:"",
      reason:"",
      tsText:new Date().toLocaleString()
    });
  },[canAdmin]);

  /* -------- UI -------- */
  const Header=()=>(

    <div className="rounded-2xl overflow-hidden mb-4">
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 px-5 py-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-white text-lg md:text-xl font-semibold tracking-wide">Dispensing • Area ↔ Process Order Assignment</h1>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={()=>setHelpOpen(true)}
              className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded inline-flex items-center border border-white/20"
              title="Instructions"
            >
              <FileText className="w-4 h-4 mr-1"/> Instructions
            </button>

            <Button
              onClick={()=>{
                setLoading(true);
                Promise.all([loadPlants(),loadPOOptions(),refreshPreview(),loadHistory()]).finally(()=>setLoading(false));
              }}
              className="bg-white/10 hover:bg-white/20 text-white"
            >
              <RefreshCcw className="w-4 h-4 mr-1"/>Refresh
            </Button>

            <CompleteLearningStepButton
              flowKey="dispensing"
              stepId="area-process-order-assignment"
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
            />

            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-white/10 text-white">{todayYMD()}</span>
          </div>
        </div>
      </div>
    </div>
  );

  const Tabs=()=>(<>
    <div className="mb-3 flex gap-2">
      <Button onClick={()=>setTab("manage")} className={`px-3 ${tab==="manage"?"bg-blue-700 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}><ListChecks className="w-4 h-4 mr-1"/>Manage</Button>
      <Button onClick={()=>setTab("preview")} className={`px-3 ${tab==="preview"?"bg-blue-700 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}><Eye className="w-4 h-4 mr-1"/>Preview</Button>
      <Button onClick={()=>setTab("history")} className={`px-3 ${tab==="history"?"bg-blue-700 text-white":"bg-slate-100 text-slate-700 hover:bg-slate-200"}`}><History className="w-4 h-4 mr-1"/>History</Button>
    </div>
  </>);

  const Manage=()=>(

    <Card className="p-4">
      <div className="mb-4 rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
        This screen is create-focused for dispensing users. You can select area, group valid process orders, choose material lines, and create a new APOA record. De-assign and full cancellation remain restricted to Admin users.
      </div>

      {/* hierarchy */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <Label className="mb-1 block">Plant</Label>
          <div className="relative">
            <Building2 className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
            <select className="w-full border rounded-lg pl-8 pr-3 py-2" value={plantUid} onChange={(e)=>setPlantUid(e.target.value)}>
              <option value="">Select Plant…</option>
              {plants.map((p)=>(<option key={p.plant_uid} value={p.plant_uid}>{p.plant_id} — {p.plant_description}</option>))}
            </select>
          </div>
        </div>
        <div>
          <Label className="mb-1 block">Sub-Plant</Label>
          <div className="relative">
            <Factory className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
            <select className="w-full border rounded-lg pl-8 pr-3 py-2" value={subplantUid} onChange={(e)=>setSubplantUid(e.target.value)} disabled={!plantUid}>
              <option value="">Select Sub-Plant…</option>
              {subplants.map((s)=>(<option key={s.subplant_uid} value={s.subplant_uid}>{s.subplant_id} — {s.subplant_name}</option>))}
            </select>
          </div>
        </div>
        <div>
          <Label className="mb-1 block">Department</Label>
          <div className="relative">
            <Layers className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
            <select className="w-full border rounded-lg pl-8 pr-3 py-2" value={deptUid} onChange={(e)=>setDeptUid(e.target.value)} disabled={!subplantUid}>
              <option value="">Select Department…</option>
              {departments.map((d)=>(<option key={d.department_uid} value={d.department_uid}>{d.department_id} — {d.department_name}</option>))}
            </select>
          </div>
        </div>
        <div>
          <Label className="mb-1 block">Area</Label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
            <select className="w-full border rounded-lg pl-8 pr-3 py-2" value={areaUid} onChange={(e)=>setAreaUid(e.target.value)} disabled={!deptUid}>
              <option value="">Select Area…</option>
              {areas.map((a)=>(<option key={a.area_uid} value={a.area_uid}>{a.area_id} — {a.area_name}</option>))}
            </select>
          </div>
        </div>
      </div>

      {/* PO + EBR */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <div className="md:col-span-2">
          <Label className="mb-1 block">Process Order</Label>
          <div className="relative">
            <GitBranch className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
            <select className="w-full border rounded-lg pl-8 pr-3 py-2" value={poCode} onChange={(e)=>setPoCode(e.target.value)}>
              <option value="">Select Process Order (po_code)…</option>
              {poOptions.map((o)=>(<option key={o.id} value={o.po_code}>{o.po_code}</option>))}
            </select>
          </div>

          {poInfo?(
            <div className="mt-2 text-xs text-slate-600">
              <div className="flex items-center gap-2"><Package className="w-3 h-3"/><span><b>Product Code:</b> {poInfo.product_sku}</span></div>
              <div className="flex items-center gap-2"><Boxes className="w-3 h-3"/><span><b>Product Description:</b> {poInfo.product_name}</span></div>

              <div className="mt-2">
                <Label className="mb-1 block">EBR Batch No.</Label>
                <div className="relative">
                  <BadgeCheck className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
                  <select
                    className="w-full border rounded-lg pl-8 pr-3 py-2"
                    value={ebrChoice}
                    onChange={(e)=>setEbrChoice(e.target.value)}
                  >
                    <option value="">{poInfo.ebr_no?poInfo.ebr_no:"—"}</option>
                    {ebrOptions.map((v)=>(<option key={v} value={v}>{v}</option>))}
                  </select>
                </div>
              </div>
            </div>
          ):null}
        </div>

        <div className="md:col-span-3">
          <Label className="mb-1 block">Group same product POs (different EBR)</Label>
          {!addMode?(
            <div className="flex items-center gap-2">
              <Button disabled={!poInfo} onClick={()=>setAddMode(true)} className="bg-slate-100 text-slate-700 hover:bg-slate-200"><Plus className="w-4 h-4 mr-1"/>Add</Button>
              <span className="text-xs text-slate-500">Add POs with the <b>same</b> Product Code & Description to this group.</span>
            </div>
          ):(
            <div>
              <div className="relative">
                <Filter className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
                <select
                  className="w-full border rounded-lg pl-8 pr-3 py-2"
                  multiple
                  size={Math.min(8,Math.max(4,sameProductPOs.length))}
                  value={addSelection}
                  onChange={(e)=>setAddSelection(Array.from(e.target.selectedOptions).map((o)=>o.value))}
                >
                  {sameProductPOs.map((p)=>(
                    <option key={p.id} value={p.po_code}>
                      {p.po_code} • {p.product_sku} • {p.product_name} • EBR:{p.ebr_no||"—"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Button onClick={onGroup} className="bg-blue-700 text-white"><Link2 className="w-4 h-4 mr-1"/>Group</Button>
                <Button onClick={()=>{setAddMode(false); setAddSelection([]);}} className="bg-slate-100 text-slate-700 hover:bg-slate-200"><X className="w-4 h-4 mr-1"/>Cancel</Button>
              </div>
            </div>
          )}
          {grouped.length>0?(
            <div className="mt-2 text-xs">
              <span className="inline-flex items-center rounded-full px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200">Grouped: {grouped.map((g)=>g.po_code).join(", ")}</span>
            </div>
          ):null}
        </div>

        <div className="md:col-span-1">
          <Label className="mb-1 block">Search</Label>
          <Input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="code, name, EBR, PO…"/>
        </div>
      </div>

      {/* materials */}
      <div className="mt-4">
        <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Label>Materials reserved for PO(s)</Label>
            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-800">{filteredRows.length}</span>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={selectAll} onChange={toggleAll}/> Select All</label>
            <Button onClick={handleAssignClick} className="bg-emerald-600 text-white"><CheckCircle2 className="w-4 h-4 mr-1"/>Assign</Button>
          </div>
        </div>

        <div className="overflow-auto border rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left">Pick</th>
                <th className="px-3 py-2 text-left">PO</th>
                <th className="px-3 py-2 text-left">EBR No.</th>
                <th className="px-3 py-2 text-left">Material Code</th>
                <th className="px-3 py-2 text-left">Description</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-left">UOM</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r)=>(
                <tr key={r.key} className="odd:bg-white even:bg-slate-50">
                  <td className="px-3 py-2"><input type="checkbox" checked={selected.has(r.key)} onChange={()=>toggleOne(r.key)}/></td>
                  <td className="px-3 py-2 font-mono text-xs">{r.po_code}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.ebr_no||"—"}</td>
                  <td className="px-3 py-2">{r.material_code}</td>
                  <td className="px-3 py-2">{r.material_name}</td>
                  <td className="px-3 py-2 text-right">{r.qty}</td>
                  <td className="px-3 py-2">{r.uom}</td>
                </tr>
              ))}
              {filteredRows.length===0?(
                <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  {grouped.length?"No materials found. Populate manufacturing_process_order_lines for the grouped order_id values.":"Select a Process Order, choose EBR, then Group (optional) to load materials."}
                </td></tr>
              ):null}
            </tbody>
          </table>
        </div>

        <div className="mt-3 text-xs text-slate-500 flex items-start gap-2">
          <Info className="w-4 h-4 mt-0.5"/>
          Subset selection → <b>OPEN</b>. Selecting all materials across grouped POs → <b>COMPLETE</b>. You can add remaining materials later to the same APOA.
        </div>
      </div>
    </Card>
  );

  /* -------- Preview -------- */
  const Preview=()=>{

    const q=pSearch.trim().toLowerCase();

    const filtered=useMemo(()=>{
      if(!q)return preview;
      return preview.filter((it)=>
        (it.apoa_no||"").toLowerCase().includes(q)||
        (it.po_code||"").toLowerCase().includes(q)||
        (it.ebr_no||"").toLowerCase().includes(q)||
        (it.material_code||"").toLowerCase().includes(q)||
        (it.material_name||"").toLowerCase().includes(q)
      );
    },[preview,q]);

    const apoaGroups=useMemo(()=>{
      const mp=new Map();
      for(const it of filtered){
        if(!mp.has(it.apoa_no)){
          mp.set(it.apoa_no,{
            apoa_no:it.apoa_no,
            header_uid:it.header_uid,
            created_at:it.created_at,
            status:it.status,
            area_uid:it.area_uid,
            items:[]
          });
        }
        mp.get(it.apoa_no).items.push(it);
      }
      return Array.from(mp.values()).sort((a,b)=>(b.created_at?.localeCompare?.(a.created_at)||0));
    },[filtered]);

    const currentApoa=useMemo(()=>{
      const found=apoaGroups.find((g)=>g.apoa_no===selApoa)||apoaGroups[0];
      return found;
    },[apoaGroups,selApoa]);

    const poList=useMemo(()=>{
      if(!currentApoa)return[];
      const mm=new Map();
      for(const it of currentApoa.items){
        if(!mm.has(it.po_code)){
          mm.set(it.po_code,{po_code:it.po_code,ebr_no:it.ebr_no||"",count:0});
        }
        mm.get(it.po_code).count+=1;
      }
      return Array.from(mm.values()).sort((a,b)=>a.po_code.localeCompare(b.po_code));
    },[currentApoa]);

    useEffect(()=>{
      if(currentApoa){
        setSelApoa(currentApoa.apoa_no);
        setSelHeaderUid(currentApoa.header_uid||"");
        if(poList.length>0&&!poList.find((p)=>p.po_code===selPo)){
          setSelPo(poList[0].po_code);
        }
      }else{
        setSelPo("");
      }
    },[currentApoa,poList,selPo]);

    const matList=useMemo(()=>{
      if(!currentApoa||!selPo)return[];
      return currentApoa.items
        .filter((x)=>x.po_code===selPo)
        .sort((a,b)=>(a.material_code||"").localeCompare(b.material_code||""));
    },[currentApoa,selPo]);

    const badge=(s)=>{
      if(s==="ASSIGNED")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700">ASSIGNED</span>;
      if(s==="DEASSIGNED")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700">DE-ASSIGNED</span>;
      if(s==="CANCELLED")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-rose-100 text-rose-700">CANCELLED</span>;
      if(s==="OPEN")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-800">OPEN</span>;
      if(s==="COMPLETE")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-700">COMPLETE</span>;
      return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-800">{s||"—"}</span>;
    };

    return(
      <Card className="p-4">
        <div className="mb-4 rounded-xl border bg-slate-50 p-3 text-sm text-slate-700">
          Preview is read-only for dispensing users. Admin users can perform controlled de-assign or full APOA cancellation with audit trail.
        </div>

        <div className="mb-3 flex items-end justify-between gap-2">
          <div className="w-full md:w-96">
            <Label className="mb-1 block">Search (APOA / PO / EBR / Material)</Label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
              <Input value={pSearch} onChange={(e)=>setPSearch(e.target.value)} placeholder="Type to filter…"/>
            </div>
          </div>
          <div className="text-sm text-slate-500">
            Items: <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-800">{filtered.length}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* APOA list */}
          <div className="md:col-span-3">
            <div className="border rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-slate-600 text-sm font-medium">APOA</div>
              <div className="max-h-[420px] overflow-auto">
                {pLoading?(
                  Array.from({length:6}).map((_,i)=>(<div key={i} className="p-3 border-b"><Skeleton className="h-6 w-full"/></div>))
                ):(
                  apoaGroups.length===0?(
                    <div className="p-6 text-sm text-slate-500 text-center">No assignments yet.</div>
                  ):(
                    apoaGroups.map((g)=>(
                      <button
                        key={g.apoa_no}
                        onClick={()=>{setSelApoa(g.apoa_no); setSelHeaderUid(g.header_uid||""); setSelPo("");}}
                        className={`w-full text-left p-3 border-b hover:bg-slate-50 ${selApoa===g.apoa_no?"bg-blue-50":"bg-white"}`}>
                        <div className="flex items-center justify-between">
                          <div className="font-mono text-xs">{g.apoa_no}</div>
                          <div>{badge(g.status)}</div>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">POs: {new Set(g.items.map((x)=>x.po_code)).size} • Lines: {g.items.length}</div>
                      </button>
                    ))
                  )
                )}
              </div>
              {selHeaderUid&&canAdmin?(
                <div className="p-2 border-t bg-slate-50 flex items-center justify-between">
                  <div className="text-xs text-slate-600">Selected: <span className="font-mono">{selApoa}</span></div>
                  <Button onClick={()=>openCancelEsign(selHeaderUid,selApoa)} className="bg-rose-600 text-white px-3 py-1 text-xs"><ShieldAlert className="w-4 h-4 mr-1"/>Cancel APOA</Button>
                </div>
              ):null}
            </div>
          </div>

          {/* PO list */}
          <div className="md:col-span-3">
            <div className="border rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-slate-600 text-sm font-medium">POs in {selApoa||"—"}</div>
              <div className="max-h-[420px] overflow-auto">
                {!currentApoa?(
                  <div className="p-6 text-sm text-slate-500 text-center">Pick an APOA to view its POs.</div>
                ):(
                  poList.map((p)=>(
                    <button
                      key={p.po_code}
                      onClick={()=>setSelPo(p.po_code)}
                      className={`w-full text-left p-3 border-b hover:bg-slate-50 ${selPo===p.po_code?"bg-blue-50":"bg-white"}`}>
                      <div className="flex items-center justify-between">
                        <div className="font-mono text-xs">{p.po_code}</div>
                        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-800">{p.count}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">EBR: {p.ebr_no||"—"}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Materials */}
          <div className="md:col-span-6">
            <div className="border rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-slate-600 text-sm font-medium">
                Materials • {selPo?<span className="font-mono">{selPo}</span>:"—"}
              </div>
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Material</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-left">UOM</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-left">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pLoading?(
                      Array.from({length:6}).map((_,i)=>(
                        <tr key={i}><td colSpan={5} className="px-3 py-2"><Skeleton className="h-6 w-full"/></td></tr>
                      ))
                    ):(
                      (selPo&&matList.length>0)?matList.map((it)=>(
                        <tr key={it.id} className="odd:bg-white even:bg-slate-50">
                          <td className="px-3 py-2">
                            <div className="font-medium">{it.material_code}</div>
                            <div className="text-xs text-slate-500">{it.material_name}</div>
                          </td>
                          <td className="px-3 py-2 text-right">{fmt3(it.qty)}</td>
                          <td className="px-3 py-2">{normalizeUom(it.uom)}</td>
                          <td className="px-3 py-2">{badge(it.status)}</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              {it.status==="ASSIGNED"&&canAdmin?(
                                <Button onClick={()=>doDeassignItem(it.id)} className="bg-amber-600 text-white"><X className="w-4 h-4 mr-1"/>De-Assign</Button>
                              ):(
                                <span className="text-xs text-slate-400">{canAdmin?"—":"Read only"}</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )):(
                        <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Select a PO to view assigned materials.</td></tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
              <div className="p-2 border-t bg-slate-50 text-xs text-slate-500">
                Cancel keeps an audit trail (reason + timestamps). De-Assign affects only the selected line.
              </div>
            </div>
          </div>
        </div>
      </Card>
    );
  };

  /* -------- History tab -------- */
  const HistoryTab=()=>{

    const q=historySearch.trim().toLowerCase();

    const filtered=useMemo(()=>{
      if(!q)return history;
      return history.filter((h)=>{
        const snapStr=h.snapshot?JSON.stringify(h.snapshot).toLowerCase():"";
        return String(h.apoa_no||"").toLowerCase().includes(q)||
          String(h.actor_email||"").toLowerCase().includes(q)||
          String(h.actor_esign||"").toLowerCase().includes(q)||
          String(h.event_type||"").toLowerCase().includes(q)||
          String(h.reason||"").toLowerCase().includes(q)||
          snapStr.includes(q);
      });
    },[history,q]);

    const groups=useMemo(()=>{
      const mp=new Map();
      for(const h of filtered){
        const key=h.apoa_no||"UNKNOWN";
        if(!mp.has(key)){
          mp.set(key,{apoa_no:key,items:[],latest:h.created_at});
        }
        const g=mp.get(key);
        g.items.push(h);
        if(h.created_at&&(!g.latest||h.created_at>g.latest)){
          g.latest=h.created_at;
        }
      }
      return Array.from(mp.values()).sort((a,b)=>(b.latest?b.latest.localeCompare(a.latest):0));
    },[filtered]);

    const currentGroup=useMemo(()=>{
      const found=groups.find((g)=>g.apoa_no===historySelApoa)||groups[0];
      return found;
    },[groups,historySelApoa]);

    useEffect(()=>{
      if(currentGroup){
        setHistorySelApoa(currentGroup.apoa_no);
        setHistorySelPo((prev)=>{
          if(!prev)return prev;
          const hasPrev=currentGroup.items.some((ev)=>{
            const s=ev.snapshot||{};
            if(s.po_code&&s.po_code===prev)return true;
            if(Array.isArray(s.selected_items)&&s.selected_items.some((x)=>x.po_code===prev))return true;
            if(Array.isArray(s.grouped_po_codes)&&s.grouped_po_codes.includes(prev))return true;
            return false;
          });
          if(hasPrev)return prev;
          return"";
        });
      }else{
        setHistorySelApoa("");
        setHistorySelPo("");
      }
    },[currentGroup]);

    const derivePoEbrList=useMemo(()=>{
      if(!currentGroup)return[];
      const mp=new Map();
      for(const ev of currentGroup.items){
        const s=ev.snapshot||{};
        if(Array.isArray(s.selected_items)){
          for(const it of s.selected_items){
            const po=it.po_code||"";
            const ebr=it.ebr_no||"";
            if(!po&&!ebr)continue;
            const key=`${po}::${ebr}`;
            if(!mp.has(key)){mp.set(key,{po_code:po,ebr_no:ebr});}
          }
        }
        if(Array.isArray(s.grouped_po_codes)){
          for(const po of s.grouped_po_codes){
            const key=`${po}::`;
            if(!mp.has(key)){mp.set(key,{po_code:po,ebr_no:""});}
          }
        }
        if(s.po_code){
          const key=`${s.po_code}::${s.ebr_no||""}`;
          if(!mp.has(key)){mp.set(key,{po_code:s.po_code,ebr_no:s.ebr_no||""});}
        }
      }
      const list=Array.from(mp.values());
      list.sort((a,b)=>a.po_code.localeCompare(b.po_code||""));
      return list;
    },[currentGroup]);

    const eventsForCurrent=useMemo(()=>{
      if(!currentGroup)return[];
      const base=[...currentGroup.items];
      base.sort((a,b)=>(a.created_at||"").localeCompare(b.created_at||""));
      if(!historySelPo)return base;
      return base.filter((ev)=>{
        const s=ev.snapshot||{};
        if(s.po_code&&s.po_code===historySelPo)return true;
        if(Array.isArray(s.selected_items)&&s.selected_items.some((x)=>x.po_code===historySelPo))return true;
        if(Array.isArray(s.grouped_po_codes)&&s.grouped_po_codes.includes(historySelPo))return true;
        return false;
      });
    },[currentGroup,historySelPo]);

    const eventBadge=(t)=>{
      const tt=String(t||"").toUpperCase();
      if(tt==="ASSIGN")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-100">ASSIGN</span>;
      if(tt==="DEASSIGN_LINE")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-100">DE-ASSIGN LINE</span>;
      if(tt==="CANCEL")return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-100">CANCEL</span>;
      return<span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200">{tt||"EVENT"}</span>;
    };

    const formatTs=(ts)=>{
      if(!ts)return"—";
      try{
        return new Date(ts).toLocaleString();
      }catch{return ts;}
    };

    const derivePoEbrSummary=(ev)=>{
      const s=ev.snapshot||{};
      if(s.po_code){
        return`${s.po_code}${s.ebr_no?` / ${s.ebr_no}`:""}`;
      }
      if(Array.isArray(s.selected_items)&&s.selected_items.length){
        const pos=Array.from(new Set(s.selected_items.map((x)=>x.po_code).filter(Boolean)));
        const ebrs=Array.from(new Set(s.selected_items.map((x)=>x.ebr_no).filter(Boolean)));
        return`${pos.join(", ")||"—"}${ebrs.length?` / ${ebrs.join(", ")}`:""}`;
      }
      if(Array.isArray(s.grouped_po_codes)&&s.grouped_po_codes.length){
        return s.grouped_po_codes.join(", ");
      }
      return"—";
    };

    const deriveDetails=(ev)=>{
      const s=ev.snapshot||{};
      if(ev.event_type==="ASSIGN"){
        return`Lines: ${s.selected_material_lines||"?"}/${s.total_material_lines||"?"}, Area: ${s.area_uid||"—"}`;
      }
      if(ev.event_type==="DEASSIGN_LINE"){
        return`Material: ${s.material_code||"—"} • Qty: ${s.qty||"?"} ${s.uom||""}`;
      }
      if(ev.event_type==="CANCEL"){
        return`Status before: ${s.status||"?"} • Reason: ${ev.reason||s.cancel_reason||"—"}`;
      }
      return ev.reason||"—";
    };

    return(
      <Card className="p-4">
        <div className="mb-3 flex items-end justify-between gap-2">
          <div className="w-full md:w-96">
            <Label className="mb-1 block">Search in history (APOA / PO / EBR / initials / reason)</Label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-2 top-3"/>
              <Input value={historySearch} onChange={(e)=>setHistorySearch(e.target.value)} placeholder="Type to filter audit trail…"/>
            </div>
          </div>
          <div className="text-sm text-slate-500">
            Events: <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-200 text-slate-800">{filtered.length}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* APOA list */}
          <div className="md:col-span-3">
            <div className="border rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-slate-600 text-sm font-medium flex items-center justify-between">
                <span>APOA (history)</span>
                {historyLoading&&<Loader2 className="w-4 h-4 animate-spin text-slate-500"/>}
              </div>
              <div className="max-h-[420px] overflow-auto">
                {historyLoading?(
                  Array.from({length:6}).map((_,i)=>(<div key={i} className="p-3 border-b"><Skeleton className="h-6 w-full"/></div>))
                ):(
                  groups.length===0?(
                    <div className="p-6 text-sm text-slate-500 text-center">No audit trail recorded yet.</div>
                  ):(
                    groups.map((g)=>(
                      <button
                        key={g.apoa_no}
                        onClick={()=>{setHistorySelApoa(g.apoa_no); setHistorySelPo("");}}
                        className={`w-full text-left p-3 border-b hover:bg-slate-50 ${historySelApoa===g.apoa_no?"bg-blue-50":"bg-white"}`}>
                        <div className="flex items-center justify-between">
                          <div className="font-mono text-xs">{g.apoa_no}</div>
                          <div className="text-[11px] text-slate-500">{formatTs(g.latest)}</div>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          Events: {g.items.length}
                        </div>
                      </button>
                    ))
                  )
                )}
              </div>
            </div>
          </div>

          {/* PO / EBR list */}
          <div className="md:col-span-3">
            <div className="border rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-slate-600 text-sm font-medium">PO / EBR under {historySelApoa||"—"}</div>
              <div className="max-h-[420px] overflow-auto">
                {!currentGroup?(
                  <div className="p-6 text-sm text-slate-500 text-center">Pick an APOA to view its audit.</div>
                ):(
                  derivePoEbrList.length===0?(
                    <div className="p-6 text-sm text-slate-500 text-center">No PO / EBR details captured in snapshot.</div>
                  ):(
                    derivePoEbrList.map((p)=>(
                      <button
                        key={`${p.po_code}::${p.ebr_no||""}`}
                        onClick={()=>setHistorySelPo(p.po_code)}
                        className={`w-full text-left p-3 border-b hover:bg-slate-50 ${historySelPo===p.po_code?"bg-blue-50":"bg-white"}`}>
                        <div className="font-mono text-xs">{p.po_code||"—"}</div>
                        <div className="text-[11px] text-slate-500">EBR: {p.ebr_no||"—"}</div>
                      </button>
                    ))
                  )
                )}
              </div>
            </div>
          </div>

          {/* Events timeline */}
          <div className="md:col-span-6">
            <div className="border rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-slate-600 text-sm font-medium flex items-center justify-between">
                <span>Audit trail • {historySelApoa||"—"}{historySelPo?` / ${historySelPo}`:""}</span>
              </div>
              <div className="overflow-auto">
                <table className="min-w-full text-xs md:text-[13px]">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Timestamp</th>
                      <th className="px-3 py-2 text-left">Event</th>
                      <th className="px-3 py-2 text-left">Actor</th>
                      <th className="px-3 py-2 text-left">Initials</th>
                      <th className="px-3 py-2 text-left">PO / EBR</th>
                      <th className="px-3 py-2 text-left">Details / Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyLoading?(
                      Array.from({length:6}).map((_,i)=>(
                        <tr key={i}><td colSpan={6} className="px-3 py-2"><Skeleton className="h-6 w-full"/></td></tr>
                      ))
                    ):(
                      !currentGroup||eventsForCurrent.length===0?(
                        <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">No audit events for the current selection.</td></tr>
                      ):(
                        eventsForCurrent.map((ev)=>(
                          <tr key={ev.id} className="odd:bg-white even:bg-slate-50 align-top">
                            <td className="px-3 py-2 whitespace-nowrap">{formatTs(ev.created_at)}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{eventBadge(ev.event_type)}</td>
                            <td className="px-3 py-2">
                              <div className="text-[11px] break-all">{ev.actor_email||"—"}</div>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {ev.actor_esign||"—"}
                            </td>
                            <td className="px-3 py-2">
                              <div className="text-[11px] font-mono">{derivePoEbrSummary(ev)}</div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="text-[11px] text-slate-700">{deriveDetails(ev)}</div>
                            </td>
                          </tr>
                        ))
                      )
                    )}
                  </tbody>
                </table>
              </div>
              {currentGroup&&(
                <div className="p-2 border-t bg-slate-50 text-[11px] text-slate-500">
                  History is read-only and built from <span className="font-mono">disp_area_po_assignment_history</span> (ASSIGN / DE-ASSIGN LINE / CANCEL events).
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
    );
  };

  // e-sign handlers
  const handleAssignEsignCancel=()=>{
    setAssignEsign((prev)=>({
      ...prev,
      open:false,
      signedBy:"",
      remark:""
    }));
  };

  const handleAssignEsignConfirm=async()=>{
    if(!assignEsign.signedBy.trim()){
      toast.error("Enter your initials or full name to e-sign.");
      return;
    }
    setAssignSubmitting(true);
    try{
      await doAssign({
        signedBy:assignEsign.signedBy.trim(),
        remark:assignEsign.remark.trim()
      });
      setAssignEsign((prev)=>({
        ...prev,
        open:false,
        signedBy:"",
        remark:""
      }));
    }finally{
      setAssignSubmitting(false);
    }
  };

  const handleCancelEsignCancel=()=>{
    setCancelEsign((prev)=>({
      ...prev,
      open:false,
      headerUid:"",
      apoaNo:"",
      signedBy:"",
      reason:""
    }));
  };

  const handleCancelEsignConfirm=async()=>{
    const signed=cancelEsign.signedBy.trim();
    const reason=cancelEsign.reason.trim();
    if(!signed||!reason){
      toast.error("Enter initials and a cancellation reason.");
      return;
    }
    if(!cancelEsign.headerUid)return;

    setCancelSubmitting(true);
    const payload={
      status:"CANCELLED",
      cancelled_at:new Date().toISOString(),
      cancelled_by:user?.email||"unknown",
      cancel_reason:`[${signed}] ${reason}`
    };

    const p=(async()=>{
      const {data:hdrRows,error:readErr}=await supabase
        .from("disp_area_po_assignment")
        .select("assignment_uid,apoa_no,plant_uid,subplant_uid,department_uid,area_uid,status,created_by,created_at,cancelled_at")
        .eq("assignment_uid",cancelEsign.headerUid)
        .limit(1);
      if(readErr)throw readErr;
      const hdr=hdrRows?.[0];

      const {error}=await supabase.from("disp_area_po_assignment")
        .update(payload)
        .eq("assignment_uid",cancelEsign.headerUid);
      if(error)throw error;

      await logApoaHistory({
        assignment_uid:cancelEsign.headerUid,
        apoa_no:hdr?.apoa_no||cancelEsign.apoaNo||"UNKNOWN",
        event_type:"CANCEL",
        actor_esign:signed,
        reason:reason,
        snapshot:{
          ...hdr,
          cancel_reason:reason,
          cancelled_by:user?.email||"unknown",
          cancelled_esign:signed
        }
      });

      await refreshPreview();
    })();

    try{
      await toast.promise(p,{loading:"Cancelling…",success:"Assignment cancelled",error:(e)=>`Cancel failed: ${e.message||e}`});
      setCancelEsign((prev)=>({
        ...prev,
        open:false,
        headerUid:"",
        apoaNo:"",
        signedBy:"",
        reason:""
      }));
    }finally{
      setCancelSubmitting(false);
    }
  };

  return(
    <div className="p-3 md:p-4">
      <Header/>
      <Tabs/>
      <InstructionModal
        open={helpOpen}
        onClose={()=>setHelpOpen(false)}
        canAdmin={canAdmin}
      />

      {loading?(
        <Card className="p-4">
          <Skeleton className="h-8 w-1/2 mb-3"/>
          <Skeleton className="h-10 w-full mb-2"/>
          <Skeleton className="h-64 w-full"/>
        </Card>
      ):(
        tab==="manage"?<Manage/>:tab==="preview"?<Preview/>:<HistoryTab/>
      )}

      {/* GMP e-sign modal – Create APOA */}
      {assignEsign.open&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
            <div className="mb-3">
              <div className="text-sm font-semibold text-slate-800">
                GMP e-sign • Area ↔ Process Order Assignment
              </div>
              <div className="text-[11px] text-slate-500">
                Confirm Area Assignment with your initials and timestamp.
              </div>
            </div>

            <div className="space-y-2 text-xs mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Plant / Sub-Plant</span>
                <span className="text-right">
                  <span className="block font-mono">{plantLabel||"—"}</span>
                  {subplantLabel&&<span className="block font-mono">{subplantLabel}</span>}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Department / Area</span>
                <span className="text-right">
                  {deptLabel&&<span className="block font-mono">{deptLabel}</span>}
                  <span className="block font-mono">{areaLabel||"—"}</span>
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">PO Group</span>
                <span className="font-mono text-right">
                  {groupedPoCodes.length?groupedPoCodes.join(", "):"—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Lines selected / total</span>
                <span className="font-mono text-right">
                  {selectedCount}/{totalMaterials}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Timestamp</span>
                <span className="font-mono text-right">
                  {assignEsign.tsText}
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
                  value={assignEsign.signedBy}
                  onChange={(e)=>setAssignEsign((prev)=>({...prev,signedBy:e.target.value}))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Remark (optional)
                </label>
                <textarea
                  className="w-full border rounded-md px-2 py-1.5 text-xs min-h-[60px] resize-y"
                  placeholder="Short remark / reason (optional)"
                  value={assignEsign.remark}
                  onChange={(e)=>setAssignEsign((prev)=>({...prev,remark:e.target.value}))}
                />
              </div>
              <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 border rounded-md px-2 py-1.5">
                <Info className="w-3 h-3 mt-0.5"/>
                <span>
                  By confirming, you attest that the selected materials are assigned to the chosen Area for dispensing.
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded-md border text-xs bg-white hover:bg-slate-50"
                onClick={handleAssignEsignCancel}
                disabled={assignSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-md text-xs bg-emerald-600 text-white inline-flex items-center gap-1 disabled:opacity-50"
                onClick={handleAssignEsignConfirm}
                disabled={assignSubmitting||!assignEsign.signedBy.trim()}
              >
                {assignSubmitting&&<Loader2 className="w-3 h-3 animate-spin"/>}
                <span>Confirm &amp; e-sign</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GMP e-sign modal – Cancel APOA */}
      {cancelEsign.open&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-4 border border-slate-200">
            <div className="mb-3">
              <div className="text-sm font-semibold text-slate-800 flex items-center gap-1">
                <ShieldAlert className="w-4 h-4 text-rose-600"/>
                <span>GMP e-sign • Cancel APOA</span>
              </div>
              <div className="text-[11px] text-slate-500">
                Provide cancellation reason and initials. Record will be saved with the APOA history.
              </div>
            </div>

            <div className="space-y-2 text-xs mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">APOA No.</span>
                <span className="font-mono text-right">
                  {cancelEsign.apoaNo||"—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Timestamp</span>
                <span className="font-mono text-right">
                  {cancelEsign.tsText}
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
                  value={cancelEsign.signedBy}
                  onChange={(e)=>setCancelEsign((prev)=>({...prev,signedBy:e.target.value}))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Cancellation reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  className="w-full border rounded-md px-2 py-1.5 text-xs min-h-[60px] resize-y"
                  placeholder="Why is this APOA being cancelled instead of line-level de-assign?"
                  value={cancelEsign.reason}
                  onChange={(e)=>setCancelEsign((prev)=>({...prev,reason:e.target.value}))}
                />
              </div>
              <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-rose-50 border border-rose-100 rounded-md px-2 py-1.5">
                <Info className="w-3 h-3 mt-0.5"/>
                <span>
                  APOA cancellation should be exceptional. Use DE-ASSIGN for individual line corrections where possible.
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded-md border text-xs bg-white hover:bg-slate-50"
                onClick={handleCancelEsignCancel}
                disabled={cancelSubmitting}
              >
                Back
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-md text-xs bg-rose-600 text-white inline-flex items-center gap-1 disabled:opacity-50"
                onClick={handleCancelEsignConfirm}
                disabled={cancelSubmitting||!cancelEsign.signedBy.trim()||!cancelEsign.reason.trim()}
              >
                {cancelSubmitting&&<Loader2 className="w-3 h-3 animate-spin"/>}
                <span>Confirm cancel</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function InstructionModal({open,onClose,canAdmin}){
  if(!open)return null;

  return(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}/>
      <div className="absolute left-1/2 top-1/2 w-[min(980px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white shadow-xl border overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-blue-700 to-blue-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5"/>
            <div>
              <div className="font-semibold">Area ↔ Process Order Assignment Instructions</div>
              <div className="text-white/80 text-sm">Dispensing guided flow step with APOA creation, preview, and audit trail</div>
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
              This screen assigns one or more manufacturing process orders to a dispensing area and creates an APOA-controlled record.
              The workflow is designed so dispensing users mainly <b>create</b> assignments, while corrective actions like de-assign or full cancellation are restricted.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 1 — Select hierarchy</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Select Plant, Sub-Plant, Department, and Area.</li>
                <li>The chosen Area becomes the target for APOA creation.</li>
                <li>Only active hierarchy records are shown.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 2 — Select Process Order and EBR</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Select an active Process Order.</li>
                <li>Choose the related EBR batch if multiple EBR values exist.</li>
                <li>Already busy or completed routes are excluded from selection.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 3 — Group same-product POs</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Use <b>Add</b> only when the additional Process Orders have the same Product Code and Description.</li>
                <li>This supports grouped assignment for multiple EBR runs of the same product.</li>
                <li>Material lines are then loaded from manufacturing process order lines.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 4 — Select material lines</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Choose the material rows to assign.</li>
                <li>Selecting all loaded rows marks the APOA as <b>COMPLETE</b>.</li>
                <li>Selecting only some rows marks the APOA as <b>OPEN</b>.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Step 5 — Confirm with e-sign</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Click <b>Assign</b>.</li>
                <li>Enter initials or full name in the inline e-sign dialog.</li>
                <li>The system creates APOA header + item rows and writes audit history.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4">
              <div className="font-semibold">Preview and History</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li><b>Preview</b> shows APOA, PO, and assigned material details.</li>
                <li><b>History</b> shows ASSIGN, DE-ASSIGN LINE, and CANCEL events.</li>
                <li>The history tab is read-only and intended for GMP traceability.</li>
              </ul>
            </div>

            <div className="rounded-xl border p-4 md:col-span-2">
              <div className="font-semibold">Access and behavior</div>
              <ul className="mt-2 text-sm text-slate-700 list-disc pl-5 space-y-1">
                <li>Dispensing and Pro users use this screen mainly to <b>create APOA records</b>.</li>
                <li>Line de-assign and full APOA cancellation are <b>Admin-only</b> controls.</li>
                <li>{canAdmin?"Your current role is Admin-like, so you can perform controlled de-assign and cancel actions.":"Your current role is not Admin-like, so preview remains read-only for correction actions."}</li>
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

export default AreaProcessOrderAssignment;