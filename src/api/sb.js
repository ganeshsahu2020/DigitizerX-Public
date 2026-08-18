// src/api/sb.js
import {supabase}from"@/utils/supabaseClient";

/**
 * Select with a tiny builder and consistent error handling.
 * - Normalizes columns (removes quotes, supports array input)
 * - Prevents PostgREST 400 caused by bad quoting / JSON-stringified lists
 *
 * Usage:
 *   const rows=await sbSelect("grn_postings","grn_no,line_no",(q)=>q.eq("grn_no",id));
 *   const rows=await sbSelect("purchase_order_lines",["po_id","line_no"],(q)=>q.eq("po_id",poId));
 */
const normalizeColumns=(columns)=>{
  if(!columns) return"*";
  if(Array.isArray(columns)){
    return columns
      .map((c)=>String(c||"").replace(/"/g,"").trim())
      .filter(Boolean)
      .join(",");
  }
  const s=String(columns||"").replace(/"/g,"").trim();
  return s||"*";
};

export async function sbSelect(table,columns="*",builder=(q)=>q){
  const sel=normalizeColumns(columns);
  const {data,error}=await builder(supabase.from(table).select(sel));
  if(error) throw new Error(error.message);
  return data;
}

/** Optional generic helpers if you want the same behavior everywhere */
export async function sbUpsert(table,payload,options={}){
  const {data,error}=await supabase.from(table).upsert(payload,options).select();
  if(error) throw new Error(error.message);
  return data;
}

export async function sbInsert(table,payload){
  const {data,error}=await supabase.from(table).insert(payload).select();
  if(error) throw new Error(error.message);
  return data;
}

export async function sbDelete(table,builder=(q)=>q){
  const {data,error}=await builder(supabase.from(table).delete());
  if(error) throw new Error(error.message);
  return data;
}