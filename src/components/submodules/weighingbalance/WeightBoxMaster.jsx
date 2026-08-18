// src/components/submodules/weighingbalance/WeightBoxMaster.jsx
import React,{useEffect,useMemo,useState,useCallback}from"react";
import toast from"react-hot-toast";
import{
  Box,
  Package,
  Building2,
  MapPin,
  Factory,
  Layers,
  Edit3,
  Trash2,
  Loader2,
  CheckCircle2
}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{markFlowComplete}from"../../../utils/proFlowProgress";

const initialForm={
  id:null,
  weightbox_id:"",
  weightbox_type:"",
  stamping_done_on:"",
  stamping_due_on:"",
  status:"Active",
  plant_uid:"",
  subplant_uid:"",
  department_uid:"",
  area_uid:""
};

const safeTrim=(v)=>String(v??"").trim();
const normRole=(s)=>safeTrim(s).toLowerCase().replace(/\s+/g,"");
const normRight=(s)=>safeTrim(s).toLowerCase();

const isAdminRoleArr=(roles=[])=>{
  const r=(Array.isArray(roles)?roles:[]).map(normRole);
  return r.includes("admin")||r.includes("superadmin")||r.includes("super");
};

const canEditByRights=(rights,moduleKey)=>{
  const arr=rights?.[moduleKey];
  if(!Array.isArray(arr)) return false;
  const r=arr.map(normRight);
  return r.includes("edit")||r.includes("update")||r.includes("delete");
};

const canViewByRights=(rights,moduleKey)=>{
  const arr=rights?.[moduleKey];
  if(!Array.isArray(arr)) return false;
  const r=arr.map(normRight);
  return r.includes("view")||canEditByRights(rights,moduleKey);
};

const MODULE_KEY="weightbox-master";

