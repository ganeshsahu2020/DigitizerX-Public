const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || "http://localhost:5122";

/**
 * Read a tag from the gateway
 * GET /api/Plc/read?tag=TAG_NAME
 */
export const readPlcTag = async(tag,{userId,userName}={})=>{
  const url = `${GATEWAY_URL}/api/Plc/read?tag=${encodeURIComponent(tag)}`;

  const res = await fetch(url,{
    method:"GET",
    headers:{
      "Accept":"application/json",
      ...(userId ? {"X-DX-UserId":userId} : {}),
      ...(userName ? {"X-DX-UserName":userName} : {})
    }
  });

  if(!res.ok){
    const text = await res.text();
    throw new Error(`PLC read failed: ${res.status} ${text}`);
  }

  return res.json(); // {tag,value}
};

/**
 * Write a value to a tag
 * POST /api/Plc/write
 */
export const writePlcTag = async({
  tag,
  value,
  equipmentId,
  ioId,
  tagKey,
  reason,
  userId,
  userName
})=>{
  const url = `${GATEWAY_URL}/api/Plc/write`;

  const body = {
    tag,
    value,
    equipmentId,
    ioId,
    tagKey:tagKey || tag,
    reason:reason || "Write from React MES UI"
  };

  const headers = {
    "Accept":"application/json",
    "Content-Type":"application/json"
  };

  if(userId){
    headers["X-DX-UserId"] = userId;
  }
  if(userName){
    headers["X-DX-UserName"] = userName;
  }

  const res = await fetch(url,{
    method:"POST",
    headers,
    body:JSON.stringify(body)
  });

  if(!res.ok){
    const text = await res.text();
    throw new Error(`PLC write failed: ${res.status} ${text}`);
  }

  return res.json(); // {status:"OK",tag:"BALANCE_NET_WEIGHT"}
};
