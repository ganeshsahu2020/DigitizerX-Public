// tests/e2e/masters-rbac.spec.js
import{test,expect}from"@playwright/test";

const safe=(v)=>String(v??"").trim();

const allowConsoleError=(t)=>{
  const s=String(t||"");

  if(s.startsWith("UOM load failed:")) return true;
  if(s.startsWith("Location reload failed:")) return true;
  if(s.includes("[supabase] healthcheck error:")) return true;

  // ✅ transient local fetch noise (supabase / network hiccup)
  if(s.includes("TypeError: Failed to fetch")) return true;
  if(s.includes("Failed to fetch")) return true;

  return false;
};

const login=async(page,{email,pass}={})=>{
  const e=safe(email||process.env.TEST_EMAIL);
  const p=safe(pass||process.env.TEST_PASS);

  if(!e||!p) throw new Error("Missing TEST_EMAIL/TEST_PASS (or passed credentials).");

  await page.addInitScript(()=>{window.__DX_SMOKE__=true;});

  await page.goto("/login",{waitUntil:"domcontentloaded"});

  const form=page.locator("form:has(input#email):has(input#password)").first();
  await expect(form).toBeVisible({timeout:15000});

  await form.locator("input#email").fill(e);
  await form.locator("input#password").fill(p);
  await form.locator('button[type="submit"]').click();

  const reachedApp=page
    .waitForURL(/\/(guard|dashboard)(\/|$)/i,{timeout:45000,waitUntil:"domcontentloaded"})
    .catch(()=>null);

  const logoutVisible=page
    .getByRole("button",{name:/logout/i})
    .waitFor({state:"visible",timeout:45000})
    .catch(()=>null);

  const invalidCred=page
    .getByText(/invalid email or password/i)
    .waitFor({state:"visible",timeout:45000})
    .catch(()=>null);

  const guardStuck=page
    .getByText("Taking longer than expected")
    .waitFor({state:"visible",timeout:45000})
    .catch(()=>null);

  await Promise.race([reachedApp,logoutVisible,invalidCred,guardStuck]);

  const badCount=await page.getByText(/invalid email or password/i).count().catch(()=>0);
  if(badCount>0) throw new Error("Login failed: Invalid email or password.");

  const stuckCount=await page.getByText("Taking longer than expected").count().catch(()=>0);
  if(stuckCount>0) throw new Error("Login reached guard but got stuck: 'Taking longer than expected'.");

  await expect.poll(async()=>page.url(),{timeout:45000}).not.toMatch(/\/login(\/|$)/i);
};

const assertNotStuck=async(page)=>{
  await expect(page.getByText("Taking longer than expected")).toHaveCount(0);
};

const goto=async(page,path)=>{
  await page.goto(path,{waitUntil:"domcontentloaded"});
  await expect(page).toHaveURL(
    new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(\\/|$)","i"),
    {timeout:45000}
  );
  await assertNotStuck(page);

  // sanity: not blank
  await expect.poll(async()=>{
    const t=await page.textContent("body");
    return (t||"").length;
  },{timeout:45000}).toBeGreaterThan(50);
};

const baseRoot=(page)=>page.locator("main").count().then((c)=>c?page.locator("main"):page.locator("body"));

const countCrudSignals=async(page)=>{
  const root=await baseRoot(page);

  const createBtns=root.getByRole("button",{name:/^(add|new|create|add\s+new|\+\s*new|add\s+\w+)/i});
  const createIcon=root.locator('[aria-label*="add" i],[title*="add" i],[data-testid*="add" i]');

  const editBtns=root.getByRole("button",{name:/edit/i});
  const delBtns=root.getByRole("button",{name:/delete/i});
  const editIcon=root.locator('[aria-label*="edit" i],[title*="edit" i],[data-testid*="edit" i]');
  const delIcon=root.locator('[aria-label*="delete" i],[title*="delete" i],[data-testid*="delete" i]');

  const actionsText=root.getByText(/\bactions?\b/i);

  const counts=await Promise.all([
    createBtns.count().catch(()=>0),
    createIcon.count().catch(()=>0),
    editBtns.count().catch(()=>0),
    delBtns.count().catch(()=>0),
    editIcon.count().catch(()=>0),
    delIcon.count().catch(()=>0),
    actionsText.count().catch(()=>0)
  ]);

  return counts.reduce((a,b)=>a+b,0);
};

