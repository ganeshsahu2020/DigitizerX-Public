// src/utils/supaWrite.js
export const asWrite=(p)=>p.then((r)=>{ if(r?.error) throw r.error; return r; });

// convenient toast helper
import toast from "react-hot-toast";
export const toastWrite=(p,msgs={})=>{
  const m={loading:"Saving...",success:"Saved",error:"Save failed",...msgs};
  return toast.promise(asWrite(p),{loading:m.loading,success:m.success,error:(e)=>e?.message||m.error});
};
