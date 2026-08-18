// src/components/submodules/production/RecipeMaster.jsx
import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Plus,
  Save,
  Send,
  Trash2,
  Search,
  ChevronUp,
  Settings,
  GripVertical,
  CheckCircle2,
  XCircle,
  Info,
  Printer,
  FileDown,
  FileText,
  RefreshCcw,
  X,
  AlertCircle,
  Package,
  Beaker,
  Scale,
  Tag,
  ArrowRight,
  Clock,
  UserCheck,
  FileCheck
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { supabase } from "../../../utils/supabaseClient";
import Button from "../../ui/button";
import { Card } from "../../ui/card";
import Input from "../../ui/input";
import Label from "../../ui/label";
import { Skeleton } from "../../ui/skeleton";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* ---- utils ---- */
const isoToday = () => new Date().toISOString().slice(0, 10);
const bySeq = (a, b) => a.sequence_number - b.sequence_number;
const toPill = (s) => ({
  DRAFT: "bg-gray-100 text-gray-700",
  UNDER_REVIEW: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  RETIRED: "bg-rose-100 text-rose-800",
  PENDING: "bg-amber-100 text-amber-800",
  REJECTED: "bg-rose-100 text-rose-800"
}[s] || "bg-gray-100 text-gray-700");

const fmtQty3 = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) { return ""; }
  return n.toFixed(3);
};

