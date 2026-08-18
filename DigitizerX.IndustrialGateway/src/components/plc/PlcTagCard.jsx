import React,{useState}from "react";
import {readPlcTag,writePlcTag}from "../../utils/plcApi";

const PlcTagCard = ()=>{
  const [tag,setTag] = useState("TEST_TAG_1");
  const [writeValue,setWriteValue] = useState("");
  const [reason,setReason] = useState("");
  const [lastRead,setLastRead] = useState(null);
  const [status,setStatus] = useState(null);
  const [loading,setLoading] = useState(false);

  const handleRead = async ()=>{
    setStatus(null);
    setLoading(true);
    try{
      const data = await readPlcTag(tag);
      setLastRead(data.value);
      setStatus(`Read OK: ${data.value}`);
    }catch(err){
      console.error(err);
      setStatus(`Read error: ${err.message}`);
    }finally{
      setLoading(false);
    }
  };

  const handleWrite = async ()=>{
    setStatus(null);
    setLoading(true);
    try{
      await writePlcTag({tag,value:writeValue,reason});
      setStatus("Write OK");
    }catch(err){
      console.error(err);
      setStatus(`Write error: ${err.message}`);
    }finally{
      setLoading(false);
    }
  };

  return(
    <div className="max-w-md rounded-xl border border-gray-300 p-4 shadow-sm bg-white space-y-3">
      <h2 className="text-lg font-semibold text-gray-800">PLC Tag Test</h2>

      <label className="block text-sm font-medium text-gray-700">
        Tag
        <input
          className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
          value={tag}
          onChange={(e)=>setTag(e.target.value)}
          placeholder="Tag or NodeId"
        />
      </label>

      <label className="block text-sm font-medium text-gray-700">
        Write value
        <input
          className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
          value={writeValue}
          onChange={(e)=>setWriteValue(e.target.value)}
          placeholder="Value to write"
        />
      </label>

      <label className="block text-sm font-medium text-gray-700">
        Reason (optional)
        <input
          className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
          value={reason}
          onChange={(e)=>setReason(e.target.value)}
          placeholder="Why are you writing?"
        />
      </label>

      <div className="flex gap-2">
        <button
          type="button"
          className="flex-1 rounded-md bg-gray-100 px-3 py-1 text-sm font-medium text-gray-800 hover:bg-gray-200 disabled:opacity-50"
          onClick={handleRead}
          disabled={loading}
        >
          {loading?"Working...":"Read"}
        </button>
        <button
          type="button"
          className="flex-1 rounded-md bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          onClick={handleWrite}
          disabled={loading || writeValue===""}
        >
          {loading?"Working...":"Write"}
        </button>
      </div>

      <div className="text-xs text-gray-600">
        <div><span className="font-semibold">Last read:</span> {lastRead===null?"(none)":String(lastRead)}</div>
        <div className="mt-1"><span className="font-semibold">Status:</span> {status||"(idle)"}</div>
      </div>
    </div>
  );
};

export default PlcTagCard;
