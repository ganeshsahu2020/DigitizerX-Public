import {useEffect,useMemo,useState} from "react";
import toast from "react-hot-toast";
import {
  Wrench,
  Cpu,
  Hash,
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
  CalendarClock,
  FileBadge,
  BadgeCheck,
  TriangleAlert,
  Upload,
  FileText,
  ScanLine,
  Gauge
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
      onChange={onChange}
      placeholder={placeholder}
      autoComplete="off"
      className="border rounded text-sm w-full p-2 pl-8"
    />
  </div>
);

const IconTextarea=({icon:Icon,value,onChange,placeholder,color="text-sky-500"})=>(
  <div className="relative">
    <div className={`absolute top-2 left-2 pointer-events-none ${color}`}>
      <Icon className="h-4 w-4"/>
    </div>
    <textarea
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={3}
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

const ResultBadge=({result})=>{
  const r=(result||"").toLowerCase();

  const cls=r==="pass"
    ?"bg-emerald-100 text-emerald-700 border-emerald-200"
    :r==="fail"
      ?"bg-rose-100 text-rose-700 border-rose-200"
      :"bg-amber-100 text-amber-700 border-amber-200";

  return(
    <span className={`inline-flex items-center px-2 py-0.5 border rounded-full text-xs font-medium ${cls}`}>
      {result||"—"}
    </span>
  );
};

const SensorTypePill=({type})=>{
  const t=(type||"").toLowerCase();

  if(t==="temperaturehumidity"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700 border border-blue-200">
        <ScanLine className="h-3.5 w-3.5"/>
        Temp/Humidity
      </span>
    );
  }

  if(t==="temperature"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-rose-100 text-rose-700 border border-rose-200">
        <ScanLine className="h-3.5 w-3.5"/>
        Temperature
      </span>
    );
  }

  if(t==="humidity"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-cyan-100 text-cyan-700 border border-cyan-200">
        <ScanLine className="h-3.5 w-3.5"/>
        Humidity
      </span>
    );
  }

  if(t==="differentialpressure"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-violet-100 text-violet-700 border border-violet-200">
        <Gauge className="h-3.5 w-3.5"/>
        Differential Pressure
      </span>
    );
  }

  if(t==="temperaturehumiditydifferentialpressure"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700 border border-indigo-200">
        <Gauge className="h-3.5 w-3.5"/>
        Temp/Humidity/DP
      </span>
    );
  }

  return(
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-700 border">
      {type||"—"}
    </span>
  );
};

const fmtDate=(value)=>{
  if(!value) return "—";
  try{
    return new Date(value).toLocaleDateString();
  }catch{
    return value;
  }
};

const getDueState=(nextDueDate)=>{
  if(!nextDueDate) return {label:"No Due Date",cls:"bg-gray-100 text-gray-700 border-gray-200"};

  const today=new Date();
  today.setHours(0,0,0,0);

  const due=new Date(nextDueDate);
  due.setHours(0,0,0,0);

  const diffDays=Math.floor((due.getTime()-today.getTime())/(1000*60*60*24));

  if(diffDays<0){
    return {label:"Overdue",cls:"bg-rose-100 text-rose-700 border-rose-200"};
  }

  if(diffDays<=30){
    return {label:"Due Soon",cls:"bg-amber-100 text-amber-700 border-amber-200"};
  }

  return {label:"In Date",cls:"bg-emerald-100 text-emerald-700 border-emerald-200"};
};

