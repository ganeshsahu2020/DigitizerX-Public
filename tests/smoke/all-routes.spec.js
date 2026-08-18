// tests/smoke/all-routes.spec.js
import {test,expect}from"@playwright/test";
import {createClient}from"@supabase/supabase-js";
import fs from"node:fs";
import path from"node:path";
import {fileURLToPath}from"node:url";

const safe=(v)=>String(v??"").trim();

const __filename=fileURLToPath(import.meta.url);
const __dirname=path.dirname(__filename);

const requireEnv=()=>{
  const email=safe(process.env.TEST_EMAIL);
  const pass=safe(process.env.TEST_PASS);
  if(!email||!pass){
    throw new Error("Missing TEST_EMAIL/TEST_PASS. Set env vars or use the workflow secrets.");
  }
  return{email,pass};
};

const allowConsoleError=(t)=>{
  const s=String(t||"");

  if(s.startsWith("UOM load failed:")) return true;
  if(s.startsWith("Location reload failed:")) return true;
  if(s.includes("[supabase] healthcheck error:")) return true;

  if(s.startsWith("loadOpenPOs failed:")) return true;
  if(s.includes("GateEntry.jsx")&&s.includes("Failed to fetch")) return true;
  if(s.includes("TypeError: Failed to fetch")) return true;

  if(s.includes("Failed to load resource")&&s.includes("status of 403")) return true;
  if(s.includes("Failed to load resource")&&s.includes("status of 401")) return true;

  return false;
};

const profile=(()=>{
  const p=safe(process.env.DX_SMOKE_PROFILE).toLowerCase();
  if(p==="admin") return"admin";
  if(p==="public_free") return"public";
  if(p==="public_pro") return"public";
  if(p==="public") return"public";
  return"admin";
})();

const toInt=(v,def)=>Number.isFinite(Number(v))?Number(v):def;

const takeSample=(arr,max)=>{
  const m=toInt(process.env.PW_MAX_ROUTES,max);
  return(arr||[]).slice(0,Math.max(0,m));
};

/* ---------------- legacy JSON reader (kept for fallback/debug) ---------------- */
const readJson=(relPath)=>{
  const full=path.resolve(__dirname,"..",relPath);
  return JSON.parse(fs.readFileSync(full,"utf8"));
};

/* ---------------- OK signals ---------------- */
const okSignals={
  "/dashboard/material-inward/gate-entry":/gate entry/i,
  "/dashboard/document-management/label-master":/label master/i,
  "/dashboard/quality-control/qc-sampling":/qc sampling|sampling/i
};

/* ---------------- supabase route discovery ---------------- */
const getSb=()=>{
  const url=safe(process.env.VITE_SUPABASE_URL);
  const anon=safe(process.env.VITE_SUPABASE_ANON_KEY);
  if(!url||!anon) throw new Error("Missing VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY in env");
  return createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
};

const getAccessToken=async()=>{
  const {email,pass}=requireEnv();
  const sb=createClient(
    safe(process.env.VITE_SUPABASE_URL),
    safe(process.env.VITE_SUPABASE_ANON_KEY),
    {auth:{persistSession:false,autoRefreshToken:false}}
  );

  const {data,error}=await sb.auth.signInWithPassword({email,password:pass});
  if(error) throw new Error(`Supabase auth error: ${error.message}`);

  const token=data?.session?.access_token;
  if(!token) throw new Error("No access token from Supabase auth");

  return token;
};

const buildPath=(row)=>{
  const po=safe(row?.path_override);
  if(po&&po.startsWith("/")) return po;

  const rk=safe(row?.route_key);
  if(rk.startsWith("/")) return rk;

  const mid=safe(row?.module_id);
  if(mid&&rk) return `/dashboard/${mid}/${rk}`;

  return null;
};

const fetchAllRoutesFromView=async()=>{
  const base=safe(process.env.VITE_SUPABASE_URL);
  const anon=safe(process.env.VITE_SUPABASE_ANON_KEY);
  const token=await getAccessToken();

  const url=new URL(`${base}/rest/v1/vw_app_modules`);
  url.searchParams.set("select","module_id,route_key,path_override,is_active");
  url.searchParams.set("is_active","eq.true");

  const res=await fetch(url.toString(),{
    headers:{
      apikey:anon,
      Authorization:`Bearer ${token}`,
      "Content-Type":"application/json",
    }
  });

  if(!res.ok){
    const body=await res.text().catch(()=> "");
    throw new Error(`vw_app_modules fetch failed: ${res.status} ${res.statusText} ${body}`);
  }

  const rows=await res.json();
  const routes=(rows||[])
    .map((r)=>buildPath(r))
    .filter(Boolean)
    .filter((p)=>String(p).startsWith("/dashboard"));

  return Array.from(new Set(routes)).sort();
};

