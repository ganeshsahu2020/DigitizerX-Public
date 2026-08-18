import http from "k6/http";
import {check,sleep} from "k6";
import {randomString} from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

export const options={
  scenarios:{
    writeRamp:{
      executor:"ramping-vus",
      startVUs:0,
      stages:[
        {duration:"1m",target:5},
        {duration:"2m",target:15},
        {duration:"2m",target:30},
        {duration:"2m",target:50},
        {duration:"1m",target:0},
      ],
      gracefulRampDown:"30s",
    },
  },
  thresholds:{
    http_req_failed:["rate<0.01"],
    http_req_duration:["p(95)<2500"],
    "http_req_duration{op:insert}":["p(95)<2500"],
    "http_req_duration{op:update}":["p(95)<2500"],
    "http_req_duration{op:delete}":["p(95)<2500"],
    "http_req_duration{op:retire}":["p(95)<2500"],
  },
};

const BASE=__ENV.BASE_URL;
const ANON=__ENV.SB_ANON_KEY||"";
const TOKEN=__ENV.SB_TOKEN||"";
const TIMEOUT=__ENV.TIMEOUT||"30s";

const DEFAULT_PLANT_UID=__ENV.PLANT_UID||"";
const DEFAULT_SUBPLANT_UID=__ENV.SUBPLANT_UID||"";
const DEFAULT_DEPARTMENT_UID=__ENV.DEPARTMENT_UID||"";
const DEFAULT_AREA_UID=__ENV.AREA_UID||"";

const rest=(path)=>`${BASE}/rest/v1/${path}`;

const headers=()=>{
  const h={
    apikey:ANON,
    Authorization:TOKEN?`Bearer ${TOKEN}`:"",
    "Content-Type":"application/json",
    Prefer:"return=representation", // ✅ critical: returns inserted row including id
  };
  return h;
};

const mustHaveToken=()=>{
  if(!TOKEN){
    throw new Error("SB_TOKEN is missing. Use an authenticated access_token for write tests.");
  }
};

const tryJson=(res)=>{
  try{return res.json();}catch{return null;}
};

export default function(){
  mustHaveToken();

  const seed=randomString(10);
  const balanceId=`K6-BAL-${seed}`;

  // 1) INSERT
  const insertPayload={
    balance_id:balanceId,
    description:`k6 loadtest ${seed}`,
    balance_type:"Test",
    plant_uid:DEFAULT_PLANT_UID||null,
    subplant_uid:DEFAULT_SUBPLANT_UID||null,
    department_uid:DEFAULT_DEPARTMENT_UID||null,
    area_uid:DEFAULT_AREA_UID||null,
    uom:"Kg",
    capacity:1,
    make:"K6",
    model:"K6",
    least_count:0.001,
    least_count_digits:3,
    status:"Active",
  };

  const ins=http.post(
    rest("weighing_balance_master?select=id,balance_id"),
    JSON.stringify(insertPayload),
    {headers:headers(),timeout:TIMEOUT,tags:{op:"insert"}}
  );

  check(ins,{
    "insert status 201/200":(r)=>r.status===201||r.status===200,
  });

  const insBody=tryJson(ins);
  const created=Array.isArray(insBody)?insBody[0]:insBody;
  const id=created?.id;

  if(!id){
    // Print one sample error to help debugging (don’t spam logs)
    if(ins.status>=400){
      console.error(`[insert] status=${ins.status} body=${ins.body}`);
    }
    sleep(1);
    return;
  }

  // 2) UPDATE
  const updatePayload={
    description:`k6 updated ${seed}`,
    make:"K6-UPDATED",
    status:"Active",
  };

  const upd=http.patch(
    rest(`weighing_balance_master?id=eq.${id}&select=id`),
    JSON.stringify(updatePayload),
    {headers:headers(),timeout:TIMEOUT,tags:{op:"update"}}
  );

  check(upd,{
    "update status 204/200":(r)=>r.status===204||r.status===200,
  });

  if(upd.status>=400){
    console.error(`[update] id=${id} status=${upd.status} body=${upd.body}`);
  }

  // 3) SOFT DELETE (Retire) — avoids 409 FK/log trigger conflicts
const retirePayload={
  status:"Retired",
  description:`k6 retired ${seed}`,
};

const ret=http.patch(
  rest(`weighing_balance_master?id=eq.${id}&select=id`),
  JSON.stringify(retirePayload),
  {headers:headers(),timeout:TIMEOUT,tags:{op:"retire"}}
);

check(ret,{
  "retire status 204/200":(r)=>r.status===204||r.status===200,
});

// If you see 4xx/5xx here, it means RLS/privileges/validation blocked the update.
if(ret.status>=400){
  console.error(`[retire] id=${id} status=${ret.status} body=${ret.body}`);
}

sleep(1);
}