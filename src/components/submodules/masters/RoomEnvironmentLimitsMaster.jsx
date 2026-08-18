import {useEffect,useMemo,useState} from "react";
import toast from "react-hot-toast";
import {
  Thermometer,
  Droplets,
  Building2,
  Factory,
  Layers,
  MapPinned,
  DoorOpen,
  ChevronDown,
  Search,
  CheckCircle2,
  XCircle,
  Loader2,
  Pencil,
  Trash2,
  Gauge,
  TimerReset,
  ShieldAlert
} from "lucide-react";

import {supabase} from "../../../utils/supabaseClient";

/* ---------- UI Helpers ---------- */
const IconInput=({
  icon:Icon,
  value,
  onChange,
  placeholder,
  type="text",
  required=false,
  step,
  min,
  color="text-blue-500"
})=>(
  <div className="relative">
    <div className={`absolute inset-y-0 left-2 flex items-center pointer-events-none ${color}`}>
      <Icon className="h-4 w-4"/>
    </div>
    <input
      type={type}
      required={required}
      value={value}
      step={step}
      min={min}
      onChange={onChange}
      placeholder={placeholder}
      autoComplete="off"
      className="border rounded text-sm w-full p-2 pl-8"
    />
  </div>
);

const IconSelect=({
  icon:Icon,
  value,
  onChange,
  children,
  disabled=false,
  leftColor="text-blue-500"
})=>(
  <div className="relative">
    <div className={`absolute inset-y-0 left-2 flex items-center pointer-events-none ${leftColor}`}>
      <Icon className="h-4 w-4"/>
    </div>
    <select
      value={value}
      onChange={onChange}
      disabled={disabled}
      className="border rounded text-sm w-full p-2 pl-8 pr-8 appearance-none disabled:bg-gray-100"
    >
      {children}
    </select>
    <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
      <ChevronDown className="h-4 w-4 text-gray-500"/>
    </div>
  </div>
);

const Badge=({status})=>{
  const s=(status||"Active").toLowerCase();
  const cls=s==="active"
    ?"bg-emerald-100 text-emerald-700 border-emerald-200"
    :"bg-rose-100 text-rose-700 border-rose-200";

  return(
    <span className={`inline-flex items-center px-2 py-0.5 border rounded-full text-xs font-medium ${cls}`}>
      {status}
    </span>
  );
};