export default function SensorCalibrationRecords(){
  const[plants,setPlants]=useState([]);
  const[subplants,setSubplants]=useState([]);
  const[departments,setDepartments]=useState([]);
  const[areas,setAreas]=useState([]);
  const[rooms,setRooms]=useState([]);
  const[sensors,setSensors]=useState([]);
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
    sensor_uid:"",
    calibration_date:"",
    next_due_date:"",
    certificate_no:"",
    calibrated_by:"",
    standard_used:"",
    observed_value:"",
    reference_value:"",
    offset_found:"",
    result:"Pass",
    attachment_url:"",
    remarks:""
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
        .from("sensor_master")
        .select("*")
        .order("sensor_id",{ascending:true}),
      supabase
        .from("sensor_calibration_records")
        .select("*")
        .order("calibration_date",{ascending:false})
    ])
      .then(([plRes,spRes,dpRes,arRes,rmRes,smRes,crRes])=>{
        if(plRes.error) throw new Error(plRes.error.message);
        if(spRes.error) throw new Error(spRes.error.message);
        if(dpRes.error) throw new Error(dpRes.error.message);
        if(arRes.error) throw new Error(arRes.error.message);
        if(rmRes.error) throw new Error(rmRes.error.message);
        if(smRes.error) throw new Error(smRes.error.message);
        if(crRes.error) throw new Error(crRes.error.message);

        setPlants(plRes.data||[]);
        setSubplants(spRes.data||[]);
        setDepartments(dpRes.data||[]);
        setAreas(arRes.data||[]);
        setRooms(rmRes.data||[]);
        setSensors(smRes.data||[]);
        setRows(crRes.data||[]);
      })
      .finally(()=>setLoading(false));

    await toast.promise(p,{
      loading:"Loading calibration records...",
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

  const sensorsByRoom=useMemo(()=>{
    return form.room_uid ? sensors.filter((s)=>s.room_uid===form.room_uid) : [];
  },[form.room_uid,sensors]);

  useEffect(()=>{
    if(form.sensor_uid){
      const sensor=sensors.find((x)=>x.id===form.sensor_uid);
      if(sensor){
        const room=rooms.find((x)=>x.id===sensor.room_uid);
        if(room){
          setForm((f)=>({
            ...f,
            room_uid:room.id||"",
            area_uid:room.area_uid||"",
            department_uid:room.department_uid||"",
            subplant_uid:room.subplant_uid||"",
            plant_uid:room.plant_uid||""
          }));
        }
      }
    }
  },[form.sensor_uid,sensors,rooms]);

  const enrichedRows=useMemo(()=>{
    return rows.map((r)=>{
      const sensor=sensors.find((x)=>x.id===r.sensor_uid);
      const room=rooms.find((x)=>x.id===sensor?.room_uid);
      const area=areas.find((x)=>x.id===room?.area_uid);
      const dept=departments.find((x)=>x.id===room?.department_uid);
      const sp=subplants.find((x)=>x.id===room?.subplant_uid);
      const pl=plants.find((x)=>x.id===room?.plant_uid);

      return{
        ...r,
        sensor_id:sensor?.sensor_id||"",
        sensor_name:sensor?.sensor_name||"",
        sensor_type:sensor?.sensor_type||"",
        room_id:room?.room_id||"",
        room_name:room?.room_name||"",
        area_id:area?.area_id||"",
        area_name:area?.area_name||"",
        department_id:dept?.department_id||"",
        department_name:dept?.department_name||"",
        subplant_id:sp?.subplant_id||"",
        subplant_name:sp?.subplant_name||"",
        plant_id:pl?.plant_id||"",
        plant_description:pl?.description||"",
        room_uid:room?.id||"",
        area_uid:area?.id||"",
        department_uid:dept?.id||"",
        subplant_uid:sp?.id||"",
        plant_uid:pl?.id||""
      };
    });
  },[rows,sensors,rooms,areas,departments,subplants,plants]);

  const filteredRows=useMemo(()=>{
    if(!search.trim()) return enrichedRows;
    const t=search.toLowerCase();

    return enrichedRows.filter((r)=>
      r.sensor_id?.toLowerCase().includes(t) ||
      r.sensor_name?.toLowerCase().includes(t) ||
      r.room_id?.toLowerCase().includes(t) ||
      r.room_name?.toLowerCase().includes(t) ||
      r.certificate_no?.toLowerCase().includes(t) ||
      r.calibrated_by?.toLowerCase().includes(t) ||
      r.standard_used?.toLowerCase().includes(t) ||
      r.area_name?.toLowerCase().includes(t) ||
      r.department_name?.toLowerCase().includes(t) ||
      r.observed_value?.toLowerCase().includes(t) ||
      r.reference_value?.toLowerCase().includes(t) ||
      r.offset_found?.toLowerCase().includes(t)
    );
  },[search,enrichedRows]);

  function buildPayload(){
    return{
      sensor_uid:form.sensor_uid,
      calibration_date:form.calibration_date||null,
      next_due_date:form.next_due_date||null,
      certificate_no:form.certificate_no||null,
      calibrated_by:form.calibrated_by||null,
      standard_used:form.standard_used||null,
      observed_value:form.observed_value||null,
      reference_value:form.reference_value||null,
      offset_found:form.offset_found||null,
      result:form.result,
      attachment_url:form.attachment_url||null,
      remarks:form.remarks||null
    };
  }

  function validateForm(){
    if(!form.sensor_uid||!form.calibration_date||!form.result){
      toast.error("Sensor, Calibration Date, and Result are required");
      return false;
    }
    return true;
  }

  async function syncSensorDueDate(sensorUid,nextDueDate){
    if(!sensorUid) return;
    const {error}=await supabase
      .from("sensor_master")
      .update({calibration_due_date:nextDueDate||null})
      .eq("id",sensorUid);

    if(error) throw new Error(error.message);
  }

  async function handleSave(e){
    e.preventDefault();
    if(!validateForm()) return;

    setSaving(true);

    try{
      if(!editing){
        const op=supabase
          .from("sensor_calibration_records")
          .insert([buildPayload()])
          .then(async({error})=>{
            if(error) throw new Error(error.message);
            await syncSensorDueDate(form.sensor_uid,form.next_due_date);
            resetForm();
            return fetchAll();
          });

        await toast.promise(op,{
          loading:"Saving calibration record...",
          success:"Calibration record added",
          error:(e)=>e.message
        });
      }else{
        const op=supabase
          .from("sensor_calibration_records")
          .update(buildPayload())
          .eq("id",form.id)
          .then(async({error})=>{
            if(error) throw new Error(error.message);
            await syncSensorDueDate(form.sensor_uid,form.next_due_date);
            resetForm();
            return fetchAll();
          });

        await toast.promise(op,{
          loading:"Updating calibration record...",
          success:"Calibration record updated",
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
      sensor_uid:"",
      calibration_date:"",
      next_due_date:"",
      certificate_no:"",
      calibrated_by:"",
      standard_used:"",
      observed_value:"",
      reference_value:"",
      offset_found:"",
      result:"Pass",
      attachment_url:"",
      remarks:""
    });
    setEditing(false);
  }

  function handleEdit(r){
    setForm({
      id:r.id,
      plant_uid:r.plant_uid||"",
      subplant_uid:r.subplant_uid||"",
      department_uid:r.department_uid||"",
      area_uid:r.area_uid||"",
      room_uid:r.room_uid||"",
      sensor_uid:r.sensor_uid||"",
      calibration_date:r.calibration_date||"",
      next_due_date:r.next_due_date||"",
      certificate_no:r.certificate_no||"",
      calibrated_by:r.calibrated_by||"",
      standard_used:r.standard_used||"",
      observed_value:r.observed_value||"",
      reference_value:r.reference_value||"",
      offset_found:r.offset_found||"",
      result:r.result||"Pass",
      attachment_url:r.attachment_url||"",
      remarks:r.remarks||""
    });
    setEditing(true);
    setActiveTab("manage");
  }

  async function handleDelete(id){
    const op=supabase
      .from("sensor_calibration_records")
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
        <Wrench className="h-5 w-5"/>
        Sensor Calibration Records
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
              onChange={(e)=>setForm((f)=>({...f,plant_uid:e.target.value,subplant_uid:"",department_uid:"",area_uid:"",room_uid:"",sensor_uid:""}))}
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
              onChange={(e)=>setForm((f)=>({...f,subplant_uid:e.target.value,department_uid:"",area_uid:"",room_uid:"",sensor_uid:""}))}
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
              onChange={(e)=>setForm((f)=>({...f,department_uid:e.target.value,area_uid:"",room_uid:"",sensor_uid:""}))}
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
              onChange={(e)=>setForm((f)=>({...f,area_uid:e.target.value,room_uid:"",sensor_uid:""}))}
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

          <div>
            <label className="block text-xs font-medium mb-1">Room</label>
            <IconSelect
              icon={DoorOpen}
              value={form.room_uid}
              onChange={(e)=>setForm((f)=>({...f,room_uid:e.target.value,sensor_uid:""}))}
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

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Sensor</label>
            <IconSelect
              icon={Cpu}
              value={form.sensor_uid}
              onChange={(e)=>setForm({...form,sensor_uid:e.target.value})}
              disabled={!form.room_uid}
              leftColor="text-slate-600"
            >
              <option value="">{form.room_uid?"Select Sensor":"Select a Room first"}</option>
              {sensorsByRoom.map((s)=>(
                <option key={s.id} value={s.id}>
                  {s.sensor_id} - {s.sensor_name}
                </option>
              ))}
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Calibration Date</label>
            <IconInput
              icon={CalendarClock}
              type="date"
              required
              value={form.calibration_date}
              onChange={(e)=>setForm({...form,calibration_date:e.target.value})}
              color="text-amber-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Next Due Date</label>
            <IconInput
              icon={CalendarClock}
              type="date"
              value={form.next_due_date}
              onChange={(e)=>setForm({...form,next_due_date:e.target.value})}
              color="text-amber-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Certificate No</label>
            <IconInput
              icon={FileBadge}
              value={form.certificate_no}
              onChange={(e)=>setForm({...form,certificate_no:e.target.value})}
              placeholder="CAL-2026-001"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Calibrated By</label>
            <IconInput
              icon={BadgeCheck}
              value={form.calibrated_by}
              onChange={(e)=>setForm({...form,calibrated_by:e.target.value})}
              placeholder="QA / External Agency"
              color="text-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Standard Used</label>
            <IconInput
              icon={FileText}
              value={form.standard_used}
              onChange={(e)=>setForm({...form,standard_used:e.target.value})}
              placeholder="Traceable standard / master sensor"
              color="text-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Observed Value</label>
            <IconInput
              icon={Hash}
              value={form.observed_value}
              onChange={(e)=>setForm({...form,observed_value:e.target.value})}
              placeholder="23.1°C / 57%RH / 12 Pa"
              color="text-rose-600"
            />
            <div className="mt-1 text-[11px] text-gray-500">
              You may enter text values such as 12 Pa, 10 Pa, or +2 Pa for DP calibration records.
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Reference Value</label>
            <IconInput
              icon={Hash}
              value={form.reference_value}
              onChange={(e)=>setForm({...form,reference_value:e.target.value})}
              placeholder="23.0°C / 56%RH / 10 Pa"
              color="text-cyan-600"
            />
            <div className="mt-1 text-[11px] text-gray-500">
              Text-based values are acceptable here for GMP-style documentation, including DP entries.
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Offset Found</label>
            <IconInput
              icon={TriangleAlert}
              value={form.offset_found}
              onChange={(e)=>setForm({...form,offset_found:e.target.value})}
              placeholder="+0.1°C / +1%RH / +2 Pa"
              color="text-amber-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Result</label>
            <IconSelect
              icon={form.result==="Pass"?CheckCircle2:form.result==="Fail"?XCircle:TriangleAlert}
              value={form.result}
              onChange={(e)=>setForm({...form,result:e.target.value})}
              leftColor={form.result==="Pass"?"text-emerald-600":form.result==="Fail"?"text-rose-600":"text-amber-600"}
            >
              <option value="Pass">Pass</option>
              <option value="Fail">Fail</option>
              <option value="Conditional">Conditional</option>
            </IconSelect>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Attachment URL</label>
            <IconInput
              icon={Upload}
              value={form.attachment_url}
              onChange={(e)=>setForm({...form,attachment_url:e.target.value})}
              placeholder="Calibration certificate file URL"
              color="text-indigo-600"
            />
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-medium mb-1">Remarks</label>
            <IconTextarea
              icon={FileText}
              value={form.remarks}
              onChange={(e)=>setForm({...form,remarks:e.target.value})}
              placeholder="Any calibration remark, deviation note, or observation..."
            />
          </div>

          <div className="lg:col-span-4 flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded text-sm"
            >
              {saving?<Loader2 className="h-4 w-4 animate-spin"/>:null}
              {editing?"Update":"Add"} Calibration Record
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
                placeholder="Search Sensor / Room / Certificate / Calibrated By"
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
                  <th className="p-2 border text-left">Sensor</th>
                  <th className="p-2 border text-left">Type</th>
                  <th className="p-2 border text-left">Room</th>
                  <th className="p-2 border text-left">Calibration Date</th>
                  <th className="p-2 border text-left">Next Due</th>
                  <th className="p-2 border text-left">Certificate</th>
                  <th className="p-2 border text-left">Result</th>
                  <th className="p-2 border text-left">Due Status</th>
                  <th className="p-2 border text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading?(
                  Array.from({length:6}).map((_,i)=>(
                    <tr key={`sk-${i}`} className="animate-pulse">
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-20"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-44"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-16"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-20"/></td>
                      <td className="p-2 border"><div className="h-7 bg-gray-200 rounded w-28"/></td>
                    </tr>
                  ))
                ):filteredRows.length>0?(
                  filteredRows.map((r)=>{
                    const due=getDueState(r.next_due_date);

                    return(
                      <tr key={r.id}>
                        <td className="p-2 border">
                          <div className="font-medium">{r.sensor_id}</div>
                          <div className="text-xs text-gray-500">{r.sensor_name}</div>
                        </td>
                        <td className="p-2 border">
                          <SensorTypePill type={r.sensor_type}/>
                        </td>
                        <td className="p-2 border">
                          <div className="font-medium">{r.room_id}</div>
                          <div className="text-xs text-gray-500">{r.room_name}</div>
                        </td>
                        <td className="p-2 border">
                          <div>{fmtDate(r.calibration_date)}</div>
                          <div className="text-xs text-gray-500">
                            Obs: {r.observed_value||"—"}
                          </div>
                        </td>
                        <td className="p-2 border">
                          <div>{fmtDate(r.next_due_date)}</div>
                          <div className="text-xs text-gray-500">
                            Ref: {r.reference_value||"—"}
                          </div>
                        </td>
                        <td className="p-2 border">
                          <div>{r.certificate_no||"—"}</div>
                          <div className="text-xs text-gray-500">{r.calibrated_by||"—"}</div>
                          <div className="text-xs text-gray-500">Offset: {r.offset_found||"—"}</div>
                        </td>
                        <td className="p-2 border">
                          <ResultBadge result={r.result}/>
                        </td>
                        <td className="p-2 border">
                          <span className={`inline-flex items-center px-2 py-0.5 border rounded-full text-xs font-medium ${due.cls}`}>
                            {due.label}
                          </span>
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
                    );
                  })
                ):(
                  <tr>
                    <td colSpan={9} className="p-4 text-center text-gray-500">
                      No Calibration Records Found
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