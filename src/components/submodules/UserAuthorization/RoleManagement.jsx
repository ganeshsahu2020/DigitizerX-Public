// ✅ File: src/components/submodules/UserAuthorization/RoleManagement.jsx
import React,{useEffect,useMemo,useState} from "react";
import toast from "react-hot-toast";

import {supabase} from "../../../utils/supabaseClient";
import {toastWrite} from "../../../utils/supaWrite"; // <— uses asWrite+toast.promise wrapper

/**
 * EXPECTED RPC SHAPE: get_modules_with_submodules()
 * [
 *   {
 *     module_id: 'masters',
 *     module_name: 'Masters',
 *     is_active: true,
 *     submodules: [
 *       {submodule_id:'plant', submodule_name:'Plant Master', route_key:'plant-master', is_active:true},
 *       ...
 *     ]
 *   }, ...
 * ]
 *
 * TABLES USED
 * - user_management(employee_id, first_name, last_name, email, ...)
 * - role_management(employee_id PK, role text[], designation text[], module_rights text[], rights jsonb)
 */

const RIGHTS=["View","Edit","Update","Delete"];
const DESIGNATIONS=["Doer","Checker","Approver"];
const ROLES=["Super Admin","Admin","HR","Manager","Supervisor","Operator","QA","Engineering"];

