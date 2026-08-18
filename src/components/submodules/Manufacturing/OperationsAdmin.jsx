// src/components/submodules/Manufacturing/OperationsAdmin.jsx
import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Plus,
  Save,
  Trash2,
  Search,
  GripVertical,
  ChevronUp,
  ChevronDown,
  RefreshCcw,
  FileText,
  X,
  Info,
  CheckCircle,
  AlertCircle,
  Layers,
  Tag,
  Settings,
  ArrowRight
} from "lucide-react";

import { supabase } from "../../../utils/supabaseClient";
import Button from "../../ui/button";
import { Card } from "../../ui/card";
import Input from "../../ui/input";
import Label from "../../ui/label";
import { Skeleton } from "../../ui/skeleton";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* GMP Pharma Styling Helpers */
const bySeq = (a, b) => a.sequence_number - b.sequence_number;
const full = "w-full min-w-0";

const OperationsAdmin = () => {
  const [user, setUser] = useState(null);
  const [amAdmin, setAmAdmin] = useState(false);
  const [tab, setTab] = useState("OPS");
  const [loading, setLoading] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  // Ops
  const [ops, setOps] = useState([]);
  const [opQ, setOpQ] = useState("");
  const [newOp, setNewOp] = useState({ operation_name: "", description: "" });
  const opFiltered = useMemo(() => {
    const t = (opQ || "").trim().toLowerCase();
    if (!t) return ops;
    return ops.filter(
      (o) =>
        o.operation_name.toLowerCase().includes(t) ||
        (o.description || "").toLowerCase().includes(t)
    );
  }, [opQ, ops]);

  // Phases
  const [phases, setPhases] = useState([]);
  const [phQ, setPhQ] = useState("");
  const [newPh, setNewPh] = useState({ phase_name: "", description: "" });
  const phFiltered = useMemo(() => {
    const t = (phQ || "").trim().toLowerCase();
    if (!t) return phases;
    return phases.filter(
      (p) =>
        p.phase_name.toLowerCase().includes(t) ||
        (p.description || "").toLowerCase().includes(t)
    );
  }, [phQ, phases]);

  // Op → Phases mapping
  const [mapOpId, setMapOpId] = useState("");
  const [mapRows, setMapRows] = useState([]);
  const [mapOpen, setMapOpen] = useState(true);

  // Templates
  const [templates, setTemplates] = useState([]);
  const [tplQ, setTplQ] = useState("");
  const tplFiltered = useMemo(() => {
    const t = (tplQ || "").trim().toLowerCase();
    if (!t) return templates;
    return templates.filter(
      (x) =>
        x.category.toLowerCase().includes(t) ||
        x.subcategory.toLowerCase().includes(t) ||
        x.technology.toLowerCase().includes(t) ||
        (x.process_type || "").toLowerCase().includes(t)
    );
  }, [tplQ, templates]);

  const [newTpl, setNewTpl] = useState({
    category: "",
    subcategory: "",
    technology: "",
    process_type: "",
    description: "",
  });
  const [tplId, setTplId] = useState("");
  const [tplOps, setTplOps] = useState([]);
  const [tplOpsOpen, setTplOpsOpen] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const u = (await supabase.auth.getUser()).data?.user || null;
        setUser(u);
        if (u) {
          const { data: adm, error: admErr } = await supabase.rpc("is_admin", {
            p_uid: u.id,
          });
          if (admErr) throw admErr;
          setAmAdmin(!!adm);
        }
        await Promise.all([loadOps(), loadPhases(), loadTemplates()]);
      } catch (e) {
        toast.error(e.message || "Load failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadOps = async () => {
    const { data, error } = await supabase
      .from("operations")
      .select("*")
      .order("operation_name", { ascending: true });
    if (error) throw error;
    setOps(data || []);
  };

  const loadPhases = async () => {
    const { data, error } = await supabase
      .from("phases")
      .select("*")
      .order("phase_name", { ascending: true });
    if (error) throw error;
    setPhases(data || []);
  };

  const loadTemplates = async () => {
    const { data, error } = await supabase
      .from("tech_templates")
      .select(
        "id,category,subcategory,technology,process_type,description,created_at"
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    setTemplates(data || []);
  };

  /* OPS CRUD */
  const addOp = async () => {
    if (!newOp.operation_name.trim()) {
      return toast.error("Operation name required.");
    }
    const run = async () => {
      const { error } = await supabase.from("operations").insert({
        operation_name: newOp.operation_name.trim(),
        description: newOp.description || null,
      });
      if (error) throw error;
      setNewOp({ operation_name: "", description: "" });
      await loadOps();
    };
    await toast.promise(run(), {
      loading: "Adding...",
      success: "Added",
      error: (e) => e.message || "Failed",
    });
  };

  const saveOp = (op) => async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can edit existing records.");
    }
    if (!op.operation_name.trim()) return toast.error("Name required.");
    const { error } = await supabase
      .from("operations")
      .update({
        operation_name: op.operation_name.trim(),
        description: op.description || null,
      })
      .eq("operation_id", op.operation_id);
    if (error) return toast.error(error.message);
    toast.success("Saved");
  };

  const delOp = (op) => async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can delete records.");
    }
    const run = async () => {
      const { error } = await supabase
        .from("operations")
        .delete()
        .eq("operation_id", op.operation_id);
      if (error) throw error;
      await loadOps();
    };
    await toast.promise(run(), {
      loading: "Deleting...",
      success: "Deleted",
      error: (e) => e.message || "Failed",
    });
  };

  /* PHASES CRUD */
  const addPh = async () => {
    if (!newPh.phase_name.trim()) return toast.error("Phase name required.");
    const run = async () => {
      const { error } = await supabase.from("phases").insert({
        phase_name: newPh.phase_name.trim(),
        description: newPh.description || null,
      });
      if (error) throw error;
      setNewPh({ phase_name: "", description: "" });
      await loadPhases();
    };
    await toast.promise(run(), {
      loading: "Adding...",
      success: "Added",
      error: (e) => e.message || "Failed",
    });
  };

  const savePh = (ph) => async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can edit existing records.");
    }
    if (!ph.phase_name.trim()) return toast.error("Name required.");
    const { error } = await supabase
      .from("phases")
      .update({
        phase_name: ph.phase_name.trim(),
        description: ph.description || null,
      })
      .eq("phase_id", ph.phase_id);
    if (error) return toast.error(error.message);
    toast.success("Saved");
  };

  const delPh = (ph) => async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can delete records.");
    }
    const run = async () => {
      const { error } = await supabase
        .from("phases")
        .delete()
        .eq("phase_id", ph.phase_id);
      if (error) throw error;
      await loadPhases();
    };
    await toast.promise(run(), {
      loading: "Deleting...",
      success: "Deleted",
      error: (e) => e.message || "Failed",
    });
  };

  /* MAP: op -> phases list */
  const loadMap = async (opId) => {
    setMapOpId(opId);
    if (!opId) {
      setMapRows([]);
      return;
    }
    const { data, error } = await supabase
      .from("operation_phases")
      .select(
        "id,operation_id,phase_id,sequence_number,phases(phase_name)"
      )
      .eq("operation_id", opId)
      .order("sequence_number", { ascending: true });
    if (error) {
      toast.error(error.message);
      setMapRows([]);
    } else {
      setMapRows(
        (data || []).map((r) => ({
          id: r.id,
          operation_id: r.operation_id,
          phase_id: r.phase_id,
          sequence_number: r.sequence_number,
          phase_name: r.phases?.phase_name || "",
        }))
      );
    }
  };

  const addPhaseToMap = async (phaseId) => {
    if (!mapOpId || !phaseId) return;
    const already = mapRows.find((r) => r.phase_id === phaseId);
    if (already) return toast.error("Phase already in map.");
    const next = (mapRows[mapRows.length - 1]?.sequence_number || 0) + 1;
    const run = async () => {
      const { error } = await supabase.from("operation_phases").insert({
        operation_id: mapOpId,
        phase_id: phaseId,
        sequence_number: next,
      });
      if (error) throw error;
      await loadMap(mapOpId);
    };
    await toast.promise(run(), {
      loading: "Adding...",
      success: "Added",
      error: (e) => e.message || "Failed",
    });
  };

  const removePhaseFromMap = (row) => async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can delete records.");
    }
    const run = async () => {
      const { error } = await supabase
        .from("operation_phases")
        .delete()
        .eq("id", row.id);
      if (error) throw error;
      await loadMap(mapOpId);
    };
    await toast.promise(run(), {
      loading: "Removing...",
      success: "Removed",
      error: (e) => e.message || "Failed",
    });
  };

  // drag & reorder
  const dkey = "data-idx";
  const onDragStart = (i) => (e) => e.dataTransfer.setData(dkey, String(i));
  const onDragOver = (e) => e.preventDefault();
  const onDrop = (to) => (e) => {
    if (!amAdmin) return;
    const from = Number(e.dataTransfer.getData(dkey));
    if (Number.isNaN(from) || from === to) return;
    setMapRows((prev) => {
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return arr.map((r, i) => ({ ...r, sequence_number: i + 1 }));
    });
  };

  const saveMapOrder = async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can edit existing records.");
    }
    if (!mapOpId) return;
    const run = async () => {
      for (const r of mapRows) {
        const { error } = await supabase
          .from("operation_phases")
          .update({ sequence_number: r.sequence_number })
          .eq("id", r.id);
        if (error) throw error;
      }
    };
    await toast.promise(run(), {
      loading: "Saving order...",
      success: "Order saved",
      error: (e) => e.message || "Failed",
    });
  };

  /* Templates CRUD */
  const createTemplate = async () => {
    const t = newTpl;
    if (!t.category || !t.subcategory || !t.technology) {
      return toast.error("Category, Subcategory, Technology are required.");
    }
    const run = async () => {
      const u = (await supabase.auth.getUser()).data?.user;
      const { data, error } = await supabase
        .from("tech_templates")
        .insert({
          category: t.category.trim(),
          subcategory: t.subcategory.trim(),
          technology: t.technology.trim(),
          process_type: (t.process_type || "").trim() || null,
          description: (t.description || "").trim() || null,
          created_by: u?.id || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      setNewTpl({
        category: "",
        subcategory: "",
        technology: "",
        process_type: "",
        description: "",
      });
      await loadTemplates();
      setTplId(data.id);
      await loadTemplateOps(data.id);
    };
    await toast.promise(run(), {
      loading: "Creating template...",
      success: "Template created",
      error: (e) => e.message || "Failed",
    });
  };

  const saveTemplateMeta = async (tpl) => {
    if (!amAdmin) {
      return toast.error("Only Admin can edit existing records.");
    }
    if (!tpl.process_type) {
      return toast.error("Process Type is required for a usable template.");
    }
    const { error } = await supabase
      .from("tech_templates")
      .update({
        category: tpl.category.trim(),
        subcategory: tpl.subcategory.trim(),
        technology: tpl.technology.trim(),
        process_type: tpl.process_type.trim(),
        description: (tpl.description || "").trim() || null,
      })
      .eq("id", tpl.id);
    if (error) return toast.error(error.message);
    toast.success("Template saved");
    await loadTemplates();
  };

  const deleteTemplate = async (id) => {
    if (!amAdmin) {
      return toast.error("Only Admin can delete records.");
    }
    const run = async () => {
      await supabase.from("tech_template_ops").delete().eq("template_id", id);
      const { error } = await supabase
        .from("tech_templates")
        .delete()
        .eq("id", id);
      if (error) throw error;
      if (tplId === id) {
        setTplId("");
        setTplOps([]);
      }
      await loadTemplates();
    };
    await toast.promise(run(), {
      loading: "Deleting...",
      success: "Deleted",
      error: (e) => e.message || "Failed",
    });
  };

  const loadTemplateOps = async (id) => {
    setTplId(id);
    if (!id) {
      setTplOps([]);
      return;
    }
    const { data, error } = await supabase
      .from("tech_template_ops")
      .select(
        "id,template_id,operation_id,sequence_number,req_weigh,req_sample,req_label,req_verify,verify_type,operations(operation_name)"
      )
      .eq("template_id", id)
      .order("sequence_number", { ascending: true });
    if (error) {
      toast.error(error.message);
      setTplOps([]);
    } else {
      const rows = (data || []).map((r) => ({
        id: r.id,
        template_id: r.template_id,
        operation_id: r.operation_id,
        operation_name: r.operations?.operation_name || "",
        sequence_number: r.sequence_number,
        req: {
          weigh: !!r.req_weigh,
          sample: !!r.req_sample,
          label: !!r.req_label,
          verify: !!r.req_verify,
        },
        verify_type: r.verify_type || "",
      }));
      setTplOps(rows);
    }
  };

  const addOpToTemplate = async (operation_id) => {
    if (!tplId || !operation_id) return;
    const already = tplOps.find((r) => r.operation_id === operation_id);
    if (already) return toast.error("Operation already in this template.");
    const next = (tplOps[tplOps.length - 1]?.sequence_number || 0) + 1;
    const op = ops.find((o) => o.operation_id === operation_id);
    const defaults = {
      weigh: op?.operation_name === "Weighing",
      sample: [
        "Dry Mixing / Blending",
        "Final Blending / Lubrication",
        "Compression",
        "Coating",
      ].includes(op?.operation_name || ""),
      label: op?.operation_name === "Packaging",
      verify: ["Weighing", "Compression", "Packaging"].includes(
        op?.operation_name || ""
      ),
    };
    const verifyType = defaults.verify
      ? op?.operation_name === "Compression"
        ? "Supervisor Verification"
        : "Second Operator Verification"
      : null;

    const run = async () => {
      const { error } = await supabase.from("tech_template_ops").insert({
        template_id: tplId,
        operation_id,
        sequence_number: next,
        req_weigh: defaults.weigh,
        req_sample: defaults.sample,
        req_label: defaults.label,
        req_verify: defaults.verify,
        verify_type: verifyType,
      });
      if (error) throw error;
      await loadTemplateOps(tplId);
    };
    await toast.promise(run(), {
      loading: "Adding...",
      success: "Added",
      error: (e) => e.message || "Failed",
    });
  };

  const removeOpFromTemplate = (row) => async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can delete records.");
    }
    const run = async () => {
      const { error } = await supabase
        .from("tech_template_ops")
        .delete()
        .eq("id", row.id);
      if (error) throw error;
      await loadTemplateOps(tplId);
    };
    await toast.promise(run(), {
      loading: "Removing...",
      success: "Removed",
      error: (e) => e.message || "Failed",
    });
  };

  const saveTplOps = async () => {
    if (!amAdmin) {
      return toast.error("Only Admin can edit existing records.");
    }
    if (!tplId) return;
    const run = async () => {
      for (const r of tplOps) {
        const { error } = await supabase
          .from("tech_template_ops")
          .update({
            sequence_number: r.sequence_number,
            req_weigh: r.req.weigh,
            req_sample: r.req.sample,
            req_label: r.req.label,
            req_verify: r.req.verify,
            verify_type: r.req.verify ? r.verify_type || null : null,
          })
          .eq("id", r.id);
        if (error) throw error;
      }
    };
    await toast.promise(run(), {
      loading: "Saving...",
      success: "Template ops saved",
      error: (e) => e.message || "Failed",
    });
  };

  // drag & reorder for template ops
  const dkeyTpl = "data-idx";
  const onDragStartTpl = (i) => (e) => e.dataTransfer.setData(dkeyTpl, String(i));
  const onDropTpl = (to) => (e) => {
    if (!amAdmin) return;
    const from = Number(e.dataTransfer.getData(dkeyTpl));
    if (Number.isNaN(from) || from === to) return;
    setTplOps((prev) => {
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return arr.map((r, i) => ({ ...r, sequence_number: i + 1 }));
    });
  };

  if (loading) {
    return (
      <div className="p-4 space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  return (
    <div className="w-full">
      <InstructionModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* GMP Pharma Header with Blue Gradient */}
      <div className="w-full bg-gradient-to-r from-blue-700 to-blue-800 p-6 rounded-b-2xl shadow-lg border-b-2 border-blue-400">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <Settings className="w-6 h-6 text-blue-100" />
              <h1 className="text-white text-2xl font-semibold tracking-tight">
                Operations Library Admin
              </h1>
              <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full ml-2 border border-blue-300">
                GMP
              </span>
            </div>
            <p className="text-blue-100 text-sm mt-1 max-w-2xl">
              Master data management for manufacturing operations, phases, and process templates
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
              onClick={async () => {
                await Promise.all([
                  loadOps(),
                  loadPhases(),
                  loadTemplates(),
                  mapOpId ? loadMap(mapOpId) : Promise.resolve(),
                  tplId ? loadTemplateOps(tplId) : Promise.resolve(),
                ]);
              }}
              className="bg-white/10 text-white px-3 border border-white/20 hover:bg-white/20 transition-colors"
            >
              <RefreshCcw className="w-4 h-4 mr-1" />
              Refresh
            </Button>

            <CompleteLearningStepButton
              flowKey="manufacturing"
              stepId="operations-admin"
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
            />
          </div>
        </div>
      </div>

      {/* GMP Compliance Notice */}
      <div className="px-4 pt-4">
        <div className="rounded-lg border-l-4 border-blue-600 bg-blue-50 p-3 text-sm text-blue-900 flex items-start gap-2 shadow-sm">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-blue-600" />
          <div className="flex-1">
            <span className="font-semibold">21 CFR Part 11 Compliance:</span>{" "}
            Existing records can be edited or deleted by Admin only. Creation actions remain available for guided setup. All changes are tracked in audit logs.
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="px-4 pt-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Button
            onClick={() => setTab("OPS")}
            className={`px-3 py-2 ${
              tab === "OPS"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <Tag className="w-4 h-4 mr-1" />
            Operations
          </Button>
          <Button
            onClick={() => setTab("PHASES")}
            className={`px-3 py-2 ${
              tab === "PHASES"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <Layers className="w-4 h-4 mr-1" />
            Phases
          </Button>
          <Button
            onClick={() => setTab("MAP")}
            className={`px-3 py-2 ${
              tab === "MAP"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <ArrowRight className="w-4 h-4 mr-1" />
            Op → Phases
          </Button>
          <Button
            onClick={() => setTab("TEMPLATES")}
            className={`px-3 py-2 ${
              tab === "TEMPLATES"
                ? "bg-blue-600 text-white shadow-md border-blue-700"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300"
            }`}
          >
            <FileText className="w-4 h-4 mr-1" />
            Templates
          </Button>
        </div>
      </div>

      <div className="p-4">
        {/* OPS */}
        {tab === "OPS" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="grid grid-cols-1 gap-4">
              {/* Search and Add Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <div className="relative">
                    <Input
                      className="pl-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                      value={opQ}
                      onChange={(e) => setOpQ(e.target.value)}
                      placeholder="Search operations by name or description..."
                    />
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newOp.operation_name}
                    onChange={(e) =>
                      setNewOp({ ...newOp, operation_name: e.target.value })
                    }
                    placeholder="New operation name"
                  />
                  <Button onClick={addOp} className="bg-blue-600 hover:bg-blue-700">
                    <Plus className="w-4 h-4 mr-1" />
                    Add
                  </Button>
                </div>
                <div className="lg:col-span-3">
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newOp.description}
                    onChange={(e) =>
                      setNewOp({ ...newOp, description: e.target.value })
                    }
                    placeholder="New operation description (optional)"
                  />
                </div>
              </div>

              {/* Operations List */}
              <div className="space-y-3 mt-2">
                {opFiltered.map((o) => (
                  <div
                    key={o.operation_id}
                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow bg-white"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-4">
                        <Label className="text-xs text-gray-500 mb-1">Operation Name</Label>
                        <Input
                          className="border-gray-300 focus:border-blue-500"
                          value={o.operation_name}
                          disabled={!amAdmin}
                          onChange={(e) =>
                            setOps((prev) =>
                              prev.map((x) =>
                                x.operation_id === o.operation_id
                                  ? { ...x, operation_name: e.target.value }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                      <div className="lg:col-span-6">
                        <Label className="text-xs text-gray-500 mb-1">Description</Label>
                        <Input
                          className="border-gray-300 focus:border-blue-500"
                          value={o.description || ""}
                          disabled={!amAdmin}
                          onChange={(e) =>
                            setOps((prev) =>
                              prev.map((x) =>
                                x.operation_id === o.operation_id
                                  ? { ...x, description: e.target.value }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                      <div className="lg:col-span-2 flex items-end gap-2 justify-end">
                        {amAdmin && (
                          <>
                            <Button onClick={saveOp(o)} className="bg-blue-600 hover:bg-blue-700 text-sm">
                              <Save className="w-4 h-4 mr-1" />
                              Save
                            </Button>
                            <Button
                              onClick={delOp(o)}
                              className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {opFiltered.length === 0 && (
                  <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                    No operations found.
                  </div>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* PHASES */}
        {tab === "PHASES" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="grid grid-cols-1 gap-4">
              {/* Search and Add Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <div className="relative">
                    <Input
                      className="pl-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                      value={phQ}
                      onChange={(e) => setPhQ(e.target.value)}
                      placeholder="Search phases by name or description..."
                    />
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newPh.phase_name}
                    onChange={(e) =>
                      setNewPh({ ...newPh, phase_name: e.target.value })
                    }
                    placeholder="New phase name"
                  />
                  <Button onClick={addPh} className="bg-blue-600 hover:bg-blue-700">
                    <Plus className="w-4 h-4 mr-1" />
                    Add
                  </Button>
                </div>
                <div className="lg:col-span-3">
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newPh.description}
                    onChange={(e) =>
                      setNewPh({ ...newPh, description: e.target.value })
                    }
                    placeholder="New phase description (optional)"
                  />
                </div>
              </div>

              {/* Phases List */}
              <div className="space-y-3 mt-2">
                {phFiltered.map((p) => (
                  <div
                    key={p.phase_id}
                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow bg-white"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-4">
                        <Label className="text-xs text-gray-500 mb-1">Phase Name</Label>
                        <Input
                          className="border-gray-300 focus:border-blue-500"
                          value={p.phase_name}
                          disabled={!amAdmin}
                          onChange={(e) =>
                            setPhases((prev) =>
                              prev.map((x) =>
                                x.phase_id === p.phase_id
                                  ? { ...x, phase_name: e.target.value }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                      <div className="lg:col-span-6">
                        <Label className="text-xs text-gray-500 mb-1">Description</Label>
                        <Input
                          className="border-gray-300 focus:border-blue-500"
                          value={p.description || ""}
                          disabled={!amAdmin}
                          onChange={(e) =>
                            setPhases((prev) =>
                              prev.map((x) =>
                                x.phase_id === p.phase_id
                                  ? { ...x, description: e.target.value }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                      <div className="lg:col-span-2 flex items-end gap-2 justify-end">
                        {amAdmin && (
                          <>
                            <Button onClick={savePh(p)} className="bg-blue-600 hover:bg-blue-700 text-sm">
                              <Save className="w-4 h-4 mr-1" />
                              Save
                            </Button>
                            <Button
                              onClick={delPh(p)}
                              className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {phFiltered.length === 0 && (
                  <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                    No phases found.
                  </div>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* MAP */}
        {tab === "MAP" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="grid grid-cols-1 gap-6">
              {/* Selection Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1">Select Operation</Label>
                  <select
                    className="w-full border border-gray-300 rounded-lg p-2.5 focus:border-blue-500 focus:ring-blue-500 bg-white"
                    value={mapOpId}
                    onChange={(e) => loadMap(e.target.value)}
                  >
                    <option value="">Choose an operation...</option>
                    {ops.map((o) => (
                      <option key={o.operation_id} value={o.operation_id}>
                        {o.operation_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1">Add Phase</Label>
                  <div className="flex gap-2">
                    <select
                      id="addPhaseSel"
                      className="flex-1 border border-gray-300 rounded-lg p-2.5 focus:border-blue-500 focus:ring-blue-500 bg-white"
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Select phase...
                      </option>
                      {phases.map((p) => (
                        <option key={p.phase_id} value={p.phase_id}>
                          {p.phase_name}
                        </option>
                      ))}
                    </select>
                    <Button
                      disabled={!mapOpId}
                      onClick={() => {
                        const el = document.getElementById("addPhaseSel");
                        const v = el ? el.value : "";
                        if (v) addPhaseToMap(v);
                      }}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  </div>
                </div>
              </div>

              {/* Phases List */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => setMapOpen(!mapOpen)}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-medium text-gray-800">Phases for selected operation</span>
                  {mapOpen ? (
                    <ChevronUp className="w-4 h-4 text-gray-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-600" />
                  )}
                </button>
                {mapOpen && (
                  <div className="p-4 space-y-2 bg-white">
                    {mapRows.sort(bySeq).map((r, i) => (
                      <div
                        key={r.id}
                        className="grid grid-cols-12 gap-3 items-center border border-gray-200 rounded-lg p-3 bg-white hover:bg-blue-50 transition-colors"
                        draggable={amAdmin}
                        onDragStart={amAdmin ? onDragStart(i) : undefined}
                        onDragOver={amAdmin ? onDragOver : undefined}
                        onDrop={amAdmin ? onDrop(i) : undefined}
                      >
                        <div className="col-span-1 flex items-center gap-1 text-gray-500">
                          <GripVertical className="w-4 h-4" />
                          <span className="text-sm font-mono">#{r.sequence_number}</span>
                        </div>
                        <div className="col-span-9">
                          <span className="text-gray-800">{r.phase_name}</span>
                        </div>
                        <div className="col-span-2 flex justify-end">
                          {amAdmin && (
                            <Button
                              onClick={removePhaseFromMap(r)}
                              className="bg-red-50 text-red-700 hover:bg-red-100 px-2 border border-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                    {mapRows.length === 0 && (
                      <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                        No phases mapped to this operation.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Save Order Button */}
              <div className="flex justify-end">
                {amAdmin && (
                  <Button
                    disabled={!mapOpId || mapRows.length === 0}
                    onClick={saveMapOrder}
                    className="bg-blue-600 hover:bg-blue-700"
                  >
                    <Save className="w-4 h-4 mr-1" />
                    Save Order
                  </Button>
                )}
              </div>
            </div>
          </Card>
        )}

        {/* TEMPLATES */}
        {tab === "TEMPLATES" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="grid grid-cols-1 gap-6">
              {/* Create Template Form */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200">
                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-gray-600">Category</Label>
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newTpl.category}
                    onChange={(e) =>
                      setNewTpl({ ...newTpl, category: e.target.value })
                    }
                    placeholder="Solid Oral Dosage"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-gray-600">Subcategory</Label>
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newTpl.subcategory}
                    onChange={(e) =>
                      setNewTpl({ ...newTpl, subcategory: e.target.value })
                    }
                    placeholder="Tablets"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-gray-600">Technology</Label>
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newTpl.technology}
                    onChange={(e) =>
                      setNewTpl({ ...newTpl, technology: e.target.value })
                    }
                    placeholder="Wet Granulation"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-gray-600">Process Type</Label>
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newTpl.process_type}
                    onChange={(e) =>
                      setNewTpl({ ...newTpl, process_type: e.target.value })
                    }
                    placeholder="Tablet - Wet Gran"
                  />
                </div>
                <div className="lg:col-span-4 flex flex-col gap-1">
                  <Label className="text-xs text-gray-600">Description</Label>
                  <Input
                    className="border-gray-300 focus:border-blue-500"
                    value={newTpl.description}
                    onChange={(e) =>
                      setNewTpl({ ...newTpl, description: e.target.value })
                    }
                    placeholder="Template description"
                  />
                </div>
                <div className="lg:col-span-4 flex justify-end">
                  <Button onClick={createTemplate} className="bg-blue-600 hover:bg-blue-700">
                    <Plus className="w-4 h-4 mr-1" />
                    Create Template
                  </Button>
                </div>
              </div>

              {/* Template Management Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Template List */}
                <div className="lg:col-span-1">
                  <div className="relative mb-3">
                    <Input
                      className="pl-10 border-gray-300 focus:border-blue-500"
                      value={tplQ}
                      onChange={(e) => setTplQ(e.target.value)}
                      placeholder="Search templates..."
                    />
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                  </div>
                  <div className="border border-gray-200 rounded-lg divide-y max-h-[600px] overflow-auto bg-white">
                    {tplFiltered.map((t) => (
                      <button
                        key={t.id}
                        className={`w-full text-left p-4 hover:bg-blue-50 transition-colors ${
                          tplId === t.id ? "bg-blue-100 border-l-4 border-blue-600" : ""
                        }`}
                        onClick={() => loadTemplateOps(t.id)}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">
                            {t.category}
                          </span>
                          <ArrowRight className="w-3 h-3 text-gray-400" />
                          <span className="text-xs text-gray-600">{t.subcategory}</span>
                        </div>
                        <div className="font-medium text-gray-800">{t.technology}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          {t.process_type || "Process type not set"}
                        </div>
                      </button>
                    ))}
                    {tplFiltered.length === 0 && (
                      <div className="p-4 text-center text-gray-500">
                        No templates found.
                      </div>
                    )}
                  </div>
                </div>

                {/* Template Editor */}
                <div className="lg:col-span-2">
                  {tplId ? (
                    <TemplateEditor
                      tplId={tplId}
                      templates={templates}
                      setTemplates={setTemplates}
                      ops={ops}
                      tplOps={tplOps}
                      setTplOps={setTplOps}
                      addOpToTemplate={addOpToTemplate}
                      removeOpFromTemplate={removeOpFromTemplate}
                      onSaveMeta={saveTemplateMeta}
                      onDelete={deleteTemplate}
                      onSaveOps={saveTplOps}
                      onDragStartTpl={onDragStartTpl}
                      onDropTpl={onDropTpl}
                      tplOpsOpen={tplOpsOpen}
                      setTplOpsOpen={setTplOpsOpen}
                      amAdmin={amAdmin}
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full min-h-[300px] border-2 border-dashed border-gray-300 rounded-lg bg-gray-50">
                      <div className="text-center">
                        <FileText className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                        <p className="text-gray-500">Select a template to edit its operations</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

const TemplateEditor = ({
  tplId,
  templates,
  setTemplates,
  ops,
  tplOps,
  setTplOps,
  addOpToTemplate,
  removeOpFromTemplate,
  onSaveMeta,
  onDelete,
  onSaveOps,
  onDragStartTpl,
  onDropTpl,
  tplOpsOpen,
  setTplOpsOpen,
  amAdmin,
}) => {
  const tpl = templates.find((t) => t.id === tplId);
  if (!tpl) return null;

  const updateMeta = (patch) =>
    setTemplates((prev) =>
      prev.map((t) => (t.id === tplId ? { ...t, ...patch } : t))
    );

  const toggleReq = (row, key) => () => {
    if (!amAdmin) {
      toast.error("Only Admin can edit existing records.");
      return;
    }
    setTplOps((prev) =>
      prev.map((r) =>
        r.id === row.id
          ? {
              ...r,
              req: { ...r.req, [key]: !r.req[key] },
              verify_type:
                key === "verify"
                  ? !r.req.verify
                    ? "Second Operator Verification"
                    : ""
                  : r.verify_type,
            }
          : r
      )
    );
  };

  return (
    <div className="space-y-4">
      {/* Template Metadata */}
      <Card className="p-4 border border-gray-200">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-gray-600">Category</Label>
            <Input
              className="border-gray-300 focus:border-blue-500"
              value={tpl.category}
              disabled={!amAdmin}
              onChange={(e) => updateMeta({ category: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-gray-600">Subcategory</Label>
            <Input
              className="border-gray-300 focus:border-blue-500"
              value={tpl.subcategory}
              disabled={!amAdmin}
              onChange={(e) => updateMeta({ subcategory: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-gray-600">Technology</Label>
            <Input
              className="border-gray-300 focus:border-blue-500"
              value={tpl.technology}
              disabled={!amAdmin}
              onChange={(e) => updateMeta({ technology: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-gray-600">Process Type</Label>
            <Input
              className="border-gray-300 focus:border-blue-500"
              value={tpl.process_type || ""}
              disabled={!amAdmin}
              onChange={(e) => updateMeta({ process_type: e.target.value })}
              placeholder="Required"
            />
          </div>
          <div className="lg:col-span-4 flex flex-col gap-1">
            <Label className="text-xs text-gray-600">Description</Label>
            <Input
              className="border-gray-300 focus:border-blue-500"
              value={tpl.description || ""}
              disabled={!amAdmin}
              onChange={(e) => updateMeta({ description: e.target.value })}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-4">
          {amAdmin && (
            <>
              <Button onClick={() => onSaveMeta(tpl)} className="bg-blue-600 hover:bg-blue-700">
                <Save className="w-4 h-4 mr-1" />
                Save Metadata
              </Button>
              <Button
                onClick={() => onDelete(tpl.id)}
                className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
              >
                <Trash2 className="w-4 h-4 mr-1" />
                Delete Template
              </Button>
            </>
          )}
        </div>
      </Card>

      {/* Template Operations */}
      <Card className="p-4 border border-gray-200">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
          <div className="lg:col-span-2">
            <Label className="text-sm font-medium text-gray-700 mb-1">Add Operation</Label>
            <div className="flex gap-2">
              <select
                id="tplAddOp"
                className="flex-1 border border-gray-300 rounded-lg p-2.5 focus:border-blue-500 focus:ring-blue-500 bg-white"
                defaultValue=""
              >
                <option value="" disabled>
                  Select operation...
                </option>
                {ops.map((o) => (
                  <option key={o.operation_id} value={o.operation_id}>
                    {o.operation_name}
                  </option>
                ))}
              </select>
              <Button
                onClick={() => {
                  const el = document.getElementById("tplAddOp");
                  const v = el ? el.value : "";
                  if (v) addOpToTemplate(v);
                }}
                className="bg-blue-600 hover:bg-blue-700"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </div>
          </div>
          <div className="lg:col-span-1 flex items-end justify-end">
            {amAdmin && (
              <Button onClick={onSaveOps} className="bg-blue-600 hover:bg-blue-700">
                <Save className="w-4 h-4 mr-1" />
                Save All Ops
              </Button>
            )}
          </div>
        </div>

        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setTplOpsOpen(!tplOpsOpen)}
            className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
          >
            <span className="font-medium text-gray-800">Template Operations ({tplOps.length})</span>
            {tplOpsOpen ? (
              <ChevronUp className="w-4 h-4 text-gray-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-600" />
            )}
          </button>
          {tplOpsOpen && (
            <div className="p-4 space-y-2 bg-white">
              {tplOps.sort(bySeq).map((r, i) => (
                <div
                  key={r.id}
                  className="grid grid-cols-12 gap-3 items-center border border-gray-200 rounded-lg p-3 bg-white hover:bg-blue-50 transition-colors"
                  draggable={amAdmin}
                  onDragStart={amAdmin ? onDragStartTpl(i) : undefined}
                  onDragOver={amAdmin ? (e) => e.preventDefault() : undefined}
                  onDrop={amAdmin ? onDropTpl(i) : undefined}
                >
                  <div className="col-span-1 flex items-center gap-1 text-gray-500">
                    <GripVertical className="w-4 h-4" />
                    <span className="text-sm font-mono">#{r.sequence_number}</span>
                  </div>
                  <div className="col-span-3">
                    <span className="font-medium text-gray-800">{r.operation_name}</span>
                  </div>
                  <div className="col-span-4 flex flex-wrap gap-1">
                    {/* Requirement Chips */}
                    <button
                      onClick={toggleReq(r, "weigh")}
                      disabled={!amAdmin}
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        r.req.weigh
                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                          : "bg-gray-100 text-gray-600 border border-gray-200"
                      } ${!amAdmin ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      Weigh
                    </button>
                    <button
                      onClick={toggleReq(r, "sample")}
                      disabled={!amAdmin}
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        r.req.sample
                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                          : "bg-gray-100 text-gray-600 border border-gray-200"
                      } ${!amAdmin ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      Sample
                    </button>
                    <button
                      onClick={toggleReq(r, "label")}
                      disabled={!amAdmin}
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        r.req.label
                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                          : "bg-gray-100 text-gray-600 border border-gray-200"
                      } ${!amAdmin ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      Label
                    </button>
                    <button
                      onClick={toggleReq(r, "verify")}
                      disabled={!amAdmin}
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        r.req.verify
                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                          : "bg-gray-100 text-gray-600 border border-gray-200"
                      } ${!amAdmin ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      Verify
                    </button>
                  </div>
                  <div className="col-span-3">
                    {r.req.verify && (
                      <select
                        className="w-full border border-gray-300 rounded-lg p-1.5 text-xs focus:border-blue-500 focus:ring-blue-500 bg-white"
                        value={r.verify_type || ""}
                        disabled={!amAdmin}
                        onChange={(e) =>
                          setTplOps((prev) =>
                            prev.map((x) =>
                              x.id === r.id
                                ? { ...x, verify_type: e.target.value }
                                : x
                            )
                          )
                        }
                      >
                        <option value="">Select type...</option>
                        <option>Second Operator Verification</option>
                        <option>Supervisor Verification</option>
                      </select>
                    )}
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {amAdmin && (
                      <Button
                        onClick={removeOpFromTemplate(r)}
                        className="bg-red-50 text-red-700 hover:bg-red-100 px-2 border border-red-200"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {tplOps.length === 0 && (
                <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                  No operations added to this template yet.
                </div>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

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
              <div className="font-semibold">Operations Library Admin - GMP Manufacturing Setup</div>
              <div className="text-blue-100 text-sm">
                Master data configuration for pharmaceutical manufacturing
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
              This screen builds the manufacturing master structure used downstream in Recipe Master and Process Order flow. You define the operation library, define reusable phases, map phases to operations, and prepare technology templates for guided recipe setup.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-600" />
                Tab 1 — Operations
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Create master operations such as Weighing, Compression, Packaging</li>
                <li>Used in Recipe Master and technology templates</li>
                <li><span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Admin Only</span> Edit/Delete existing records</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                Tab 2 — Phases
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Create reusable manufacturing phases</li>
                <li>Phases support structured execution logic</li>
                <li><span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Admin Only</span> Edit/Delete existing records</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <ArrowRight className="w-4 h-4 text-blue-600" />
                Tab 3 — Operation → Phases
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Map phases to operations with sequence numbers</li>
                <li>Drag-and-drop reorder functionality</li>
                <li><span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Admin Only</span> Reorder and delete operations</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                Tab 4 — Templates
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Category → Subcategory → Technology templates</li>
                <li>Add operations with requirement flags (Weigh, Sample, Label, Verify)</li>
                <li><span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Admin Only</span> Template edits and deletions</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
              <div className="font-semibold flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-blue-600" />
                Manufacturing Workflow Integration
              </div>
              <div className="grid md:grid-cols-2 gap-3 mt-2">
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">1</span>
                  <span className="text-sm">Operations Admin</span>
                  <ArrowRight className="w-3 h-3 text-gray-400" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">2</span>
                  <span className="text-sm">Recipe Master</span>
                  <ArrowRight className="w-3 h-3 text-gray-400" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">3</span>
                  <span className="text-sm">Approval Screen</span>
                  <ArrowRight className="w-3 h-3 text-gray-400" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">4</span>
                  <span className="text-sm">Process Order</span>
                </div>
              </div>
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

export default OperationsAdmin;