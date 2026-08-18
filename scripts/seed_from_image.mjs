// scripts/seed_from_image.mjs
import fs from 'fs';
import path from 'path';
import {createClient} from '@supabase/supabase-js';
import {parse} from 'csv-parse/sync';

// Usage (PowerShell):
//  node scripts/seed_from_image.mjs --dir .\data
//  node scripts/seed_from_image.mjs --products dx_products_from_image.csv --materials dx_materials_from_image.csv --bom dx_bom_from_image_per1000.csv
//
// Env:
//  SUPABASE_KEY=<<SERVICE_ROLE_KEY>>  (RLS-bypass for seeding)
// Options:
//  PURGE=true   -> hard-delete products in payload (and their BOM) before upsert
//  DRY_RUN=true -> validate only

const args=process.argv.slice(2);
const opt=(flag,def=null)=>{const i=args.indexOf(flag);return i>=0?(args[i+1]??def):def;};
const dir=opt('--dir','./data');
const productsFile=opt('--products','dx_products_from_image.csv');
const materialsFile=opt('--materials','dx_materials_from_image.csv');
const bomFile=opt('--bom','dx_bom_from_image_per1000.csv');

const supabaseUrl='https://ytxycgbspkejhgwssxnw.supabase.co';
const supabaseKey=process.env.SUPABASE_KEY; // <-- you’ll set this to your SERVICE ROLE key
if(!supabaseKey){console.error('Missing SUPABASE_KEY (service role).');process.exit(1);}

const PURGE=/^true$/i.test(process.env.PURGE||'false');
const DRY=/^true$/i.test(process.env.DRY_RUN||'false');

const supabase=createClient(supabaseUrl,supabaseKey,{auth:{persistSession:false}});

const readCsv=(file)=>parse(fs.readFileSync(path.join(dir,file)),{columns:true,skip_empty_lines:true});
const chunk=(arr,n=500)=>{const out=[];for(let i=0;i<arr.length;i+=n)out.push(arr.slice(i,i+n));return out;};

(async()=>{
  const products=readCsv(productsFile);   // product,product_sku,units,pack_size
  const materials=readCsv(materialsFile); // material_code,name,unit,category,status
  const bom=readCsv(bomFile);             // product_sku,material_code,unit,qty

  console.log(`Plan: ${materials.length} materials · ${products.length} products · ${bom.length} bom lines`);
  if(DRY){console.log('DRY_RUN=true -> no writes');return;}

  // 1) Materials upsert (aligned to MaterialManagement.jsx)
  {
    const rows=materials.map(m=>({
      code:m.material_code,
      name:m.name,
      description:m.name,
      category:m.category,
      uom:m.unit,
      unit:m.unit,
      base:null,grade:null,
      numerator:1,denominator:1,conversion_uom:null,
      shelf_life_months:36,retest_interval_months:12,mfg_from_receipt:true,
      status:m.status||'Active',
      rate:0
    }));
    for(const part of chunk(rows,1000)){
      const {error}=await supabase.from('materials').upsert(part,{onConflict:'code'});
      if(error)throw error;
    }
  }

  // 2) Products upsert (human-readable SKU = product id across modules)
  {
    const rows=products.map(p=>({
      sku:p.product_sku,
      name:p.product,
      status:'Active',
      currency:'INR',
      basis_units:1000
    }));
    for(const part of chunk(rows,1000)){
      const {error}=await supabase.from('products').upsert(part,{onConflict:'sku'});
      if(error)throw error;
    }
  }

  // 3) Resolve IDs
  const {data:prodRows,error:pErr}=await supabase.from('products').select('id,sku');
  if(pErr)throw pErr;
  const {data:matRows,error:mErr}=await supabase.from('materials').select('id,code');
  if(mErr)throw mErr;

  const prodIdBySku=Object.fromEntries(prodRows.map(r=>[r.sku,r.id]));
  const matIdByCode=Object.fromEntries(matRows.map(r=>[r.code,r.id]));
  const skuList=[...new Set(products.map(p=>p.product_sku))];

  // 4) Optional PURGE for these SKUs (hard delete products+BOM, then re-create)
  if(PURGE){
    for(const sku of skuList){
      const pid=prodIdBySku[sku];
      if(!pid)continue;
      const delB=await supabase.from('product_bom').delete().eq('product_id',pid); if(delB.error)throw delB.error;
      const delP=await supabase.from('products').delete().eq('id',pid); if(delP.error)throw delP.error;
    }
    const rows=products.map(p=>({sku:p.product_sku,name:p.product,status:'Active',currency:'INR',basis_units:1000}));
    for(const part of chunk(rows,1000)){
      const {error}=await supabase.from('products').upsert(part,{onConflict:'sku'});
      if(error)throw error;
    }
    const {data:newProdRows,error:npe}=await supabase.from('products').select('id,sku'); if(npe)throw npe;
    for(const r of newProdRows)prodIdBySku[r.sku]=r.id;
  }

  // 5) Clear BOM for incoming SKUs (clean slate)
  for(const sku of skuList){
    const pid=prodIdBySku[sku];
    if(!pid)continue;
    const {error}=await supabase.from('product_bom').delete().eq('product_id',pid);
    if(error)throw error;
  }

  // 6) Insert BOM (per 1,000 units); tolerate schemas w/o overage_pct
  const rows=bom.map(r=>({
    product_id:prodIdBySku[r.product_sku],
    material_id:matIdByCode[r.material_code],
    qty:Number(r.qty||0),
    unit:r.unit,
    overage_pct:0
  })).filter(x=>x.product_id&&x.material_id&&x.qty>0);

  try{
    for(const part of chunk(rows,1000)){
      const {error}=await supabase.from('product_bom').insert(part);
      if(error)throw error;
    }
  }catch(e){
    const msg=String(e?.message||'');
    if(msg.includes('overage_pct')||e?.code==='42703'){
      const noOver=rows.map(({overage_pct,...r})=>r);
      for(const part of chunk(noOver,1000)){
        const {error}=await supabase.from('product_bom').insert(part);
        if(error)throw error;
      }
    }else{throw e;}
  }

  console.log(`Seed complete ✔ materials:${materials.length} products:${products.length} bom:${rows.length}`);
})().catch(e=>{console.error(e);process.exit(1);});
