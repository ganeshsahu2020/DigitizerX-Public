import React,{useState}from "react";

import {readPlcTag,writePlcTag}from "../api/plcClient";

import {Card,CardContent,CardHeader,CardTitle}from "./ui/card";
import {Button}from "./ui/button";

const EQUIPMENT_ID = "1e887348-fd67-4357-80aa-7276b93aadae";
const IO_ID_NET_WEIGHT = "7fae0fe5-f5d8-4514-a39b-79d0c980d6ab";
const TAG_NET_WEIGHT = "BALANCE_NET_WEIGHT";

const BalancePanel=()=>{
  const [currentWeight,setCurrentWeight] = useState(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState(null);

  const handleRead=async()=>{
    try{
      setLoading(true);
      setError(null);
      const res = await readPlcTag(TAG_NET_WEIGHT,{
        userId:"demo-user",
        userName:"Demo Operator"
      });
      setCurrentWeight(res.value);
    }catch(err){
      console.error(err);
      setError(err.message);
    }finally{
      setLoading(false);
    }
  };

  const handleWriteTest=async()=>{
    try{
      setLoading(true);
      setError(null);
      await writePlcTag({
        tag:TAG_NET_WEIGHT,
        value:"12.34",
        equipmentId:EQUIPMENT_ID,
        ioId:IO_ID_NET_WEIGHT,
        tagKey:TAG_NET_WEIGHT,
        reason:"Test write from React MES UI",
        userId:"demo-user",
        userName:"Demo Operator"
      });
      await handleRead();
    }catch(err){
      console.error(err);
      setError(err.message);
    }finally{
      setLoading(false);
    }
  };

  return(
    <div className="container mx-auto py-6">
      <Card className="max-w-md mx-auto shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Balance Net Weight – OPC UA Test
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-slate-600">
            <div>Tag: <span className="font-mono font-medium">{TAG_NET_WEIGHT}</span></div>
            <div className="text-xs text-slate-500 mt-1">
              Equipment ID: <span className="font-mono">{EQUIPMENT_ID}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={handleRead}disabled={loading}>
              {loading?"Reading...":"Read Weight"}
            </Button>
            <Button variant="secondary" onClick={handleWriteTest}disabled={loading}>
              {loading?"Writing...":"Write 12.34 (Test)"}
            </Button>
          </div>

          <div className="mt-2 text-sm">
            Current value:{" "}
            <span className="font-semibold">
              {currentWeight??"—"}
            </span>
          </div>

          {error&&(
            <div className="mt-2 text-xs text-red-600">
              {error}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default BalancePanel;
