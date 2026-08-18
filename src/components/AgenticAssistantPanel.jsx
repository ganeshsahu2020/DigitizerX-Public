// src/components/AgenticAssistantPanel.jsx
import React,{useEffect,useMemo,useRef,useState}from "react";
import {useLocation}from "react-router-dom";

import {useAuth}from "../contexts/AuthContext";
import {
  callAgenticChat,
  fetchDockerInfo,
  fetchK8sInfo,
  fetchRecentMemory
}from "../lib/agenticaiClient";

const MODES=["dev","pharma","infra","testing","notebook"];

const modeLabel=(m)=>{
  if(m==="dev"){return "Dev / Coding Copilot";}
  if(m==="pharma"){return "Pharma MES Assistant";}
  if(m==="infra"){return "Infra & Ops Assistant";}
  if(m==="testing"){return "Testing & QA Assistant";}
  return "Notebook / Research";
};

// extract just the code block if present, otherwise full content
const extractCopyPayload=(content)=>{
  if(!content){return "";}
  const m=content.match(/```[\s\S]*?```/);
  if(!m){return content;}
  let code=m[0]||"";
  code=code.replace(/^```[a-zA-Z0-9_-]*\n?/,"");
  code=code.replace(/```$/,"");
  return code.trim();
};

const AgenticAssistantPanel=({currentRoute,activePo,currentUserRole,onClose}={})=>{
  const {session}=useAuth();
  const location=useLocation();

  const [mode,setMode]=useState("dev");
  const [prompt,setPrompt]=useState("");
  const [isLoading,setIsLoading]=useState(false);

  const [includeDocker,setIncludeDocker]=useState(false);
  const [includeK8s,setIncludeK8s]=useState(false);
  const [includeMemory,setIncludeMemory]=useState(false);

  // local visible conversation history (user + assistant)
  const [messages,setMessages]=useState([]);

  const scrollRef=useRef(null);
  const inputRef=useRef(null);

  // copy button state
  const [copiedIndex,setCopiedIndex]=useState(null);

  // local dismiss state so panel can fully disappear if parent does not handle onClose
  const [dismissed,setDismissed]=useState(false);

  // 🔔 quick backend ping feedback
  const [pingMsg,setPingMsg]=useState("");

  const helperText=useMemo(()=>{
    if(mode==="dev"){
      return "Ask for code snippets, refactors, Supabase queries, or module designs for DigitizerX.";
    }
    if(mode==="pharma"){
      return "Ask about GMP flows, MES submodules, labels, balances, sampling, or StageOutRelocate.";
    }
    if(mode==="infra"){
      return "Ask about what is running, deployment strategies, or how to read Docker/K8s info.";
    }
    if(mode==="testing"){
      return "Paste logs or scenarios and ask for Playwright/Cypress tests or SQL checks.";
    }
    return "Use this as a notebook to summarize and refine your ongoing ideas.";
  },[mode]);

  const userId=session?.user?.id||"anon";
  const userEmail=session?.user?.email||"unknown@digitizerx";
  const roleLabel=useMemo(()=>{
    if(Array.isArray(currentUserRole)&&currentUserRole.length){
      return currentUserRole.join(", ");
    }
    if(typeof currentUserRole==="string"&&currentUserRole.trim()){
      return currentUserRole;
    }
    return "Unknown";
  },[currentUserRole]);

  // per-user + per-mode memory key
  const sessionKey=useMemo(
    ()=>`digitizerx:${userId}:${mode}`,
    [userId,mode]
  );

  const effectiveRoute=currentRoute||location.pathname||"(unknown)";
  const effectivePo=activePo||"none";

  // auto-scroll to latest message
  useEffect(()=>{
    if(scrollRef.current){
      scrollRef.current.scrollTop=scrollRef.current.scrollHeight;
    }
  },[messages]);

  // refocus input after each answer
  useEffect(()=>{
    if(!isLoading&&inputRef.current){
      inputRef.current.focus();
    }
  },[isLoading]);

  const handleCopy=(content,idx)=>{
    try{
      if(typeof navigator==="undefined"||!navigator.clipboard){return;}
      const payload=extractCopyPayload(content);
      if(!payload){return;}
      navigator.clipboard.writeText(payload).then(()=>{
        setCopiedIndex(idx);
        setTimeout(()=>{
          setCopiedIndex((current)=> current===idx?null:current);
        },1500);
      }).catch(()=>{});
    }catch{}
  };

  const handlePing=async()=>{
    setPingMsg("Pinging…");
    try{
      const reply=await callAgenticChat("dev","ping",{sessionId:"dx:selftest"});
      setPingMsg(`OK: ${reply}`);
    }catch(e){
      setPingMsg(`ERROR: ${e?.message||"Unknown"}`);
    }
  };

  const handleAsk=async()=>{
    const trimmed=prompt.trim();
    if(!trimmed){return;}

    const userMsg={role:"user",content:trimmed};
    const thinkingMsg={role:"assistant",content:"AgenticAI is thinking…"};

    // push user + placeholder assistant message
    setMessages((prev)=>[...prev,userMsg,thinkingMsg]);
    setIsLoading(true);

    try{
      // 🔎 Always include DigitizerX context first
      let extraContext=`[DigitizerX context]\n\n`+
        `Route: ${effectiveRoute}\n`+
        `Active PO: ${effectivePo}\n`+
        `User: ${userEmail}\n`+
        `User role: ${roleLabel}\n\n`;

      if(includeDocker){
        const docker=await fetchDockerInfo();
        extraContext+=`[Docker]\n${docker}\n\n`;
      }
      if(includeK8s){
        const k8s=await fetchK8sInfo();
        extraContext+=`[Kubernetes]\n${k8s}\n\n`;
      }
      if(includeMemory){
        const mem=await fetchRecentMemory(5);
        extraContext+=`[Recent AgenticAI memory]\n${mem}\n\n`;
      }

      const reply=await callAgenticChat(mode,trimmed,{
        sessionId:sessionKey,
        extraContext:extraContext||undefined
      });

      // replace the last (thinking) assistant message with the real reply
      setMessages((prev)=>{
        if(!prev.length){return prev;}
        const clone=[...prev];
        clone[clone.length-1]={role:"assistant",content:reply};
        return clone;
      });
    }catch(err){
      console.error(err);
      setMessages((prev)=>{
        if(!prev.length){return prev;}
        const clone=[...prev];
        clone[clone.length-1]={
          role:"assistant",
          content:`AgenticAI error. ${err?.message||"Check backend logs."}`
        };
        return clone;
      });
    }finally{
      setIsLoading(false);
      setPrompt("");
    }
  };

  const handleClose=()=>{
    if(onClose){
      onClose();
    }else{
      setDismissed(true);
    }
  };

  // ✅ early-return AFTER all hooks – safe for hooks rules
  if(dismissed){return null;}

  return(
    <div
      style={{
        padding:"1rem",
        display:"flex",
        flexDirection:"column",
        gap:"0.75rem",
        height:"100%",
        background:"#020617",
        color:"#e5e7eb"
      }}
    >
      {/* Header + Close */}
      <div
        style={{
          display:"flex",
          justifyContent:"space-between",
          alignItems:"flex-start",
          gap:"0.75rem"
        }}
      >
        <div>
          <h2 style={{fontSize:"1.25rem",marginBottom:"0.25rem"}}>AgenticAI Assistant</h2>
          <p style={{fontSize:"0.8rem",opacity:0.8}}>
            Memory key: <code>{sessionKey}</code>
          </p>
          <p style={{fontSize:"0.75rem",opacity:0.7}}>
            Context: {effectiveRoute} · PO: {effectivePo} · {userEmail}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          title="Close assistant"
          style={{
            border:"1px solid #4b5563",
            borderRadius:"999px",
            width:"1.75rem",
            height:"1.75rem",
            display:"flex",
            alignItems:"center",
            justifyContent:"center",
            background:"#020617",
            color:"#e5e7eb",
            cursor:"pointer",
            fontSize:"1rem",
            lineHeight:1,
            padding:0
          }}
        >
          ×
        </button>
      </div>

      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"center"}}>
        <label style={{fontSize:"0.8rem"}}>Mode:</label>
        <select
          value={mode}
          onChange={(e)=>setMode(e.target.value)}
          style={{
            background:"#020617",
            color:"#e5e7eb",
            borderRadius:"999px",
            border:"1px solid #4b5563",
            padding:"0.25rem 0.6rem",
            fontSize:"0.85rem"
          }}
        >
          {MODES.map((m)=>(
            <option key={m}value={m}>{modeLabel(m)}</option>
          ))}
        </select>
      </div>

      <p style={{fontSize:"0.8rem",opacity:0.8}}>{helperText}</p>

      {/* Conversation window */}
      <div
        ref={scrollRef}
        style={{
          flex:"1 1 auto",
          borderRadius:"0.75rem",
          border:"1px solid #4b5563",
          padding:"0.75rem",
          background:"#020617",
          overflow:"auto",
          fontSize:"0.9rem"
        }}
      >
        {messages.length===0&&(
          <span style={{opacity:0.7,fontSize:"0.85rem"}}>
            AgenticAI’s answers and your questions will appear here.
          </span>
        )}
        {messages.map((m,idx)=>{
          const isAssistant=m.role==="assistant";
          return(
            <div
              key={idx}
              style={{
                marginBottom:"0.5rem",
                padding:"0.4rem 0.6rem",
                borderRadius:"0.5rem",
                background:isAssistant?"rgba(37,99,235,0.15)":"rgba(15,23,42,0.9)",
                border:isAssistant?"1px solid rgba(59,130,246,0.4)":"1px solid rgba(31,41,55,0.8)"
              }}
            >
              <div style={{
                display:"flex",
                alignItems:"center",
                justifyContent:"space-between",
                gap:"0.5rem"
              }}>
                <strong style={{fontSize:"0.75rem",opacity:0.8}}>
                  {isAssistant?"AgenticAI":"You"}
                </strong>
                {isAssistant&&(
                  <button
                    type="button"
                    onClick={()=>handleCopy(m.content,idx)}
                    style={{
                      border:"1px solid #4b5563",
                      borderRadius:"999px",
                      padding:"0.15rem 0.5rem",
                      fontSize:"0.7rem",
                      background:"#020617",
                      color:"#e5e7eb",
                      display:"inline-flex",
                      alignItems:"center",
                      gap:"0.25rem",
                      cursor:"pointer",
                      opacity:0.9
                    }}
                  >
                    <span style={{
                      width:"0.75rem",
                      height:"0.75rem",
                      border:"1px solid #6b7280",
                      borderRadius:"2px",
                      display:"inline-block",
                      boxSizing:"border-box"
                    }}/>
                    {copiedIndex===idx?"Copied!":"Copy code"}
                  </button>
                )}
              </div>
              <div style={{marginTop:"0.15rem",whiteSpace:"pre-wrap"}}>
                {m.content}
              </div>
            </div>
          );
        })}
      </div>

      {/* Input + tool toggles */}
      <textarea
        ref={inputRef}
        rows={4}
        value={prompt}
        onChange={(e)=>setPrompt(e.target.value)}
        onKeyDown={(e)=>{
          if(e.key==="Enter"&&!e.shiftKey){
            e.preventDefault();
            if(!isLoading){handleAsk();}
          }
        }}
        placeholder="Describe your issue, log snippet, or question… (Enter = send, Shift+Enter = new line)"
        style={{
          width:"100%",
          borderRadius:"0.75rem",
          border:"1px solid #4b5563",
          padding:"0.5rem",
          background:"#020617",
          color:"#e5e7eb",
          resize:"vertical",
          fontSize:"0.9rem"
        }}
      />

      <div style={{display:"flex",gap:"0.75rem",flexWrap:"wrap",fontSize:"0.8rem"}}>
        <label>
          <input
            type="checkbox"
            checked={includeDocker}
            onChange={(e)=>setIncludeDocker(e.target.checked)}
            style={{marginRight:"0.25rem"}}
          />
          Include Docker info
        </label>
        <label>
          <input
            type="checkbox"
            checked={includeK8s}
            onChange={(e)=>setIncludeK8s(e.target.checked)}
            style={{marginRight:"0.25rem"}}
          />
          Include K8s namespaces
        </label>
        <label>
          <input
            type="checkbox"
            checked={includeMemory}
            onChange={(e)=>setIncludeMemory(e.target.checked)}
            style={{marginRight:"0.25rem"}}
          />
          Include recent AgenticAI memory
        </label>
      </div>

      {/* 🔔 One-click backend check */}
      <div style={{display:"flex",gap:"0.5rem",alignItems:"center"}}>
        <button
          type="button"
          onClick={handlePing}
          style={{
            padding:"0.3rem 0.7rem",
            borderRadius:"999px",
            border:"1px solid #4b5563",
            background:"#020617",
            color:"#e5e7eb",
            fontSize:"0.8rem",
            cursor:"pointer"
          }}
          title="One-click backend check"
        >
          Ping backend
        </button>
        <span style={{fontSize:"0.8rem",opacity:0.85}}>{pingMsg}</span>
      </div>

      <button
        onClick={handleAsk}
        disabled={isLoading||!prompt.trim()}
        style={{
          padding:"0.4rem 0.9rem",
          borderRadius:"999px",
          border:"none",
          alignSelf:"flex-start",
          background:isLoading?"#4b5563":"#22c55e",
          color:"#020617",
          fontWeight:600,
          cursor:isLoading?"default":"pointer",
          fontSize:"0.9rem"
        }}
      >
        {isLoading?"Thinking…":"Ask AgenticAI"}
      </button>
    </div>
  );
};

export default AgenticAssistantPanel;
