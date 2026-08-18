const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || "http://localhost:5132";

export const readPlcTag = async (tag)=>{
  if(!tag){
    throw new Error("Tag is required");
  }

  const res = await fetch(`${GATEWAY_URL}/api/Plc/read?tag=${encodeURIComponent(tag)}`);

  if(!res.ok){
    throw new Error(`Read failed: ${res.status}`);
  }

  const data = await res.json();
  return data; // {tag,value}
};

export const writePlcTag = async ({tag,value,reason,equipmentId,ioId,tagKey,userId,userName})=>{
  if(!tag){
    throw new Error("Tag is required");
  }

  const body = {tag,value,reason};

  if(equipmentId){body.equipmentId = equipmentId;}
  if(ioId){body.ioId = ioId;}
  if(tagKey){body.tagKey = tagKey;}

  const headers = {"Content-Type":"application/json"};
  if(userId){headers["X-DX-UserId"] = userId;}
  if(userName){headers["X-DX-UserName"] = userName;}

  const res = await fetch(`${GATEWAY_URL}/api/Plc/write`,{
    method:"POST",
    headers,
    body:JSON.stringify(body)
  });

  if(!res.ok){
    const text = await res.text();
    throw new Error(`Write failed: ${res.status} ${text}`);
  }

  return res.json(); // {status:"OK",tag}
};
