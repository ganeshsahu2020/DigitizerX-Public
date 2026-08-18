// src/api/grn.js
import {supabase}from"../utils/supabaseClient";

/** Chainable query builder (callers can append .eq/.order etc.) */
export function listGrnPostings(){
  return supabase.from("grn_postings").select("*");
}

/** Upsert GRN header (conflict target: grn_no). Throws on error, returns row. */
export async function upsertGrnHeader(row){
  if(!row||!row.grn_no){
    throw new Error("grn_no is required for upsertGrnHeader");
  }

  const {data,error,status}=await supabase
    .from("grn_headers")
    .upsert(row,{onConflict:"grn_no",returning:"representation"})
    .select("*")
    .single();

  if(error){
    throw Object.assign(new Error(error.message),{status,details:error.details});
  }
  return data;
}

/* -------------------- helpers -------------------- */

const keyForLine=(r)=>`${String(r?.grn_no||"")}::${String(r?.line_no||"")}`;

const dedupeByKey=(rows)=>{
  const map=new Map();
  (Array.isArray(rows)?rows:[]).forEach((r)=>{
    if(!r||!r.grn_no||r.line_no==null)return;
    map.set(keyForLine(r),r); // last wins
  });
  return Array.from(map.values());
};

const stripUnsafePostingFields=(r)=>{
  if(!r)return null;

  // id is surrogate; item_batch_no is generated ALWAYS from sap_batch_no (stored)
  // sending it may cause "cannot insert into generated column" errors.
  // also strip anything undefined-ish that could overwrite by mistake.
  // (we do NOT strip nulls because you may intentionally clear fields)
  // eslint-disable-next-line no-unused-vars
  const {id,item_batch_no,...rest}=r;
  return rest;
};

/**
 * Bulk upsert GRN postings.
 * DB unique key is (grn_no,line_no) — matches uq_grn_postings_grnno_lineno.
 * Throws on error, returns inserted/updated rows.
 */
export async function upsertGrnPostings(rows){
  const clean=dedupeByKey(rows).map(stripUnsafePostingFields).filter(Boolean);

  if(!clean.length)return [];

  const {data,error,status}=await supabase
    .from("grn_postings")
    .upsert(clean,{
      onConflict:"grn_no,line_no",
      returning:"representation",
    })
    .select("*");

  if(error){
    throw Object.assign(new Error(error.message),{status,details:error.details});
  }
  return data||[];
}

/**
 * Optional: safer patch mode (prevents accidental overwrites).
 * Use this if you ever want to update only specific fields on existing lines,
 * without replacing the whole row.
 *
 * patches format:
 * [{grn_no,line_no,patch:{remark:"...",storage_condition:"..."}}]
 */
export async function patchGrnPostingLines(patches){
  const list=Array.isArray(patches)?patches:[];
  const out=[];

  for(const p of list){
    const grn_no=p?.grn_no;
    const line_no=p?.line_no;
    const patch=p?.patch;

    if(!grn_no||line_no==null||!patch||typeof patch!=="object")continue;

    // eslint-disable-next-line no-await-in-loop
    const {data,error,status}=await supabase
      .from("grn_postings")
      .update(patch)
      .eq("grn_no",grn_no)
      .eq("line_no",line_no)
      .select("*")
      .maybeSingle();

    if(error){
      throw Object.assign(new Error(error.message),{status,details:error.details});
    }
    if(data)out.push(data);
  }

  return out;
}

/** Delete a single posting line. Throws on error, returns deleted rows (if any). */
export async function deleteGrnPosting(grn_no,line_no){
  const {data,error,status}=await supabase
    .from("grn_postings")
    .delete()
    .eq("grn_no",grn_no)
    .eq("line_no",line_no)
    .select("*");

  if(error){
    throw Object.assign(new Error(error.message),{status,details:error.details});
  }
  return data||[];
}

/** Fetch all postings for a GRN (ordered). Throws on error, returns rows. */
export async function listLinesByGrn(grn_no){
  const {data,error,status}=await supabase
    .from("grn_postings")
    .select("*")
    .eq("grn_no",grn_no)
    .order("line_no",{ascending:true});

  if(error){
    throw Object.assign(new Error(error.message),{status,details:error.details});
  }
  return data||[];
}