const WeightBoxMaster=()=>{
  const[rows,setRows]=useState([]);
  const[plants,setPlants]=useState([]);
  const[subplants,setSubplants]=useState([]);
  const[departments,setDepartments]=useState([]);
  const[areas,setAreas]=useState([]);

  const[search,setSearch]=useState("");
  const[loading,setLoading]=useState(true);
  const[activeTab,setActiveTab]=useState("preview");
  const[form,setForm]=useState(initialForm);

  // ✅ RBAC state
  const[canAdminEdit,setCanAdminEdit]=useState(false); // only Admin can edit/delete
  const[canCreate,setCanCreate]=useState(false);       // Pro/learners can add only
  const[userRole,setUserRole]=useState("");

  /* ---------------- RBAC ---------------- */
  const resolveEmployeeId=useCallback(async(user)=>{
    // 1) user_profiles (best)
    try{
      const{data:prof}=await supabase
        .from("user_profiles")
        .select("employee_id")
        .eq("user_id",user.id)
        .maybeSingle();

      const fromProfile=safeTrim(prof?.employee_id);
      if(fromProfile) return fromProfile;
    }catch{}

    // 2) user_management fallback (auth_uid OR email)
    try{
      const{data:um}=await supabase
        .from("user_management")
        .select("employee_id")
        .or(`auth_uid.eq.${user.id},email.eq.${user.email}`)
        .maybeSingle();

      return safeTrim(um?.employee_id);
    }catch{}

    return"";
  },[]);

  const loadRbac=useCallback(async()=>{
    try{
      const{data:{user},error:uErr}=await supabase.auth.getUser();
      if(uErr||!user){
        setCanAdminEdit(false);
        setCanCreate(false);
        setUserRole("");
        setActiveTab("preview");
        return;
      }

      const employeeId=await resolveEmployeeId(user);

      // If we cannot resolve employee_id, safest = viewer
      if(!employeeId){
        setCanAdminEdit(false);
        setCanCreate(false);
        setUserRole("Viewer");
        setActiveTab("preview");
        return;
      }

      const{data:rm,error:rmErr}=await supabase
        .from("role_management")
        .select("role,rights")
        .eq("employee_id",employeeId)
        .maybeSingle();

      if(rmErr||!rm){
        setCanAdminEdit(false);
        setCanCreate(false);
        setUserRole("Viewer");
        setActiveTab("preview");
        return;
      }

      const roles=Array.isArray(rm.role)?rm.role:[];
      const rights=rm.rights||{};

      const adminBypass=isAdminRoleArr(roles);

      // ✅ Only Admin can edit/delete (hard rule)
      const adminEdit=adminBypass;

      // ✅ Pro/learners can add new for training (create-only)
      // Keeping it simple & safe: if user can view this module, they can create (insert only).
      const viewAllowed=adminBypass||canViewByRights(rights,MODULE_KEY);
      const createAllowed=viewAllowed;

      setUserRole(roles.join(", ")||"Viewer");
      setCanAdminEdit(Boolean(adminEdit));
      setCanCreate(Boolean(createAllowed));

      // Preview-first (your current requirement)
      setActiveTab("preview");
    }catch{
      setCanAdminEdit(false);
      setCanCreate(false);
      setUserRole("Viewer");
      setActiveTab("preview");
    }
  },[resolveEmployeeId]);

  /* ---------------- Loaders ---------------- */
  const loadList=useCallback(async()=>{
    setLoading(true);
    const{data,error}=await supabase
      .from("public_vw_weightbox")
      .select(`
        id,
        weightbox_id,
        weightbox_type,
        stamping_done_on,
        stamping_due_on,
        status,
        plant_uid,
        subplant_uid,
        department_uid,
        area_uid,
        plant_name,
        subplant_name,
        department_name,
        area_name
      `)
      .order("weightbox_id",{ascending:true});

    if(error){
      toast.error("❌ Failed to load: "+error.message);
      setRows([]);
    }else{
      setRows(data||[]);
    }
    setLoading(false);
  },[]);

  const loadPlants=useCallback(async()=>{
    const{data,error}=await supabase
      .from("plant_master")
      .select("id,plant_id,description")
      .order("plant_id",{ascending:true});

    if(error){
      toast.error("Failed to load plants");
      setPlants([]);
    }else{
      setPlants(data||[]);
    }
  },[]);

  useEffect(()=>{
    loadRbac();
    loadList();
    loadPlants();
  },[loadRbac,loadList,loadPlants]);

  /* ---------------- Cascading dropdowns ---------------- */
  const onPlantChange=async(e)=>{
    const plant_uid=e.target.value;
    setForm({...form,plant_uid,subplant_uid:"",department_uid:"",area_uid:""});
    setSubplants([]);
    setDepartments([]);
    setAreas([]);
    if(!plant_uid) return;

    const{data,error}=await supabase
      .from("subplant_master")
      .select("id,subplant_id,subplant_name")
      .eq("plant_uid",plant_uid)
      .order("subplant_id",{ascending:true});

    if(error) toast.error("Failed to load subplants");
    setSubplants(data||[]);
  };

  const onSubplantChange=async(e)=>{
    const subplant_uid=e.target.value;
    setForm({...form,subplant_uid,department_uid:"",area_uid:""});
    setDepartments([]);
    setAreas([]);
    if(!subplant_uid) return;

    const{data,error}=await supabase
      .from("department_master")
      .select("id,department_id,department_name")
      .eq("subplant_uid",subplant_uid)
      .order("department_id",{ascending:true});

    if(error) toast.error("Failed to load departments");
    setDepartments(data||[]);
  };

  const onDepartmentChange=async(e)=>{
    const department_uid=e.target.value;
    setForm({...form,department_uid,area_uid:""});
    setAreas([]);
    if(!department_uid) return;

    const{data,error}=await supabase
      .from("area_master")
      .select("id,area_id,area_name")
      .eq("department_uid",department_uid)
      .order("area_id",{ascending:true});

    if(error) toast.error("Failed to load areas");
    setAreas(data||[]);
  };

  /* ---------------- CRUD ---------------- */
  const onEdit=async(wb)=>{
    if(!canAdminEdit){
      toast.error("Only Admin can edit existing weight boxes.");
      return;
    }

    setActiveTab("manage");
    setForm({
      id:wb.id,
      weightbox_id:wb.weightbox_id||"",
      weightbox_type:wb.weightbox_type||"",
      stamping_done_on:wb.stamping_done_on?wb.stamping_done_on.slice(0,10):"",
      stamping_due_on:wb.stamping_due_on?wb.stamping_due_on.slice(0,10):"",
      status:wb.status||"Active",
      plant_uid:wb.plant_uid||"",
      subplant_uid:wb.subplant_uid||"",
      department_uid:wb.department_uid||"",
      area_uid:wb.area_uid||""
    });

    // Preload cascades
    if(wb.plant_uid){
      const{data:sp}=await supabase
        .from("subplant_master")
        .select("id,subplant_id,subplant_name")
        .eq("plant_uid",wb.plant_uid)
        .order("subplant_id",{ascending:true});
      setSubplants(sp||[]);
    }
    if(wb.subplant_uid){
      const{data:d}=await supabase
        .from("department_master")
        .select("id,department_id,department_name")
        .eq("subplant_uid",wb.subplant_uid)
        .order("department_id",{ascending:true});
      setDepartments(d||[]);
    }
    if(wb.department_uid){
      const{data:a}=await supabase
        .from("area_master")
        .select("id,area_id,area_name")
        .eq("department_uid",wb.department_uid)
        .order("area_id",{ascending:true});
      setAreas(a||[]);
    }
  };

  const onSave=async()=>{
    // Update is Admin-only
    if(form.id&&!canAdminEdit){
      toast.error("Only Admin can update existing weight boxes.");
      return;
    }
    // Insert is allowed for learning (create-only)
    if(!form.id&&!canCreate){
      toast.error("You do not have access to create weight boxes.");
      return;
    }

    if(!form.weightbox_id||!form.weightbox_type||!form.area_uid){
      toast.error("Weight Box ID, Type, and Area are required");
      return;
    }
    if(!form.department_uid||!form.subplant_uid||!form.plant_uid){
      toast.error("Select Plant → Subplant → Department → Area");
      return;
    }

    const payload={
      weightbox_id:safeTrim(form.weightbox_id),
      weightbox_type:form.weightbox_type,
      stamping_done_on:form.stamping_done_on||null,
      stamping_due_on:form.stamping_due_on||null,
      status:form.status||"Active",
      plant_uid:form.plant_uid,
      subplant_uid:form.subplant_uid,
      department_uid:form.department_uid,
      area_uid:form.area_uid
    };

    let res;
    if(form.id){
      res=await supabase
        .from("weightbox_master")
        .update(payload)
        .eq("id",form.id)
        .select()
        .single();
    }else{
      res=await supabase
        .from("weightbox_master")
        .insert(payload)
        .select()
        .single();
    }

    if(res.error){
      toast.error("❌ Save failed: "+res.error.message);
      return;
    }

    toast.success(form.id?"✅ Updated":"✅ Added");
    setForm(initialForm);
    await loadList();
    setActiveTab("preview");
  };

  const onDelete=async(id)=>{
    if(!canAdminEdit){
      toast.error("Only Admin can delete weight boxes.");
      return;
    }

    if(!window.confirm("Delete this weight box?")) return;

    const{error}=await supabase
      .from("weightbox_master")
      .delete()
      .eq("id",id);

    if(error){
      toast.error("❌ Delete failed: "+error.message);
      return;
    }

    toast.success("🗑️ Deleted");
    await loadList();
  };

  /* ---------------- Search filter ---------------- */
  const filtered=useMemo(()=>{
    const q=(search||"").toLowerCase();
    return rows.filter((w)=>(
      (w.weightbox_id||"").toLowerCase().includes(q)||
      (w.weightbox_type||"").toLowerCase().includes(q)||
      (w.plant_name||"").toLowerCase().includes(q)||
      (w.subplant_name||"").toLowerCase().includes(q)||
      (w.department_name||"").toLowerCase().includes(q)||
      (w.area_name||"").toLowerCase().includes(q)
    ));
  },[rows,search]);

  /* ---------------- Render ---------------- */
  return(
    <div className="p-3 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-3 mb-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Package className="text-purple-600"/>
          Standard Weight Box Master
        </h2>

        <div className="text-xs text-gray-600">
          <div><span className="font-semibold">Role:</span> {userRole||"-"}</div>
          <div>
            <span className="font-semibold">Mode:</span>{" "}
            {canAdminEdit?"Admin Edit":(canCreate?"Create Only":"View")}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-4">
        {(canCreate||canAdminEdit)&&(
          <button
            onClick={()=>{
              setForm(initialForm);
              setActiveTab("manage");
            }}
            className={`px-3 py-1 rounded ${activeTab==="manage"?"bg-blue-600 text-white":"bg-gray-200"}`}
            title={canAdminEdit?"Add / Update":"Add (learning mode)"}
          >
            {canAdminEdit?"Manage":"Add New"}
          </button>
        )}

        <button
          onClick={()=>setActiveTab("preview")}
          className={`px-3 py-1 rounded ${activeTab==="preview"?"bg-blue-600 text-white":"bg-gray-200"}`}
        >
          Preview All
        </button>
      </div>

      {/* Manage Tab (create-only for Pro; update only for Admin via guards) */}
      {(canCreate||canAdminEdit)&&activeTab==="manage"&&(
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            {/* Weight Box ID */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <Box size={14} className="text-purple-600"/>
                Weight Box ID
              </span>
              <input
                value={form.weightbox_id}
                onChange={(e)=>setForm({...form,weightbox_id:e.target.value})}
                className="border p-1 rounded"
              />
            </label>

            {/* Weight Box Type */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <Layers size={14} className="text-blue-600"/>
                Weight Box Type
              </span>
              <select
                value={form.weightbox_type}
                onChange={(e)=>setForm({...form,weightbox_type:e.target.value})}
                className="border p-1 rounded"
              >
                <option value="">Select Type</option>
                <option value="SS Weight Box">SS Weight Box</option>
                <option value="Analytical Weight Box">Analytical Weight Box</option>
              </select>
            </label>

            {/* Status */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <CheckCircle2 size={14} className="text-emerald-600"/>
                Status
              </span>
              <select
                value={form.status}
                onChange={(e)=>setForm({...form,status:e.target.value})}
                className="border p-1 rounded"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>

            {/* Stamped On */}
            <label className="flex flex-col text-sm font-semibold">
              Stamped On
              <input
                type="date"
                value={form.stamping_done_on}
                onChange={(e)=>setForm({...form,stamping_done_on:e.target.value})}
                className="border p-1 rounded"
              />
            </label>

            {/* Due On */}
            <label className="flex flex-col text-sm font-semibold">
              Due On
              <input
                type="date"
                value={form.stamping_due_on}
                onChange={(e)=>setForm({...form,stamping_due_on:e.target.value})}
                className="border p-1 rounded"
              />
            </label>

            {/* Plant */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <Building2 size={14} className="text-green-600"/>
                Plant
              </span>
              <select
                value={form.plant_uid}
                onChange={onPlantChange}
                className="border p-1 rounded"
              >
                <option value="">Select Plant</option>
                {plants.map((p)=>(
                  <option key={p.id} value={p.id}>
                    {p.plant_id} - {p.description}
                  </option>
                ))}
              </select>
            </label>

            {/* SubPlant */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <Factory size={14} className="text-indigo-600"/>
                SubPlant
              </span>
              <select
                value={form.subplant_uid}
                onChange={onSubplantChange}
                className="border p-1 rounded"
              >
                <option value="">Select SubPlant</option>
                {subplants.map((sp)=>(
                  <option key={sp.id} value={sp.id}>
                    {sp.subplant_id} - {sp.subplant_name}
                  </option>
                ))}
              </select>
            </label>

            {/* Department */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <Box size={14} className="text-orange-600"/>
                Department
              </span>
              <select
                value={form.department_uid}
                onChange={onDepartmentChange}
                className="border p-1 rounded"
              >
                <option value="">Select Department</option>
                {departments.map((d)=>(
                  <option key={d.id} value={d.id}>
                    {d.department_id} - {d.department_name}
                  </option>
                ))}
              </select>
            </label>

            {/* Area */}
            <label className="flex flex-col text-sm font-semibold">
              <span className="flex items-center gap-1">
                <MapPin size={14} className="text-red-600"/>
                Area
              </span>
              <select
                value={form.area_uid}
                onChange={(e)=>setForm({...form,area_uid:e.target.value})}
                className="border p-1 rounded"
              >
                <option value="">Select Area</option>
                {areas.map((a)=>(
                  <option key={a.id} value={a.id}>
                    {a.area_id} - {a.area_name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onSave}
              className="bg-blue-600 text-white px-3 py-1 rounded"
            >
              {form.id?"Update":"Add"} Weight Box
            </button>

            {form.id&&canAdminEdit&&(
              <button
                type="button"
                onClick={()=>setForm(initialForm)}
                className="bg-gray-400 text-white px-3 py-1 rounded"
              >
                Cancel
              </button>
            )}
          </div>

          {!canAdminEdit?(
            <div className="mt-2 text-[12px] text-slate-600">
              Learning mode: you can add new Weight Boxes, but you cannot edit or delete existing records.
            </div>
          ):null}
        </>
      )}

      {/* Preview Tab */}
      {activeTab==="preview"&&(
        <div className="overflow-x-auto">
          <div className="flex items-center gap-2 mb-3">
            <input
              placeholder="Search"
              value={search}
              onChange={(e)=>setSearch(e.target.value)}
              className="border p-1 rounded text-sm w-full sm:w-1/3"
            />

            <button
              type="button"
              onClick={()=>markFlowComplete({flowKey:"weighing-balance",stepId:"weightbox-master"})}
              className="bg-blue-600 text-white px-3 py-1 rounded text-sm"
              title="Mark this step as completed"
            >
              Complete Step
            </button>

            {loading&&(
              <span className="flex items-center gap-2 text-gray-500">
                <Loader2 className="animate-spin"/>
                Loading weight boxes...
              </span>
            )}
          </div>

          {!loading&&(
            <table className="w-full border text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border p-1">ID</th>
                  <th className="border p-1">Type</th>
                  <th className="border p-1">Plant</th>
                  <th className="border p-1">Subplant</th>
                  <th className="border p-1">Department</th>
                  <th className="border p-1">Area</th>
                  <th className="border p-1">Stamped On</th>
                  <th className="border p-1">Due On</th>
                  <th className="border p-1">Status</th>
                  {canAdminEdit&&<th className="border p-1">Actions</th>}
                </tr>
              </thead>

              <tbody>
                {filtered.map((wb)=>(
                  <tr key={wb.id}>
                    <td className="border p-1">{wb.weightbox_id}</td>
                    <td className="border p-1">{wb.weightbox_type}</td>
                    <td className="border p-1">{wb.plant_name}</td>
                    <td className="border p-1">{wb.subplant_name}</td>
                    <td className="border p-1">{wb.department_name}</td>
                    <td className="border p-1">{wb.area_name}</td>
                    <td className="border p-1">{wb.stamping_done_on?.slice(0,10)}</td>
                    <td className="border p-1">{wb.stamping_due_on?.slice(0,10)}</td>
                    <td className="border p-1">
                      <span className={`px-2 py-0.5 rounded text-xs ${wb.status==="Active"?"bg-green-200 text-green-800":"bg-red-200 text-red-800"}`}>
                        {wb.status}
                      </span>
                    </td>

                    {canAdminEdit&&(
                      <td className="border p-1">
                        <div className="flex gap-1">
                          <button
                            onClick={()=>onEdit(wb)}
                            className="bg-yellow-500 text-white p-1 rounded"
                            title="Edit"
                            aria-label="Edit"
                          >
                            <Edit3 size={14}/>
                          </button>
                          <button
                            onClick={()=>onDelete(wb.id)}
                            className="bg-red-500 text-white p-1 rounded"
                            title="Delete"
                            aria-label="Delete"
                          >
                            <Trash2 size={14}/>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}

                {!filtered.length&&(
                  <tr>
                    <td colSpan={canAdminEdit?10:9} className="text-center p-3 text-gray-500">
                      No records found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};

export default WeightBoxMaster;