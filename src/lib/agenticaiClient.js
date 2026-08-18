// src/lib/agenticaiClient.js
const BASE=(import.meta.env.VITE_AGENTICAI_BASE_URL||"/agentic").replace(/\/+$/,"");
const PREFIX=(import.meta.env.VITE_AGENTICAI_PREFIX||"").replace(/\/+$/,"");
const ROOT=PREFIX?`${BASE}${PREFIX.startsWith("/")?"":"/"}${PREFIX}`:BASE;

// small timeout wrapper
const withTimeout=(p,ms,msg)=>new Promise((res,rej)=>{
  const t=setTimeout(()=>rej(new Error(msg||`Timeout after ${ms}ms`)),ms);
  p.then((v)=>{clearTimeout(t);res(v);}).catch((e)=>{clearTimeout(t);rej(e);});
});

const json=async(res)=>{
  if(!res.ok){
    const text=await res.text();
    throw new Error(`AgenticAI ${res.url} ${res.status}: ${text}`);
  }
  return res.json();
};

/** modes: "dev"|"pharma"|"infra"|"testing"|"notebook" */
export const callAgenticChat=async(mode,prompt,options)=>{
  const messages=[];
  if(mode==="dev"){
    messages.push({role:"system",content:"You are AgenticAI, a senior React + TypeScript + Supabase engineer helping design and debug the DigitizerX Pharma MES project."});
  }else if(mode==="pharma"){
    messages.push({role:"system",content:"You are a Pharma MES and GMP expert helping design compliant workflows for material handling, weighing balances, sampling, and production."});
  }else if(mode==="infra"){
    messages.push({role:"system",content:"You are an infra & DevOps assistant. You can reason about Docker containers, Kubernetes namespaces, and deployments."});
  }else if(mode==="testing"){
    messages.push({role:"system",content:"You are a test & QA assistant. Help design Playwright/Cypress tests, analyze logs, and suggest SQL checks for Supabase."});
  }else if(mode==="notebook"){
    messages.push({role:"system",content:"You are a research notebook assistant. Help summarize, organize, and refine my notes and designs for DigitizerX."});
  }

  if(options?.extraContext){
    messages.push({role:"user",content:`Extra context:\n${options.extraContext}`});
  }
  messages.push({role:"user",content:prompt});

  const payload={messages};
  if(options?.sessionId){payload.session_id=options.sessionId;}

  if(import.meta.env.DEV){
    console.debug("[AgenticAI] POST",`${ROOT}/chat`);
  }

  const doFetch=fetch(`${ROOT}/chat`,{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(payload)
  });

  const res=await withTimeout(doFetch,15000,"AgenticAI /chat timeout");
  const data=await json(res);
  return data.reply;
};

// Helpers get short timeouts so UI never hangs
export const fetchDockerInfo=async()=>{
  try{
    const res=await withTimeout(fetch(`${ROOT}/tools/docker/containers`),3000,"docker/tools timeout");
    if(!res.ok){return `Docker API error ${res.status}`;}
    const items=await res.json();
    if(!items.length){return "No Docker containers found (Docker may not be running).";}
    return items.map((c)=>`${c.name} [${c.status}] - ${c.image}`).join("\n");
  }catch(e){
    return `Docker info unavailable (${e.message})`;
  }
};

export const fetchK8sInfo=async()=>{
  try{
    const res=await withTimeout(fetch(`${ROOT}/tools/k8s/namespaces`),3000,"k8s/tools timeout");
    if(!res.ok){return `K8s API error ${res.status}`;}
    const items=await res.json();
    if(!items.length){return "No namespaces found (no kubeconfig/cluster?).";}
    return items.map((n)=>n.name).join("\n");
  }catch(e){
    return `K8s info unavailable (${e.message})`;
  }
};

export const fetchRecentMemory=async(limit=5)=>{
  try{
    const res=await withTimeout(fetch(`${ROOT}/memory/recent?limit=${limit}`),3000,"memory/tools timeout");
    if(!res.ok){return `Memory API error ${res.status}`;}
    const entries=await res.json();
    if(!entries.length){return "No memory entries yet.";}
    return entries.map((e)=>`${e.key}:\n${JSON.stringify(e.value,null,2)}`).join("\n\n");
  }catch(e){
    return `Memory info unavailable (${e.message})`;
  }
};