const RoleManagement=()=> {
  const [employees,setEmployees]=useState([]);
  const [modules,setModules]=useState([]);
  const [expanded,setExpanded]=useState({}); // module_id -> bool

  // selection & form
  const [selectedEmployee,setSelectedEmployee]=useState(null);
  const [form,setForm]=useState({
    employee_id:"",
    role:[],
    designation:[],
    permissions:{}, // { [submodule_id]: ["View","Edit"...] }
  });

  // ui
  const [search,setSearch]=useState("");
  const [debounced,setDebounced]=useState("");
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [showDropdown,setShowDropdown]=useState(true);

  /* ---------------- fetch employees + modules ---------------- */
  useEffect(()=> {
    const run=async()=> {
      try{
        setLoading(true);
        const [{data:users,error:uErr},{data:mods,error:mErr}]=await Promise.all([
          supabase.from("user_management").select("employee_id,first_name,last_name,email").order("employee_id",{ascending:true}),
          supabase.rpc("get_modules_with_submodules"),
        ]);
        if(uErr) throw uErr;
        if(mErr) throw mErr;

        setEmployees(users||[]);
        const norm=Array.isArray(mods)
          ? mods.map((m)=>({...m,submodules:Array.isArray(m.submodules)?m.submodules:[]}))
          : [];
        setModules(norm);
      }catch(e){
        console.error(e);
        toast.error(e?.message||"Failed to load role management data");
      }finally{
        setLoading(false);
      }
    };
    run();
  },[]);

  /* --------------- debounce search --------------- */
  useEffect(()=> {
    const id=setTimeout(()=>setDebounced(search),300);
    return ()=>clearTimeout(id);
  },[search]);

  /* --------------- load employee role --------------- */
  useEffect(()=> {
    const load=async()=> {
      if(!selectedEmployee) return;

      const {data,error}=await supabase
        .from("role_management")
        .select("*")
        .eq("employee_id",selectedEmployee.employee_id)
        .maybeSingle();

      if(error){
        toast.error(error.message);
        return;
      }

      // rights may be json or stringified json
      let rightsJson={};
      if(data?.rights){
        try{ rightsJson=typeof data.rights==="string"?JSON.parse(data.rights):data.rights; }
        catch{ rightsJson={}; }
      }

      // prune rights that don't exist anymore in active submodules
      const activeSubIds=new Set(
        modules.flatMap((m)=>(m?.submodules||[]).filter((s)=>s?.is_active!==false).map((s)=>s.submodule_id))
      );
      const pruned={};
      for(const k of Object.keys(rightsJson||{})){
        if(activeSubIds.has(k)) pruned[k]=(rightsJson[k]||[]).filter((r)=>RIGHTS.includes(r));
      }

      setForm({
        employee_id:selectedEmployee.employee_id,
        role:Array.isArray(data?.role)?data.role:[],
        designation:Array.isArray(data?.designation)?data.designation:[],
        permissions:pruned,
      });
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selectedEmployee,modules]);

  /* --------------- helpers --------------- */
  const filteredEmployees=useMemo(()=> {
    const s=debounced.trim().toLowerCase();
    if(!s) return employees;
    return employees.filter((emp)=>`${emp.employee_id} ${emp.first_name} ${emp.last_name} ${emp.email}`.toLowerCase().includes(s));
  },[employees,debounced]);

  const toggleArr=(field,value)=> setForm((f)=>({
    ...f,
    [field]:f[field].includes(value)?f[field].filter((x)=>x!==value):[...f[field],value],
  }));

  const togglePermission=(subId,right)=> setForm((f)=> {
    const cur=f.permissions[subId]||[];
    const next=cur.includes(right)?cur.filter((r)=>r!==right):[...cur,right];
    return {...f,permissions:{...f.permissions,[subId]:next}};
  });

  const selectAllRights=(subId,checked)=> setForm((f)=>({
    ...f,
    permissions:{...f.permissions,[subId]:checked?[...RIGHTS]:[]},
  }));

  const toggleModuleExpand=(module_id)=> setExpanded((e)=>({...e,[module_id]:!e[module_id]}));

  const clearSelection=()=> {
    setSelectedEmployee(null);
    setForm({employee_id:"",role:[],designation:[],permissions:{}});
    setShowDropdown(true);
    setSearch("");
    setDebounced("");
    toast("Employee selection cleared",{icon:"ℹ️"});
  };

  /* --------------- save + broadcast ACL refresh --------------- */
  const handleSave=async()=> {
    if(!form.employee_id){
      toast.error("Select an employee first");
      return;
    }

    // build module_rights as unique submodule list, filtered to active submodules only
    const activeSubIds=new Set(
      modules.flatMap((m)=>(m?.submodules||[]).filter((s)=>s?.is_active!==false).map((s)=>s.submodule_id))
    );
    const module_rights=Object.keys(form.permissions).filter((k)=>activeSubIds.has(k)&&(form.permissions[k]||[]).length>0);

    try{
      setSaving(true);

      const payload={
        employee_id:form.employee_id,
        role:form.role,
        designation:form.designation,
        module_rights,
        rights:form.permissions, // jsonb
      };

      await toastWrite(
        supabase.from("role_management")
          .upsert(payload,{onConflict:"employee_id",returning:"minimal"}),
        {loading:"Saving roles…",success:"Roles & permissions saved"}
      );

      // 🔄 Let permissions.js refetch without nuking cache; inform screens to refetch
      window.dispatchEvent(new Event("dx-acl-refresh"));
      window.dispatchEvent(new Event("dx:refetch"));
    }finally{
      setSaving(false);
    }
  };

  /* ---------------- render ---------------- */
  return (
    <div className="p-4 max-w-6xl mx-auto">
      <h2 className="text-lg font-bold mb-3">Role Management</h2>

      {/* Employee search / select */}
      {!selectedEmployee&&(
        <div className="mb-3">
          <label className="block mb-1 text-sm font-medium">Search Employee</label>
          <input
            type="text"
            placeholder="Search by Employee ID, Name or Email"
            value={search}
            onChange={(e)=>setSearch(e.target.value)}
            className="w-full border p-2 rounded text-sm"
          />
          {showDropdown&&debounced&&(
            <div className="border rounded max-h-56 overflow-y-auto bg-white shadow mt-1 text-sm">
              {filteredEmployees.map((emp)=>(
                <button
                  type="button"
                  key={emp.employee_id}
                  onClick={()=>{ setSelectedEmployee(emp); toast.success(`Loaded ${emp.employee_id}`); setShowDropdown(false); }}
                  className="w-full text-left p-2 hover:bg-gray-50"
                >
                  {emp.employee_id} — {emp.first_name} {emp.last_name} ({emp.email})
                </button>
              ))}
              {filteredEmployees.length===0&&(
                <div className="p-2 text-gray-500">No matching employees</div>
              )}
            </div>
          )}
        </div>
      )}

      {selectedEmployee&&(
        <div className="p-3 border rounded bg-gray-50 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="font-semibold">
              {selectedEmployee.employee_id} — {selectedEmployee.first_name} {selectedEmployee.last_name} ({selectedEmployee.email})
            </div>
            <div className="flex items-center gap-2">
              <button onClick={clearSelection} className="bg-red-500 text-white px-3 py-1 rounded text-xs">Clear</button>
            </div>
          </div>

          {/* Roles */}
          <label className="block mb-1 font-medium">Role</label>
          <div className="flex flex-wrap gap-4 mb-3">
            {ROLES.map((r)=>(
              <label key={r} className="flex items-center gap-1">
                <input type="checkbox" checked={form.role.includes(r)} onChange={()=>toggleArr("role",r)} />
                {r}
              </label>
            ))}
          </div>

          {/* Designations */}
          <label className="block mb-1 font-medium">Designation</label>
          <div className="flex flex-wrap gap-4 mb-3">
            {DESIGNATIONS.map((d)=>(
              <label key={d} className="flex items-center gap-1">
                <input type="checkbox" checked={form.designation.includes(d)} onChange={()=>toggleArr("designation",d)} />
                {d}
              </label>
            ))}
          </div>

          {/* Modules / Submodules */}
          <div className="border rounded p-2 h-72 overflow-y-auto mb-3 bg-white">
            {loading&&<div className="p-2 text-xs text-gray-500">Loading…</div>}
            {!loading&&modules.map((m)=> {
              const activeSubs=(m.submodules||[]).filter((s)=>s?.is_active!==false);
              if(activeSubs.length===0) return null;

              const open=expanded[m.module_id]??true;
              return (
                <div key={m.module_id} className="mb-2">
                  <button
                    type="button"
                    onClick={()=>toggleModuleExpand(m.module_id)}
                    className="w-full text-left font-semibold text-blue-700 text-sm"
                  >
                    {open?"▼":"▶"} {m.module_name} <span className="text-xs text-gray-500">({m.module_id})</span>
                  </button>

                  {open&&activeSubs.map((sm)=> {
                    const picked=form.permissions[sm.submodule_id]||[];
                    const allChecked=RIGHTS.every((x)=>picked.includes(x));
                    return (
                      <div key={sm.submodule_id} className="ml-4 mt-1.5">
                        <div className="flex items-center justify-between">
                          <div className="font-medium text-xs">
                            {sm.submodule_name} <span className="text-[11px] text-gray-500">({sm.submodule_id})</span>
                          </div>
                          <label className="text-[11px] flex items-center gap-1">
                            <input type="checkbox" checked={allChecked} onChange={(e)=>selectAllRights(sm.submodule_id,e.target.checked)} />
                            Select all
                          </label>
                        </div>

                        <div className="flex flex-wrap gap-4 ml-2 mt-1">
                          {RIGHTS.map((rt)=>(
                            <label key={rt} className="flex items-center gap-1 text-xs">
                              <input type="checkbox" checked={picked.includes(rt)} onChange={()=>togglePermission(sm.submodule_id,rt)} />
                              {rt}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <button
            onClick={handleSave}
            disabled={saving}
            className={`bg-green-600 text-white px-4 py-2 rounded text-sm ${saving?"opacity-60 cursor-not-allowed":""}`}
          >
            {saving?"Saving…":"Save Role Management"}
          </button>
        </div>
      )}
    </div>
  );
};

export default RoleManagement;