const ModePill=({mode,type="temperature"})=>{
  const m=(mode||"").toLowerCase();

  const base=type==="temperature"
    ?"border-blue-200 bg-blue-50 text-blue-700"
    :type==="humidity"
      ?"border-cyan-200 bg-cyan-50 text-cyan-700"
      :"border-violet-200 bg-violet-50 text-violet-700";

  if(m==="range"){
    return <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${base}`}>Range</span>;
  }
  if(m==="max_only"){
    return <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${base}`}>Max Only</span>;
  }
  if(m==="min_only"){
    return <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${base}`}>Min Only</span>;
  }
  return <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium bg-gray-100 text-gray-700">—</span>;
};

const fmtValue=(v,suffix="")=>{
  if(v==null||v==="") return "—";
  return `${v}${suffix}`;
};

const describeTemperature=(r)=>{
  if(r.temperature_limit_mode==="range"){
    const target=r.temperature_target ?? "—";
    const plus=r.temperature_tolerance_plus ?? "—";
    const minus=r.temperature_tolerance_minus ?? "—";
    const min=r.temperature_min ?? "—";
    const max=r.temperature_max ?? "—";
    return `${target}°C (+${plus}/-${minus}) [${min} to ${max}]`;
  }
  if(r.temperature_limit_mode==="max_only"){
    return `Not more than ${fmtValue(r.temperature_max,"°C")}`;
  }
  if(r.temperature_limit_mode==="min_only"){
    return `Not less than ${fmtValue(r.temperature_min,"°C")}`;
  }
  return "—";
};

const describeHumidity=(r)=>{
  if(r.humidity_limit_mode==="range"){
    return `${fmtValue(r.humidity_min,"%")} to ${fmtValue(r.humidity_max,"%")}`;
  }
  if(r.humidity_limit_mode==="max_only"){
    return `Not more than ${fmtValue(r.humidity_max,"%")}`;
  }
  if(r.humidity_limit_mode==="min_only"){
    return `Not less than ${fmtValue(r.humidity_min,"%")}`;
  }
  return "—";
};

const describeDP=(r)=>{
  const unit=r.dp_unit||"Pa";

  if(r.dp_limit_mode==="range"){
    const target=r.dp_target ?? "—";
    const plus=r.dp_tolerance_plus ?? "—";
    const minus=r.dp_tolerance_minus ?? "—";
    const min=r.dp_min ?? "—";
    const max=r.dp_max ?? "—";
    return `${target} ${unit} (+${plus}/-${minus}) [${min} to ${max}]`;
  }

  if(r.dp_limit_mode==="max_only"){
    return `Not more than ${fmtValue(r.dp_max,` ${unit}`)}`;
  }

  if(r.dp_limit_mode==="min_only"){
    return `Not less than ${fmtValue(r.dp_min,` ${unit}`)}`;
  }

  return "—";
};

export default function RoomEnvironmentLimitsMaster(){
  const[plants,setPlants]=useState([]);
  const[subplants,setSubplants]=useState([]);
  const[departments,setDepartments]=useState([]);
  const[areas,setAreas]=useState([]);
  const[rooms,setRooms]=useState([]);
  const[rows,setRows]=useState([]);

  const[loading,setLoading]=useState(true);
  const[saving,setSaving]=useState(false);

  const[form,setForm]=useState({
    id:null,
    plant_uid:"",
    subplant_uid:"",
    department_uid:"",
    area_uid:"",
    room_uid:"",
    temperature_target:"22",
    temperature_tolerance_plus:"3",
    temperature_tolerance_minus:"3",
    temperature_min:"19",
    temperature_max:"25",
    temperature_limit_mode:"range",
    humidity_min:"",
    humidity_max:"60",
    humidity_limit_mode:"max_only",
    dp_target:"",
    dp_tolerance_plus:"",
    dp_tolerance_minus:"",
    dp_min:"",
    dp_max:"",
    dp_limit_mode:"range",
    dp_unit:"Pa",
    alert_delay_seconds:"60",
    deviation_delay_seconds:"300",
    status:"Active"
  });

  const[editing,setEditing]=useState(false);
  const[activeTab,setActiveTab]=useState("manage");
  const[search,setSearch]=useState("");

  useEffect(()=>{
    fetchAll();
  },[]);

  async function fetchAll(){
    setLoading(true);

    const p=Promise.all([
      supabase.from("plant_master").select("id,plant_id,description").order("plant_id",{ascending:true}),
      supabase
        .from("subplant_master")
        .select("id,subplant_id,subplant_name,plant_uid,description,status")
        .order("subplant_id",{ascending:true}),
      supabase
        .from("department_master")
        .select("id,department_id,department_name,subplant_uid,status")
        .order("department_id",{ascending:true}),
      supabase
        .from("area_master")
        .select("id,area_id,area_name,department_uid,subplant_uid,plant_uid,status")
        .order("area_id",{ascending:true}),
      supabase
        .from("room_master")
        .select("id,room_id,room_name,area_uid,department_uid,subplant_uid,plant_uid,status")
        .order("room_id",{ascending:true}),
      supabase
        .from("room_environment_limits")
        .select(`
          *,
          room_master(
            id,
            room_id,
            room_name,
            area_uid,
            department_uid,
            subplant_uid,
            plant_uid
          )
        `)
        .order("created_at",{ascending:false})
    ])
      .then(([plRes,spRes,dpRes,arRes,rmRes,rlRes])=>{
        if(plRes.error) throw new Error(plRes.error.message);
        if(spRes.error) throw new Error(spRes.error.message);
        if(dpRes.error) throw new Error(dpRes.error.message);
        if(arRes.error) throw new Error(arRes.error.message);
        if(rmRes.error) throw new Error(rmRes.error.message);
        if(rlRes.error) throw new Error(rlRes.error.message);

        setPlants(plRes.data||[]);
        setSubplants(spRes.data||[]);
        setDepartments(dpRes.data||[]);
        setAreas(arRes.data||[]);
        setRooms(rmRes.data||[]);
        setRows(rlRes.data||[]);
      })
      .finally(()=>setLoading(false));

    await toast.promise(p,{
      loading:"Loading room limits...",
      success:"Loaded",
      error:(e)=>`Load failed: ${e.message}`
    });
  }

  const subplantsByPlant=useMemo(()=>{
    return form.plant_uid ? subplants.filter((s)=>s.plant_uid===form.plant_uid) : [];
  },[form.plant_uid,subplants]);

  const departmentsBySubplant=useMemo(()=>{
    return form.subplant_uid ? departments.filter((d)=>d.subplant_uid===form.subplant_uid) : [];
  },[form.subplant_uid,departments]);

  const areasByDepartment=useMemo(()=>{
    return form.department_uid ? areas.filter((a)=>a.department_uid===form.department_uid) : [];
  },[form.department_uid,areas]);

  const roomsByArea=useMemo(()=>{
    return form.area_uid ? rooms.filter((r)=>r.area_uid===form.area_uid) : [];
  },[form.area_uid,rooms]);

  useEffect(()=>{
    if(form.room_uid){
      const room=rooms.find((x)=>x.id===form.room_uid);
      if(room){
        setForm((f)=>({
          ...f,
          area_uid:room.area_uid||"",
          department_uid:room.department_uid||"",
          subplant_uid:room.subplant_uid||"",
          plant_uid:room.plant_uid||""
        }));
      }
    }
  },[form.room_uid,rooms]);

  const enrichedRows=useMemo(()=>{
    return rows.map((r)=>{
      const room=r.room_master||{};
      const area=areas.find((a)=>a.id===room.area_uid);
      const dept=departments.find((d)=>d.id===room.department_uid);
      const sp=subplants.find((s)=>s.id===room.subplant_uid);
      const pl=plants.find((p)=>p.id===room.plant_uid);

      return{
        ...r,
        room_id:room.room_id||"",
        room_name:room.room_name||"",
        room_uid:room.id||r.room_uid,
        area_id:area?.area_id||"",
        area_name:area?.area_name||"",
        department_id:dept?.department_id||"",
        department_name:dept?.department_name||"",
        subplant_id:sp?.subplant_id||"",
        subplant_name:sp?.subplant_name||"",
        plant_id:pl?.plant_id||"",
        plant_description:pl?.description||""
      };
    });
  },[rows,areas,departments,subplants,plants]);

  const filteredRows=useMemo(()=>{
    if(!search.trim()) return enrichedRows;
    const t=search.toLowerCase();

    return enrichedRows.filter((r)=>
      r.room_name?.toLowerCase().includes(t) ||
      r.room_id?.toLowerCase().includes(t) ||
      r.area_name?.toLowerCase().includes(t) ||
      r.department_name?.toLowerCase().includes(t) ||
      r.subplant_name?.toLowerCase().includes(t) ||
      r.plant_id?.toLowerCase().includes(t)
    );
  },[search,enrichedRows]);

  function buildPayload(){
    return{
      room_uid:form.room_uid,
      temperature_target:form.temperature_target===""?null:Number(form.temperature_target),
      temperature_tolerance_plus:form.temperature_tolerance_plus===""?null:Number(form.temperature_tolerance_plus),
      temperature_tolerance_minus:form.temperature_tolerance_minus===""?null:Number(form.temperature_tolerance_minus),
      temperature_min:form.temperature_min===""?null:Number(form.temperature_min),
      temperature_max:form.temperature_max===""?null:Number(form.temperature_max),
      temperature_limit_mode:form.temperature_limit_mode,
      humidity_min:form.humidity_min===""?null:Number(form.humidity_min),
      humidity_max:form.humidity_max===""?null:Number(form.humidity_max),
      humidity_limit_mode:form.humidity_limit_mode,
      dp_target:form.dp_target===""?null:Number(form.dp_target),
      dp_tolerance_plus:form.dp_tolerance_plus===""?null:Number(form.dp_tolerance_plus),
      dp_tolerance_minus:form.dp_tolerance_minus===""?null:Number(form.dp_tolerance_minus),
      dp_min:form.dp_min===""?null:Number(form.dp_min),
      dp_max:form.dp_max===""?null:Number(form.dp_max),
      dp_limit_mode:form.dp_limit_mode,
      dp_unit:form.dp_unit||"Pa",
      alert_delay_seconds:form.alert_delay_seconds===""?60:Number(form.alert_delay_seconds),
      deviation_delay_seconds:form.deviation_delay_seconds===""?300:Number(form.deviation_delay_seconds),
      status:form.status
    };
  }

  function validateForm(){
    if(!form.room_uid){
      toast.error("Room is required");
      return false;
    }

    if(form.temperature_limit_mode==="range"){
      if(form.temperature_target===""||form.temperature_min===""||form.temperature_max===""){
        toast.error("For temperature range, target, min and max are required");
        return false;
      }
    }

    if(form.temperature_limit_mode==="max_only"&&form.temperature_max===""){
      toast.error("Temperature max is required for max only mode");
      return false;
    }

    if(form.temperature_limit_mode==="min_only"&&form.temperature_min===""){
      toast.error("Temperature min is required for min only mode");
      return false;
    }

    if(form.humidity_limit_mode==="range"&&(form.humidity_min===""||form.humidity_max==="")){
      toast.error("Humidity min and max are required for range mode");
      return false;
    }

    if(form.humidity_limit_mode==="max_only"&&form.humidity_max===""){
      toast.error("Humidity max is required for max only mode");
      return false;
    }

    if(form.humidity_limit_mode==="min_only"&&form.humidity_min===""){
      toast.error("Humidity min is required for min only mode");
      return false;
    }

    if(form.dp_limit_mode==="range"&&(form.dp_min===""||form.dp_max==="")){
      toast.error("DP min and max are required for DP range mode");
      return false;
    }

    if(form.dp_limit_mode==="max_only"&&form.dp_max===""){
      toast.error("DP max is required for DP max only mode");
      return false;
    }

    if(form.dp_limit_mode==="min_only"&&form.dp_min===""){
      toast.error("DP min is required for DP min only mode");
      return false;
    }

    return true;
  }

  async function handleSave(e){
    e.preventDefault();
    if(!validateForm()) return;

    setSaving(true);

    try{
      if(!editing){
        const op=supabase
          .from("room_environment_limits")
          .select("id")
          .eq("room_uid",form.room_uid)
          .maybeSingle()
          .then(({data,error})=>{
            if(error) throw new Error(error.message);
            if(data) throw new Error("Limits already exist for the selected room");
          })
          .then(()=>
            supabase.from("room_environment_limits").insert([buildPayload()])
          )
          .then(({error})=>{
            if(error) throw new Error(error.message);
            resetForm();
            return fetchAll();
          });

        await toast.promise(op,{
          loading:"Saving room limits...",
          success:"Room limits added",
          error:(e)=>e.message
        });
      }else{
        const op=supabase
          .from("room_environment_limits")
          .update(buildPayload())
          .eq("id",form.id)
          .then(({error})=>{
            if(error) throw new Error(error.message);
            resetForm();
            return fetchAll();
          });

        await toast.promise(op,{
          loading:"Updating room limits...",
          success:"Room limits updated",
          error:(e)=>e.message
        });
      }
    }finally{
      setSaving(false);
    }
  }

  function resetForm(){
    setForm({
      id:null,
      plant_uid:"",
      subplant_uid:"",
      department_uid:"",
      area_uid:"",
      room_uid:"",
      temperature_target:"22",
      temperature_tolerance_plus:"3",
      temperature_tolerance_minus:"3",
      temperature_min:"19",
      temperature_max:"25",
      temperature_limit_mode:"range",
      humidity_min:"",
      humidity_max:"60",
      humidity_limit_mode:"max_only",
      dp_target:"",
      dp_tolerance_plus:"",
      dp_tolerance_minus:"",
      dp_min:"",
      dp_max:"",
      dp_limit_mode:"range",
      dp_unit:"Pa",
      alert_delay_seconds:"60",
      deviation_delay_seconds:"300",
      status:"Active"
    });
    setEditing(false);
  }

  function handleEdit(r){
    setForm({
      id:r.id,
      plant_uid:r.room_master?.plant_uid||"",
      subplant_uid:r.room_master?.subplant_uid||"",
      department_uid:r.room_master?.department_uid||"",
      area_uid:r.room_master?.area_uid||"",
      room_uid:r.room_uid||"",
      temperature_target:r.temperature_target??"",
      temperature_tolerance_plus:r.temperature_tolerance_plus??"",
      temperature_tolerance_minus:r.temperature_tolerance_minus??"",
      temperature_min:r.temperature_min??"",
      temperature_max:r.temperature_max??"",
      temperature_limit_mode:r.temperature_limit_mode||"range",
      humidity_min:r.humidity_min??"",
      humidity_max:r.humidity_max??"",
      humidity_limit_mode:r.humidity_limit_mode||"max_only",
      dp_target:r.dp_target??"",
      dp_tolerance_plus:r.dp_tolerance_plus??"",
      dp_tolerance_minus:r.dp_tolerance_minus??"",
      dp_min:r.dp_min??"",
      dp_max:r.dp_max??"",
      dp_limit_mode:r.dp_limit_mode||"range",
      dp_unit:r.dp_unit||"Pa",
      alert_delay_seconds:r.alert_delay_seconds??"60",
      deviation_delay_seconds:r.deviation_delay_seconds??"300",
      status:r.status||"Active"
    });
    setEditing(true);
    setActiveTab("manage");
  }

  async function handleDelete(id){
    const op=supabase
      .from("room_environment_limits")
      .delete()
      .eq("id",id)
      .then(({error})=>{
        if(error) throw new Error(error.message);
        return fetchAll();
      });

    await toast.promise(op,{
      loading:"Deleting...",
      success:"Deleted",
      error:(e)=>e.message
    });
  }

  return(
    <div className="p-3 max-w-7xl mx-auto">
      <h2 className="text-lg font-bold mb-3 text-blue-700 flex items-center gap-2">
        <Thermometer className="h-5 w-5"/>
        Room Environment Limits Master
      </h2>

      <div className="flex gap-3 mb-3">
        <button
          onClick={()=>setActiveTab("manage")}
          className={`px-3 py-1 rounded ${activeTab==="manage"?"bg-blue-600 text-white":"bg-gray-200"}`}
        >
          Manage
        </button>
        <button
          onClick={()=>setActiveTab("preview")}
          className={`px-3 py-1 rounded ${activeTab==="preview"?"bg-blue-600 text-white":"bg-gray-200"}`}
        >
          Preview All
        </button>
      </div>

      {activeTab==="manage"&&(
        <form
          onSubmit={handleSave}
          className="bg-white border p-3 rounded mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Plant</label>
            <IconSelect
              icon={Building2}
              value={form.plant_uid}
              onChange={(e)=>setForm((f)=>({...f,plant_uid:e.target.value,subplant_uid:"",department_uid:"",area_uid:"",room_uid:""}))}
              leftColor="text-blue-600"
            >
              <option value="">Select Plant</option>
              {plants.map((pl)=>(
                <option key={pl.id} value={pl.id}>
                  {pl.plant_id} - {pl.description}
                </option>
              ))}
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">SubPlant</label>
            <IconSelect
              icon={Factory}
              value={form.subplant_uid}
              onChange={(e)=>setForm((f)=>({...f,subplant_uid:e.target.value,department_uid:"",area_uid:"",room_uid:""}))}
              disabled={!form.plant_uid}
              leftColor="text-green-600"
            >
              <option value="">{form.plant_uid?"Select SubPlant":"Select a Plant first"}</option>
              {subplantsByPlant.map((sp)=>(
                <option key={sp.id} value={sp.id}>
                  {sp.subplant_id} - {sp.subplant_name}
                </option>
              ))}
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Department</label>
            <IconSelect
              icon={Layers}
              value={form.department_uid}
              onChange={(e)=>setForm((f)=>({...f,department_uid:e.target.value,area_uid:"",room_uid:""}))}
              disabled={!form.subplant_uid}
              leftColor="text-fuchsia-600"
            >
              <option value="">{form.subplant_uid?"Select Department":"Select a SubPlant first"}</option>
              {departmentsBySubplant.map((d)=>(
                <option key={d.id} value={d.id}>
                  {d.department_id} - {d.department_name}
                </option>
              ))}
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Area</label>
            <IconSelect
              icon={MapPinned}
              value={form.area_uid}
              onChange={(e)=>setForm((f)=>({...f,area_uid:e.target.value,room_uid:""}))}
              disabled={!form.department_uid}
              leftColor="text-cyan-600"
            >
              <option value="">{form.department_uid?"Select Area":"Select a Department first"}</option>
              {areasByDepartment.map((a)=>(
                <option key={a.id} value={a.id}>
                  {a.area_id} - {a.area_name}
                </option>
              ))}
            </IconSelect>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Room</label>
            <IconSelect
              icon={DoorOpen}
              value={form.room_uid}
              onChange={(e)=>setForm({...form,room_uid:e.target.value})}
              disabled={!form.area_uid}
              leftColor="text-indigo-600"
            >
              <option value="">{form.area_uid?"Select Room":"Select an Area first"}</option>
              {roomsByArea.map((r)=>(
                <option key={r.id} value={r.id}>
                  {r.room_id} - {r.room_name}
                </option>
              ))}
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Temperature Mode</label>
            <IconSelect
              icon={Thermometer}
              value={form.temperature_limit_mode}
              onChange={(e)=>setForm({...form,temperature_limit_mode:e.target.value})}
              leftColor="text-rose-600"
            >
              <option value="range">Range</option>
              <option value="max_only">Max Only</option>
              <option value="min_only">Min Only</option>
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Humidity Mode</label>
            <IconSelect
              icon={Droplets}
              value={form.humidity_limit_mode}
              onChange={(e)=>setForm({...form,humidity_limit_mode:e.target.value})}
              leftColor="text-cyan-600"
            >
              <option value="max_only">Max Only</option>
              <option value="range">Range</option>
              <option value="min_only">Min Only</option>
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Temperature Target</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.temperature_target}
              onChange={(e)=>setForm({...form,temperature_target:e.target.value})}
              placeholder="22"
              color="text-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Tolerance +</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.temperature_tolerance_plus}
              onChange={(e)=>setForm({...form,temperature_tolerance_plus:e.target.value})}
              placeholder="3"
              color="text-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Tolerance -</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.temperature_tolerance_minus}
              onChange={(e)=>setForm({...form,temperature_tolerance_minus:e.target.value})}
              placeholder="3"
              color="text-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Temperature Min</label>
            <IconInput
              icon={Thermometer}
              type="number"
              step="0.01"
              value={form.temperature_min}
              onChange={(e)=>setForm({...form,temperature_min:e.target.value})}
              placeholder="19"
              color="text-rose-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Temperature Max</label>
            <IconInput
              icon={Thermometer}
              type="number"
              step="0.01"
              value={form.temperature_max}
              onChange={(e)=>setForm({...form,temperature_max:e.target.value})}
              placeholder="25"
              color="text-rose-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Humidity Min</label>
            <IconInput
              icon={Droplets}
              type="number"
              step="0.01"
              value={form.humidity_min}
              onChange={(e)=>setForm({...form,humidity_min:e.target.value})}
              placeholder="40"
              color="text-cyan-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Humidity Max</label>
            <IconInput
              icon={Droplets}
              type="number"
              step="0.01"
              value={form.humidity_max}
              onChange={(e)=>setForm({...form,humidity_max:e.target.value})}
              placeholder="60"
              color="text-cyan-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Mode</label>
            <IconSelect
              icon={Gauge}
              value={form.dp_limit_mode}
              onChange={(e)=>setForm({...form,dp_limit_mode:e.target.value})}
              leftColor="text-violet-600"
            >
              <option value="range">Range</option>
              <option value="max_only">Max Only</option>
              <option value="min_only">Min Only</option>
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Unit</label>
            <IconSelect
              icon={Gauge}
              value={form.dp_unit}
              onChange={(e)=>setForm({...form,dp_unit:e.target.value})}
              leftColor="text-violet-600"
            >
              <option value="Pa">Pa</option>
              <option value="mmWC">mmWC</option>
              <option value="inWC">inWC</option>
              <option value="mbar">mbar</option>
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Target</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_target}
              onChange={(e)=>setForm({...form,dp_target:e.target.value})}
              placeholder="15"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Tolerance +</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_tolerance_plus}
              onChange={(e)=>setForm({...form,dp_tolerance_plus:e.target.value})}
              placeholder="5"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Tolerance -</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_tolerance_minus}
              onChange={(e)=>setForm({...form,dp_tolerance_minus:e.target.value})}
              placeholder="5"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Min</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_min}
              onChange={(e)=>setForm({...form,dp_min:e.target.value})}
              placeholder="10"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Max</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_max}
              onChange={(e)=>setForm({...form,dp_max:e.target.value})}
              placeholder="20"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Alert Delay (sec)</label>
            <IconInput
              icon={TimerReset}
              type="number"
              min="0"
              value={form.alert_delay_seconds}
              onChange={(e)=>setForm({...form,alert_delay_seconds:e.target.value})}
              placeholder="60"
              color="text-amber-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Deviation Delay (sec)</label>
            <IconInput
              icon={ShieldAlert}
              type="number"
              min="0"
              value={form.deviation_delay_seconds}
              onChange={(e)=>setForm({...form,deviation_delay_seconds:e.target.value})}
              placeholder="300"
              color="text-red-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Status</label>
            <IconSelect
              icon={form.status==="Active"?CheckCircle2:XCircle}
              value={form.status}
              onChange={(e)=>setForm({...form,status:e.target.value})}
              leftColor={form.status==="Active"?"text-emerald-600":"text-rose-600"}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </IconSelect>
          </div>

          <div className="lg:col-span-4 flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded text-sm"
            >
              {saving?<Loader2 className="h-4 w-4 animate-spin"/>:null}
              {editing?"Update":"Add"} Limits
            </button>

            {editing&&(
              <button
                type="button"
                className="inline-flex items-center gap-2 bg-gray-400 text-white px-3 py-2 rounded text-sm"
                onClick={resetForm}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {activeTab==="preview"&&(
        <div className="mb-6 bg-white border rounded">
          <div className="p-3">
            <div className="relative">
              <div className="absolute inset-y-0 left-2 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-indigo-500"/>
              </div>
              <input
                type="text"
                placeholder="Search Room / Area / Department / Plant"
                value={search}
                onChange={(e)=>setSearch(e.target.value)}
                className="border p-2 rounded w-full text-sm pl-8"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-2 border text-left">Room</th>
                  <th className="p-2 border text-left">Area</th>
                  <th className="p-2 border text-left">Temperature Rule</th>
                  <th className="p-2 border text-left">Humidity Rule</th>
                  <th className="p-2 border text-left">DP Rule</th>
                  <th className="p-2 border text-left">Alert Delay</th>
                  <th className="p-2 border text-left">Deviation Delay</th>
                  <th className="p-2 border text-left">Status</th>
                  <th className="p-2 border text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading?(
                  Array.from({length:6}).map((_,i)=>(
                    <tr key={`sk-${i}`} className="animate-pulse">
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-44"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-44"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-52"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-20"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-20"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-16"/></td>
                      <td className="p-2 border"><div className="h-7 bg-gray-200 rounded w-28"/></td>
                    </tr>
                  ))
                ):filteredRows.length>0?(
                  filteredRows.map((r)=>(
                    <tr key={r.id}>
                      <td className="p-2 border">
                        <div className="font-medium">{r.room_id}</div>
                        <div className="text-xs text-gray-500">{r.room_name}</div>
                      </td>
                      <td className="p-2 border">
                        <div>{r.area_id}</div>
                        <div className="text-xs text-gray-500">{r.area_name}</div>
                      </td>
                      <td className="p-2 border">
                        <div className="flex items-center gap-2 mb-1">
                          <ModePill mode={r.temperature_limit_mode} type="temperature"/>
                        </div>
                        <div className="text-xs text-gray-700">{describeTemperature(r)}</div>
                      </td>
                      <td className="p-2 border">
                        <div className="flex items-center gap-2 mb-1">
                          <ModePill mode={r.humidity_limit_mode} type="humidity"/>
                        </div>
                        <div className="text-xs text-gray-700">{describeHumidity(r)}</div>
                      </td>
                      <td className="p-2 border">
                        <div className="flex items-center gap-2 mb-1">
                          <ModePill mode={r.dp_limit_mode} type="dp"/>
                        </div>
                        <div className="text-xs text-gray-700">{describeDP(r)}</div>
                      </td>
                      <td className="p-2 border">{fmtValue(r.alert_delay_seconds," sec")}</td>
                      <td className="p-2 border">{fmtValue(r.deviation_delay_seconds," sec")}</td>
                      <td className="p-2 border">
                        <Badge status={r.status}/>
                      </td>
                      <td className="p-2 border">
                        <div className="inline-flex gap-2">
                          <button
                            onClick={()=>handleEdit(r)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border text-xs hover:bg-yellow-50 hover:border-yellow-300"
                          >
                            <Pencil className="h-3.5 w-3.5 text-yellow-500"/>
                            Edit
                          </button>
                          <button
                            onClick={()=>handleDelete(r.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border text-xs hover:bg-rose-50 hover:border-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600"/>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ):(
                  <tr>
                    <td colSpan={9} className="p-4 text-center text-gray-500">
                      No Room Environment Limits Found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}