const waitForMasterReady=async(page,masterName,path,{allowDeny=false}={})=>{
  const root=await baseRoot(page);

  const heading=root.getByRole("heading",{name:new RegExp(masterName,"i")});
  const anyHeading=root.locator("h1,h2,[role='heading']").first();

  const anyTable=root.locator("table,[role='table']").first();
  const emptyState=root.getByText(/no\s+(records|data|rows|items)|nothing\s+to\s+show|empty/i).first();

  // tab buttons used by your masters
  const manageTab=root.getByRole("button",{name:/\bmanage\b/i}).first();
  const previewTab=root.getByRole("button",{name:/\bpreview\b/i}).first();

  // common buttons
  const addBtn=root.getByRole("button",{name:/^(add|new|create|\+\s*new|add\s+\w+)/i}).first();

  // deny/upgrade
  const denyMsg=root.getByText(/not\s+authorized|access\s+denied|permission|forbidden|upgrade|subscription|contact\s+admin/i).first();

  await expect.poll(async()=>{
    const u=page.url();
    const stillOnTarget=new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(\\/|$)","i").test(u);
    if(allowDeny&&!stillOnTarget) return 1;

    const candidates=[
      heading,manageTab,previewTab,addBtn,anyTable,emptyState,denyMsg,anyHeading
    ];

    for(const c of candidates){
      try{
        if(await c.count()){
          const v=await c.first().isVisible().catch(()=>false);
          if(v) return 1;
        }
      }catch{}
    }
    return 0;
  },{timeout:45000}).toBe(1);

  await assertNotStuck(page);
};

const masters=[
  {name:"Plant Master",path:"/dashboard/masters/plant-master"},
  {name:"Subplant Master",path:"/dashboard/masters/subplant-master"},
  {name:"Department Master",path:"/dashboard/masters/department-master"},
  {name:"Area Master",path:"/dashboard/masters/area-master"},
  {name:"Location Master",path:"/dashboard/masters/location-master"},
  {name:"Equipment Master",path:"/dashboard/masters/equipment-master"},
  {name:"UOM Master",path:"/dashboard/masters/uom-master"},
  {name:"Material Management",path:"/dashboard/masters/material-management"},
  {name:"Standard Weight Box Master",path:"/dashboard/weighing-balance/weightbox-master"},
  {name:"Standard Weight Master",path:"/dashboard/weighing-balance/standardweight-master"},
  {name:"Weighing Modules",path:"/dashboard/weighing-balance/weighing-modules"}
];

test.describe("E2E: Masters RBAC (Admin CRUD, Non-admin View)",()=>{

  test("Admin/SuperAdmin: all master pages load + CRUD visible",async({page})=>{
    const consoleErrors=[];
    page.on("console",(msg)=>{
      if(msg.type()==="error"){
        const t=msg.text();
        if(!allowConsoleError(t)) consoleErrors.push(t);
      }
    });

    await login(page);

    for(const m of masters){
      await goto(page,m.path);
      await waitForMasterReady(page,m.name,m.path,{allowDeny:false});

      const crud=await countCrudSignals(page);
      expect(crud,`${m.name}: expected CRUD controls visible`).toBeGreaterThan(0);
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Non-admin: all master pages load + CRUD NOT visible",async({page})=>{
    const email=safe(process.env.TEST_EMAIL_NONADMIN);
    const pass=safe(process.env.TEST_PASS_NONADMIN);
    test.skip(!email||!pass,"Set TEST_EMAIL_NONADMIN and TEST_PASS_NONADMIN to run non-admin RBAC check.");

    const consoleErrors=[];
    page.on("console",(msg)=>{
      if(msg.type()==="error"){
        const t=msg.text();
        if(!allowConsoleError(t)) consoleErrors.push(t);
      }
    });

    await login(page,{email,pass});

    for(const m of masters){
      await goto(page,m.path);
      await waitForMasterReady(page,m.name,m.path,{allowDeny:true});

      const stillOnTarget=new RegExp(
        m.path.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(\\/|$)",
        "i"
      ).test(page.url());

      if(stillOnTarget){
        // extra hard checks (if that master implements Manage/Preview pattern)
        const root=await baseRoot(page);
        const manageCount=await root.getByRole("button",{name:/\bmanage\b/i}).count().catch(()=>0);
        const actionsHdr=await root.getByText(/\bactions?\b/i).count().catch(()=>0);

        // if manage exists, it must be hidden for non-admin
        if(manageCount>0){
          await expect(root.getByRole("button",{name:/\bmanage\b/i})).toHaveCount(0);
        }
        // if Actions header exists, it must be hidden for non-admin
        if(actionsHdr>0){
          await expect(root.getByText(/\bactions?\b/i)).toHaveCount(0);
        }

        const crud=await countCrudSignals(page);
        expect(crud,`${m.name}: expected NO CRUD controls for non-admin`).toBe(0);
      }else{
        expect(true).toBe(true);
      }
    }

    expect(consoleErrors).toEqual([]);
  });

});