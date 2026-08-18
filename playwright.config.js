// playwright.config.js
import {defineConfig}from"@playwright/test";

const isSmoke=()=>{
  const v=String(process.env.PW_SMOKE||"").trim().toLowerCase();
  return v==="1"||v==="true"||v==="yes";
};

const isCI=()=>String(process.env.CI||"").toLowerCase()==="true";

export default defineConfig({
  testDir:"./tests",
  timeout:isCI()?120_000:60_000,
  workers:undefined,
  retries:0,
  ...(isSmoke()?{workers:1,retries:1}:{ }),

  use:{
    baseURL:String(process.env.BASE_URL||"http://localhost:5173").trim(),
    headless:true,
    actionTimeout:isCI()?30_000:15_000,
    navigationTimeout:isCI()?60_000:30_000,
    screenshot:"only-on-failure",
    video:"retain-on-failure",
    trace:"retain-on-failure"
  },

  projects:[
    {
      name:"setup",
      testMatch:/.*login\.setup\.js/
    },
    {
      name:"smoke",
      testMatch:/.*tests[\/\\]smoke[\/\\].*\.spec\.js/,
      use:{
        storageState:"tests/.auth/admin.json"
      },
      dependencies:["setup"]
    }
  ]
});