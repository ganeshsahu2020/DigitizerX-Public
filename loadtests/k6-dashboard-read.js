import http from "k6/http";
import {check,sleep,group} from "k6";

export const options={
  scenarios:{
    ramp:{
      executor:"ramping-vus",
      startVUs:0,
      stages:[
        {duration:"2m",target:10},
        {duration:"2m",target:50},
        {duration:"2m",target:200},
        {duration:"2m",target:500},
        {duration:"2m",target:0},
      ],
      gracefulRampDown:"30s",
      gracefulStop:"30s",
    },
  },
  thresholds:{
    http_req_failed:["rate<0.01"],

    // overall target for dashboard reads
    http_req_duration:["p(95)<1500"],

    // per-endpoint p95 targets (tune as needed)
    "http_req_duration{endpoint:dv_summary}":["p(95)<1500"],
    "http_req_duration{endpoint:wb_master}":["p(95)<1500"],
    "http_req_duration{endpoint:balance_by_area}":["p(95)<1500"],
    "http_req_duration{endpoint:uom_master}":["p(95)<1500"],
  },
};

const BASE=String(__ENV.BASE_URL||"").replace(/\/$/,"");
const TOKEN=__ENV.SB_TOKEN; // optional access token if you want authenticated calls
const ANON=__ENV.SB_ANON_KEY||"";

const headers=()=>{
  const h={apikey:ANON};
  // If TOKEN is not passed, you still get anon access (subject to RLS grants)
  if(TOKEN) h.Authorization=`Bearer ${TOKEN}`;
  return h;
};

const request=(name,url)=>{
  const res=http.get(url,{
    headers:headers(),
    timeout:"30s",
    tags:{endpoint:name},
  });

  const ok=check(res,{
    "status is 200":(r)=>r.status===200,
  });

  // Log any non-200 so we can see if it is 401/429/5xx
  if(!ok){
    const snippet=String(res.body||"").slice(0,300);
    console.log(`NON-200 ${name} -> ${res.status} | ${snippet}`);
  }

  return res;
};

export default function(){
  if(!BASE){
    console.log("Missing BASE_URL. Example: -e BASE_URL=\"https://xxxx.supabase.co\"");
    sleep(1);
    return;
  }

  group("Dashboard load (multi-read)",()=>{
    // 1) Daily Verification summary (your existing call)
    request(
      "dv_summary",
      `${BASE}/rest/v1/vw_balance_daily_verification?select=balance_id,description,capacity,uom,status,total_logs,last_log_date&limit=50`
    );

    // 2) Weighing Balance Master list (common heavy read)
    // Adjust select fields if your view differs
    request(
      "wb_master",
      `${BASE}/rest/v1/vw_weighing_balance_master?select=id,balance_id,description,plant_name,subplant_name,department_name,area_name,uom,capacity,status&limit=50`
    );

    // 3) Balances by area (if you use it in dashboards/cards)
    // If this view/table name differs, change it here
    request(
      "balance_by_area",
      `${BASE}/rest/v1/vw_balance_by_area?select=balance_id,description,area_uid&limit=50`
    );

    // 4) UOM master (often used for dropdowns; lightweight)
    request(
      "uom_master",
      `${BASE}/rest/v1/vw_uom_master?select=id,uom_code,uom&limit=100`
    );
  });

  // Think time (closer to real user pacing)
  sleep(1);
}