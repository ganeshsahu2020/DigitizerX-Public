// tests/login.setup.js
import {test,expect}from"@playwright/test";
import fs from"node:fs";
import path from"node:path";

const safe=(v)=>String(v??"").trim();

test("login setup",async({page})=>{
  const email=safe(process.env.TEST_EMAIL);
  const pass=safe(process.env.TEST_PASS);

  if(!email||!pass){
    throw new Error("Missing TEST_EMAIL/TEST_PASS");
  }

  const authDir=path.resolve("tests/.auth");
  fs.mkdirSync(authDir,{recursive:true});

  await page.goto("/login",{waitUntil:"domcontentloaded"});

  await page.locator("input#email").fill(email);
  await page.locator("input#password").fill(pass);
  await page.locator('form button[type="submit"]').click();

  await Promise.race([
    page.waitForURL(/\/(guard|dashboard|academy)(\/|$)/i,{timeout:45_000,waitUntil:"domcontentloaded"}),
    page.getByText(/invalid email or password/i).waitFor({state:"visible",timeout:45_000}).then(()=>{
      throw new Error("Login failed: invalid email or password");
    })
  ]);

  await expect(page.getByText(/invalid email or password/i)).toHaveCount(0);

  await page.context().storageState({path:"tests/.auth/admin.json"});
});