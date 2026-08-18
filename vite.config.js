// vite.config.js
import {fileURLToPath}from"url";
import {dirname,resolve}from"path";

import {defineConfig,loadEnv}from"vite";
import react from"@vitejs/plugin-react";
import tailwind from"@tailwindcss/vite";
import svgr from"vite-plugin-svgr";

const __filename=fileURLToPath(import.meta.url);
const __dirname=dirname(__filename);

export default defineConfig(({mode})=>{
  // ✅ Load only VITE_* variables from .env / .env.local / .env.[mode] etc.
  const env=loadEnv(mode,process.cwd(),"VITE_");

  const useSupabaseProxy=env.VITE_USE_SUPABASE_PROXY==="true";

  // ✅ Resolve Supabase origin safely
  let supabaseOrigin;
  try{
    // Prefer explicit origin if provided
    if(env.VITE_SUPABASE_ORIGIN){
      supabaseOrigin=String(env.VITE_SUPABASE_ORIGIN||"").trim();
    }else if(env.VITE_SUPABASE_URL){
      const raw=String(env.VITE_SUPABASE_URL||"").trim();

      // Validate format early (this is what was failing before)
      const url=new URL(raw);

      supabaseOrigin=url.origin;

      // If user asked for proxy but URL is localhost, allow override via ORIGIN
      if(useSupabaseProxy&&supabaseOrigin.includes("localhost")){
        supabaseOrigin=env.VITE_SUPABASE_ORIGIN||undefined;
      }
    }
  }catch(error){
    console.error("Error while resolving Supabase URL:",error);
    // keep supabaseOrigin undefined so proxy won't activate
    supabaseOrigin=undefined;
  }

  const proxyEntries={};

  // ✅ Optional Supabase proxy (only if enabled + origin resolved)
  if(useSupabaseProxy&&supabaseOrigin){
    proxyEntries["/supabase"]={
      target:supabaseOrigin,
      changeOrigin:true,
      secure:true,
      rewrite:(p)=>p.replace(/^\/supabase/,"")
    };
  }

  // ✅ Local agentic proxy (DEV only)
  if(mode==="development"){
    proxyEntries["/agentic/"]={
      target:"http://127.0.0.1:5132",
      changeOrigin:true,
      rewrite:(p)=>p.replace(/^\/agentic\//,"")
    };
  }

  return{
    plugins:[react(),tailwind(),svgr()],
    resolve:{alias:{"@":resolve(__dirname,"src")}},
    build:{
      outDir:"dist",
      assetsDir:"assets",
      sourcemap:true,
      chunkSizeWarningLimit:900,
      rollupOptions:{
        output:{} // ✅ let Vite/Rollup choose safe chunking
      }
    },
    server:{
      hmr:{overlay:false},
      port:5173,
      strictPort:false,
      open:true,
      cors:true,
      proxy:proxyEntries
    },
    optimizeDeps:{
      include:["react","react-dom"]
    }
  };
});