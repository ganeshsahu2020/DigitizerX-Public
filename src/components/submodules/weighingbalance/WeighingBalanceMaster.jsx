// ✅ File: src/components/submodules/weighingbalance/WeighingBalanceMaster.jsx
import React,{useCallback,useEffect,useMemo,useState}from"react";
import toast from"react-hot-toast";
import{Box,Search}from"lucide-react";

import{supabase}from"../../../utils/supabaseClient";
import{useUOM}from"../../../contexts/UOMContext";
import UOMDropdown from"../../common/UOMDropdown";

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

const MODULE_KEY="weighing-modules";

const formatWithLeastCountDigits=(value,digits)=>{
  const n=parseFloat(value);
  return isNaN(n)?"-":n.toFixed(parseInt(digits||0));
};

/* 🔎 Helper to compute Due / Overdue status based on stamping_due_on vs today */
const getDueStatus=(dueValue)=>{
  if(!dueValue) return{label:"No due date",variant:"muted"};
  const d=new Date(dueValue);
  if(Number.isNaN(d.getTime())) return{label:"Invalid date",variant:"muted"};

  const today=new Date();
  today.setHours(0,0,0,0);
  d.setHours(0,0,0,0);

  const diffDays=Math.round((d.getTime()-today.getTime())/(1000*60*60*24));

  if(diffDays<0) return{label:"Overdue",variant:"overdue"};
  if(diffDays<=30) return{label:"Due soon",variant:"soon"};
  return{label:"On track",variant:"ok"};
};

const dueBadgeClass=(variant)=>{
  const base="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold";
  if(variant==="overdue"){
    return`${base} bg-rose-100 text-rose-700 border-rose-300`;
  }
  if(variant==="soon"){
    return`${base} bg-amber-100 text-amber-700 border-amber-300`;
  }
  if(variant==="ok"){
    return`${base} bg-emerald-100 text-emerald-700 border-emerald-300`;
  }
  return`${base} bg-slate-100 text-slate-600 border-slate-300`;
};

