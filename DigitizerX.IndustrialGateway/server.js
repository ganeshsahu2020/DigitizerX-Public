// server.js
const express=require("express");
const cors=require("cors");

const app=express();
const PORT=5132;

// middleware
app.use(cors());
app.use(express.json());

/**
 * Simple PLC read endpoint
 * Example: GET /api/Plc/read?tag=BALANCE_NET_WEIGHT
 */
app.get("/api/Plc/read",(req,res)=>{
  const tag=req.query.tag;

  if(!tag){
    return res.status(400).json({error:"tag query parameter 'tag' is required"});
  }

  // 🔧 For now, return dummy data so the UI can work
  if(tag==="BALANCE_NET_WEIGHT"){
    return res.json({
      tag,
      value:12.34,
      unit:"kg",
      source:"mock-gateway",
      timestamp:new Date().toISOString(),
    });
  }

  // default for other tags
  return res.json({
    tag,
    value:0,
    unit:"kg",
    source:"mock-gateway",
    timestamp:new Date().toISOString(),
  });
});

// start server
app.listen(PORT,()=>{
  console.log(`DigitizerX Industrial Gateway listening on http://localhost:${PORT}`);
});
