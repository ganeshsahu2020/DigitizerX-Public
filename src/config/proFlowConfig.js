// src/config/proFlowConfig.js
export const DEFAULT_TRACK_KEY="core";

/**
 * Full roadmap (Pro core + HR + Engineering).
 * - Keys should stay stable (used as IDs).
 * - Each flow has steps (submodules).
 * - You can expand titles/paths later without breaking the IDs.
 */
export const TRACKS={
  [DEFAULT_TRACK_KEY]:{
    groups:[
      {
        groupKey:"pro-core",
        title:"MODULE FLOW FOR ALL TYPES OF PRO USERS",
        flows:[
          {
            flowKey:"weighing-balance",
            title:"Weighing Balance",
            steps:[
              "weightbox-master",
              "standard-weight-master",
              "weighing-modules",
              "daily-verification-log",
              "monthly-calibration-log"
            ]
          },
          {
            flowKey:"document-management",
            title:"Document Management",
            steps:[
              "label-master",
              "check-list-master",
              "ai-assistant"
            ]
          },
          {
            flowKey:"procurement",
            title:"Procurement",
            steps:[
              "product-bom",
              "vendor-management",
              "invoice-management",
              "purchase-order"
            ]
          },
          {
            flowKey:"material-inward",
            title:"Material Inward",
            steps:[
              "gate-entry",
              "vehicle-inspection",
              "material-inspection",
              "weight-capture",
              "grn-posting",
              "label-printing",
              "palletization"
            ]
          },

          /* ✅ FIXED: Quality Control step keys aligned with DB route_key + URLs */
          {
            flowKey:"quality-control",
            title:"Quality Control",
            steps:[
              "area-material-assignment",
              "area-equipment-cleaning",              
              "sampling-line-clearance",
              "picking",
              "qc-sampling",
            ]
          },

          {
            flowKey:"manufacturing",
            title:"Manufacturing",
            steps:[
              "operations-admin",
              "recipe-master",
              "approval-screen",
              "process-order",
              "recipe-link"
            ]
          },
          {
            flowKey:"dispensing",
            title:"Dispensing",
            steps:[
              "area-process-order-assignment",
              "area-equipment-cleaning-dispensing",
              "line-clearance",
              "material-picking",
              "material-staging",
              "material-dispensing",
              "stageout-relocate",
              "issue-to-production"
            ]
          },
          {
            flowKey:"analytics",
            title:"Analytics",
            steps:[
              "material-intelligence",
              "scm-intelligence",
              "ebr-process-order-intelligence",
              "ai-process-order-report"
            ]
          },
          {
            flowKey:"mes",
            title:"MES (Coming Soon)",
            steps:[
              "cubicle-and-equipment-assignment",
              "cubicle-and-equipment-cleaning",
              "line-clearance",
              "operation",
              "dispensed-material-weight-verification",
              "material-consumption",
              "in-process-label-printing",
              "put-away",
              "pick-and-issue-to-stage-process",
              "issue-to-packing",
              "packing",
              "palletization",
              "material-posting-yield-oee",
              "material-return"
            ]
          },
          {
            flowKey:"fg-management",
            title:"FG Management (Coming Soon)",
            steps:[
              "put-away",
              "picking",
              "loading"
            ]
          }
        ]
      },
      {
        groupKey:"hr",
        title:"MODULE FLOW FOR HR USERS",
        flows:[
          {
            flowKey:"hr",
            title:"HR",
            steps:[
              "hr-dashboard",
              "hr-document-management",
              "employee-self-service",
              "attendance-management",
              "shift-schedule-management",
              "payroll-management",
              "paystub-editor",
              "performance-review",
              "training-management",
              "announcements",
              "recruitment-management",
              "hr-settings"
            ]
          }
        ]
      },
      {
        groupKey:"engineering",
        title:"MODULE FLOW FOR ENGINEERING USERS",
        flows:[
          {
            flowKey:"engineering",
            title:"Engineering",
            steps:[
              "asset-management",
              "inventory-and-spares-management",
              "pm-scheduler",
              "breakdown-management",
              "environmental-monitoring",
              "compliance-audit"
            ]
          }
        ]
      }
    ]
  }
};

export const getTrack=(trackKey)=>{
  return TRACKS[String(trackKey||DEFAULT_TRACK_KEY)]||TRACKS[DEFAULT_TRACK_KEY];
};

export const getAllFlowDefinitions=(trackKey)=>{
  const t=getTrack(trackKey);
  const groups=Array.isArray(t?.groups)?t.groups:[];
  return groups;
};

export const getFlowDefinition=(trackKey,flowKey)=>{
  const t=getTrack(trackKey);
  const groups=Array.isArray(t?.groups)?t.groups:[];
  const fk=String(flowKey||"").trim();
  for(const g of groups){
    for(const f of (g?.flows||[])){
      if(String(f?.flowKey||"")===fk) return f;
    }
  }
  return null;
};

export const getFlowSteps=(trackKey,flowKey)=>{
  const def=getFlowDefinition(trackKey,flowKey);
  const arr=def?.steps||[];
  return Array.isArray(arr)?arr:[];
};

export const getFlowTitle=(trackKey,flowKey)=>{
  const def=getFlowDefinition(trackKey,flowKey);
  return String(def?.title||flowKey||"");
};