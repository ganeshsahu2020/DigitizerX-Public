// tests/e2e/user-management-rbac.spec.js
import {test,expect}from"@playwright/test";

const safe=(v)=>String(v??"").trim();

const allowConsoleError=(t)=>{
  const s=String(t||"");

  // ✅ Known dev-only noise (same allowlist style as smoke)
  if(s.startsWith("UOM load failed:")) return true;
  if(s.startsWith("Location reload failed:")) return true;
  if(s.includes("[supabase] healthcheck error:")) return true;

  return false;
};

const login=async(page,{email,pass}={})=>{
  const e=safe(email||process.env.TEST_EMAIL);
  const p=safe(pass||process.env.TEST_PASS);

  if(!e||!p) throw new Error("Missing TEST_EMAIL/TEST_PASS (or passed credentials).");

  // ✅ enable smoke-ish mode inside app (read by supabaseClient.js)
  await page.addInitScript(()=>{window.__DX_SMOKE__=true;});

  await page.goto("/login",{waitUntil:"domcontentloaded"});

  await page.locator("input#email").fill(e);
  await page.locator("input#password").fill(p);

  // ✅ submit button inside form only (avoids header Login button collisions)
  await page.locator("form").locator('button[type="submit"]').click();

  // ✅ app: /guard -> /dashboard
  await page.waitForURL(/\/(guard|dashboard)(\/|$)/i,{timeout:45000});

  await expect(page.getByText(/invalid email or password/i)).toHaveCount(0);
};

const assertNotStuck=async(page)=>{
  await expect(page.getByText("Taking longer than expected")).toHaveCount(0);
};

const gotoUserManagement=async(page)=>{
  await page.goto("/dashboard/user-authorization/user-management",{waitUntil:"domcontentloaded"});
  await expect(page).toHaveURL(/\/dashboard\/user-authorization\/user-management(\/|$)/i,{timeout:30000});
  await assertNotStuck(page);

  // ✅ page header must exist (matches your UI)
  await expect(page.getByRole("heading",{name:/user\s*management/i})).toBeVisible({timeout:30000});
};

const openPreviewAll=async(page)=>{
  const previewBtn=page.getByRole("button",{name:/preview\s*all/i}).first();
  await expect(previewBtn).toBeVisible({timeout:30000});
  await previewBtn.click();
  await assertNotStuck(page);

  // allow SPA render to settle
  await page.waitForTimeout(250);
};

const waitForUserListReady=async(page)=>{
  await assertNotStuck(page);

  // Basic sanity: not blank
  await expect.poll(async()=>{
    const t=await page.textContent("body");
    return (t||"").length;
  },{timeout:45000}).toBeGreaterThan(50);

  // ✅ Preferred: Ant Design table/list (your app uses antd)
  const antTable=page.locator(".ant-table-wrapper,.ant-table").first();
  const antList=page.locator(".ant-list,.ant-list-items").first();

  // ✅ Generic fallback
  const anyTable=page.locator("table,[role='table']").first();

  // ✅ Empty-state fallback (still counts as “list UI exists”)
  const emptyState=page.getByText(/no\s+(users|records|data)|nothing\s+to\s+show|empty/i).first();

  // ✅ Row-level fallbacks (AntD rows or any obvious row pattern)
  const rowCandidates=page.locator(
    ".ant-table-tbody > tr,[role='row'],tbody tr,.dx-row,[data-row],[data-testid*='row' i],[data-testid*='user' i]"
  );

  // 1) Wait until the page shows ANY “list UI exists” signal
  await expect.poll(async()=>{
    const checks=await Promise.all([
      antTable.count().catch(()=>0),
      antList.count().catch(()=>0),
      anyTable.count().catch(()=>0),
      emptyState.count().catch(()=>0)
    ]);

    // If any container exists, ensure it is visible
    if(checks[0]>0){
      const v=await antTable.isVisible().catch(()=>false);
      return v?1:0;
    }
    if(checks[1]>0){
      const v=await antList.isVisible().catch(()=>false);
      return v?1:0;
    }
    if(checks[2]>0){
      const v=await anyTable.isVisible().catch(()=>false);
      return v?1:0;
    }

    // Empty state text is enough
    if(checks[3]>0) return 1;

    // Or any rows exist
    const rows=await rowCandidates.count().catch(()=>0);
    return rows>0?1:0;
  },{timeout:45000}).toBe(1);

  // 2) Wait for at least 1 data row OR empty-state
  await expect.poll(async()=>{
    const empty=await emptyState.count().catch(()=>0);
    if(empty>0) return 1;

    const antRows=await page.locator(".ant-table-tbody > tr").count().catch(()=>0);
    if(antRows>0) return antRows;

    const htmlRows=await page.locator("tbody tr").count().catch(()=>0);
    if(htmlRows>0) return htmlRows;

    const anyRows=await rowCandidates.count().catch(()=>0);
    return anyRows;
  },{timeout:45000}).toBeGreaterThan(0);
};

const countActionControls=async(page)=>{
  // Prefer main if present; otherwise body.
  const mainCount=await page.locator("main").count();
  const base=mainCount?page.locator("main"):page.locator("body");

  // Try to narrow to list containers if present (Preview All)
  const scopedCandidates=[
    base.locator(".ant-table-wrapper,.ant-table").first(),
    base.locator(".ant-list,.ant-list-items").first(),
    base.locator("table,[role='table']").first(),
    base
  ];

  let root=base;
  for(const c of scopedCandidates){
    try{
      if(await c.count()){
        const v=await c.isVisible().catch(()=>false);
        if(v){root=c;break;}
      }
    }catch{}
  }

  // Button-based actions
  const editBtns=root.getByRole("button",{name:/edit/i});
  const delBtns=root.getByRole("button",{name:/delete/i});

  // Icon/menu actions (aria-label/title)
  const editIcon=root.locator('[aria-label*="edit" i],[title*="edit" i],[data-testid*="edit" i]');
  const delIcon=root.locator('[aria-label*="delete" i],[title*="delete" i],[data-testid*="delete" i]');

  // Text actions (rare)
  const editText=root.getByText(/^edit$/i);
  const delText=root.getByText(/^delete$/i);

  const counts=await Promise.all([
    editBtns.count(),
    delBtns.count(),
    editIcon.count(),
    delIcon.count(),
    editText.count(),
    delText.count()
  ]);

  return counts.reduce((a,b)=>a+b,0);
};

test.describe("E2E: User Management RBAC",()=>{

  test("Admin/SuperAdmin: UserManagement loads + Edit/Delete visible",async({page})=>{
    const consoleErrors=[];
    page.on("console",(msg)=>{
      if(msg.type()==="error"){
        const t=msg.text();
        if(!allowConsoleError(t)) consoleErrors.push(t);
      }
    });

    await login(page);
    await gotoUserManagement(page);

    // ✅ Your page defaults to Manage (form). Switch to Preview All for list/actions.
    await openPreviewAll(page);
    await waitForUserListReady(page);

    const actions=await countActionControls(page);
    expect(actions).toBeGreaterThan(0);

    expect(consoleErrors).toEqual([]);
  });

  test("Non-admin: UserManagement loads + Edit/Delete NOT visible",async({page})=>{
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
    await gotoUserManagement(page);

    await openPreviewAll(page);
    await waitForUserListReady(page);

    const actions=await countActionControls(page);
    expect(actions).toBe(0);

    expect(consoleErrors).toEqual([]);
  });

});