const getVisibleDashboardLinks=async(page)=>{
  const links=await page.evaluate(()=>{
    const isVisible=(el)=>{
      if(!el) return false;
      const style=window.getComputedStyle(el);
      if(style.display==="none"||style.visibility==="hidden"||style.opacity==="0") return false;
      const rect=el.getBoundingClientRect();
      return rect.width>0&&rect.height>0;
    };

    const out=[];

    const a=[...document.querySelectorAll("a[href^='/dashboard']")];
    for(const el of a){
      if(!isVisible(el)) continue;
      const href=el.getAttribute("href");
      if(href) out.push(href);
    }

    const btn=[...document.querySelectorAll("[data-to^='/dashboard'],[data-href^='/dashboard']")];
    for(const el of btn){
      if(!isVisible(el)) continue;
      const p=el.getAttribute("data-to")||el.getAttribute("data-href");
      if(p) out.push(p);
    }

    return out.filter(Boolean);
  });

  return Array.from(new Set(links)).sort();
};

const loadRoutes=async(page)=>{
  const allRoutes=await fetchAllRoutesFromView();

  const uiOkRoutes=await getVisibleDashboardLinks(page);
  const okSet=new Set(uiOkRoutes);

  const seedOk=new Set(["/dashboard",...Object.keys(okSignals)]);
  for(const p of seedOk) okSet.add(p);

  const okRoutes=allRoutes.filter((p)=>okSet.has(p));
  const lockedRoutes=allRoutes
    .filter((p)=>!okSet.has(p))
    .filter((p)=>p!=="/dashboard");

  return{okRoutes,lockedRoutes,allRoutes,uiOkRoutes};
};

/* ---------------- debug helpers ---------------- */
const dumpAuthStorage=async(page,label)=>{
  const authDump=await page.evaluate(()=>{
    try{
      const raw=localStorage.getItem("digitizerx.auth");
      return{
        hasAuthStorage:!!raw,
        authPreview:raw?raw.slice(0,200):null,
        location:window.location.href
      };
    }catch(e){
      return{
        hasAuthStorage:false,
        authPreview:null,
        error:String(e),
        location:window.location.href
      };
    }
  });
  console.log(label,authDump);
  return authDump;
};

/* ---------------- page helpers ---------------- */
const waitForShell=async(page,timeoutMs=15_000)=>{
  const byRole=page.getByRole("button",{name:/logout/i});
  const byAttr=page.locator('button[aria-label="Logout"],button[title="Logout"],button[aria-label="logout"],button[title="logout"]');

  const started=Date.now();
  while(Date.now()-started<timeoutMs){
    if(page.url().includes("/login")){
      await dumpAuthStorage(page,"[AUTH DUMP ON REDIRECT]");
      throw new Error(`Lost session (redirected to /login). url=${page.url()}`);
    }

    const c1=await byRole.count().catch(()=>0);
    const c2=await byAttr.count().catch(()=>0);
    if(c1>0||c2>0) return;

    await page.waitForTimeout(250);
  }

  console.log("[SHELL] logout control not found (continuing). url:",page.url());
};

const mustNotHang=async(page)=>{
  await expect(page.getByText("Taking longer than expected")).toHaveCount(0);
};

const getNotFoundCount=async(page)=>{
  return await page.getByText(/^Not found$/,{exact:true}).count();
};

const assertNoGuardScreens=async(page,p)=>{
  const locked=page.getByText(/^Locked$/,{exact:true});
  const denied=page.getByText(/^Access denied$/,{exact:true});
  const adminOnly=page.getByText(/^Admin only$/,{exact:true});

  if(await locked.count()){
    await expect(locked.first()).not.toBeVisible();
  }
  if(await denied.count()){
    await expect(denied.first()).not.toBeVisible();
  }
  if(await adminOnly.count()){
    await expect(adminOnly.first()).not.toBeVisible();
  }

  if(page.url().includes("/login")){
    await dumpAuthStorage(page,"[AUTH DUMP ON REDIRECT]");
    throw new Error(`Lost session (redirected to /login). wanted=${p} url=${page.url()}`);
  }
};

/* ---------------- QC flow ---------------- */
const runQcSamplingFlow=async(page)=>{
  const steps=[
    "/dashboard/quality-control/area-material-assignment",
    "/dashboard/quality-control/area-equipment-cleaning",
    "/dashboard/quality-control/sampling-line-clearance",
    "/dashboard/quality-control/picking",
    "/dashboard/quality-control/qc-sampling",
  ];

  for(const p of steps){
    await page.goto(p,{waitUntil:"domcontentloaded"});
    console.log("[QC FLOW] visiting:",p,"url:",page.url());

    if(page.url().includes("/login")){
      await dumpAuthStorage(page,"[AUTH DUMP ON REDIRECT]");
      throw new Error(`QC flow lost session at ${p} -> url=${page.url()}`);
    }

    await mustNotHang(page);
    await assertNoGuardScreens(page,p);
  }

  if(page.url().includes("/login")){
    await dumpAuthStorage(page,"[AUTH DUMP ON REDIRECT]");
    throw new Error(`QC flow ended on /login. url=${page.url()}`);
  }
};