const RecipeMaster = () => {
  const [tab, setTab] = useState("MANAGE");
  const [loading, setLoading] = useState(true);
  const [ops, setOps] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [q, setQ] = useState("");

  const [user, setUser] = useState(null);
  const [amAdmin, setAmAdmin] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // products master
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState("");

  // materials/BOM per product
  const [productMaterials, setProductMaterials] = useState([]);

  // approvals state
  const [approvers, setApprovers] = useState([]);
  const [amApprover, setAmApprover] = useState(false);
  const [pass, setPass] = useState("");
  const [signing, setSigning] = useState(false);

  // form state
  const [header, setHeader] = useState({
    recipe_id: null,
    product_code: "",
    product_name: "",
    process_type: "",
    description: "",
    version: 1,
    route_id: null,
    status: "DRAFT",
    effective_date: null,
    retirement_date: null,
    approver_emails: ""
  });
  const [steps, setSteps] = useState([]);
  const [configOpen, setConfigOpen] = useState(null);
  const [saving, setSaving] = useState(false);

  // per-step weighing rows state
  const [weighRows, setWeighRows] = useState([]);

  // Templates from Operations Admin
  const [templates, setTemplates] = useState([]);
  const [cat, setCat] = useState("");
  const [subcat, setSubcat] = useState("");
  const [tech, setTech] = useState("");

  // Report preview modal
  const [showReport, setShowReport] = useState(false);

  // History
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // e-sign modal for "Submit for Approval"
  const [esignOpen, setEsignOpen] = useState(false);
  const [esignName, setEsignName] = useState("");
  const [esignInitials, setEsignInitials] = useState("");
  const [esignRemark, setEsignRemark] = useState("");

  const isNewRecipe = !header.recipe_id;
  const canModifyExisting = amAdmin && header.status === "DRAFT";
  const canBuildDraft = isNewRecipe || canModifyExisting;
  const canRetireRecipe = amAdmin && !!header.recipe_id && header.status !== "RETIRED";

  /* session + initial loads */
  useEffect(() => {
    (async () => {
      try {
        const u = (await supabase.auth.getUser()).data?.user || null;
        setUser(u);

        if (u) {
          try {
            const { data: adm, error: admErr } = await supabase.rpc("is_admin", {
              p_uid: u.id,
            });
            if (admErr) throw admErr;
            setAmAdmin(!!adm);
          } catch (err) {
            console.warn("Admin check failed", err);
            setAmAdmin(false);
          }
        }

        const [opsRes, recRes, tplRes, prodRes] = await Promise.all([
          supabase
            .from("operations")
            .select("operation_id,operation_name,description")
            .order("operation_name", { ascending: true }),
          supabase
            .from("recipe_header")
            .select(
              "recipe_id,product_code,product_name,version,status,process_type,effective_date,retirement_date,created_at"
            )
            .order("created_at", { ascending: false }),
          supabase
            .from("tech_templates")
            .select("id,category,subcategory,technology,process_type,description,created_at")
            .order("created_at", { ascending: false }),
          supabase
            .from("products")
            .select("id,sku,name")
            .order("sku", { ascending: true })
        ]);

        if (opsRes.error) throw opsRes.error;
        if (recRes.error) throw recRes.error;
        if (tplRes.error) throw tplRes.error;
        if (prodRes.error) throw prodRes.error;

        setOps(opsRes.data || []);
        setRecipes(recRes.data || []);
        setTemplates(tplRes.data || []);
        setProducts(prodRes.data || []);

        try {
          const { data: pmData, error: pmErr } = await supabase
            .from("product_materials")
            .select(
              "id,product_code,material_code,material_name,theoretical,uom,range_pct"
            )
            .order("id", { ascending: true });

          if (pmErr) {
            console.warn("product_materials load failed", pmErr);
          } else {
            setProductMaterials(pmData || []);
          }
        } catch (innerErr) {
          console.warn("product_materials load threw", innerErr);
        }
      } catch (err) {
        toast.error(err.message || "Load failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const refreshAll = async () => {
    try {
      setLoading(true);

      const [opsRes, recRes, tplRes, prodRes] = await Promise.all([
        supabase
          .from("operations")
          .select("operation_id,operation_name,description")
          .order("operation_name", { ascending: true }),
        supabase
          .from("recipe_header")
          .select(
            "recipe_id,product_code,product_name,version,status,process_type,effective_date,retirement_date,created_at"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("tech_templates")
          .select("id,category,subcategory,technology,process_type,description,created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("products")
          .select("id,sku,name")
          .order("sku", { ascending: true })
      ]);

      if (opsRes.error) throw opsRes.error;
      if (recRes.error) throw recRes.error;
      if (tplRes.error) throw tplRes.error;
      if (prodRes.error) throw prodRes.error;

      setOps(opsRes.data || []);
      setRecipes(recRes.data || []);
      setTemplates(tplRes.data || []);
      setProducts(prodRes.data || []);

      try {
        const { data: pmData, error: pmErr } = await supabase
          .from("product_materials")
          .select(
            "id,product_code,material_code,material_name,theoretical,uom,range_pct"
          )
          .order("id", { ascending: true });

        if (!pmErr) {
          setProductMaterials(pmData || []);
        }
      } catch (err) {
        console.warn("product_materials refresh failed", err);
      }

      if (header.recipe_id) {
        await loadRecipe(header.recipe_id, false);
      }
    } catch (err) {
      toast.error(err.message || "Refresh failed");
    } finally {
      setLoading(false);
    }
  };

  /* approvals fetch helper */
  const fetchApprovers = async (recipeId) => {
    const email = user?.email?.toLowerCase();
    const { data, error } = await supabase
      .from("recipe_approvers")
      .select("id,approver_email,state,signed_at,reason,role_hint")
      .eq("recipe_id", recipeId)
      .order("id", { ascending: true });
    if (error) {
      toast.error(error.message);
      return;
    }
    setApprovers(data || []);
    setAmApprover(!!(data || []).find((a) => a.approver_email?.toLowerCase() === email));
  };

  /* history helpers */
  const loadHistory = async (recipeId) => {
    if (!recipeId) { return; }
    setHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from("recipe_history")
        .select("*")
        .eq("recipe_id", recipeId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setHistory(data || []);
    } catch (err) {
      console.warn("Recipe history load failed", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const logHistory = async ({ recipeId, action, remark, hdrSnapshot, stepsSnapshot, extras }) => {
    if (!recipeId) { return; }
    try {
      const email = user?.email || null;
      const defaultName = user?.user_metadata?.full_name || null;
      const name = extras?.name || defaultName || email;
      const initialsRaw = extras?.initials || (name ? name.split(" ").map((p) => p[0]).join("") : null);
      const payload = {
        recipe_id: recipeId,
        action,
        remark: remark || null,
        actor_email: email,
        actor_name: name,
        actor_initials: initialsRaw ? initialsRaw.toUpperCase() : null,
        snapshot: { header: hdrSnapshot, steps: stepsSnapshot }
      };
      await supabase.from("recipe_history").insert(payload);
    } catch (err) {
      console.warn("Recipe history insert failed", err);
    }
  };

  const handleSelectProduct = (rawId) => {
    if (!canBuildDraft) { return; }
    const id = String(rawId || "");
    setSelectedProductId(id);
    const p = (products || []).find((x) => String(x.id) === id);
    if (!p) { return; }

    setHeader((h) => ({
      ...h,
      product_code: p.sku || h.product_code || "",
      product_name: p.name || h.product_name || ""
    }));

    setWeighRows([]);
  };

  const filtered = useMemo(() => {
    const t = (q || "").trim().toLowerCase();
    if (!t) return recipes;
    return recipes.filter(
      (r) =>
        r.product_code.toLowerCase().includes(t) ||
        r.product_name.toLowerCase().includes(t) ||
        (r.process_type || "").toLowerCase().includes(t) ||
        (r.status || "").toLowerCase().includes(t)
    );
  }, [q, recipes]);

  /* ---- material remaining helpers ---- */
  const computeRemainingMaterialsForProduct = (productCode, excludeIdx = null) => {
    if (!productCode) { return []; }

    const bomRows = (productMaterials || []).filter((m) => m.product_code === productCode);
    if (!bomRows.length) { return []; }

    const usedByCode = new Map();
    (steps || []).forEach((step, stepIdx) => {
      if (stepIdx === excludeIdx) { return; }
      const mats = step?.cfg?.weighing_cfg?.materials || [];
      mats.forEach((m) => {
        const code = m.code || m.material_code;
        if (!code) { return; }

        const modeRaw = m.mode || "CONSUMPTION";
        const mode = String(modeRaw).toUpperCase();
        const isConsuming = mode === "CONSUMPTION" || mode === "BOTH";

        if (!isConsuming) { return; }

        const prev = usedByCode.get(code) || 0;
        const qty = Number(m.theoretical || 0);
        usedByCode.set(code, prev + qty);
      });
    });

    return bomRows
      .map((b) => {
        const code = b.material_code;
        const total = Number(b.theoretical || 0);
        const used = usedByCode.get(code) || 0;
        const remaining = total - used;
        return {
          code,
          name: b.material_name,
          theoreticalRemaining: remaining,
          uom: b.uom,
          range_pct: b.range_pct
        };
      })
      .filter((row) => row.theoreticalRemaining > 0.000001);
  };

  const allocationSummary = useMemo(() => {
    if (!header.product_code) { return []; }
    const bomRows = (productMaterials || []).filter(
      (m) => m.product_code === header.product_code
    );
    if (!bomRows.length) { return []; }

    const usedByCode = new Map();
    (steps || []).forEach((step) => {
      const mats = step?.cfg?.weighing_cfg?.materials || [];
      mats.forEach((m) => {
        const code = m.code || m.material_code;
        if (!code) { return; }

        const modeRaw = m.mode || "CONSUMPTION";
        const mode = String(modeRaw).toUpperCase();
        const isConsuming = mode === "CONSUMPTION" || mode === "BOTH";
        if (!isConsuming) { return; }

        const prev = usedByCode.get(code) || 0;
        const qty = Number(m.theoretical || 0);
        usedByCode.set(code, prev + qty);
      });
    });

    return bomRows.map((b) => {
      const code = b.material_code;
      const total = Number(b.theoretical || 0);
      const used = usedByCode.get(code) || 0;
      const remaining = total - used;
      return {
        code,
        name: b.material_name,
        total,
        used,
        remaining,
        uom: b.uom
      };
    });
  }, [header.product_code, productMaterials, steps]);

  const addOp = (opId) => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can modify an existing recipe.");
    }
    const op = ops.find((o) => o.operation_id === opId);
    if (!op) return;
    const nextSeq = (steps[steps.length - 1]?.sequence_number || 0) + 1;
    setSteps((s) => [
      ...s,
      {
        operation_id: op.operation_id,
        operation_name: op.operation_name,
        sequence_number: nextSeq,
        req: { weigh: false, sample: false, label: false, verify: false },
        cfg: { weighing_cfg: null, sampling_cfg: null, verify_cfg: null }
      }
    ]);
    setWeighRows((prev) => [...prev, []]);
  };

  const dkey = "data-step-index";
  const onDragStart = (e, idx) => {
    if (!canBuildDraft) { return; }
    e.dataTransfer.setData(dkey, String(idx));
  };
  const onDragOver = (e) => {
    e.preventDefault();
  };
  const onDrop = (e, idx) => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can reorder steps in an existing recipe.");
    }
    const from = Number(e.dataTransfer.getData(dkey));
    if (Number.isNaN(from) || from === idx) return;
    setSteps((prev) => {
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(idx, 0, m);
      return arr.map((row, i) => ({ ...row, sequence_number: i + 1 }));
    });
    setWeighRows((prev) => {
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(idx, 0, m || []);
      return arr;
    });
  };

  const toggleReq = (idx, key) => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can modify an existing recipe.");
    }
    setSteps((prev) => {
      const arr = [...prev];
      const step = { ...arr[idx] };
      const current = !!step.req[key];
      const nextReq = { ...step.req, [key]: !current };
      const nextCfg = { ...(step.cfg || {}) };
      arr[idx] = { ...step, req: nextReq, cfg: nextCfg };
      return arr;
    });
  };

  const bomForProduct = useMemo(() => {
    if (!header.product_code) return [];
    return (productMaterials || [])
      .filter((m) => m.product_code === header.product_code)
      .map((m) => ({
        code: m.material_code,
        name: m.material_name,
        uom: m.uom,
        defaultQty: Number(m.theoretical || 0),
        range_pct: Number(m.range_pct || 0)
      }));
  }, [header.product_code, productMaterials]);

  const ensureInitWeighRows = (idx) => {
    setWeighRows((prev) => {
      const rows = [...prev];
      if (rows[idx] && rows[idx].length > 0) {
        return rows;
      }
      const initial = bomForProduct.map((b) => ({
        selected: false,
        code: b.code,
        name: b.name,
        theoretical: b.defaultQty,
        uom: b.uom,
        range_pct: b.range_pct,
        mode: "CONSUMPTION"
      }));
      rows[idx] = initial;
      return rows;
    });
  };

  const syncStepCfgFromRows = (stepIdx, rowsOverride) => {
    const rows = rowsOverride || (weighRows[stepIdx] || []);
    const materials = rows
      .filter((r) => r.selected)
      .map((r) => ({
        code: r.code,
        name: r.name,
        theoretical: Number(r.theoretical || 0),
        uom: r.uom,
        range_pct: Number(r.range_pct || 0),
        mode: r.mode || "CONSUMPTION"
      }));
    setSteps((prev) => {
      const arr = [...prev];
      const step = { ...arr[stepIdx] };
      const cfg = { ...step.cfg, weighing_cfg: { materials } };
      arr[stepIdx] = { ...step, cfg };
      return arr;
    });
  };

  const updateWeighRow = (stepIdx, rowIdx, nextRow) => {
    if (!canBuildDraft) {
      toast.error("Only Admin can modify an existing recipe.");
      return;
    }
    setWeighRows((prev) => {
      const rows = [...prev];
      const targetRowList = rows[stepIdx] ? [...rows[stepIdx]] : [];
      targetRowList[rowIdx] = nextRow;
      rows[stepIdx] = targetRowList;
      syncStepCfgFromRows(stepIdx, targetRowList);
      return rows;
    });
  };

  const addManualWeighRow = (stepIdx) => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can modify an existing recipe.");
    }
    const newRow = {
      selected: false,
      code: "",
      name: "",
      theoretical: 0,
      uom: "",
      range_pct: 0,
      mode: "CONSUMPTION"
    };
    setWeighRows((prev) => {
      const rows = [...prev];
      const list = rows[stepIdx] ? [...rows[stepIdx]] : [];
      list.push(newRow);
      rows[stepIdx] = list;
      return rows;
    });
  };

  const materialRemainingAcrossAllSteps = (materialCode, excludeIdx = null) => {
    if (!header.product_code) return 0;
    const remainingList = computeRemainingMaterialsForProduct(header.product_code, excludeIdx);
    const found = remainingList.find((r) => r.code === materialCode);
    return found ? found.theoreticalRemaining : 0;
  };

  const setSampleCfg = (idx, cfg) => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can modify an existing recipe.");
    }
    setSteps((prev) => {
      const arr = [...prev];
      const step = { ...arr[idx] };
      const nextCfg = { ...(step.cfg || {}), sampling_cfg: cfg };
      arr[idx] = { ...step, cfg: nextCfg };
      return arr;
    });
  };

  const setVerifyCfg = (idx, cfg) => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can modify an existing recipe.");
    }
    setSteps((prev) => {
      const arr = [...prev];
      const step = { ...arr[idx] };
      const nextCfg = { ...(step.cfg || {}), verify_cfg: cfg };
      arr[idx] = { ...step, cfg: nextCfg };
      return arr;
    });
  };

  const applyTemplate = () => {
    if (!canBuildDraft) {
      return toast.error("Only Admin can edit an existing recipe.");
    }
    if (!cat || !subcat || !tech) {
      toast.error("Select category, subcategory and technology first.");
      return;
    }
    const tpl = templates.find(
      (t) => t.category === cat && t.subcategory === subcat && t.technology === tech
    );
    if (!tpl) {
      toast.error("No template found for selected combination.");
      return;
    }
    setHeader((h) => ({
      ...h,
      process_type: tpl.process_type || h.process_type,
      description: tpl.description || h.description
    }));
    toast.success("Template applied to header. Configure steps as needed.");
  };

  const stepsSorted = () => [...steps].sort(bySeq);
  const yesNo = (v) => (v ? "Yes" : "No");
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString() : "-");
  const fmtDT = (d) => (d ? new Date(d).toLocaleString() : "-");

  const buildWeighingRows = () => {
    const out = [];
    stepsSorted().forEach((s) => {
      const mats = s?.cfg?.weighing_cfg?.materials || [];
      if (!mats.length) return;
      mats.forEach((m) => {
        const modeRaw = m.mode || "CONSUMPTION";
        const mode = String(modeRaw).toUpperCase();
        const modeLabel =
          mode === "VERIFICATION"
            ? "Verification only"
            : mode === "BOTH"
              ? "Verification + Consumption"
              : "Consumption";

        out.push([
          `#${s.sequence_number} · ${s.operation_name}`,
          `${m.code || ""} ${m.name || ""}`.trim(),
          modeLabel,
          fmtQty3(m.theoretical),
          m.uom || "",
          typeof m.range_pct === "number" ? `${m.range_pct}` : ""
        ]);
      });
    });
    return out;
  };

  const buildSamplingRows = () => {
    const out = [];
    stepsSorted().forEach((s) => {
      const sc = s?.cfg?.sampling_cfg;
      if (!s?.req?.sample || !sc) return;
      out.push([
        `#${s.sequence_number} · ${s.operation_name}`,
        sc.size || "",
        sc.location || "",
        sc.test_method_id || ""
      ]);
    });
    return out;
  };

  const exportRecipePDF = async () => {
    if (header.recipe_id && header.status === "UNDER_REVIEW" && approvers.length === 0) {
      await fetchApprovers(header.recipe_id);
    }
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 40;
    const contentW = pageW - margin * 2;
    let y = margin;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Master Recipe — Complete Report", margin, y);
    doc.setFontSize(10);
    doc.setTextColor(90);
    doc.text(
      `Generated: ${new Date().toLocaleString()} • User: ${user?.email || "unknown@user"}`,
      pageW - margin,
      y,
      { align: "right" }
    );
    y += 20;

    const headBlock = [["Label", "Value"]];
    const blockRows = [
      ["Product Code", header.product_code || "-"],
      ["Product Name", header.product_name || "-"],
      ["Version", String(header.version ?? "-")],
      ["Process Type", header.process_type || "-"],
      ["Status", header.status || "-"],
      ["Effective Date", fmtDate(header.effective_date)],
      ["Retirement Date", fmtDate(header.retirement_date)],
      ["Description", header.description || "-"]
    ];
    autoTable(doc, {
      startY: y,
      head: headBlock,
      body: blockRows,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      columnStyles: { 0: { cellWidth: 140, fontStyle: "bold" } },
      margin: { left: margin, right: margin },
      tableWidth: contentW - 2
    });
    y = doc.lastAutoTable.finalY + 14;

    const stepHead = [["#", "Operation", "Weigh", "Sample", "Label", "Verify", "Verify Type"]];
    const base = [28, 240, 48, 55, 45, 52, 130];
    const FUDGE = 6;
    const sum = base.reduce((a, b) => a + b, 0);
    const k = (contentW - FUDGE) / sum;
    const w = base.map((v) => Math.floor(v * k));
    const colStyles = {
      0: { cellWidth: w[0], halign: "right" },
      1: { cellWidth: w[1] },
      2: { cellWidth: w[2], halign: "center" },
      3: { cellWidth: w[3], halign: "center" },
      4: { cellWidth: w[4], halign: "center" },
      5: { cellWidth: w[5], halign: "center" },
      6: { cellWidth: w[6] }
    };

    const stepBody = stepsSorted().map((s) => [
      String(s.sequence_number),
      s.operation_name,
      yesNo(s?.req?.weigh),
      yesNo(s?.req?.sample),
      yesNo(s?.req?.label),
      yesNo(s?.req?.verify),
      s?.req?.verify ? (s?.cfg?.verify_cfg?.type || "—") : "—"
    ]);

    doc.setFontSize(12);
    doc.setTextColor(20);
    doc.setFont("helvetica", "bold");
    doc.text("Operations & Requirements", margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      head: stepHead,
      body: stepBody,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      bodyStyles: { valign: "middle" },
      columnStyles: colStyles,
      margin: { left: margin, right: margin },
      tableWidth: contentW - FUDGE,
      rowPageBreak: "auto",
      didDrawPage: () => {
        const page = doc.getNumberOfPages();
        doc.setFontSize(9);
        doc.setTextColor(120);
        doc.text(`Page ${page}`, pageW - margin, pageH - 18, { align: "right" });
      }
    });
    y = doc.lastAutoTable.finalY + 14;

    const weighingRows = buildWeighingRows();
    if (weighingRows.length) {
      doc.setFontSize(12);
      doc.setTextColor(20);
      doc.setFont("helvetica", "bold");
      doc.text("Weighing Matrix (by Step)", margin, y);
      y += 8;

      const head = [["Step", "Material", "Usage", "Theoretical", "UOM", "Range %"]];
      const base2 = [140, 220, 110, 60, 40, 60];
      const sum2 = base2.reduce((a, b) => a + b, 0);
      const k2 = (contentW - FUDGE) / sum2;
      const w2 = base2.map((v) => Math.floor(v * k2));
      const colStyles2 = {
        0: { cellWidth: w2[0] },
        1: { cellWidth: w2[1] },
        2: { cellWidth: w2[2] },
        3: { cellWidth: w2[3], halign: "right" },
        4: { cellWidth: w2[4], halign: "center" },
        5: { cellWidth: w2[5], halign: "right" }
      };

      autoTable(doc, {
        startY: y,
        head,
        body: weighingRows,
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        columnStyles: colStyles2,
        margin: { left: margin, right: margin },
        tableWidth: contentW - FUDGE,
        rowPageBreak: "auto"
      });
      y = doc.lastAutoTable.finalY + 14;
    }

    const samplingRows = buildSamplingRows();
    if (samplingRows.length) {
      doc.setFontSize(12);
      doc.setTextColor(20);
      doc.setFont("helvetica", "bold");
      doc.text("Sampling Details (by Step)", margin, y);
      y += 8;

      const head = [["Step", "Size", "Location", "QC Test Method"]];
      const base3 = [180, 100, 180, 120];
      const sum3 = base3.reduce((a, b) => a + b, 0);
      const k3 = (contentW - FUDGE) / sum3;
      const w3 = base3.map((v) => Math.floor(v * k3));
      const colStyles3 = {
        0: { cellWidth: w3[0] },
        1: { cellWidth: w3[1] },
        2: { cellWidth: w3[2] },
        3: { cellWidth: w3[3] }
      };

      autoTable(doc, {
        startY: y,
        head,
        body: samplingRows,
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        columnStyles: colStyles3,
        margin: { left: margin, right: margin },
        tableWidth: contentW - FUDGE,
        rowPageBreak: "auto"
      });
      y = doc.lastAutoTable.finalY + 14;
    }

    if ((approvers || []).length) {
      doc.setFontSize(12);
      doc.setTextColor(20);
      doc.setFont("helvetica", "bold");
      doc.text("Approvals", margin, y);
      y += 8;

      const head = [["Approver", "State", "Signed At", "Reason"]];
      const rows = (approvers || []).map((a) => [
        a.approver_email || "",
        a.state || "-",
        a.signed_at ? fmtDT(a.signed_at) : "-",
        a.reason || ""
      ]);

      autoTable(doc, {
        startY: y,
        head,
        body: rows,
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        margin: { left: margin, right: margin },
        tableWidth: contentW - FUDGE,
        rowPageBreak: "auto"
      });
      y = doc.lastAutoTable.finalY + 14;
    }

    const file = `Recipe_${(header.product_code || "Product")
      .replace(/\s+/g, "")}_v${header.version || 1}_${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`;
    doc.save(file);
  };

  const printRecipePage = () => window.print();

  const persist = async (status, esign) => {
    if (!isNewRecipe && !amAdmin) {
      toast.error("Only Admin can edit an existing recipe.");
      return;
    }

    setSaving(true);

    const run = async () => {
      const isNew = !header.recipe_id;

      const hdrBase = {
        product_code: header.product_code.trim(),
        product_name: header.product_name.trim(),
        process_type: (header.process_type || "").trim() || null,
        description: header.description || null,
        version: Number(header.version || 1),
        status: status || header.status,
        effective_date: header.effective_date,
        retirement_date: header.retirement_date,
        approver_emails: header.approver_emails || null
      };

      if (!hdrBase.product_code || !hdrBase.product_name) {
        throw new Error("Product Code & Name required.");
      }

      if (isNew) {
        const { data: existing, error: existErr } = await supabase
          .from("recipes")
          .select("recipe_id,version")
          .eq("product_code", hdrBase.product_code)
          .eq("version", hdrBase.version)
          .maybeSingle();

        if (existErr) { throw existErr; }

        if (existing) {
          throw new Error(
            `Version ${hdrBase.version} already exists for product ${hdrBase.product_code}. ` +
            `Increase the version number before saving.`
          );
        }
      }

      let recipeId = header.recipe_id;

      if (recipeId) {
        const { error } = await supabase
          .from("recipes")
          .update(hdrBase)
          .eq("recipe_id", recipeId);
        if (error) throw error;
      } else {
        const u = (await supabase.auth.getUser()).data.user;
        const { data, error } = await supabase
          .from("recipes")
          .insert({ ...hdrBase, created_by: u?.id || null })
          .select("recipe_id")
          .single();
        if (error) throw error;

        recipeId = data.recipe_id;

        setHeader((h) => ({
          ...h,
          recipe_id: recipeId,
          status: hdrBase.status
        }));
      }

      await supabase.from("recipe_operations").delete().eq("recipe_id", recipeId);

      if (steps.length) {
        const sortedSteps = stepsSorted();

        const ro = sortedSteps.map((s) => ({
          recipe_id: recipeId,
          operation_id: s.operation_id,
          sequence_number: s.sequence_number,
          notes: null
        }));
        const { error: e1 } = await supabase
          .from("recipe_operations")
          .insert(ro, { count: "exact" });
        if (e1) throw e1;

        await supabase.from("operation_requirements").delete().eq("recipe_id", recipeId);

        const req = sortedSteps.map((s) => ({
          recipe_id: recipeId,
          operation_id: s.operation_id,
          requires_weighing: s.req.weigh,
          requires_sampling: s.req.sample,
          requires_label_printing: s.req.label,
          requires_verification: s.req.verify,
          weighing_cfg: s.cfg.weighing_cfg,
          sampling_cfg: s.cfg.sampling_cfg,
          verify_cfg: s.cfg.verify_cfg
        }));
        const { error: e2 } = await supabase
          .from("operation_requirements")
          .insert(req, { count: "exact" });
        if (e2) throw e2;
      }

      if (status === "UNDER_REVIEW") {
        let emails = (header.approver_emails || "")
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);

        if (emails.length === 0) {
          const fallback = user?.email?.toLowerCase();
          if (fallback) {
            emails = [fallback];
            setHeader((h) => ({
              ...h,
              approver_emails: fallback
            }));
          } else {
            throw new Error(
              "Enter at least one approver email or ensure the logged-in user has an email."
            );
          }
        }

        await supabase.from("recipe_approvers").delete().eq("recipe_id", recipeId);

        const rows = emails.map((em) => ({ recipe_id: recipeId, approver_email: em }));
        const { error: e3 } = await supabase.from("recipe_approvers").insert(rows);
        if (e3) throw e3;

        await supabase.from("recipe_audit").insert({
          recipe_id: recipeId,
          actor: (await supabase.auth.getUser()).data.user?.id,
          action: "SUBMIT",
          details: {
            status: "UNDER_REVIEW",
            submitted_by: user?.email || null,
            esign: {
              name: esign?.name || null,
              initials: esign?.initials || null,
              remark: esign?.remark || null
            }
          }
        });

        setHeader((h) => ({
          ...h,
          status: "UNDER_REVIEW"
        }));

        await fetchApprovers(recipeId);
      }

      const recRes = await supabase
        .from("recipe_header")
        .select(
          "recipe_id,product_code,product_name,version,status,process_type,effective_date,retirement_date,created_at"
        )
        .order("created_at", { ascending: false });

      if (recRes.error) throw recRes.error;
      setRecipes(recRes.data || []);

      const historyAction = status === "UNDER_REVIEW"
        ? "SUBMIT"
        : (isNew ? "CREATE" : "UPDATE");

      const remark = status === "UNDER_REVIEW"
        ? (esign?.remark || "Submitted for approval")
        : (status === "DRAFT" ? "Saved draft" : "Updated");

      await logHistory({
        recipeId,
        action: historyAction,
        remark,
        hdrSnapshot: { ...hdrBase, recipe_id: recipeId },
        stepsSnapshot: steps,
        extras: { name: esign?.name, initials: esign?.initials }
      });

      await loadHistory(recipeId);
    };

    await toast.promise(run(), {
      loading: status === "UNDER_REVIEW" ? "Submitting for approval..." : "Saving draft...",
      success: status === "UNDER_REVIEW" ? "Submitted!" : "Saved!",
      error: (e) => e.message || "Failed"
    });

    setSaving(false);
  };

  const loadRecipe = async (recipe_id, showToastErrors = true) => {
    setLoading(true);
    try {
      const { data: r, error: er } = await supabase
        .from("recipes")
        .select("*")
        .eq("recipe_id", recipe_id)
        .single();
      if (er) throw er;
      setHeader((h) => ({
        ...h,
        recipe_id: r.recipe_id,
        product_code: r.product_code,
        product_name: r.product_name,
        process_type: r.process_type || "",
        description: r.description || "",
        version: r.version,
        status: r.status,
        effective_date: r.effective_date,
        retirement_date: r.retirement_date,
        approver_emails: r.approver_emails || ""
      }));

      const match = (products || []).find((p) => p.sku === r.product_code);
      setSelectedProductId(match ? String(match.id) : "");

      const [opsRes, reqRes] = await Promise.all([
        supabase
          .from("recipe_operations")
          .select("operation_id,sequence_number,operations(operation_name)")
          .eq("recipe_id", recipe_id)
          .order("sequence_number", { ascending: true }),
        supabase.from("operation_requirements").select("*").eq("recipe_id", recipe_id)
      ]);
      if (opsRes.error) throw opsRes.error;
      if (reqRes.error) throw reqRes.error;
      const mapReq = new Map(reqRes.data.map((x) => [x.operation_id, x]));
      const merged = (opsRes.data || []).map((row) => ({
        operation_id: row.operation_id,
        operation_name: row.operations?.operation_name || "",
        sequence_number: row.sequence_number,
        req: {
          weigh: !!mapReq.get(row.operation_id)?.requires_weighing,
          sample: !!mapReq.get(row.operation_id)?.requires_sampling,
          label: !!mapReq.get(row.operation_id)?.requires_label_printing,
          verify: !!mapReq.get(row.operation_id)?.requires_verification
        },
        cfg: {
          weighing_cfg: mapReq.get(row.operation_id)?.weighing_cfg || null,
          sampling_cfg: mapReq.get(row.operation_id)?.sampling_cfg || null,
          verify_cfg: mapReq.get(row.operation_id)?.verify_cfg || null
        }
      }));
      setSteps(merged);

      const newWeighRows = merged.map((step) => {
        const cfg = step.cfg?.weighing_cfg;
        if (cfg?.materials?.length) {
          return cfg.materials.map((m) => ({
            selected: true,
            code: m.code,
            name: m.name,
            theoretical: m.theoretical,
            uom: m.uom,
            range_pct: m.range_pct,
            mode: m.mode || "CONSUMPTION"
          }));
        }
        return [];
      });
      setWeighRows(newWeighRows);

      setTab("MANAGE");
      if (r.status === "UNDER_REVIEW") { await fetchApprovers(recipe_id); }
      else {
        setApprovers([]);
        setAmApprover(false);
      }
      await loadHistory(recipe_id);
    } catch (err) {
      if (showToastErrors) {
        toast.error(err.message || "Load failed");
      } else {
        console.warn("Load recipe failed", err);
      }
    } finally {
      setLoading(false);
    }
  };

  const retireRecipe = async (recipe_id) => {
    if (!amAdmin) {
      toast.error("Only Admin can retire recipes.");
      return;
    }
    const run = async () => {
      const today = isoToday();
      const { error } = await supabase
        .from("recipes")
        .update({ status: "RETIRED", retirement_date: today })
        .eq("recipe_id", recipe_id);
      if (error) throw error;
      setRecipes((r) =>
        r.map((x) =>
          x.recipe_id === recipe_id
            ? { ...x, status: "RETIRED", retirement_date: today }
            : x
        )
      );
      if (header.recipe_id === recipe_id) {
        setHeader((h) => ({ ...h, status: "RETIRED", retirement_date: today }));
      }
      await logHistory({
        recipeId: recipe_id,
        action: "RETIRED",
        remark: "Recipe retired",
        hdrSnapshot: { ...header, status: "RETIRED", retirement_date: today },
        stepsSnapshot: steps,
        extras: {}
      });
      await loadHistory(recipe_id);
    };
    await toast.promise(run(), {
      loading: "Retiring...",
      success: "Retired",
      error: (e) => e.message || "Fail"
    });
  };

  const signRecipe = async (decision, reason) => {
    if (!header.recipe_id) return;
    const email = user?.email;
    if (!email) return toast.error("No logged-in email.");
    if (!pass) return toast.error("Enter password to sign.");
    setSigning(true);
    const run = async () => {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email,
        password: pass
      });
      if (authErr) throw authErr;

      const upd = {
        state: decision,
        signed_at: new Date().toISOString(),
        reason: reason || null,
        signature_method: "password_reauth",
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null
      };
      const { error: e1 } = await supabase
        .from("recipe_approvers")
        .update(upd)
        .eq("recipe_id", header.recipe_id)
        .eq("approver_email", email.toLowerCase());
      if (e1) throw e1;

      await supabase.from("recipe_audit").insert({
        recipe_id: header.recipe_id,
        actor: (await supabase.auth.getUser()).data.user?.id,
        action: decision === "APPROVED" ? "APPROVE" : "REJECT",
        details: { by: email.toLowerCase() }
      });

      const { data: fin, error: fe } = await supabase.rpc(
        "finalize_recipe_if_all_approved",
        { p_recipe: header.recipe_id }
      );
      if (fe) throw fe;
      if (fin) {
        const { data: r2 } = await supabase
          .from("recipes")
          .select("*")
          .eq("recipe_id", header.recipe_id)
          .single();
        if (r2) {
          setHeader((h) => ({ ...h, status: r2.status, effective_date: r2.effective_date }));
        }
        toast.success("All approvals collected. Recipe approved.");
      } else {
        toast.success(decision === "APPROVED" ? "Approval recorded." : "Rejection recorded.");
      }
      await fetchApprovers(header.recipe_id);
      await logHistory({
        recipeId: header.recipe_id,
        action: decision,
        remark: reason || (decision === "APPROVED" ? "Approved" : "Rejected"),
        hdrSnapshot: header,
        stepsSnapshot: steps,
        extras: {}
      });
      await loadHistory(header.recipe_id);
      setPass("");
    };
    await toast.promise(run(), {
      loading: "Signing...",
      success: "Done",
      error: (e) => e.message || "Sign failed"
    });
    setSigning(false);
  };

  const resetForm = () => {
    setHeader((h) => ({
      ...h,
      recipe_id: null,
      product_code: "",
      product_name: "",
      process_type: "",
      description: "",
      status: "DRAFT",
      version: 1,
      effective_date: null,
      retirement_date: null,
      approver_emails: ""
    }));
    setSteps([]);
    setWeighRows([]);
    setApprovers([]);
    setAmApprover(false);
    setConfigOpen(null);
    setCat("");
    setSubcat("");
    setTech("");
    setHistory([]);
    setSelectedProductId("");
    setPass("");
  };

  useEffect(() => {
    if (tab === "HISTORY" && header.recipe_id) {
      loadHistory(header.recipe_id);
    }
  }, [tab, header.recipe_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = [...new Set(templates.map((t) => t.category))];
  const subcats = cat
    ? [...new Set(templates.filter((t) => t.category === cat).map((t) => t.subcategory))]
    : [];
  const techs =
    cat && subcat
      ? [
        ...new Set(
          templates
            .filter((t) => t.category === cat && t.subcategory === subcat)
            .map((t) => t.technology)
        )
      ]
      : [];

  return (
    <div className="w-full">
      <InstructionModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* GMP Pharma Header with Blue Gradient */}
      <div className="w-full bg-gradient-to-r from-blue-700 to-blue-800 p-6 rounded-b-2xl shadow-lg border-b-2 border-blue-400">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <FileCheck className="w-6 h-6 text-blue-100" />
              <h1 className="text-white text-2xl font-semibold tracking-tight">
                Recipe Master
              </h1>
              <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full ml-2 border border-blue-300">
                GMP
              </span>
            </div>
            <p className="text-blue-100 text-sm mt-1 max-w-2xl">
              Build controlled manufacturing recipes, configure operations, and submit for approval
            </p>
          </div>

          <div className="flex items-center justify-start lg:justify-end gap-2 flex-wrap">
            <Button
              onClick={() => setHelpOpen(true)}
              className="bg-white/10 text-white px-3 border border-white/20 hover:bg-white/20 transition-colors"
            >
              <FileText className="w-4 h-4 mr-1" />
              Instructions
            </Button>

            <Button
              onClick={refreshAll}
              className="bg-white/10 text-white px-3 border border-white/20 hover:bg-white/20 transition-colors"
            >
              <RefreshCcw className="w-4 h-4 mr-1" />
              Refresh
            </Button>

            <CompleteLearningStepButton
              flowKey="manufacturing"
              stepId="recipe-master"
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
            />

            <span className={`px-2 py-1 rounded-full text-xs font-medium ${toPill(header.status)}`}>
              {header.status}
            </span>

            <Button
              onClick={resetForm}
              className="bg-white/10 text-white px-3 border border-white/20 hover:bg-white/20 transition-colors"
            >
              New
            </Button>
          </div>
        </div>
      </div>

      {/* GMP Compliance Notice */}
      <div className="px-4 pt-4">
        <div className="rounded-lg border-l-4 border-blue-600 bg-blue-50 p-3 text-sm text-blue-900 flex items-start gap-2 shadow-sm">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-blue-600" />
          <div className="flex-1">
            <span className="font-semibold">21 CFR Part 11 Compliance:</span>{" "}
            New recipe creation and submission are available here. Editing or retiring an existing saved recipe is restricted to Admin only. All changes are tracked in audit history.
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="px-4 pt-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <Button
            onClick={() => setTab("MANAGE")}
            className={`px-3 py-2 ${
              tab === "MANAGE"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <Settings className="w-4 h-4 mr-1" />
            Manage
          </Button>
          <Button
            onClick={() => setTab("PREVIEW")}
            className={`px-3 py-2 ${
              tab === "PREVIEW"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <FileText className="w-4 h-4 mr-1" />
            Preview All
          </Button>
          <Button
            onClick={() => setTab("HISTORY")}
            className={`px-3 py-2 ${
              tab === "HISTORY"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <Clock className="w-4 h-4 mr-1" />
            History
          </Button>
        </div>
        {tab === "PREVIEW" && (
          <div className="mt-3 flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                className="pl-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search recipes by product, status, process..."
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-4">
        {/* MANAGE TAB */}
        {tab === "MANAGE" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="space-y-6">
              {/* Header form */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">Product Code</Label>
                  <Input
                    value={header.product_code}
                    disabled={!canBuildDraft}
                    onChange={(e) => setHeader({ ...header, product_code: e.target.value })}
                    placeholder="XYZ-500"
                    className="border-gray-300 focus:border-blue-500 mt-1"
                  />

                  {products.length > 0 && (
                    <select
                      className="mt-2 w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white"
                      value={selectedProductId}
                      disabled={!canBuildDraft}
                      onChange={(e) => handleSelectProduct(e.target.value)}
                    >
                      <option value="">Select from product master…</option>
                      {products.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {products.length === 0 && (
                    <p className="mt-1 text-xs text-gray-500">
                      No products loaded yet. You can still type code manually.
                    </p>
                  )}
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Product Name</Label>
                  <Input
                    value={header.product_name}
                    disabled={!canBuildDraft}
                    onChange={(e) => setHeader({ ...header, product_name: e.target.value })}
                    placeholder="Tablet XYZ 500 mg"
                    className="border-gray-300 focus:border-blue-500 mt-1"
                  />
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Process Type</Label>
                  <Input
                    value={header.process_type}
                    disabled={!canBuildDraft}
                    onChange={(e) => setHeader({ ...header, process_type: e.target.value })}
                    placeholder="Tablet — Wet Granulation"
                    className="border-gray-300 focus:border-blue-500 mt-1"
                  />
                </div>

                {/* Category → Subcategory → Technology */}
                <div className="lg:col-span-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <Label className="text-sm font-medium text-gray-700">Category</Label>
                      <select
                        disabled={!canBuildDraft}
                        className="w-full border border-gray-300 rounded-lg p-2.5 mt-1 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white"
                        value={cat}
                        onChange={(e) => {
                          setCat(e.target.value);
                          setSubcat("");
                          setTech("");
                        }}
                      >
                        <option value="">Select category…</option>
                        {cats.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700">Subcategory</Label>
                      <select
                        disabled={!canBuildDraft || !cat}
                        className="w-full border border-gray-300 rounded-lg p-2.5 mt-1 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white"
                        value={subcat}
                        onChange={(e) => {
                          setSubcat(e.target.value);
                          setTech("");
                        }}
                      >
                        <option value="">Select subcategory…</option>
                        {subcats.map((sc) => (
                          <option key={sc} value={sc}>
                            {sc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700">Technology</Label>
                      <select
                        disabled={!canBuildDraft || !subcat}
                        className="w-full border border-gray-300 rounded-lg p-2.5 mt-1 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white"
                        value={tech}
                        onChange={(e) => setTech(e.target.value)}
                      >
                        <option value="">Select technology…</option>
                        {techs.map((tk) => (
                          <option key={tk} value={tk}>
                            {tk}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex items-center text-xs text-gray-600 gap-2">
                      <Info className="w-4 h-4 text-blue-600" />
                      <span>
                        Templates come from Operations Admin. Applying will prefill header
                        and you can configure steps before saving.
                      </span>
                    </div>
                    <Button
                      disabled={!canBuildDraft || !tech}
                      onClick={applyTemplate}
                      className="bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
                    >
                      Apply Template
                    </Button>
                  </div>
                </div>

                <div className="lg:col-span-3">
                  <Label className="text-sm font-medium text-gray-700">Description</Label>
                  <Input
                    value={header.description}
                    disabled={!canBuildDraft}
                    onChange={(e) => setHeader({ ...header, description: e.target.value })}
                    placeholder="Short narrative for the recipe"
                    className="border-gray-300 focus:border-blue-500 mt-1"
                  />
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Version</Label>
                  <Input
                    type="number"
                    min={1}
                    value={header.version}
                    disabled={!canBuildDraft}
                    onChange={(e) => setHeader({ ...header, version: e.target.value })}
                    className="border-gray-300 focus:border-blue-500 mt-1"
                  />
                </div>

                <div className="md:col-span-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Approver Emails <span className="text-xs text-gray-500">(comma-separated)</span>
                  </Label>
                  <Input
                    value={header.approver_emails}
                    disabled={!canBuildDraft}
                    onChange={(e) => setHeader({ ...header, approver_emails: e.target.value })}
                    placeholder="qa@company.com, production@company.com"
                    className="border-gray-300 focus:border-blue-500 mt-1"
                  />
                </div>
              </div>

              {/* Material allocation summary */}
              {allocationSummary.length > 0 && (
                <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                  <div className="flex items-center justify-between mb-3">
                    <div className="font-medium text-sm text-blue-800 flex items-center gap-2">
                      <Package className="w-4 h-4" />
                      Material Allocation Summary (per batch)
                    </div>
                    <div className="text-xs text-blue-600">
                      Product BOM vs configured weighing steps
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-xs border border-blue-200 rounded-lg">
                      <thead className="bg-blue-100">
                        <tr>
                          <th className="p-2 border border-blue-200 text-left">Material</th>
                          <th className="p-2 border border-blue-200 text-right">Total BOM</th>
                          <th className="p-2 border border-blue-200 text-right">Allocated</th>
                          <th className="p-2 border border-blue-200 text-right">Remaining</th>
                          <th className="p-2 border border-blue-200 text-center">UOM</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allocationSummary.map((row) => (
                          <tr key={row.code} className="bg-white">
                            <td className="p-2 border border-blue-200">
                              <div className="font-medium">{row.code}</div>
                              <div className="text-xs text-gray-500 truncate">
                                {row.name}
                              </div>
                            </td>
                            <td className="p-2 border border-blue-200 text-right">
                              {fmtQty3(row.total)}
                            </td>
                            <td className="p-2 border border-blue-200 text-right">
                              {fmtQty3(row.used)}
                            </td>
                            <td
                              className={`p-2 border border-blue-200 text-right font-medium ${
                                row.remaining < 0
                                  ? "text-red-600"
                                  : row.remaining === 0
                                    ? "text-gray-700"
                                    : "text-emerald-700"
                              }`}
                            >
                              {fmtQty3(row.remaining)}
                            </td>
                            <td className="p-2 border border-blue-200 text-center">{row.uom}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Add Operation */}
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Label className="text-sm font-medium text-gray-700">Add Operation</Label>
                  <div className="flex gap-2 mt-1">
                    <select
                      className="flex-1 border border-gray-300 rounded-lg p-2.5 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white"
                      defaultValue=""
                      id="opSel"
                      disabled={!canBuildDraft}
                    >
                      <option value="" disabled>
                        Choose from library...
                      </option>
                      {ops.map((o) => (
                        <option key={o.operation_id} value={o.operation_id}>
                          {o.operation_name}
                        </option>
                      ))}
                    </select>
                    <Button
                      disabled={!canBuildDraft}
                      onClick={() => {
                        const el = document.getElementById("opSel");
                        const v = el ? el.value : "";
                        if (v) addOp(v);
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  </div>
                </div>
              </div>

              {/* Report / Print toolbar */}
              {steps.length > 0 && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-200">
                  <Button
                    variant="outline"
                    onClick={() => setShowReport(true)}
                    className="border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <FileText className="w-4 h-4 mr-1" /> Preview Report
                  </Button>
                  <Button
                    variant="outline"
                    onClick={exportRecipePDF}
                    className="border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <FileDown className="w-4 h-4 mr-1" /> Export PDF
                  </Button>
                  <Button
                    variant="outline"
                    onClick={printRecipePage}
                    className="border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <Printer className="w-4 h-4 mr-1" /> Print
                  </Button>
                  {canRetireRecipe && (
                    <Button
                      variant="outline"
                      onClick={() => retireRecipe(header.recipe_id)}
                      className="border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4 mr-1" /> Retire
                    </Button>
                  )}
                </div>
              )}

              {/* Steps list with drag + configure */}
              <div className="space-y-3">
                {stepsSorted().map((s, idx) => (
                  <div
                    key={`${s.operation_id}-${idx}`}
                    draggable={canBuildDraft}
                    onDragStart={(e) => onDragStart(e, idx)}
                    onDragOver={onDragOver}
                    onDrop={(e) => onDrop(e, idx)}
                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow bg-white"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                      <div className="lg:col-span-1 flex items-center gap-2 text-gray-500">
                        <GripVertical className="w-4 h-4" />
                        <span className="text-sm font-medium bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                          #{s.sequence_number}
                        </span>
                      </div>
                      <div className="lg:col-span-3">
                        <div className="font-semibold text-gray-800">{s.operation_name}</div>
                        <div className="text-xs text-gray-500">
                          ID: {s.operation_id.slice(0, 8)}...
                        </div>
                      </div>
                      <div className="lg:col-span-5 flex flex-wrap gap-2">
                        {/* Requirement Chips */}
                        <button
                          disabled={!canBuildDraft}
                          onClick={() => toggleReq(idx, "weigh")}
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            s.req.weigh
                              ? "bg-blue-100 text-blue-800 border border-blue-300"
                              : "bg-gray-100 text-gray-600 border border-gray-200"
                          } ${!canBuildDraft ? "opacity-60 cursor-not-allowed" : ""}`}
                        >
                          <Scale className="w-3 h-3 inline mr-1" />
                          Weigh
                        </button>
                        <button
                          disabled={!canBuildDraft}
                          onClick={() => toggleReq(idx, "sample")}
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            s.req.sample
                              ? "bg-blue-100 text-blue-800 border border-blue-300"
                              : "bg-gray-100 text-gray-600 border border-gray-200"
                          } ${!canBuildDraft ? "opacity-60 cursor-not-allowed" : ""}`}
                        >
                          <Beaker className="w-3 h-3 inline mr-1" />
                          Sample
                        </button>
                        <button
                          disabled={!canBuildDraft}
                          onClick={() => toggleReq(idx, "label")}
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            s.req.label
                              ? "bg-blue-100 text-blue-800 border border-blue-300"
                              : "bg-gray-100 text-gray-600 border border-gray-200"
                          } ${!canBuildDraft ? "opacity-60 cursor-not-allowed" : ""}`}
                        >
                          <Tag className="w-3 h-3 inline mr-1" />
                          Label
                        </button>
                        <button
                          disabled={!canBuildDraft}
                          onClick={() => toggleReq(idx, "verify")}
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            s.req.verify
                              ? "bg-blue-100 text-blue-800 border border-blue-300"
                              : "bg-gray-100 text-gray-600 border border-gray-200"
                          } ${!canBuildDraft ? "opacity-60 cursor-not-allowed" : ""}`}
                        >
                          <UserCheck className="w-3 h-3 inline mr-1" />
                          Verify
                        </button>
                      </div>
                      <div className="lg:col-span-3 flex justify-end gap-2">
                        <Button
                          disabled={!canBuildDraft}
                          onClick={() => {
                            if (s.req.weigh) {
                              ensureInitWeighRows(idx);
                            }
                            setConfigOpen(idx);
                          }}
                          className="bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                        >
                          <Settings className="w-4 h-4 mr-1" />
                          Configure
                        </Button>
                        <Button
                          disabled={!canBuildDraft}
                          onClick={() => {
                            if (!canBuildDraft) {
                              toast.error("Only Admin can modify an existing recipe.");
                              return;
                            }
                            setSteps((prev) => prev.filter((_, i) => i !== idx));
                            setWeighRows((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* config panel */}
                    {configOpen === idx && (
                      <div className="mt-4 border-t border-gray-200 pt-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="font-semibold text-blue-800">Configure: {s.operation_name}</div>
                          <button
                            onClick={() => setConfigOpen(null)}
                            className="text-sm text-gray-600 flex items-center gap-1 hover:text-gray-800"
                          >
                            <ChevronUp className="w-4 h-4" /> Close
                          </button>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                          {/* Weighing UI */}
                          {s.req.weigh && (
                            <div className="lg:col-span-3 p-4 bg-gray-50 rounded-lg border border-gray-200">
                              <div className="font-medium mb-2 text-gray-800">Weighing details</div>
                              <p className="text-xs text-gray-600 mb-3">
                                Tick materials to include. Use <span className="font-semibold">Usage</span> to
                                tell the system if this step is only a weighing verification, actual consumption, or both.
                              </p>

                              <div className="overflow-x-auto">
                                <table className="w-full text-xs border border-gray-200 rounded-lg">
                                  <thead className="bg-gray-100">
                                    <tr>
                                      <th className="p-2 border border-gray-200 text-left">Use</th>
                                      <th className="p-2 border border-gray-200 text-left">Code</th>
                                      <th className="p-2 border border-gray-200 text-left">Name</th>
                                      <th className="p-2 border border-gray-200 text-left">Usage</th>
                                      <th className="p-2 border border-gray-200 text-right">Qty</th>
                                      <th className="p-2 border border-gray-200 text-center">UOM</th>
                                      <th className="p-2 border border-gray-200 text-right">Range%</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(weighRows[idx] || []).map((row, i) => (
                                      <WeighRow
                                        key={`${row.code}-${i}`}
                                        row={row}
                                        disabled={!canBuildDraft}
                                        remainingQty={materialRemainingAcrossAllSteps(row.code, idx)}
                                        onChange={(next) => updateWeighRow(idx, i, next)}
                                      />
                                    ))}
                                    {(!weighRows[idx] || weighRows[idx].length === 0) && (
                                      <tr>
                                        <td colSpan={7} className="p-3 border border-gray-200 text-center text-gray-500">
                                          No BOM rows loaded. Use "+ add manual material" or ensure product has BOM.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>

                              <div className="mt-3">
                                <Button
                                  disabled={!canBuildDraft}
                                  onClick={() => addManualWeighRow(idx)}
                                  className="bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                                >
                                  <Plus className="w-4 h-4 mr-1" /> Add Manual Material
                                </Button>
                              </div>
                            </div>
                          )}

                          {/* Sampling UI */}
                          {s.req.sample && (
                            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                              <div className="font-medium mb-2 text-gray-800">Sampling Details</div>
                              <div className="space-y-3">
                                <div>
                                  <Label className="text-xs text-gray-600">Sample Size</Label>
                                  <Input
                                    disabled={!canBuildDraft}
                                    defaultValue={s.cfg.sampling_cfg?.size || ""}
                                    onBlur={(e) =>
                                      setSampleCfg(idx, {
                                        ...(s.cfg.sampling_cfg || {}),
                                        size: e.target.value
                                      })
                                    }
                                    className="border-gray-300 focus:border-blue-500 mt-1"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs text-gray-600">Sample Location</Label>
                                  <Input
                                    disabled={!canBuildDraft}
                                    defaultValue={s.cfg.sampling_cfg?.location || ""}
                                    onBlur={(e) =>
                                      setSampleCfg(idx, {
                                        ...(s.cfg.sampling_cfg || {}),
                                        location: e.target.value
                                      })
                                    }
                                    className="border-gray-300 focus:border-blue-500 mt-1"
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs text-gray-600">QC Test Method ID</Label>
                                  <Input
                                    disabled={!canBuildDraft}
                                    defaultValue={s.cfg.sampling_cfg?.test_method_id || ""}
                                    onBlur={(e) =>
                                      setSampleCfg(idx, {
                                        ...(s.cfg.sampling_cfg || {}),
                                        test_method_id: e.target.value
                                      })
                                    }
                                    className="border-gray-300 focus:border-blue-500 mt-1"
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Verification UI */}
                          {s.req.verify && (
                            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                              <div className="font-medium mb-2 text-gray-800">Verification Details</div>
                              <div>
                                <Label className="text-xs text-gray-600">Verification Type</Label>
                                <select
                                  className="w-full border border-gray-300 rounded-lg p-2.5 mt-1 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white"
                                  disabled={!canBuildDraft}
                                  defaultValue={s.cfg.verify_cfg?.type || ""}
                                  onChange={(e) => setVerifyCfg(idx, { type: e.target.value })}
                                >
                                  <option value="">Select verification type...</option>
                                  <option>Second Operator Verification</option>
                                  <option>Supervisor Verification</option>
                                </select>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {steps.length === 0 && (
                  <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                    <Settings className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p>No operations yet. Add from the library above or apply a template.</p>
                  </div>
                )}
              </div>

              {/* Approvals panel */}
              {header.recipe_id && header.status === "UNDER_REVIEW" && (
                <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                  <div className="flex items-center justify-between mb-3">
                    <div className="font-semibold text-blue-800 flex items-center gap-2">
                      <UserCheck className="w-4 h-4" />
                      Approvals
                    </div>
                    <div className="text-xs text-blue-600">
                      Recipe ID: {header.recipe_id.slice(0, 8)}...
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {(approvers || []).map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between bg-white border border-blue-200 rounded-lg p-3"
                        >
                          <div>
                            <div className="text-sm font-medium">{a.approver_email}</div>
                            {a.role_hint && (
                              <div className="text-xs text-gray-500">{a.role_hint}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${toPill(a.state)}`}>
                              {a.state}
                            </span>
                            {a.signed_at && (
                              <span className="text-xs text-gray-500">
                                {new Date(a.signed_at).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                      {approvers.length === 0 && (
                        <div className="text-sm text-gray-500 bg-white p-3 rounded-lg border border-blue-200">
                          No approvers configured.
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-white rounded-lg border border-blue-200">
                      <div className="font-medium mb-2 text-blue-800">Sign (I am an approver)</div>
                      {!amApprover && (
                        <div className="text-xs text-gray-500 mb-3 p-2 bg-amber-50 rounded border border-amber-200">
                          Your email is not on the approver list.
                        </div>
                      )}
                      <div className="space-y-3">
                        <div>
                          <Label className="text-xs text-gray-600">Password</Label>
                          <Input
                            type="password"
                            value={pass}
                            onChange={(e) => setPass(e.target.value)}
                            placeholder="Re-enter your password"
                            className="border-gray-300 focus:border-blue-500 mt-1"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            disabled={!amApprover || signing}
                            onClick={() => signRecipe("APPROVED", null)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1"
                          >
                            <CheckCircle2 className="w-4 h-4 mr-1" />
                            Approve
                          </Button>
                          <Button
                            disabled={!amApprover || signing}
                            onClick={() => signRecipe("REJECTED", "Rejected by approver")}
                            className="bg-red-600 hover:bg-red-700 text-white flex-1"
                          >
                            <XCircle className="w-4 h-4 mr-1" />
                            Reject
                          </Button>
                        </div>
                      </div>
                      <p className="text-xs text-gray-500 mt-3">
                        Action recorded with timestamp & signature method.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* actions */}
              <div className="flex justify-end gap-2 pt-4 border-t border-gray-200">
                <Button
                  disabled={saving || !canBuildDraft}
                  onClick={() => persist("DRAFT")}
                  className="bg-gray-600 hover:bg-gray-700 text-white"
                >
                  <Save className="w-4 h-4 mr-1" />
                  Save Draft
                </Button>
                <Button
                  disabled={saving || steps.length === 0 || !canBuildDraft}
                  onClick={() => setEsignOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Send className="w-4 h-4 mr-1" />
                  Submit for Approval
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* PREVIEW TAB */}
        {tab === "PREVIEW" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-blue-800 flex items-center gap-2">
                <FileText className="w-5 h-5" />
                All Recipes
              </div>
              <div className="text-xs text-gray-500">
                Click a row to load in Manage tab.
              </div>
            </div>
            {loading && (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            )}
            {!loading && (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm border border-gray-200 rounded-lg">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-3 border border-gray-200 text-left">Product Code</th>
                      <th className="p-3 border border-gray-200 text-left">Product Name</th>
                      <th className="p-3 border border-gray-200 text-left">Process Type</th>
                      <th className="p-3 border border-gray-200 text-center">Version</th>
                      <th className="p-3 border border-gray-200 text-center">Status</th>
                      <th className="p-3 border border-gray-200 text-left">Effective</th>
                      <th className="p-3 border border-gray-200 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.recipe_id} className="hover:bg-blue-50 transition-colors">
                        <td className="p-3 border border-gray-200 font-medium">{r.product_code}</td>
                        <td className="p-3 border border-gray-200">{r.product_name}</td>
                        <td className="p-3 border border-gray-200">{r.process_type || "-"}</td>
                        <td className="p-3 border border-gray-200 text-center">{r.version}</td>
                        <td className="p-3 border border-gray-200 text-center">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${toPill(r.status)}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="p-3 border border-gray-200">
                          {r.effective_date ? fmtDate(r.effective_date) : "-"}
                        </td>
                        <td className="p-3 border border-gray-200 text-center">
                          <Button
                            variant="outline"
                            className="text-xs px-3 py-1 border-blue-200 text-blue-700 hover:bg-blue-50"
                            onClick={() => {
                              loadRecipe(r.recipe_id);
                              setTab("MANAGE");
                            }}
                          >
                            {amAdmin && r.status === "DRAFT" ? "Edit" : "Open"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {!filtered.length && (
                      <tr>
                        <td colSpan={7} className="p-4 text-center text-gray-500 border border-gray-200">
                          No recipes match filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* HISTORY TAB */}
        {tab === "HISTORY" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-blue-800 flex items-center gap-2">
                <Clock className="w-5 h-5" />
                Recipe History
              </div>
              <div className="text-xs text-gray-500">
                Showing audit trail for selected recipe.
              </div>
            </div>

            {!header.recipe_id && (
              <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                <Clock className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                <p>Select or load a recipe in Manage/Preview to see its history.</p>
              </div>
            )}

            {header.recipe_id && (
              <>
                <div className="border border-blue-200 rounded-lg p-4 bg-blue-50 mb-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-blue-600">Recipe ID</div>
                      <div className="font-mono text-sm">{header.recipe_id}</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs text-blue-600">Product</div>
                      <div className="font-medium">{header.product_code} - {header.product_name}</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs text-blue-600">Current Status</div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${toPill(header.status)}`}>
                          {header.status}
                        </span>
                        <span className="text-xs text-gray-500">v{header.version || 1}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {historyLoading && (
                  <div className="space-y-2">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                )}

                {!historyLoading && history.length === 0 && (
                  <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                    <p>No history logged yet for this recipe.</p>
                  </div>
                )}

                {!historyLoading && history.length > 0 && (
                  <div className="space-y-3">
                    {history.map((h) => {
                      const snapshotHdr = h.snapshot?.header || null;
                      const eventStatus = snapshotHdr?.status || header.status || null;
                      const eventVersion = snapshotHdr?.version || null;

                      return (
                        <div
                          key={h.id}
                          className="border border-gray-200 rounded-lg p-4 bg-white hover:shadow-md transition-shadow"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                            <div className="md:col-span-3">
                              <div className="text-xs text-gray-500">Date</div>
                              <div className="text-sm">{new Date(h.created_at).toLocaleString()}</div>
                            </div>
                            <div className="md:col-span-2">
                              <div className="text-xs text-gray-500">Action</div>
                              <div className="font-semibold text-blue-800">{h.action}</div>
                            </div>
                            <div className="md:col-span-3">
                              <div className="text-xs text-gray-500">Actor</div>
                              <div className="text-sm">{h.actor_email || "Unknown"}</div>
                              {h.actor_initials && (
                                <span className="inline-block mt-1 px-2 py-0.5 bg-gray-200 rounded-full text-xs">
                                  {h.actor_initials}
                                </span>
                              )}
                            </div>
                            <div className="md:col-span-2">
                              <div className="text-xs text-gray-500">Status</div>
                              <div className="flex items-center gap-2">
                                {eventStatus && (
                                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(eventStatus)}`}>
                                    {eventStatus}
                                  </span>
                                )}
                                {eventVersion && (
                                  <span className="text-xs text-gray-500">v{eventVersion}</span>
                                )}
                              </div>
                            </div>
                            <div className="md:col-span-2 text-right">
                              {h.remark && (
                                <div className="text-sm text-gray-600 italic">"{h.remark}"</div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </Card>
        )}
      </div>

      {/* Modal: Recipe Report Preview */}
      {showReport && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[85vh] overflow-hidden flex flex-col">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-5 py-4 flex items-center justify-between">
              <div className="text-lg font-semibold flex items-center gap-2 text-blue-800">
                <FileText className="w-5 h-5" />
                Recipe Report — {header.product_code || "-"} · v{header.version || 1}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={exportRecipePDF}
                  className="border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                  <FileDown className="w-4 h-4 mr-1" /> Export PDF
                </Button>
                <Button
                  variant="outline"
                  onClick={printRecipePage}
                  className="border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-4 h-4 mr-1" /> Print
                </Button>
                <Button
                  onClick={() => setShowReport(false)}
                  className="bg-gray-600 hover:bg-gray-700 text-white"
                >
                  Close
                </Button>
              </div>
            </div>

            <div className="px-5 py-4 overflow-y-auto">
              {/* Header block */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Product Code</div>
                  <div className="font-medium">{header.product_code || "-"}</div>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Product Name</div>
                  <div className="font-medium">{header.product_name || "-"}</div>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Version</div>
                  <div className="font-medium">{header.version || "-"}</div>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Process Type</div>
                  <div className="font-medium">{header.process_type || "-"}</div>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Status</div>
                  <div className="font-medium">
                    <span className={`px-2 py-1 rounded-full text-xs ${toPill(header.status)}`}>
                      {header.status || "-"}
                    </span>
                  </div>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Effective</div>
                  <div className="font-medium">{fmtDate(header.effective_date)}</div>
                </div>
                <div className="lg:col-span-3 bg-gray-50 p-3 rounded-lg">
                  <div className="text-xs text-gray-500">Description</div>
                  <div className="font-medium">{header.description || "-"}</div>
                </div>
              </div>

              {/* Steps table */}
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-gray-800 mb-2">Operations & Requirements</h3>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="p-2 text-right border-b border-gray-200">#</th>
                        <th className="p-2 text-left border-b border-gray-200">Operation</th>
                        <th className="p-2 text-center border-b border-gray-200">Weigh</th>
                        <th className="p-2 text-center border-b border-gray-200">Sample</th>
                        <th className="p-2 text-center border-b border-gray-200">Label</th>
                        <th className="p-2 text-center border-b border-gray-200">Verify</th>
                        <th className="p-2 text-left border-b border-gray-200">Verify Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stepsSorted().map((s, i) => (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="p-2 text-right border-b border-gray-200">{s.sequence_number}</td>
                          <td className="p-2 border-b border-gray-200">{s.operation_name}</td>
                          <td className="p-2 text-center border-b border-gray-200">{yesNo(s?.req?.weigh)}</td>
                          <td className="p-2 text-center border-b border-gray-200">{yesNo(s?.req?.sample)}</td>
                          <td className="p-2 text-center border-b border-gray-200">{yesNo(s?.req?.label)}</td>
                          <td className="p-2 text-center border-b border-gray-200">{yesNo(s?.req?.verify)}</td>
                          <td className="p-2 border-b border-gray-200">
                            {s?.req?.verify ? (s?.cfg?.verify_cfg?.type || "—") : "—"}
                          </td>
                        </tr>
                      ))}
                      {steps.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-3 text-center text-gray-500 border-b border-gray-200">
                            No steps
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Weighing matrix */}
              {buildWeighingRows().length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-semibold text-gray-800 mb-2">Weighing Matrix (by Step)</h3>
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="p-2 text-left border-b border-gray-200">Step</th>
                          <th className="p-2 text-left border-b border-gray-200">Material</th>
                          <th className="p-2 text-left border-b border-gray-200">Usage</th>
                          <th className="p-2 text-right border-b border-gray-200">Theoretical</th>
                          <th className="p-2 text-center border-b border-gray-200">UOM</th>
                          <th className="p-2 text-right border-b border-gray-200">Range %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {buildWeighingRows().map((r, i) => (
                          <tr key={`w-${i}`} className="hover:bg-gray-50">
                            <td className="p-2 border-b border-gray-200">{r[0]}</td>
                            <td className="p-2 border-b border-gray-200">{r[1]}</td>
                            <td className="p-2 border-b border-gray-200">{r[2]}</td>
                            <td className="p-2 text-right border-b border-gray-200">{r[3]}</td>
                            <td className="p-2 text-center border-b border-gray-200">{r[4]}</td>
                            <td className="p-2 text-right border-b border-gray-200">{r[5]}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sampling details */}
              {buildSamplingRows().length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-semibold text-gray-800 mb-2">Sampling Details (by Step)</h3>
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="p-2 text-left border-b border-gray-200">Step</th>
                          <th className="p-2 text-left border-b border-gray-200">Size</th>
                          <th className="p-2 text-left border-b border-gray-200">Location</th>
                          <th className="p-2 text-left border-b border-gray-200">QC Test Method</th>
                        </tr>
                      </thead>
                      <tbody>
                        {buildSamplingRows().map((r, i) => (
                          <tr key={`s-${i}`} className="hover:bg-gray-50">
                            <td className="p-2 border-b border-gray-200">{r[0]}</td>
                            <td className="p-2 border-b border-gray-200">{r[1]}</td>
                            <td className="p-2 border-b border-gray-200">{r[2]}</td>
                            <td className="p-2 border-b border-gray-200">{r[3]}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Approvals */}
              {header.status === "UNDER_REVIEW" && approvers.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-800 mb-2">Approvals</h3>
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="p-2 text-left border-b border-gray-200">Approver</th>
                          <th className="p-2 text-left border-b border-gray-200">State</th>
                          <th className="p-2 text-left border-b border-gray-200">Signed At</th>
                          <th className="p-2 text-left border-b border-gray-200">Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(approvers || []).map((a) => (
                          <tr key={a.id} className="hover:bg-gray-50">
                            <td className="p-2 border-b border-gray-200">{a.approver_email}</td>
                            <td className="p-2 border-b border-gray-200">
                              <span className={`px-2 py-1 rounded-full text-xs ${toPill(a.state)}`}>
                                {a.state}
                              </span>
                            </td>
                            <td className="p-2 border-b border-gray-200">
                              {a.signed_at ? fmtDT(a.signed_at) : "-"}
                            </td>
                            <td className="p-2 border-b border-gray-200">{a.reason || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: e-sign before submit */}
      {esignOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="text-lg font-semibold text-blue-800 mb-2">Confirm Submission</div>
            <p className="text-sm text-gray-600 mb-4">
              By typing your name and initials, you confirm that you have reviewed this
              Master Recipe and are submitting it for approval.
            </p>
            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">Full Name (e-sign)</Label>
                <Input
                  value={esignName}
                  onChange={(e) => setEsignName(e.target.value)}
                  placeholder="Type your full name"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Initials</Label>
                <Input
                  value={esignInitials}
                  onChange={(e) => setEsignInitials(e.target.value)}
                  placeholder="e.g. GCS"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Remark / Purpose</Label>
                <Input
                  value={esignRemark}
                  onChange={(e) => setEsignRemark(e.target.value)}
                  placeholder="e.g. Submitted for QA review"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setEsignOpen(false);
                }}
                className="border-gray-300"
              >
                Cancel
              </Button>
              <Button
                className="bg-blue-600 hover:bg-blue-700 text-white"
                onClick={async () => {
                  const name = esignName.trim();
                  const initials = esignInitials.trim();
                  if (!name || !initials) {
                    toast.error("Enter full name and initials to e-sign.");
                    return;
                  }
                  await persist("UNDER_REVIEW", {
                    name,
                    initials,
                    remark: esignRemark.trim() || null
                  });
                  setEsignOpen(false);
                  setEsignName("");
                  setEsignInitials("");
                  setEsignRemark("");
                }}
              >
                Confirm & Submit
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-4 pt-3 border-t border-gray-200">
              Your typed name and initials will be stored with timestamp as an electronic
              signature for this action in compliance with 21 CFR Part 11.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecipeMaster;

/* ---- helper component: WeighRow ---- */
const WeighRow = ({ row, disabled, onChange, remainingQty }) => {
  const [local, setLocal] = useState(row);

  useEffect(() => {
    setLocal(row);
  }, [row]);

  const updateField = (field, value) => {
    const next = { ...local, [field]: value };
    setLocal(next);
    onChange(next);
  };

  const isExhausted = remainingQty !== undefined && remainingQty <= 0;
  const effectiveMode = (local.mode || "CONSUMPTION");

  return (
    <tr className={`${isExhausted ? "bg-gray-50" : "bg-white"}`}>
      <td className="p-1 border border-gray-200">
        <input
          type="checkbox"
          checked={local.selected || false}
          disabled={disabled || isExhausted}
          onChange={(e) => updateField("selected", e.target.checked)}
          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
      </td>
      <td className="p-1 border border-gray-200">
        <input
          type="text"
          value={local.code || ""}
          disabled={disabled}
          className="w-full border border-gray-200 rounded px-1 text-xs focus:border-blue-500 focus:ring-blue-500"
          onChange={(e) => updateField("code", e.target.value)}
        />
      </td>
      <td className="p-1 border border-gray-200">
        <input
          type="text"
          value={local.name || ""}
          disabled={disabled}
          className="w-full border border-gray-200 rounded px-1 text-xs focus:border-blue-500 focus:ring-blue-500"
          onChange={(e) => updateField("name", e.target.value)}
        />
      </td>
      <td className="p-1 border border-gray-200">
        <select
          value={effectiveMode}
          disabled={disabled}
          className="w-full border border-gray-200 rounded px-1 text-xs focus:border-blue-500 focus:ring-blue-500 bg-white"
          onChange={(e) => updateField("mode", e.target.value)}
        >
          <option value="VERIFICATION">Verification only</option>
          <option value="CONSUMPTION">Consumption</option>
          <option value="BOTH">Verification + Consumption</option>
        </select>
      </td>
      <td className="p-1 border border-gray-200 text-right">
        <input
          type="number"
          value={local.theoretical || 0}
          disabled={disabled}
          className="w-full border border-gray-200 rounded px-1 text-xs text-right focus:border-blue-500 focus:ring-blue-500"
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            const n = Number.isFinite(v) ? Number(v.toFixed(3)) : 0;
            updateField("theoretical", n);
          }}
        />
      </td>
      <td className="p-1 border border-gray-200 text-center">
        <input
          type="text"
          value={local.uom || ""}
          disabled={disabled}
          className="w-full border border-gray-200 rounded px-1 text-xs text-center focus:border-blue-500 focus:ring-blue-500"
          onChange={(e) => updateField("uom", e.target.value)}
        />
      </td>
      <td className="p-1 border border-gray-200 text-right">
        <input
          type="number"
          value={local.range_pct || 0}
          disabled={disabled}
          className="w-full border border-gray-200 rounded px-1 text-xs text-right focus:border-blue-500 focus:ring-blue-500"
          onChange={(e) => updateField("range_pct", Number(e.target.value))}
        />
      </td>
    </tr>
  );
};

/* ---- inline instructions modal ---- */
function InstructionModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute left-1/2 top-1/2 w-[min(980px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white shadow-xl border overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-blue-700 to-blue-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            <div>
              <div className="font-semibold">Recipe Master Instructions</div>
              <div className="text-blue-100 text-sm">
                Build manufacturing recipes, configure operations, and submit for approval
              </div>
            </div>
          </div>

          <button
            type="button"
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center transition-colors"
            onClick={onClose}
          >
            <X className="w-4 h-4 mr-1" />
            Close
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-auto">
          <div className="rounded-xl border-l-4 border-blue-600 bg-blue-50 p-4">
            <div className="font-semibold text-blue-800">Purpose</div>
            <div className="text-sm text-blue-900 mt-1">
              This screen creates a controlled Master Recipe for manufacturing. You select the product, define process type, add operations in sequence, configure weighing/sampling/verification logic, then submit the recipe into the approval workflow.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600" />
                Step 1 — Select product
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Select Product Code from the product master or type it manually.</li>
                <li>Confirm Product Name, Process Type, Version, and Description.</li>
                <li>Enter approver emails for downstream approval routing.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                Step 2 — Apply template
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Choose Category → Subcategory → Technology.</li>
                <li>Apply the template to prefill process type and description.</li>
                <li>Templates come from Operations Admin.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-600" />
                Step 3 — Add operations
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Add operations from the manufacturing operation library.</li>
                <li>Arrange them in process order with drag-and-drop.</li>
                <li>Each operation can be configured independently.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <Scale className="w-4 h-4 text-blue-600" />
                Step 4 — Configure requirements
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Enable weighing, sampling, label print, and verification as required.</li>
                <li>Weighing rows can be verification only, consumption, or both.</li>
                <li>Sampling and verification settings are stored per step.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-blue-600" />
                Step 5 — Review & submit
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Use Preview Report, PDF export, or Print to review the recipe.</li>
                <li>Save Draft while building.</li>
                <li>Submit for Approval with e-sign when complete.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
              <div className="font-semibold flex items-center gap-2">
                <ArrowRight className="w-4 h-4 text-blue-600" />
                Manufacturing Workflow Integration
              </div>
              <div className="grid sm:grid-cols-2 gap-3 mt-2">
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">1</span>
                  <span className="text-sm">Recipe Master</span>
                  <ArrowRight className="w-3 h-3 text-gray-400" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">2</span>
                  <span className="text-sm">Approval Screen</span>
                  <ArrowRight className="w-3 h-3 text-gray-400" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">3</span>
                  <span className="text-sm">Process Order</span>
                  <ArrowRight className="w-3 h-3 text-gray-400" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">4</span>
                  <span className="text-sm">Recipe Link</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
              <div className="font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-blue-600" />
                Permission behavior
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Creating a new recipe and submitting it for approval is available here.</li>
                <li>Editing an already saved recipe is restricted to Admin only.</li>
                <li>Retiring an existing recipe is restricted to Admin only.</li>
                <li>This keeps historical recipe data controlled and prevents accidental changes.</li>
              </ul>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className="px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}