import {useEffect,useMemo,useState} from "react";
import toast from "react-hot-toast";
import {
  Cpu,
  Hash,
  Tags,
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
  Wifi,
  Radio,
  CalendarClock,
  ServerCog,
  ScanLine,
  FileText,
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
  color="text-blue-500",
  step,
  min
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
      step={step}
      min={min}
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

const Badge=({status})=>{
  const s=(status||"Active").toLowerCase();

  const cls=s==="active"
    ?"bg-emerald-100 text-emerald-700 border-emerald-200"
    :s==="under calibration"
      ?"bg-amber-100 text-amber-700 border-amber-200"
      :s==="out of service"
        ?"bg-rose-100 text-rose-700 border-rose-200"
        :"bg-gray-100 text-gray-700 border-gray-200";

  return(
    <span className={`inline-flex items-center px-2 py-0.5 border rounded-full text-xs font-medium ${cls}`}>
      {status}
    </span>
  );
};

const CommPill=({type})=>{
  const t=(type||"").toLowerCase();

  if(t==="raspberrypi"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700 border border-indigo-200">
        <ServerCog className="h-3.5 w-3.5"/>
        RaspberryPi
      </span>
    );
  }

  if(t==="wifi"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-sky-100 text-sky-700 border border-sky-200">
        <Wifi className="h-3.5 w-3.5"/>
        WiFi
      </span>
    );
  }

  if(t==="rs485"||t==="modbus"||t==="ethernet"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-cyan-100 text-cyan-700 border border-cyan-200">
        <Radio className="h-3.5 w-3.5"/>
        {type}
      </span>
    );
  }

  return(
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-700 border">
      {type||"—"}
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

export default function SensorMaster(){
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
    sensor_id:"",
    sensor_name:"",
    sensor_type:"TemperatureHumidity",
    manufacturer:"",
    model:"",
    serial_no:"",
    communication_type:"RaspberryPi",
    raspberry_pi_id:"",
    ip_address:"",
    port:"",
    dp_unit:"Pa",
    dp_range_min:"",
    dp_range_max:"",
    installation_point:"",
    room_uid:"",
    plant_uid:"",
    subplant_uid:"",
    department_uid:"",
    area_uid:"",
    calibration_frequency_days:"365",
    calibration_due_date:"",
    status:"Active",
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
        .order("sensor_id",{ascending:true})
    ])
      .then(([plRes,spRes,dpRes,arRes,rmRes,smRes])=>{
        if(plRes.error) throw new Error(plRes.error.message);
        if(spRes.error) throw new Error(spRes.error.message);
        if(dpRes.error) throw new Error(dpRes.error.message);
        if(arRes.error) throw new Error(arRes.error.message);
        if(rmRes.error) throw new Error(rmRes.error.message);
        if(smRes.error) throw new Error(smRes.error.message);

        setPlants(plRes.data||[]);
        setSubplants(spRes.data||[]);
        setDepartments(dpRes.data||[]);
        setAreas(arRes.data||[]);
        setRooms(rmRes.data||[]);
        setRows(smRes.data||[]);
      })
      .finally(()=>setLoading(false));

    await toast.promise(p,{
      loading:"Loading sensors...",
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
      const room=rooms.find((x)=>x.id===r.room_uid);
      const area=areas.find((x)=>x.id===room?.area_uid);
      const dept=departments.find((x)=>x.id===room?.department_uid);
      const sp=subplants.find((x)=>x.id===room?.subplant_uid);
      const pl=plants.find((x)=>x.id===room?.plant_uid);

      return{
        ...r,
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
        plant_uid:pl?.id||"",
        subplant_uid:sp?.id||"",
        department_uid:dept?.id||"",
        area_uid:area?.id||""
      };
    });
  },[rows,rooms,areas,departments,subplants,plants]);

  const filteredRows=useMemo(()=>{
    if(!search.trim()) return enrichedRows;
    const t=search.toLowerCase();

    return enrichedRows.filter((r)=>
      r.sensor_id?.toLowerCase().includes(t) ||
      r.sensor_name?.toLowerCase().includes(t) ||
      r.room_id?.toLowerCase().includes(t) ||
      r.room_name?.toLowerCase().includes(t) ||
      r.area_name?.toLowerCase().includes(t) ||
      r.department_name?.toLowerCase().includes(t) ||
      r.subplant_name?.toLowerCase().includes(t) ||
      r.plant_id?.toLowerCase().includes(t) ||
      r.manufacturer?.toLowerCase().includes(t) ||
      r.model?.toLowerCase().includes(t) ||
      r.serial_no?.toLowerCase().includes(t) ||
      r.installation_point?.toLowerCase().includes(t) ||
      r.dp_unit?.toLowerCase().includes(t)
    );
  },[search,enrichedRows]);

  function buildPayload(){
    return{
      sensor_id:form.sensor_id,
      sensor_name:form.sensor_name,
      sensor_type:form.sensor_type,
      manufacturer:form.manufacturer||null,
      model:form.model||null,
      serial_no:form.serial_no||null,
      communication_type:form.communication_type||null,
      raspberry_pi_id:form.raspberry_pi_id||null,
      ip_address:form.ip_address||null,
      port:form.port||null,
      dp_unit:form.dp_unit||null,
      dp_range_min:form.dp_range_min===""?null:Number(form.dp_range_min),
      dp_range_max:form.dp_range_max===""?null:Number(form.dp_range_max),
      installation_point:form.installation_point||null,
      room_uid:form.room_uid,
      calibration_frequency_days:form.calibration_frequency_days===""?365:Number(form.calibration_frequency_days),
      calibration_due_date:form.calibration_due_date||null,
      status:form.status
    };
  }

  function validateForm(){
    if(!form.sensor_id||!form.sensor_name||!form.room_uid){
      toast.error("Sensor ID, Sensor Name, and Room are required");
      return false;
    }

    if(form.calibration_frequency_days!==""&&Number(form.calibration_frequency_days)<0){
      toast.error("Calibration frequency cannot be negative");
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
          .from("sensor_master")
          .select("id")
          .eq("sensor_id",form.sensor_id)
          .maybeSingle()
          .then(({data,error})=>{
            if(error) throw new Error(error.message);
            if(data) throw new Error("Sensor ID already exists");
          })
          .then(()=>supabase.from("sensor_master").insert([buildPayload()]))
          .then(({error})=>{
            if(error) throw new Error(error.message);
            resetForm();
            return fetchAll();
          });

        await toast.promise(op,{
          loading:"Saving sensor...",
          success:"Sensor added",
          error:(e)=>e.message
        });
      }else{
        const op=supabase
          .from("sensor_master")
          .select("id")
          .eq("sensor_id",form.sensor_id)
          .neq("id",form.id)
          .maybeSingle()
          .then(({data,error})=>{
            if(error) throw new Error(error.message);
            if(data) throw new Error("Sensor ID already exists");
          })
          .then(()=>
            supabase
              .from("sensor_master")
              .update(buildPayload())
              .eq("id",form.id)
          )
          .then(({error})=>{
            if(error) throw new Error(error.message);
            resetForm();
            return fetchAll();
          });

        await toast.promise(op,{
          loading:"Updating sensor...",
          success:"Sensor updated",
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
      sensor_id:"",
      sensor_name:"",
      sensor_type:"TemperatureHumidity",
      manufacturer:"",
      model:"",
      serial_no:"",
      communication_type:"RaspberryPi",
      raspberry_pi_id:"",
      ip_address:"",
      port:"",
      dp_unit:"Pa",
      dp_range_min:"",
      dp_range_max:"",
      installation_point:"",
      room_uid:"",
      plant_uid:"",
      subplant_uid:"",
      department_uid:"",
      area_uid:"",
      calibration_frequency_days:"365",
      calibration_due_date:"",
      status:"Active",
      remarks:""
    });
    setEditing(false);
  }

  function handleEdit(r){
    setForm({
      id:r.id,
      sensor_id:r.sensor_id||"",
      sensor_name:r.sensor_name||"",
      sensor_type:r.sensor_type||"TemperatureHumidity",
      manufacturer:r.manufacturer||"",
      model:r.model||"",
      serial_no:r.serial_no||"",
      communication_type:r.communication_type||"RaspberryPi",
      raspberry_pi_id:r.raspberry_pi_id||"",
      ip_address:r.ip_address||"",
      port:r.port||"",
      dp_unit:r.dp_unit||"Pa",
      dp_range_min:r.dp_range_min??"",
      dp_range_max:r.dp_range_max??"",
      installation_point:r.installation_point||"",
      room_uid:r.room_uid||"",
      plant_uid:r.plant_uid||"",
      subplant_uid:r.subplant_uid||"",
      department_uid:r.department_uid||"",
      area_uid:r.area_uid||"",
      calibration_frequency_days:r.calibration_frequency_days??"365",
      calibration_due_date:r.calibration_due_date||"",
      status:r.status||"Active",
      remarks:""
    });
    setEditing(true);
    setActiveTab("manage");
  }

  async function handleDelete(id){
    const op=supabase
      .from("sensor_master")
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
        <Cpu className="h-5 w-5"/>
        Sensor Master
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
            <label className="block text-xs font-medium mb-1">Sensor ID</label>
            <IconInput
              icon={Hash}
              required
              value={form.sensor_id}
              onChange={(e)=>setForm({...form,sensor_id:e.target.value})}
              placeholder="SNS-TEMP-001"
              color="text-purple-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Sensor Name</label>
            <IconInput
              icon={Tags}
              required
              value={form.sensor_name}
              onChange={(e)=>setForm({...form,sensor_name:e.target.value})}
              placeholder="Blister Packing Sensor 01"
              color="text-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Sensor Type</label>
            <IconSelect
              icon={ScanLine}
              value={form.sensor_type}
              onChange={(e)=>setForm({...form,sensor_type:e.target.value})}
              leftColor="text-sky-600"
            >
              <option value="TemperatureHumidity">TemperatureHumidity</option>
              <option value="Temperature">Temperature</option>
              <option value="Humidity">Humidity</option>
              <option value="DifferentialPressure">DifferentialPressure</option>
              <option value="TemperatureHumidityDifferentialPressure">TemperatureHumidityDifferentialPressure</option>
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Communication Type</label>
            <IconSelect
              icon={Wifi}
              value={form.communication_type}
              onChange={(e)=>setForm({...form,communication_type:e.target.value})}
              leftColor="text-indigo-600"
            >
              <option value="RaspberryPi">RaspberryPi</option>
              <option value="WiFi">WiFi</option>
              <option value="Ethernet">Ethernet</option>
              <option value="Modbus">Modbus</option>
              <option value="RS485">RS485</option>
            </IconSelect>
          </div>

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
            <label className="block text-xs font-medium mb-1">Manufacturer</label>
            <IconInput
              icon={Cpu}
              value={form.manufacturer}
              onChange={(e)=>setForm({...form,manufacturer:e.target.value})}
              placeholder="Testo / Rotronic / Vaisala"
              color="text-slate-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Model</label>
            <IconInput
              icon={Cpu}
              value={form.model}
              onChange={(e)=>setForm({...form,model:e.target.value})}
              placeholder="Model"
              color="text-slate-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Serial No</label>
            <IconInput
              icon={Hash}
              value={form.serial_no}
              onChange={(e)=>setForm({...form,serial_no:e.target.value})}
              placeholder="Serial number"
              color="text-purple-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Raspberry Pi ID</label>
            <IconInput
              icon={ServerCog}
              value={form.raspberry_pi_id}
              onChange={(e)=>setForm({...form,raspberry_pi_id:e.target.value})}
              placeholder="RPI-ENV-001"
              color="text-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">IP Address</label>
            <IconInput
              icon={Wifi}
              value={form.ip_address}
              onChange={(e)=>setForm({...form,ip_address:e.target.value})}
              placeholder="192.168.1.50"
              color="text-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Port</label>
            <IconInput
              icon={Radio}
              value={form.port}
              onChange={(e)=>setForm({...form,port:e.target.value})}
              placeholder="502 / COM1 / ttyUSB0"
              color="text-cyan-600"
            />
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
            <label className="block text-xs font-medium mb-1">DP Range Min</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_range_min}
              onChange={(e)=>setForm({...form,dp_range_min:e.target.value})}
              placeholder="-15"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">DP Range Max</label>
            <IconInput
              icon={Gauge}
              type="number"
              step="0.01"
              value={form.dp_range_max}
              onChange={(e)=>setForm({...form,dp_range_max:e.target.value})}
              placeholder="15"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Installation Point</label>
            <IconInput
              icon={MapPinned}
              value={form.installation_point}
              onChange={(e)=>setForm({...form,installation_point:e.target.value})}
              placeholder="Between corridor and granulation room"
              color="text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Calibration Frequency (Days)</label>
            <IconInput
              icon={CalendarClock}
              type="number"
              value={form.calibration_frequency_days}
              onChange={(e)=>setForm({...form,calibration_frequency_days:e.target.value})}
              placeholder="365"
              color="text-amber-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Calibration Due Date</label>
            <IconInput
              icon={CalendarClock}
              type="date"
              value={form.calibration_due_date}
              onChange={(e)=>setForm({...form,calibration_due_date:e.target.value})}
              color="text-amber-600"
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
              <option value="Under Calibration">Under Calibration</option>
              <option value="Out of Service">Out of Service</option>
            </IconSelect>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-medium mb-1">Remarks</label>
            <IconTextarea
              icon={FileText}
              value={form.remarks}
              onChange={(e)=>setForm({...form,remarks:e.target.value})}
              placeholder="Optional working note for this sensor..."
            />
          </div>

          <div className="lg:col-span-4 flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded text-sm"
            >
              {saving?<Loader2 className="h-4 w-4 animate-spin"/>:null}
              {editing?"Update":"Add"} Sensor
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
                placeholder="Search Sensor / Room / Area / Plant / Serial"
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
                  <th className="p-2 border text-left">Sensor ID</th>
                  <th className="p-2 border text-left">Sensor Name</th>
                  <th className="p-2 border text-left">Type</th>
                  <th className="p-2 border text-left">Communication</th>
                  <th className="p-2 border text-left">Room</th>
                  <th className="p-2 border text-left">Calibration Due</th>
                  <th className="p-2 border text-left">Status</th>
                  <th className="p-2 border text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading?(
                  Array.from({length:6}).map((_,i)=>(
                    <tr key={`sk-${i}`} className="animate-pulse">
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-44"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-28"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-44"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-16"/></td>
                      <td className="p-2 border"><div className="h-7 bg-gray-200 rounded w-28"/></td>
                    </tr>
                  ))
                ):filteredRows.length>0?(
                  filteredRows.map((r)=>(
                    <tr key={r.id}>
                      <td className="p-2 border">{r.sensor_id}</td>
                      <td className="p-2 border">
                        <div className="font-medium">{r.sensor_name}</div>
                        <div className="text-xs text-gray-500">
                          {r.manufacturer||"—"} {r.model?`• ${r.model}`:""}
                        </div>
                        <div className="text-xs text-gray-500">
                          {r.dp_unit||"—"} {r.dp_range_min!=null||r.dp_range_max!=null ? `• Range: ${r.dp_range_min??"—"} to ${r.dp_range_max??"—"}` : ""}
                        </div>
                      </td>
                      <td className="p-2 border">
                        <SensorTypePill type={r.sensor_type}/>
                      </td>
                      <td className="p-2 border">
                        <div className="flex flex-col gap-1">
                          <CommPill type={r.communication_type}/>
                          <div className="text-xs text-gray-500">
                            {r.raspberry_pi_id||r.ip_address||r.port||"—"}
                          </div>
                        </div>
                      </td>
                      <td className="p-2 border">
                        <div className="font-medium">{r.room_id}</div>
                        <div className="text-xs text-gray-500">{r.room_name}</div>
                      </td>
                      <td className="p-2 border">
                        <div>{fmtDate(r.calibration_due_date)}</div>
                        <div className="text-xs text-gray-500">
                          {r.calibration_frequency_days?`${r.calibration_frequency_days} days`:"—"}
                        </div>
                      </td>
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
                    <td colSpan={8} className="p-4 text-center text-gray-500">
                      No Sensors Found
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