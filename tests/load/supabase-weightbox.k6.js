import http from"k6/http";
import{check,sleep}from"k6";
import{Trend,Rate}from"k6/metrics";

const p95Read=new Trend("p95_read_ms");
const errRate=new Rate("errors");

export const options={
  stages:[
    {duration:"30s",target:10},
    {duration:"60s",target:50},
    {duration:"90s",target:200},
    {duration:"120s",target:500},
    {duration:"30s",target:0}
  ],
  thresholds:{
    errors:["rate<0.01"],
    p95_read_ms:["p(95)<1500"]
  }
};

const env=(k,d="")=>String(__ENV[k]??d).trim();

const SUPABASE_URL=env("SUPABASE_URL");
const SUPABASE_ANON_KEY=env("SUPABASE_ANON_KEY");
const EMAIL=env("TEST_EMAIL");
const PASS=env("TEST_PASS");

if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!EMAIL||!PASS){
  throw new Error("Missing env: SUPABASE_URL, SUPABASE_ANON_KEY, TEST_EMAIL, TEST_PASS");
}

const anonHeaders=()=>({
  "apikey":SUPABASE_ANON_KEY,
  "Authorization":`Bearer ${SUPABASE_ANON_KEY}`,
  "Content-Type":"application/json"
});

const authHeaders=(jwt)=>({
  "apikey":SUPABASE_ANON_KEY,
  "Authorization":`Bearer ${jwt}`
});

export function setup(){
  const url=`${SUPABASE_URL}/auth/v1/token?grant_type=password`;
  const body=JSON.stringify({email:EMAIL,password:PASS});
  const res=http.post(url,body,{headers:anonHeaders(),tags:{name:"auth_login_setup"}});

  const ok=check(res,{
    "setup login 200":(r)=>r.status===200,
    "setup token exists":(r)=>!!r.json("access_token")
  });

  if(!ok){
    // show 1 failure sample in console
    console.log("LOGIN_FAIL_STATUS",res.status);
    console.log("LOGIN_FAIL_BODY",String(res.body||"").slice(0,500));
    throw new Error("Setup login failed. Check status/body above.");
  }

  return{jwt:res.json("access_token")};
}

export default function(data){
  const jwt=data.jwt;

  const url=`${SUPABASE_URL}/rest/v1/public_vw_weightbox?select=id,weightbox_id,weightbox_type,status,plant_name,area_name&order=weightbox_id.asc&limit=50`;
  const res=http.get(url,{headers:authHeaders(jwt),tags:{name:"read_weightbox"}});

  p95Read.add(res.timings.duration);

  const ok=check(res,{
    "read 200":(r)=>r.status===200
  });

  if(!ok) errRate.add(1);

  sleep(0.5);
}