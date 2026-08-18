// tests/e2e/placeholder.spec.js
import {test,expect}from"@playwright/test";

test("E2E placeholder",async({page})=>{
  await page.goto("/");
  await expect(page).toHaveURL(/http/);
});