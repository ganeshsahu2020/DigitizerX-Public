import React from "react";

const ProcessFlowDiagram = ({logs = []}) => {
  // You can replace this with a real diagram later
  return (
    <div style={{border:"1px solid #ccc",padding:"1rem",borderRadius:"8px"}}>
      <h3>Process Flow Diagram (Preview)</h3>
      {logs.length === 0 ? (
        <p>No material tracking logs available yet.</p>
      ) : (
        <ol>
          {logs.map((log,index)=>(
            <li key={log.id || index}>
              <strong>{log.material_code || log.material_name || "Material"}</strong>{" "}
              — {log.status || log.event_type || "Event"} at{" "}
              {log.timestamp ? new Date(log.timestamp).toLocaleString() : "N/A"}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

export default ProcessFlowDiagram;
