// utils/reloc.api.js
import {supabase} from "./supabaseClient";

export const listRelocStatus=async(limit=50)=>{
  return await supabase
    .from("vw_qc_sampling_reloc_status_v2")
    .select("*")
    .order("diff_kg",{ascending:false, nullsFirst:false})
    .limit(limit);
};
