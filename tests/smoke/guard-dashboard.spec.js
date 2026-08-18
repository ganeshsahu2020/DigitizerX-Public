// tests/smoke/guard-dashboard.spec.js
import {test,expect}from"@playwright/test";

const safe=(v)=>String(v??"").trim();

const smokeProfile=(()=>{
  const p=safe(process.env.DX_SMOKE_PROFILE).toLowerCase();
  if(p==="admin") return"admin";
  if(p==="public_free"||p==="public_pro"||p==="public") return"public";
  return"admin";
})();

const isPublic=smokeProfile==="public";

const allowConsoleError=(t)=>{
  const s=String(t||"");
  if(s.startsWith("UOM load failed:")) return true;
  if(s.startsWith("Location reload failed:")) return true;
  if(s.includes("[supabase] healthcheck error:")) return true;
  if(s.includes("Failed to load resource")&&s.includes("status of 403")) return true;
  if(s.includes("Failed to load resource")&&s.includes("status of 401")) return true;
  return false;
};

async function hasAnyVisible(page,locators){
  for(const locator of locators){
    try{
      const count=await locator.count();
      if(count>0) return true;
    }catch{}
  }
  return false;
}

test("Sanity: guard -> dashboard",async({page})=>{
  const consoleErrors=[];

  page.on("console",(msg)=>{
    if(msg.type()==="error"){
      const t=msg.text();
      if(!allowConsoleError(t)) consoleErrors.push(t);
    }
  });

  await page.addInitScript(()=>{window.__DX_SMOKE__=true;});

  await page.goto("/guard",{waitUntil:"domcontentloaded"});
  await page.waitForURL(/\/(dashboard|academy)(\/|$)/i,{timeout:45_000});

  if(isPublic){
    await expect(page.getByText("Taking longer than expected")).toHaveCount(0);

    await page.waitForTimeout(1500);

    const url=page.url();

    expect(
      /\/academy(\/|$)/i.test(url)||
      /\/dashboard(\/|$)/i.test(url)
    ).toBe(true);

    const academySignals=[
      page.getByText(/pro academy/i),
      page.getByText(/required before pro workflows/i),
      page.getByText(/digitizerx pro certification/i),
      page.getByText(/training required/i)
    ];

    const dashboardSignals=[
      page.getByText("Module Launcher"),
      page.locator("aside").getByText("Modules",{exact:true})
    ];

    if(/\/academy(\/|$)/i.test(url)){
      const matched=await hasAnyVisible(page,academySignals);
      expect(matched).toBeTruthy();
    }else if(/\/dashboard(\/|$)/i.test(url)){
      const dashboardMatched=await hasAnyVisible(page,dashboardSignals);

      if(dashboardMatched){
        expect(dashboardMatched).toBeTruthy();
      }else{
        await page.waitForTimeout(2000);

        const finalUrl=page.url();

        if(/\/academy(\/|$)/i.test(finalUrl)){
          const academyMatched=await hasAnyVisible(page,academySignals);
          expect(academyMatched).toBeTruthy();
        }else{
          const finalDashboardMatched=await hasAnyVisible(page,dashboardSignals);
          expect(finalDashboardMatched).toBeTruthy();
        }
      }
    }else{
      throw new Error(`Unexpected post-login route: ${url}`);
    }
  }else{
    await expect(page).toHaveURL(/\/dashboard(\/|$)/i);
    await expect(page.getByText("Taking longer than expected")).toHaveCount(0);
    await expect(page.getByRole("button",{name:/logout/i})).toHaveCount(1);
    await expect(page.getByText("Module Launcher")).toHaveCount(1);
    await expect(page.locator("aside").getByText("Modules",{exact:true})).toHaveCount(1);
  }

  expect(consoleErrors).toEqual([]);
});