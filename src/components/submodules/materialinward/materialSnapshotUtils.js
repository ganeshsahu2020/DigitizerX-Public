// src/components/submodules/materialinward/materialSnapshotUtils.js
const safeDate=(v)=>{
  if(!v)return null;
  const d=new Date(v);
  if(Number.isNaN(d.getTime()))return null;
  return d;
};

const daysUntilLocal=(v)=>{
  const d=safeDate(v);
  if(!d)return null;
  const oneDay=24*60*60*1000;
  return Math.ceil((d.getTime()-Date.now())/oneDay);
};

export const summarizeMaterials=(rows)=>{
  const src=Array.isArray(rows)?rows:[];
  let total=0,exp=0,expSoon=0,retDue=0,retSoon=0;

  for(const r of src){
    total++;
    const de=daysUntilLocal(r?.exp_date);
    const dr=daysUntilLocal(r?.next_inspection_date);

    if(de!=null){
      if(de<0)exp++;
      else if(de<=15)expSoon++;
    }
    if(dr!=null){
      if(dr<0)retDue++;
      else if(dr<=15)retSoon++;
    }
  }

  return{total,exp,expSoon,retDue,retSoon};
};
