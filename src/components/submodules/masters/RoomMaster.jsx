import {useEffect,useMemo,useState} from "react";
import {v4 as uuidv4} from "uuid";
import toast from "react-hot-toast";
import {
  DoorOpen,
  Hash,
  Tags,
  Building2,
  Factory,
  Layers,
  MapPinned,
  ChevronDown,
  Search,
  CheckCircle2,
  XCircle,
  Loader2,
  Pencil,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  FileText,
  ScanLine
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
  color="text-purple-500"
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

const RoomTypePill=({type})=>{
  const t=(type||"").toLowerCase();

  if(t==="classified room"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700 border border-indigo-200">
        <ShieldCheck className="h-3.5 w-3.5"/>
        Classified Room
      </span>
    );
  }

  if(t==="non-classified room"){
    return(
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-700 border border-amber-200">
        <ShieldAlert className="h-3.5 w-3.5"/>
        Non-Classified Room
      </span>
    );
  }

  return(
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-sky-100 text-sky-700 border border-sky-200">
      <ScanLine className="h-3.5 w-3.5"/>
      Controlled Room
    </span>
  );
};

export default function RoomMaster(){
  const[plants,setPlants]=useState([]);
  const[subplants,setSubplants]=useState([]);
  const[departments,setDepartments]=useState([]);
  const[areas,setAreas]=useState([]);
  const[rows,setRows]=useState([]);

  const[loading,setLoading]=useState(true);
  const[saving,setSaving]=useState(false);

  const[form,setForm]=useState({
    id:null,
    room_id:"",
    room_name:"",
    description:"",
    room_type:"Classified Room",
    cleanroom_class:"ISO 8",
    plant_uid:"",
    subplant_uid:"",
    department_uid:"",
    area_uid:"",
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
      supabase.from("vw_room_master").select("*").order("room_id",{ascending:true})
    ])
      .then(([plRes,spRes,dpRes,arRes,vwRes])=>{
        if(plRes.error) throw new Error(plRes.error.message);
        if(spRes.error) throw new Error(spRes.error.message);
        if(dpRes.error) throw new Error(dpRes.error.message);
        if(arRes.error) throw new Error(arRes.error.message);
        if(vwRes.error) throw new Error(vwRes.error.message);

        setPlants(plRes.data||[]);
        setSubplants(spRes.data||[]);
        setDepartments(dpRes.data||[]);
        setAreas(arRes.data||[]);
        setRows(vwRes.data||[]);
      })
      .finally(()=>setLoading(false));

    await toast.promise(p,{
      loading:"Loading rooms...",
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

  useEffect(()=>{
    if(form.area_uid){
      const area=areas.find((x)=>x.id===form.area_uid);
      if(area){
        setForm((f)=>({
          ...f,
          department_uid:area.department_uid||"",
          subplant_uid:area.subplant_uid||"",
          plant_uid:area.plant_uid||""
        }));
      }
    }
  },[form.area_uid,areas]);

  const filteredRows=useMemo(()=>{
    if(!search.trim()) return rows;
    const t=search.toLowerCase();

    return rows.filter((r)=>
      r.room_name?.toLowerCase().includes(t) ||
      r.room_id?.toLowerCase().includes(t) ||
      r.area_name?.toLowerCase().includes(t) ||
      r.area_id?.toLowerCase().includes(t) ||
      r.department_name?.toLowerCase().includes(t) ||
      r.subplant_name?.toLowerCase().includes(t) ||
      r.plant_id?.toLowerCase().includes(t)
    );
  },[search,rows]);

  async function handleSave(e){
    e.preventDefault();

    if(!form.room_id||!form.room_name||!form.area_uid){
      toast.error("Room ID, Room Name, and Area are required");
      return;
    }

    setSaving(true);

    if(!editing){
      const op=supabase
        .from("room_master")
        .select("id")
        .eq("room_id",form.room_id)
        .eq("area_uid",form.area_uid)
        .maybeSingle()
        .then(({data,error})=>{
          if(error) throw new Error(error.message);
          if(data) throw new Error("Room ID must be unique within the selected Area");
        })
        .then(()=>
          supabase.from("room_master").insert([{
            id:uuidv4(),
            room_id:form.room_id,
            room_name:form.room_name,
            description:form.description||null,
            room_type:form.room_type||null,
            cleanroom_class:form.cleanroom_class||null,
            area_uid:form.area_uid,
            status:form.status
          }])
        )
        .then(({error})=>{
          if(error) throw new Error(error.message);

          setForm({
            id:null,
            room_id:"",
            room_name:"",
            description:"",
            room_type:"Classified Room",
            cleanroom_class:"ISO 8",
            plant_uid:"",
            subplant_uid:"",
            department_uid:"",
            area_uid:"",
            status:"Active"
          });
          setEditing(false);
          return fetchAll();
        });

      await toast.promise(op,{
        loading:"Saving room...",
        success:"Room added",
        error:(e)=>e.message
      });
    }else{
      const op=supabase
        .from("room_master")
        .select("id")
        .eq("room_id",form.room_id)
        .eq("area_uid",form.area_uid)
        .neq("id",form.id)
        .maybeSingle()
        .then(({data,error})=>{
          if(error) throw new Error(error.message);
          if(data) throw new Error("Room ID must be unique within the selected Area");
        })
        .then(()=>
          supabase
            .from("room_master")
            .update({
              room_id:form.room_id,
              room_name:form.room_name,
              description:form.description||null,
              room_type:form.room_type||null,
              cleanroom_class:form.cleanroom_class||null,
              area_uid:form.area_uid,
              status:form.status
            })
            .eq("id",form.id)
        )
        .then(({error})=>{
          if(error) throw new Error(error.message);

          setForm({
            id:null,
            room_id:"",
            room_name:"",
            description:"",
            room_type:"Classified Room",
            cleanroom_class:"ISO 8",
            plant_uid:"",
            subplant_uid:"",
            department_uid:"",
            area_uid:"",
            status:"Active"
          });
          setEditing(false);
          return fetchAll();
        });

      await toast.promise(op,{
        loading:"Updating room...",
        success:"Room updated",
        error:(e)=>e.message
      });
    }

    setSaving(false);
  }

  function handleEdit(r){
    setForm({
      id:r.room_uid,
      room_id:r.room_id,
      room_name:r.room_name,
      description:r.room_description||"",
      room_type:r.room_type||"Classified Room",
      cleanroom_class:r.cleanroom_class||"ISO 8",
      plant_uid:r.plant_uid||"",
      subplant_uid:r.subplant_uid||"",
      department_uid:r.department_uid||"",
      area_uid:r.area_uid||"",
      status:r.room_status||"Active"
    });
    setEditing(true);
    setActiveTab("manage");
  }

  async function handleDelete(id){
    const op=supabase
      .from("room_master")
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
    <div className="p-3 max-w-6xl mx-auto">
      <h2 className="text-lg font-bold mb-3 text-blue-700 flex items-center gap-2">
        <DoorOpen className="h-5 w-5"/>
        Room Master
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
          className="bg-white border p-3 rounded mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Room ID</label>
            <IconInput
              icon={Hash}
              required
              value={form.room_id}
              onChange={(e)=>setForm({...form,room_id:e.target.value})}
              placeholder="ROOM-001"
              color="text-purple-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Room Name</label>
            <IconInput
              icon={Tags}
              required
              value={form.room_name}
              onChange={(e)=>setForm({...form,room_name:e.target.value})}
              placeholder="Blister Packing Room 01"
              color="text-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Room Type</label>
            <IconSelect
              icon={ShieldCheck}
              value={form.room_type}
              onChange={(e)=>setForm({...form,room_type:e.target.value})}
              leftColor="text-indigo-600"
            >
              <option value="Classified Room">Classified Room</option>
              <option value="Non-Classified Room">Non-Classified Room</option>
              <option value="Controlled Room">Controlled Room</option>
            </IconSelect>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Plant</label>
            <IconSelect
              icon={Building2}
              value={form.plant_uid||""}
              onChange={(e)=>setForm((f)=>({...f,plant_uid:e.target.value,subplant_uid:"",department_uid:"",area_uid:""}))}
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
              value={form.subplant_uid||""}
              onChange={(e)=>setForm((f)=>({...f,subplant_uid:e.target.value,department_uid:"",area_uid:""}))}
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
              value={form.department_uid||""}
              onChange={(e)=>setForm((f)=>({...f,department_uid:e.target.value,area_uid:""}))}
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
              value={form.area_uid||""}
              onChange={(e)=>setForm({...form,area_uid:e.target.value})}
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
            <label className="block text-xs font-medium mb-1">Cleanroom Class</label>
            <IconInput
              icon={ScanLine}
              value={form.cleanroom_class}
              onChange={(e)=>setForm({...form,cleanroom_class:e.target.value})}
              placeholder="ISO 8 / Grade D / CNC"
              color="text-sky-600"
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

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-medium mb-1">Description</label>
            <IconTextarea
              icon={FileText}
              value={form.description}
              onChange={(e)=>setForm({...form,description:e.target.value})}
              placeholder="Short description of the room..."
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded text-sm"
            >
              {saving?<Loader2 className="h-4 w-4 animate-spin"/>:null}
              {editing?"Update":"Add"} Room
            </button>

            {editing&&(
              <button
                type="button"
                className="inline-flex items-center gap-2 bg-gray-400 text-white px-3 py-2 rounded text-sm"
                onClick={()=>{
                  setForm({
                    id:null,
                    room_id:"",
                    room_name:"",
                    description:"",
                    room_type:"Classified Room",
                    cleanroom_class:"ISO 8",
                    plant_uid:"",
                    subplant_uid:"",
                    department_uid:"",
                    area_uid:"",
                    status:"Active"
                  });
                  setEditing(false);
                }}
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
                placeholder="Search Room / Area / Dept / SubPlant / Plant"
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
                  <th className="p-2 border text-left">Room ID</th>
                  <th className="p-2 border text-left">Room Name</th>
                  <th className="p-2 border text-left">Type</th>
                  <th className="p-2 border text-left">Class</th>
                  <th className="p-2 border text-left">Area</th>
                  <th className="p-2 border text-left">Department</th>
                  <th className="p-2 border text-left">SubPlant</th>
                  <th className="p-2 border text-left">Plant</th>
                  <th className="p-2 border text-left">Status</th>
                  <th className="p-2 border text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading?(
                  Array.from({length:6}).map((_,i)=>(
                    <tr key={`sk-${i}`} className="animate-pulse">
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-24"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-28"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-20"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-40"/></td>
                      <td className="p-2 border"><div className="h-4 bg-gray-200 rounded w-16"/></td>
                      <td className="p-2 border"><div className="h-7 bg-gray-200 rounded w-28"/></td>
                    </tr>
                  ))
                ):filteredRows.length>0?(
                  filteredRows.map((r)=>(
                    <tr key={r.room_uid}>
                      <td className="p-2 border">{r.room_id}</td>
                      <td className="p-2 border">{r.room_name}</td>
                      <td className="p-2 border">
                        <RoomTypePill type={r.room_type}/>
                      </td>
                      <td className="p-2 border">{r.cleanroom_class||"—"}</td>
                      <td className="p-2 border">
                        {r.area_id} - {r.area_name}
                      </td>
                      <td className="p-2 border">
                        {r.department_id} - {r.department_name}
                      </td>
                      <td className="p-2 border">
                        {r.subplant_id} - {r.subplant_name}
                      </td>
                      <td className="p-2 border">
                        {r.plant_id} - {r.plant_description}
                      </td>
                      <td className="p-2 border">
                        <Badge status={r.room_status}/>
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
                            onClick={()=>handleDelete(r.room_uid)}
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
                    <td colSpan={10} className="p-4 text-center text-gray-500">
                      No Rooms Found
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