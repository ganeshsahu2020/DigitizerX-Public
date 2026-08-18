// src/utils/marketingDownloads.js
import jsPDF from "jspdf";
import "jspdf-autotable";

export const downloadChecklistPDF=()=>{
  const doc=new jsPDF({unit:"pt",format:"a4"});
  const emerald="#00CC99";
  const navy="#0A1A2F";

  // Header
  doc.setFillColor(navy);
  doc.rect(0,0,595,80,"F");
  doc.setTextColor("#FFFFFF");
  doc.setFont("helvetica","bold");
  doc.setFontSize(18);
  doc.text("DigitizerX — 21 CFR Part 11 Readiness: 10-Point Checklist",40,50);

  // Body
  doc.setTextColor("#111111");
  doc.setFont("helvetica","normal");
  doc.setFontSize(11);
  const intro="Use this quick self-assessment to gauge readiness for FDA 21 CFR Part 11/EU Annex 11 electronic records and signatures in GMP environments.";
  doc.text(intro,40,110,{maxWidth:515});

  const rows=[
    ["Unique user IDs & authentication","Named accounts, no sharing; password policy enforced."],
    ["Electronic signatures","Intent+meaning captured; signer identity bound; reason captured."],
    ["Audit trails","Tamper-evident, time-stamped create/modify/delete with user and reason."],
    ["Time synchronization","System clocks synchronized; time zones handled; DST considered."],
    ["Access controls & roles","Least privilege; role-based access; periodic review."],
    ["Record retention & backup","Retention schedule; secure backups; restore testing documented."],
    ["Device & instrument control","Weighing/balance interfaces validated; inputs attributed to users."],
    ["Change control & validation","CSV/Annex 11 validation pack; versioning; release approvals."],
    ["Data integrity (ALCOA+)","Attributable, Legible, Contemporaneous, Original, Accurate (+)."],
    ["Training & SOPs","Users trained; SOPs for e-records, e-sigs, exceptions, deviations."]
  ];

  doc.autoTable({
    startY:140,
    head:[["Checklist Item","What good looks like"]],
    body:rows,
    styles:{font:"helvetica",fontSize:10,cellPadding:6,valign:"top"},
    headStyles:{fillColor:navy,textColor:"#FFFFFF"},
    alternateRowStyles:{fillColor:"#F6F9FC"},
    columnStyles:{0:{cellWidth:210},1:{cellWidth:305}}
  });

  // Footer CTA
  const y=doc.lastAutoTable.finalY+24;
  doc.setDrawColor(emerald);
  doc.setFillColor(emerald);
  doc.setTextColor("#111111");
  doc.setFont("helvetica","bold");
  doc.text("Next step:",40,y);
  doc.setFont("helvetica","normal");
  doc.text("Book a 20-min fit check or request our validation pack outline.",110,y);

  doc.save("DigitizerX-Part11-Checklist.pdf");
};

export const downloadGmpLabelPackCSV=()=>{
  // Columns for container-level labels used across inbound/traceability flows
  const header=[
    "label_uid","material_code","material_desc","batch_no","vendor_code",
    "mfg_date","exp_date","fefo_date","uom","net_qty",
    "num_containers","container_no","qc_status","location_code","qr_data"
  ];
  const sample=[
    ["LBL-2025-0001","METO50","Metoprolol Succinate ER 50mg","BCH-123","VEN-ACME",
     "2025-01-10","2027-01-09","2026-12-31","KG","25.000",
     "4","1","UNDER_QC","WH/RAW/ZONE-A","QR:LBL-2025-0001"],
    ["LBL-2025-0001","METO50","Metoprolol Succinate ER 50mg","BCH-123","VEN-ACME",
     "2025-01-10","2027-01-09","2026-12-31","KG","25.000",
     "4","2","UNDER_QC","WH/RAW/ZONE-A","QR:LBL-2025-0001"],
    ["LBL-2025-0001","METO50","Metoprolol Succinate ER 50mg","BCH-123","VEN-ACME",
     "2025-01-10","2027-01-09","2026-12-31","KG","25.000",
     "4","3","UNDER_QC","WH/RAW/ZONE-A","QR:LBL-2025-0001"],
    ["LBL-2025-0001","METO50","Metoprolol Succinate ER 50mg","BCH-123","VEN-ACME",
     "2025-01-10","2027-01-09","2026-12-31","KG","25.000",
     "4","4","UNDER_QC","WH/RAW/ZONE-A","QR:LBL-2025-0001"]
  ];
  const toCSV=(arr)=>arr.map(r=>r.map(v=>{
    const s=String(v??"");
    return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;
  }).join(",")).join("\n");

  const csv=[toCSV([header]),toCSV(sample)].join("\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download="DigitizerX-GMP-LabelPack-Schema.csv";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