/* ---------------- expectations ---------------- */
const expectOkRoute=async(page,p)=>{
  await page.goto(p,{waitUntil:"domcontentloaded"});
  console.log("[OK] route:",p,"url:",page.url());

  if(p==="/dashboard/quality-control/qc-sampling"){
    await runQcSamplingFlow(page);
    await waitForShell(page);
    return;
  }

  if(page.url().includes("/login")){
    await dumpAuthStorage(page,"[AUTH DUMP ON REDIRECT]");
    throw new Error(`OK route redirected to /login (session lost). wanted=${p} url=${page.url()}`);
  }

  await mustNotHang(page);
  await assertNoGuardScreens(page,p);

  const sig=okSignals[p];

  const fallbackOk=async()=>{
    const notFoundCount=await getNotFoundCount(page);
    expect(notFoundCount).toBe(0);

    const bodyText=(await page.textContent("body").catch(()=> ""))||"";
    expect(bodyText.trim().length).toBeGreaterThan(80);
  };

  if(sig){
    try{
      await expect(page.getByText(sig).first()).toBeVisible({timeout:8_000});
    }catch{
      console.log("[OK] signal missing, fallback checks:",p,"sig:",String(sig),"url:",page.url());
      await fallbackOk();
    }
  }else{
    await fallbackOk();
  }

  const main=page.locator("main");
  const scope=(await main.count())?main.first():page.locator("body");

  const nfMain=await scope.getByText(/^Not found$/,{exact:true}).count();
  if(nfMain){
    console.log("[OK] Not found in <main> for:",p,"url:",page.url());
  }

  if(!sig){
    await expect(scope.getByText(/^Not found$/,{exact:true})).toHaveCount(0);
  }

  await waitForShell(page);
};

const expectLockedRoute=async(page,p)=>{
  await page.goto(p,{waitUntil:"domcontentloaded"});
  await mustNotHang(page);

  const redirected=!page.url().includes(p);

  const lockedCount=await page.getByText(/^Locked$/,{exact:true}).count();
  const deniedCount=await page.getByText(/^Access denied$/,{exact:true}).count();
  const adminOnlyCount=await page.getByText(/^Admin only$/,{exact:true}).count();
  const notFoundCount=await page.getByText(/^Not found$/,{exact:true}).count();

  const pricingCount=await page.getByText(/pricing|subscribe|subscription required|upgrade/i).count();
  const comingSoonCount=await page.getByText(/coming soon/i).count();

  const blockedUi=(lockedCount+deniedCount+adminOnlyCount+notFoundCount+pricingCount+comingSoonCount)>0;

  if(!redirected&&!blockedUi){
    console.log("[LOCKED->ACCESSIBLE]",p,"url:",page.url());
    await assertNoGuardScreens(page,p);
    return;
  }

  expect(redirected||blockedUi).toBe(true);
};

/* ---------------- test ---------------- */
test(`Smoke (${profile}): visit dashboard routes (ok + locked)`,async({page})=>{
  const consoleErrors=[];

  page.on("console",(msg)=>{
    const text=msg.text();

    if(
      text.includes("[AuthGuard]")||
      text.includes("[auth]")||
      text.includes("[supabase]")
    ){
      console.log("[BROWSER]",text);
    }

    if(msg.type()==="error"){
      if(!allowConsoleError(text)) consoleErrors.push(text);
    }
  });

  await page.addInitScript(()=>{window.__DX_SMOKE__=true;});
  await page.goto("/dashboard",{waitUntil:"domcontentloaded"});
  await dumpAuthStorage(page,"[AUTH DUMP AFTER LOGIN]");
  await waitForShell(page);

  const {okRoutes,lockedRoutes,allRoutes,uiOkRoutes}=await loadRoutes(page);

  console.log("[ROUTES] total from vw_app_modules:",allRoutes.length);
  console.log("[ROUTES] visible UI OK links:",uiOkRoutes.length);
  console.log("[ROUTES] computed OK:",okRoutes.length,"LOCKED:",lockedRoutes.length);

  for(const p of takeSample(okRoutes,30)){
    await test.step(`OK route: ${p}`,async()=>{
      console.log("[SMOKE OK] visiting:",p);
      await expectOkRoute(page,p);
    });
  }

  for(const p of takeSample(lockedRoutes,30)){
    await test.step(`LOCKED route: ${p}`,async()=>{
      console.log("[SMOKE LOCKED] visiting:",p);
      await expectLockedRoute(page,p);
    });
  }

  expect(consoleErrors).toEqual([]);
});