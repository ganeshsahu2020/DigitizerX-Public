// src/data/materialStock.ts
import {supabase}from "@/utils/supabaseClient";

export async function fetchMaterialStockByLocation(){
  const {data,error}=await supabase
    .from("vw_material_stock_by_location")
    .select("*")
    .order("location_code",{ascending:true})
    .order("material_code",{ascending:true});

  if(error){
    console.error("[fetchMaterialStockByLocation] error",error);
    throw error;
  }

  return data;
}
