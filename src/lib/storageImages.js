// src/lib/storageImages.js
import {v4 as uuidv4}from "uuid";

import {supabase}from "@/lib/supabase";

/* ---------- tiny utils ---------- */
const pathJoin=(...parts)=>parts.filter(Boolean).map(p=>String(p).replace(/^\/+|\/+$/g,"")).join("/");
const extOf=(name)=>{
  const m=String(name).match(/\.[a-zA-Z0-9]+$/);
  return m?m[0].toLowerCase():".png";
};
export const slugify=(name)=>{
  return String(name)
    .trim()
    .replace(/[^\w.-]+/g,"-")
    .replace(/-+/g,"-")
    .replace(/^-|-$/g,"");
};

/* ---------- list & existence ---------- */
export const listObjects=async(bucket,folder)=>{
  const {data,error}=await supabase.storage.from(bucket).list(folder||"",{limit:1000,offset:0});
  if(error)throw error;
  return data||[];
};
export const fileExists=async(bucket,path)=>{
  const folder=path.split("/").slice(0,-1).join("/");
  const name=path.split("/").pop();
  const items=await listObjects(bucket,folder);
  return items.some(o=>o.name===name);
};

/* ---------- signed/public URL helpers ---------- */
export const getSignedUrl=async(bucket,path,expiresIn=60*30)=>{
  // path must be exact, no leading slash, no manual URL encoding
  const clean=String(path).replace(/^\/+/,"");
  const {data,error}=await supabase.storage.from(bucket).createSignedUrl(clean,expiresIn);
  if(error)throw error; // surface "Object not found" or expiry issues clearly
  return data.signedUrl;
};
export const getPublicUrl=(bucket,path)=>{
  const clean=String(path).replace(/^\/+/,"");
  const {data}=supabase.storage.from(bucket).getPublicUrl(clean);
  return data.publicUrl;
};

/* ---------- upload: dataURL/Blob/File ---------- */
const dataUrlToBlob=(dataUrl)=>{
  const [meta,base64]=dataUrl.split(",");
  const mime=(meta.match(/data:(.*?);base64/)||[])[1]||"image/png";
  const bin=atob(base64);
  const arr=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
  return new Blob([arr],{type:mime});
};

export const uploadDataUrlToBucket=async(bucket,dataUrl,{folder="",name="",contentType=""}={})=>{
  const blob=dataUrlToBlob(dataUrl);
  const ext=contentType?`.${contentType.split("/").pop()}`:extOf(name||"image.png");
  const safeName=slugify(name||`image-${uuidv4()}${ext}`).toLowerCase();
  const path=pathJoin(folder,safeName);

  const {error}=await supabase.storage.from(bucket).upload(path,blob,{contentType:contentType||blob.type,upsert:false});
  if(error){
    // if name collision, try uuid suffix once
    if(String(error.message||"").toLowerCase().includes("already exists")){
      const alt=pathJoin(folder,slugify(`${safeName.replace(ext,"")}-${uuidv4()}${ext}`));
      const {error:err2}=await supabase.storage.from(bucket).upload(alt,blob,{contentType:contentType||blob.type,upsert:false});
      if(err2)throw err2;
      return alt;
    }
    throw error;
  }
  return path;
};

/* ---------- safe fetch flow for images ---------- */
export const ensureSignedUrl=async(bucket,path,{expiresIn=60*30,allowPublic=false}={})=>{
  const clean=String(path||"").replace(/^\/+/,"");
  if(!clean)throw new Error("Missing storage path");
  // optional: short-circuit with public URL if bucket is public
  if(allowPublic){
    try{
      const pub=getPublicUrl(bucket,clean);
      if(pub)return pub;
    }catch(_){}
  }
  // verify presence to avoid confusing 400s
  const exists=await fileExists(bucket,clean);
  if(!exists)throw new Error(`Object not found at ${bucket}/${clean}`);
  return await getSignedUrl(bucket,clean,expiresIn);
};
