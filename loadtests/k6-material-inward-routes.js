import http from "k6/http";
import {check,sleep} from "k6";

export const options={
  scenarios:{
    ramp:{
      executor:"ramping-vus",
      startVUs:0,
      stages:[
        {duration:"1m",target:5},
        {duration:"2m",target:20},
        {duration:"2m",target:50},
        {duration:"2m",target:100},
        {duration:"1m",target:0},
      ],
      gracefulRampDown:"30s",
    },
  },
  thresholds:{
    http_req_failed:["rate<0.01"],
    http_req_duration:["p(95)<1500"],
  },
};

// ✅ Point to your local app (use preview for realistic results; dev server is ok for smoke testing)
const APP=__ENV.APP_URL||"http://localhost:5173";
const TIMEOUT=__ENV.TIMEOUT||"30s";

// These are your SPA routes (React Router)
const ROUTES=[
  "/dashboard/material-inward/gate-entry",
  "/dashboard/material-inward/vehicle-inspection",
  "/dashboard/material-inward/material-inspection",
  "/dashboard/material-inward/weight-capture",
  "/dashboard/material-inward/grn-posting",
  "/dashboard/material-inward/label-printing",
  "/dashboard/material-inward/palletization",
];

// Optional: if your app requires auth cookie/localStorage, route GET won’t reflect real behavior.
// Real “page load” is API calls → add those below once you capture them.
const SUPABASE_BASE=__ENV.SB_BASE_URL||""; // e.g. https://<project>.supabase.co
const SB_ANON=__ENV.SB_ANON_KEY||"";
const SB_TOKEN=__ENV.SB_TOKEN||""; // optional, if APIs require authenticated

const sbHeaders=()=>{
  const h={apikey:SB_ANON,"Content-Type":"application/json"};
  if(SB_TOKEN) h.Authorization=`Bearer ${SB_TOKEN}`;
  return h;
};

export default function(){
  // Pick a route based on VU + iteration (spread traffic)
  const idx=(__VU+__ITER)%ROUTES.length;
  const route=ROUTES[idx];

  // 1) Route-hit test (server/SPA shell)
  // 1) Route-hit test (server/SPA shell)
const res=http.get(`${APP}${route}`,{
  timeout:TIMEOUT,
  headers:{
    "Cache-Control":"no-cache",
    "Pragma":"no-cache",
  },
  tags:{
    page:route,
    type:"route",
    name:"spa_route",      // groups all SPA route hits together
  },
});

check(res,{
  "route status 200":(r)=>r.status===200,
  "route has html":(r)=>String(r.headers["Content-Type"]||"").includes("text/html"),
});

  // 2) API-hit test (REAL workload) — plug your actual endpoints per page here
  // Example pattern (replace with your real endpoints from Network tab):
  //
  // if(SUPABASE_BASE){
  //   const api=http.get(
  //     `${SUPABASE_BASE}/rest/v1/some_table?select=*&limit=50`,
  //     {headers:sbHeaders(),timeout:TIMEOUT,tags:{page:route,type:"api"}}
  //   );
  //   check(api,{"api status 200":(r)=>r.status===200});
  // }

  sleep(1);
}