const WeighingBalanceMaster=()=>{
  const{uoms}=useUOM();

  const[balances,setBalances]=useState([]);
  const[plants,setPlants]=useState([]);
  const[subplants,setSubplants]=useState([]);
  const[departments,setDepartments]=useState([]);
  const[areas,setAreas]=useState([]);

  const[loading,setLoading]=useState(true);
  const[search,setSearch]=useState("");
  const[activeTab,setActiveTab]=useState("preview");
  const[selectedBalance,setSelectedBalance]=useState(null);

  // ✅ RBAC state (Admin-only edit/delete; Pro can create)
  const[canAdminEdit,setCanAdminEdit]=useState(false);
  const[canCreate,setCanCreate]=useState(false);
  const[userRole,setUserRole]=useState("");

  const[form,setForm]=useState({
    id:null,
    balance_id:"",
    description:"",
    balance_type:"",
    plant_uid:"",
    subplant_uid:"",
    department_uid:"",
    area_uid:"",
    ip_address:"",
    port_no:"",
    uom:"Kg",
    capacity:"",
    make:"",
    model:"",
    least_count:"",
    least_count_percent:"",
    least_count_digits:"",
    min_operating_capacity:"",
    max_operating_capacity:"",
    stamping_done_on:"",
    stamping_due_on:"",
    readability:"",
    status:"Active"
  });

  const resetForm=()=>setForm({
    id:null,
    balance_id:"",
    description:"",
    balance_type:"",
    plant_uid:"",
    subplant_uid:"",
    department_uid:"",
    area_uid:"",
    ip_address:"",
    port_no:"",
    uom:"Kg",
    capacity:"",
    make:"",
    model:"",
    least_count:"",
    least_count_percent:"",
    least_count_digits:"",
    min_operating_capacity:"",
    max_operating_capacity:"",
    stamping_done_on:"",
    stamping_due_on:"",
    readability:"",
    status:"Active"
  });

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

      // ✅ Pro/learners can add only (create)
      // Simple rule: if they can view the module, allow create.
      const viewAllowed=adminBypass||canViewByRights(rights,MODULE_KEY);
      const createAllowed=viewAllowed;

      setUserRole(roles.join(", ")||"Viewer");
      setCanAdminEdit(Boolean(adminEdit));
      setCanCreate(Boolean(createAllowed));

      // Preview-first (consistent with other masters)
      setActiveTab("preview");
    }catch{
      setCanAdminEdit(false);
      setCanCreate(false);
      setUserRole("Viewer");
      setActiveTab("preview");
    }
  },[resolveEmployeeId]);

  useEffect(()=>{
    loadRbac();
    loadDropdowns();
    loadBalances();

    const subscription=supabase
      .channel("weighing_balance_changes")
      .on(
        "postgres_changes",
        {event:"*",schema:"public",table:"weighing_balance_master"},
        ()=>loadBalances()
      )
      .subscribe();

    return()=>supabase.removeChannel(subscription);
  },[loadRbac]);

  const loadDropdowns=async()=>{
    try{
      const[p,sp,d,a]=await Promise.all([
        supabase.from("plant_master").select("id, plant_id, description"),
        supabase.from("subplant_master").select("id, subplant_id, subplant_name, plant_uid"),
        supabase.from("department_master").select("id, department_id, department_name, subplant_uid"),
        supabase.from("area_master").select("id, area_id, area_name, department_uid")
      ]);

      if(p.error) throw p.error;
      if(sp.error) throw sp.error;
      if(d.error) throw d.error;
      if(a.error) throw a.error;

      setPlants(p.data||[]);
      setSubplants(sp.data||[]);
      setDepartments(d.data||[]);
      setAreas(a.data||[]);
    }catch(error){
      console.error("Load dropdowns error:",error);
      toast.error("Failed to load dropdown data");
    }
  };

  const loadBalances=async()=>{
    setLoading(true);
    try{
      const{data,error}=await supabase
        .from("vw_weighing_balance_master")
        .select("*")
        .order("balance_id");

      if(error) throw error;
      setBalances(data||[]);
    }catch(error){
      console.error("Load balances error:",error);
      toast.error("Failed to load balances");
    }finally{
      setLoading(false);
    }
  };

  const handleSave=async()=>{
    // ✅ Update is Admin-only
    if(form.id&&!canAdminEdit){
      toast.error("Only Admin can update existing balances.");
      return;
    }
    // ✅ Insert is allowed for Pro/learners (create-only)
    if(!form.id&&!canCreate){
      toast.error("You do not have access to add balances.");
      return;
    }

    if(!form.balance_id||!form.description){
      toast.error("Balance ID and Description are required");
      return;
    }
    if(!form.plant_uid||!form.subplant_uid||!form.uom){
      toast.error("Plant, Subplant, and UOM are required");
      return;
    }

    const isValidPlant=plants.some((p)=>p.id===form.plant_uid);
    const isValidSubplant=subplants.some((sp)=>sp.id===form.subplant_uid&&sp.plant_uid===form.plant_uid);
    if(!isValidPlant||!isValidSubplant){
      toast.error("Invalid Plant or Subplant selected");
      return;
    }

    const payload={
      balance_id:form.balance_id,
      description:form.description,
      balance_type:form.balance_type||null,
      plant_uid:form.plant_uid||null,
      subplant_uid:form.subplant_uid||null,
      department_uid:form.department_uid||null,
      area_uid:form.area_uid||null,
      ip_address:form.ip_address||null,
      port_no:form.port_no||null,
      uom:form.uom||null,
      capacity:form.capacity?parseFloat(form.capacity):null,
      make:form.make||null,
      model:form.model||null,
      least_count:form.least_count?parseFloat(form.least_count):null,
      least_count_percent:form.least_count_percent?parseFloat(form.least_count_percent):null,
      least_count_digits:form.least_count_digits?parseInt(form.least_count_digits):null,
      min_operating_capacity:form.min_operating_capacity?parseFloat(form.min_operating_capacity):null,
      max_operating_capacity:form.max_operating_capacity?parseFloat(form.max_operating_capacity):null,
      stamping_done_on:form.stamping_done_on||null,
      stamping_due_on:form.stamping_due_on||null,
      readability:form.readability||null,
      status:form.status||"Active"
    };
    if(form.id) payload.id=form.id;

    try{
      const{data,error}=await supabase
        .from("weighing_balance_master")
        .upsert([payload],{onConflict:"id"})
        .select()
        .single();

      if(error) throw error;

      resetForm();
      setSearch("");
      setSelectedBalance(null);

      setBalances((prev)=>(
        form.id
          ? prev.map((b)=>(b.id===data.id?{...b,...data}:b))
          : [...prev,data]
      ));

      toast.success(form.id?"✅ Balance updated":"✅ Balance added");
      await loadBalances();
      setActiveTab("preview");
    }catch(error){
      console.error("Save error:",error);
      toast.error(`❌ Save failed: ${error.message}`);
    }
  };

  const handleEdit=(bal)=>{
    if(!canAdminEdit){
      toast.error("Only Admin can edit existing balances.");
      return;
    }

    setActiveTab("manage");
    setForm({
      id:bal.id,
      balance_id:bal.balance_id||"",
      description:bal.description||"",
      balance_type:bal.balance_type||"",
      plant_uid:bal.plant_uid||"",
      subplant_uid:bal.subplant_uid||"",
      department_uid:bal.department_uid||"",
      area_uid:bal.area_uid||"",
      ip_address:bal.ip_address||"",
      port_no:bal.port_no||"",
      uom:bal.uom||"Kg",
      capacity:bal.capacity||"",
      make:bal.make||"",
      model:bal.model||"",
      least_count:bal.least_count||"",
      least_count_percent:bal.least_count_percent||"",
      least_count_digits:bal.least_count_digits||"",
      min_operating_capacity:bal.min_operating_capacity||"",
      max_operating_capacity:bal.max_operating_capacity||"",
      stamping_done_on:bal.stamping_done_on?.slice(0,10)||"",
      stamping_due_on:bal.stamping_due_on?.slice(0,10)||"",
      readability:bal.readability||"",
      status:bal.status||"Active"
    });
  };

  const handleDelete=(id)=>{
    if(!canAdminEdit){
      toast.error("Only Admin can delete balances.");
      return;
    }

    toast
      .promise(
        supabase.from("weighing_balance_master").delete().eq("id",id),
        {loading:"Deleting...",success:"🗑️ Deleted",error:"❌ Delete failed"}
      )
      .then(()=>loadBalances());
  };

  const filteredBalances=useMemo(()=>{
    const q=(search||"").toLowerCase();
    return (balances||[]).filter((b)=>(
      (!selectedBalance||b.id===selectedBalance)&&(
        b.balance_id?.toLowerCase().includes(q)||
        b.description?.toLowerCase().includes(q)||
        (b.plant_name||"").toLowerCase().includes(q)||
        (b.subplant_name||"").toLowerCase().includes(q)||
        (b.department_name||"").toLowerCase().includes(q)||
        (b.area_name||"").toLowerCase().includes(q)
      )
    ));
  },[balances,search,selectedBalance]);

  const Row=({label,value})=>(
    <div className="flex flex-col">
      <span className="text-gray-500 font-medium">{label}</span>
      <span className="text-gray-800">{value||"-"}</span>
    </div>
  );

  const renderInput=(key)=>{
    const commonProps={
      className:"border p-1 rounded",
      value:form[key]||"",
      onChange:(e)=>setForm({...form,[key]:e.target.value})
    };

    if(key==="plant_uid")
      return(
        <select
          {...commonProps}
          onChange={(e)=>setForm({
            ...form,
            plant_uid:e.target.value,
            subplant_uid:"",
            department_uid:"",
            area_uid:""
          })}
        >
          <option value="">Select Plant</option>
          {plants.map((p)=>(
            <option key={p.id} value={p.id}>
              {p.plant_id} - {p.description}
            </option>
          ))}
        </select>
      );

    if(key==="subplant_uid")
      return(
        <select
          {...commonProps}
          onChange={(e)=>setForm({
            ...form,
            subplant_uid:e.target.value,
            department_uid:"",
            area_uid:""
          })}
        >
          <option value="">Select Subplant</option>
          {subplants
            .filter((sp)=>sp.plant_uid===form.plant_uid)
            .map((sp)=>(
              <option key={sp.id} value={sp.id}>
                {sp.subplant_id} - {sp.subplant_name}
              </option>
            ))}
        </select>
      );

    if(key==="department_uid")
      return(
        <select
          {...commonProps}
          onChange={(e)=>setForm({
            ...form,
            department_uid:e.target.value,
            area_uid:""
          })}
        >
          <option value="">Select Department</option>
          {departments
            .filter((dep)=>dep.subplant_uid===form.subplant_uid)
            .map((dep)=>(
              <option key={dep.id} value={dep.id}>
                {dep.department_id} - {dep.department_name}
              </option>
            ))}
        </select>
      );

    if(key==="area_uid")
      return(
        <select {...commonProps}>
          <option value="">Select Area</option>
          {areas
            .filter((area)=>area.department_uid===form.department_uid)
            .map((area)=>(
              <option key={area.id} value={area.id}>
                {area.area_id} - {area.area_name}
              </option>
            ))}
        </select>
      );

    if(key==="uom")
      return(
        <UOMDropdown
          value={form.uom}
          onChange={(value)=>setForm({...form,uom:value})}
          className="border p-1 rounded"
        />
      );

    if(key==="stamping_done_on"||key==="stamping_due_on")
      return <input type="date" {...commonProps}/>;

    if(key==="status")
      return(
        <select {...commonProps}>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      );

    return(
      <input
        type="text"
        placeholder={(()=>{
          switch(key){
            case"balance_id":
              return"e.g. BAL-001";
            case"description":
              return"1 Kg Weighing Balance";
            case"capacity":
              return"e.g. 1";
            case"ip_address":
              return"Enter ip_address";
            case"port_no":
              return"Enter port_no";
            case"make":
              return"Mettler";
            case"model":
              return"XPR";
            default:
              return`Enter ${key}`;
          }
        })()}
        {...commonProps}
      />
    );
  };

  return(
    <div className="p-3 max-w-7xl mx-auto">
      <div className="flex items-start justify-between gap-3 mb-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Box className="text-blue-600"/> Weighing Balance Master
        </h2>

        <div className="text-xs text-gray-600">
          <div><span className="font-semibold">Role:</span> {userRole||"-"}</div>
          <div>
            <span className="font-semibold">Mode:</span>{" "}
            {canAdminEdit?"Admin Edit/Delete":(canCreate?"Create Only":"View")}
          </div>
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        {(canCreate||canAdminEdit)&&(
          <button
            onClick={()=>{
              resetForm();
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

      {(canCreate||canAdminEdit)&&activeTab==="manage"&&(
        <div className="p-3 border rounded bg-gray-50 shadow-inner">
          <h3 className="text-sm font-medium mb-2 text-gray-700">Balance Entry Form</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {Object.keys(form)
              .filter((key)=>key!=="id")
              .map((key)=>(
                <label key={key} className="flex flex-col text-sm">
                  <span className="font-semibold">
                    {key.replace(/_/g," ").replace(/\b\w/g,(l)=>l.toUpperCase())}
                  </span>
                  {renderInput(key)}
                </label>
              ))}
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={handleSave}
              className="bg-blue-600 text-white px-4 py-1.5 rounded"
            >
              {form.id?"Update":"Add"} Balance
            </button>

            {form.id&&canAdminEdit&&(
              <button
                type="button"
                onClick={()=>{
                  resetForm();
                  setActiveTab("preview");
                }}
                className="bg-gray-400 text-white px-4 py-1.5 rounded"
              >
                Cancel
              </button>
            )}
          </div>

          {!canAdminEdit?(
            <div className="mt-2 text-[12px] text-slate-600">
              Learning mode: you can add new balances, but you cannot edit or delete existing records.
            </div>
          ):null}
        </div>
      )}

      {activeTab==="preview"&&(
        <div className="overflow-x-auto">
          <div className="flex flex-col gap-2 mb-3">
            <label className="text-sm font-medium flex items-center gap-1">
              <Search size={16}/> Select Balance
            </label>
            <select
              className="border p-1 rounded text-sm w-full max-w-md"
              value={selectedBalance||""}
              onChange={(e)=>{
                const value=e.target.value;
                setSelectedBalance(value||null);
                setSearch(value?balances.find((b)=>b.id===value)?.balance_id||"":"");
              }}
            >
              <option value="">-- Search by Balance --</option>
              {balances.map((b)=>(
                <option key={b.id} value={b.id}>
                  {b.balance_id} - {b.description}
                </option>
              ))}
            </select>
          </div>

          {filteredBalances.length===0&&!loading?(
            <div className="text-center text-gray-500 p-4">No balances found.</div>
          ):(
            filteredBalances.map((b)=>{
              const stampingStatus=getDueStatus(b.stamping_due_on);
              return(
                <div key={b.id} className="border rounded mb-4 p-3 shadow-sm bg-white">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <h3 className="font-semibold text-blue-700">
                      {b.balance_id} — {b.description}
                    </h3>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`text-xs font-semibold px-2 py-1 rounded ${
                          b.status==="Active"
                            ?"bg-green-100 text-green-700"
                            :"bg-gray-100 text-gray-600"
                        }`}
                      >
                        {b.status}
                      </span>
                      <span className={dueBadgeClass(stampingStatus.variant)}>
                        Stamping {stampingStatus.label}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                    <Row label="Plant" value={b.plant_name}/>
                    <Row label="SubPlant" value={b.subplant_name}/>
                    <Row label="Department" value={b.department_name}/>
                    <Row label="Area" value={b.area_name}/>
                    <Row label="UOM" value={b.uom}/>
                    <Row
                      label="Capacity"
                      value={formatWithLeastCountDigits(b.capacity,b.least_count_digits)}
                    />
                    <Row label="Make" value={b.make}/>
                    <Row label="Model" value={b.model}/>
                    <Row label="IP Address" value={b.ip_address}/>
                    <Row label="Port No." value={b.port_no}/>
                    <Row label="Balance Type" value={b.balance_type}/>
                    <Row label="Readability" value={b.readability}/>
                    <Row label="Least Count" value={b.least_count}/>
                    <Row label="Least Count %" value={b.least_count_percent}/>
                    <Row label="LC Digits" value={b.least_count_digits}/>
                    <Row
                      label="Min Capacity"
                      value={formatWithLeastCountDigits(b.min_operating_capacity,b.least_count_digits)}
                    />
                    <Row
                      label="Max Capacity"
                      value={formatWithLeastCountDigits(b.max_operating_capacity,b.least_count_digits)}
                    />
                    <Row label="Stamping Done" value={b.stamping_done_on?.slice(0,10)}/>
                    <Row label="Stamping Due" value={b.stamping_due_on?.slice(0,10)}/>
                  </div>

                  {canAdminEdit&&(
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={()=>handleEdit(b)}
                        className="bg-yellow-500 text-white px-3 py-1 rounded text-xs"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        onClick={()=>handleDelete(b.id)}
                        className="bg-red-500 text-white px-3 py-1 rounded text-xs"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default WeighingBalanceMaster;