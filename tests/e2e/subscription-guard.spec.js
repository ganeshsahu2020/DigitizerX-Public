import {test,expect}from"@playwright/test";

const safe=(v)=>String(v??"").trim();

const login=async(page)=>{
  await page.addInitScript(()=>{window.__DX_SMOKE__=true;});
  await page.goto("/login",{waitUntil:"domcontentloaded"});

  await page.locator("input#email").fill(safe(process.env.TEST_EMAIL));
  await page.locator("input#password").fill(safe(process.env.TEST_PASS));
  await page.locator("form").locator('button[type="submit"]').click();

  await page.waitForURL(/\/(guard|dashboard)(\/|$)/i,{timeout:45000});
};

test("E2E: guard resolves to dashboard (no infinite guard)",async({page})=>{
  await login(page);

  await expect(page.getByText("Taking longer than expected")).toHaveCount(0);

  await page.waitForURL(/\/dashboard(\/|$)/i,{timeout:45000});

  const bodyText=await page.textContent("body");
  expect((bodyText||"").length).toBeGreaterThan(20);
});