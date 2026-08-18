// src/routes/qc/SamplingSession.jsx
import {useMemo}from "react";
import {useParams}from "react-router-dom";

import SamplingActions from "../../components/submodules/qc/SamplingActions";

export default function SamplingSession(){
  const params=useParams();
  const samplingUid=useMemo(()=>params.sampling_uid||"",[params.sampling_uid]);

  return(
    <div className="max-w-3xl mx-auto p-4 md:p-6">
      <h1 className="text-xl font-semibold mb-3">QC Sampling</h1>
      <div className="grid gap-4">
        <SamplingActions samplingUid={samplingUid}/>
      </div>
    </div>
  );
}