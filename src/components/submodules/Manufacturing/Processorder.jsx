// src/components/submodules/manufacturing/Processorder.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  ChevronUp,
  Package,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  BarChart2,
  Target,
  Loader2,
  Clock,
  RefreshCcw,
  FileText,
  Info,
  X,
  Shield,
  Users,
  UserCheck,
  Calendar,
  Hash,
  Tag,
  ArrowRight,
  Layers,
  ClipboardList,
  History,
  Settings
} from "lucide-react";

import { supabase } from "../../../utils/supabaseClient";
import { useAuth } from "../../../contexts/AuthContext";
import { Card } from "../../ui/card";
import Button from "../../ui/button";
import Input from "../../ui/input";
import Label from "../../ui/label";
import { Skeleton } from "../../ui/skeleton";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* ───────────── helpers ───────────── */
const cls = (...a) => a.filter(Boolean).join(" ");
const fmtDT = (v) => {
  try {
    const d = new Date(v);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return String(v || "-");
  }
};
const badge = (s) => s === "ACTIVE" ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-amber-100 text-amber-700 border-amber-200";
/* force exactly 3 decimal places everywhere for quantities */
const fmtNum = (n) => {
  const x = Number(n ?? 0);
  if (!isFinite(x)) return "0.000";
  return x.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
};
const pillClassFrom = (avail, req) => {
  if ((avail ?? 0) >= Number(req ?? 0)) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if ((avail ?? 0) > 0) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
};
/* reserved vs required chip */
const reservePillFrom = (reserved, required) => {
  const r = Number(reserved || 0);
  const req = Number(required || 0);
  if (req <= 0) return "bg-gray-50 text-gray-700 border-gray-200";
  if (r >= req) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (r > 0) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
};
/* QC chip colour */
const qcPillClass = (s) => {
  const v = String(s || "").toUpperCase();
  if (!v) return "bg-gray-50 text-gray-700 border-gray-200";
  if (v === "QC_RELEASED" || v === "UNRESTRICTED") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (v.includes("HOLD") || v === "QUARANTINE") return "bg-amber-50 text-amber-700 border-amber-200";
  if (v === "REJECTED" || v === "REJECT") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-blue-50 text-blue-700 border-blue-200";
};

const toastWrite = async (p, label = { loading: "Saving…", success: "Saved", error: "Failed" }) => {
  return toast.promise(p.then(({ error }) => { if (error) throw error; }), label);
};

const AVAIL_VIEWS = [
  "vw_material_available_qc_released_net",
  "v_material_available_qc_released_net"
];

const isAdminLike = (role) => {
  if (Array.isArray(role)) return role.some((r) => ["Super Admin", "Admin"].includes(String(r || "")));
  return ["Super Admin", "Admin"].includes(String(role || ""));
};

// pick a reasonable availability field from a row
const pickQty = (row) => {
  if (!row || typeof row !== "object") return 0;
  if (row.net_available_qty != null) return Number(row.net_available_qty);
  if (row.net_available != null) return Number(row.net_available);
  if (row.available_qty != null) return Number(row.available_qty);
  if (row.available != null) return Number(row.available);
  for (const [k, v] of Object.entries(row)) {
    if (typeof v === "number" && /avail/i.test(k)) return Number(v);
  }
  return 0;
};

const isEbrAction = (action, remark, ebrMeta) => {
  const a = String(action || "").toUpperCase();
  if (a === "LINK_EBR" || a === "UNLINK_EBR") return true;

  const meta = String(ebrMeta || "").toUpperCase();
  if (meta.includes("EBR") || meta.includes("BMR") || meta.includes("BPR")) return true;

  const note = String(remark || "").toUpperCase();
  if (note.includes("EBR") || note.includes("BMR") || note.includes("BPR")) return true;

  return false;
};

/* ───────────── component ───────────── */
const Processorder = () => {
  const { role } = useAuth() || {};
  const canAdmin = isAdminLike(role);

  // ui state
  const [tab, setTab] = useState("manage"); // manage | preview | history
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [products, setProducts] = useState([]);
  const [selected, setSelected] = useState(null); // {id,sku,name,batch_*}
  const [bomRows, setBomRows] = useState([]);
  const [orders, setOrders] = useState([]);
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [orderKind, setOrderKind] = useState("FG"); // FG | SFG
  const [helpOpen, setHelpOpen] = useState(false);

  // availability (NET after reservations)
  const [availMap, setAvailMap] = useState({}); // {material_code: net_available_qty}
  const [shortages, setShortages] = useState([]); // [{code,name,req,avail,uom}]

  // planning state
  const [plan, setPlan] = useState(1); // number of orders to create now
  const [multiResult, setMultiResult] = useState([]); // rows from multi-RPC (augmented with po_code)

  // material status per order
  const [statusOrder, setStatusOrder] = useState(null); // current order header
  const [statusLines, setStatusLines] = useState([]); // line-level status rows
  const [statusReservations, setStatusReservations] = useState([]); // label-level reservations
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusSubTab, setStatusSubTab] = useState("lines"); // lines | labels

  // history state
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [histPo, setHistPo] = useState("");
  const [histFrom, setHistFrom] = useState("");
  const [histTo, setHistTo] = useState("");
  const [histActionFilter, setHistActionFilter] = useState("ALL"); // ALL | EBR

  // e-sign modal state
  const [esignOpen, setEsignOpen] = useState(false);
  const [esignAction, setEsignAction] = useState(null); // {type,payload}
  const [signInitials, setSignInitials] = useState("");
  const [signFullName, setSignFullName] = useState("");
  const [signRemark, setSignRemark] = useState("");
  const [esignBusy, setEsignBusy] = useState(false);

  const searchRef = useRef(null);

  /* products */
  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase
          .from("product_bom_enriched")
          .select("product_id,product_sku,product_name")
          .limit(2000);
        if (error) throw error;
        const uniq = new Map();
        for (const r of data || []) { uniq.set(r.product_id, { product_id: r.product_id, product_sku: r.product_sku, product_name: r.product_name }); }
        const sortedProducts = [...uniq.values()].sort((a, b) => {
          const an = String(a.product_name || "");
          const bn = String(b.product_name || "");
          return an.localeCompare(bn);
        });
        setProducts(sortedProducts);
      } catch (e) {
        toast.error(`Load products: ${e.message || e}`);
      } finally { setLoading(false); }
    })();
  }, []);

  /* orders */
  const reloadOrders = async () => {
    try {
      const { data, error } = await supabase
        .from("manufacturing_process_orders")
        .select("id,po_code,kind,product_id,product_sku,product_name,batch_qty,batch_uom,status,created_at")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      setOrders(data || []);
    } catch (e) { toast.error(`Load orders: ${e.message || e}`); }
  };
  useEffect(() => { reloadOrders(); }, []);

  /* history */
  const reloadHistory = async () => {
    setHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from("process_order_history")
        .select("id,order_id,po_code,kind,action,remark,signed_initials,signed_full_name,created_at,details")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;

      const base = data || [];
      if (!base.length) {
        setHistory([]);
        return;
      }

      const orderIds = [...new Set(base.map((h) => h.order_id).filter(Boolean))];
      if (!orderIds.length) {
        setHistory(base);
        return;
      }

      const { data: links, error: linkErr } = await supabase
        .from("recipe_order_links")
        .select("order_id,ebr_no,ebr_kind,recipe_no,created_at")
        .in("order_id", orderIds);

      if (linkErr) {
        console.warn("recipe_order_links fetch failed", linkErr);
        setHistory(base);
        return;
      }

      const latestByOrder = {};
      for (const l of links || []) {
        const key = l.order_id;
        if (!key) continue;
        const prev = latestByOrder[key];
        if (!prev || new Date(l.created_at) > new Date(prev.created_at)) {
          latestByOrder[key] = l;
        }
      }

      const merged = base.map((h) => {
        const link = latestByOrder[h.order_id];
        if (!link) return h;
        return {
          ...h,
          ebr_no: link.ebr_no,
          ebr_kind: link.ebr_kind,
          recipe_no: link.recipe_no
        };
      });

      setHistory(merged);
    } catch (e) {
      toast.error(`Load history: ${e.message || e}`);
    } finally {
      setHistoryLoading(false);
    }
  };

  const filteredHistory = useMemo(() => {
    if (!history.length) return [];
    return history.filter((h) => {
      let ok = true;
      const po = (histPo || "").trim().toLowerCase();
      if (po) {
        ok = ok && String(h.po_code || "").toLowerCase().includes(po);
      }
      if (histFrom) {
        const fromTs = new Date(`${histFrom}T00:00:00`);
        const rowTs = new Date(h.created_at);
        if (rowTs < fromTs) ok = false;
      }
      if (histTo) {
        const toTs = new Date(`${histTo}T23:59:59`);
        const rowTs = new Date(h.created_at);
        if (rowTs > toTs) ok = false;
      }
      if (histActionFilter === "EBR") {
        ok = ok && isEbrAction(h.action, h.remark, h.ebr_no || h.ebr_kind);
      }
      return ok;
    });
  }, [history, histPo, histFrom, histTo, histActionFilter]);

  const filteredOrders = useMemo(() => {
    const t = String(q || "").trim().toLowerCase();
    if (!t) return orders;
    return orders.filter((r) => {
      return (
        String(r.po_code || "").toLowerCase().includes(t) ||
        String(r.kind || "").toLowerCase().includes(t) ||
        String(r.product_name || "").toLowerCase().includes(t) ||
        String(r.product_sku || "").toLowerCase().includes(t) ||
        String(r.status || "").toLowerCase().includes(t)
      );
    });
  }, [orders, q]);

  /** fallback: compute availability in the browser (IN + QC_RELEASED/UNRESTRICTED) */
  const computeAvailabilityFromBase = async (codes) => {
    const list = (codes || []).filter(Boolean).map((c) => String(c).toUpperCase());
    if (!list.length) { setAvailMap({}); return; }

    const rel = await supabase
      .from("v_current_quality")
      .select("label_uid, material_code, quality_status")
      .in("material_code", list);
    if (rel.error) { throw new Error(`v_current_quality: ${rel.error.message}`); }

    const released = new Set(
      (rel.data || []).filter((r) => ["QC_RELEASED", "UNRESTRICTED"].includes(String(r.quality_status || "")))
        .map((r) => String(r.label_uid || "").toUpperCase())
    );

    const stock = await supabase
      .from("vw_mapped_in_pick")
      .select("uid, material_code, qty, status")
      .in("material_code", list);
    if (stock.error) { throw new Error(`vw_mapped_in_pick: ${stock.error.message}`); }

    const acc = {};
    for (const r of stock.data || []) {
      if (String(r.status || "") !== "IN") continue;
      const uid = String(r.uid || "").toUpperCase();
      if (!released.has(uid)) continue;
      const code = String(r.material_code || "").toUpperCase();
      const q = Number(r.qty || 0);
      acc[code] = (acc[code] || 0) + q;
    }
    setAvailMap(acc);
  };

  /** availability loader: view -> RPC -> local */
  const fetchAvailability = async (codes) => {
    const list = (codes || []).filter(Boolean).map((c) => String(c).toUpperCase());
    if (!list.length) { setAvailMap({}); return; }

    let used = false, lastErr = null;
    for (const view of AVAIL_VIEWS) {
      try {
        const resp = await supabase.from(view).select("material_code, *").in("material_code", list);
        if (resp.error) { lastErr = resp.error; continue; }
        const m = {};
        for (const r of resp.data || []) {
          const code = String(r.material_code || "").toUpperCase();
          m[code] = pickQty(r);
        }
        if (Object.keys(m).length) {
          setAvailMap(m);
          used = true;
          break;
        }
      } catch (e) { lastErr = e; }
    }
    if (used) return;

    try {
      const rpc = await supabase.rpc("material_available_qc_released", { p_materials: list });
      if (rpc.error) { throw rpc.error; }
      const m = {};
      for (const r of rpc.data || []) {
        const code = String(r.material_code || "").toUpperCase();
        m[code] = Number(r.net_available_qty || 0);
      }
      if (Object.keys(m).length) { setAvailMap(m); return; }
    } catch (e) { lastErr = e; }

    try { await computeAvailabilityFromBase(list); }
    catch (e) {
      setAvailMap({});
      const msg = lastErr?.message || e?.message || String(e || "Unknown error");
      toast.error(`Availability check failed: ${msg}`);
    }
  };

  /* load per-order material status + label reservations */
  const loadOrderStatus = async (row) => {
    setStatusOrder(row);
    setStatusLines([]);
    setStatusReservations([]);
    setStatusSubTab("lines");
    setStatusLoading(true);
    try {
      const [linesRes, resRes] = await Promise.all([
        supabase
          .from("vw_mpo_material_requirement_status")
          .select("order_id,order_line_id,line_no,material_code,material_name,uom,required_qty,reserved_qty,remaining_to_reserve,available_qty_global,available_label_count,projected_free_qty")
          .eq("order_id", row.id)
          .order("line_no", { ascending: true }),
        supabase
          .from("vw_mpo_material_reservations_flat")
          .select("*")
          .eq("order_id", row.id)
          .order("line_no", { ascending: true })
          .order("label_uid", { ascending: true })
      ]);

      if (linesRes.error) throw linesRes.error;
      if (resRes.error) throw resRes.error;

      setStatusLines(linesRes.data || []);
      setStatusReservations(resRes.data || []);
    } catch (e) {
      toast.error(`Load line status: ${e.message || e}`);
    } finally {
      setStatusLoading(false);
    }
  };

  /* on product pick */
  const onPickProduct = async (pid) => {
    setSelected(null);
    setBomRows([]);
    setAvailMap({});
    setShortages([]);
    setPlan(1);
    setMultiResult([]);
    if (!pid) return;
    try {
      setLoading(true);
      const meta = products.find((p) => p.product_id === pid);

      const { data, error } = await supabase
        .from("product_bom_enriched")
        .select("material_id,material_code,material_name,unit,qty,rate_base,category,material_status,product_id,product_sku,product_name")
        .eq("product_id", pid)
        .order("material_name", { ascending: true });
      if (error) throw error;

      const { data: bi, error: biErr } = await supabase
        .from("product_batch_info")
        .select("batch_qty,batch_uom,batch_size_text")
        .eq("product_id", pid)
        .maybeSingle();
      if (biErr) { console.warn("product_batch_info load failed", biErr); }

      setSelected({
        id: pid,
        sku: meta?.product_sku,
        name: meta?.product_name,
        batch_qty: bi?.batch_qty || null,
        batch_uom: bi?.batch_uom || null,
        batch_size_text: bi?.batch_size_text || null
      });

      setBomRows(data || []);
      const codes = (data || []).map((r) => r.material_code).filter(Boolean);
      await fetchAvailability(codes);
    } catch (e) {
      toast.error(`Load BOM: ${e.message || e}`);
    } finally { setLoading(false); }
  };

  /* recompute shortages (for *one order*) */
  useEffect(() => {
    if (!bomRows?.length) { setShortages([]); return; }
    const s = [];
    for (const r of bomRows) {
      const key = String(r.material_code || "").toUpperCase();
      const avail = availMap[key] ?? 0;
      const req = Number(r.qty || 0);
      if (avail < req) { s.push({ code: r.material_code, name: r.material_name, req, avail, uom: r.unit }); }
    }
    setShortages(s);
  }, [bomRows, availMap]);

  /* planning panel memo */
  const planning = useMemo(() => {
    const rows = bomRows || [];
    if (!rows.length) return { max: 0, items: [], bottlenecks: [] };

    const items = rows.map((r) => {
      const code = String(r.material_code || "").toUpperCase();
      const perOrder = Number(r.qty || 0);
      const net = Number(availMap[code] || 0);
      const ratio = perOrder > 0 ? net / perOrder : Infinity;
      return {
        code,
        name: r.material_name,
        uom: r.unit,
        perOrder,
        net,
        maxOrders: perOrder > 0 ? Math.floor(net / perOrder) : Infinity,
        ratio
      };
    });

    const finite = items.filter((i) => isFinite(i.maxOrders));
    const max = finite.length ? Math.min(...finite.map((i) => i.maxOrders)) : 0;

    const planCount = Math.max(1, Number(plan || 1));
    const planned = items.map((i) => {
      const required = i.perOrder * planCount;
      const deficit = Math.max(0, required - i.net);
      const projected = Math.max(0, i.net - required);
      return { ...i, required, deficit, projected };
    });

    const bottlenecks = [...items]
      .filter((i) => i.perOrder > 0)
      .sort((a, b) => a.ratio - b.ratio)
      .slice(0, 3);

    return { max, items: planned, bottlenecks };
  }, [bomRows, availMap, plan]);

  /* allocator helper (single order) */
  const allocateAfterCreate = async (orderId) => {
    return toast.promise(
      (async () => {
        const { data, error } = await supabase.rpc("reserve_materials_for_order_rpc", { p_order_id: orderId });
        if (error) throw error;
        return data;
      })(),
      { loading: "Reserving QC-released stock…", success: "Reservation complete.", error: (e) => `Reservation failed: ${e.message || e}` }
    );
  };

  /* ───────────── audit helper ───────────── */

  const logOrderHistory = async (entries) => {
    try {
      const payload = (Array.isArray(entries) ? entries : [entries]).map((e) => ({
        order_id: e.order_id,
        po_code: e.po_code,
        kind: e.kind,
        action: e.action,
        remark: e.remark ?? (signRemark || null),
        details: e.details || null,
        signed_initials: signInitials,
        signed_full_name: signFullName
      }));
      const { error } = await supabase.from("process_order_history").insert(payload);
      if (error) throw error;
    } catch (e) {
      console.warn("process_order_history insert failed", e);
      toast.error("Audit trail write failed (order still processed).");
    }
  };

  /* ───────────── core actions (without e-sign UI) ───────────── */

  const createSingleOrderCore = async () => {
    if (!selected?.id) { toast.error("Pick a product"); return null; }
    if (!bomRows?.length) { toast.error("No BOM rows for this product"); return null; }

    setCreating(true);
    try {
      if (shortages.length) {
        const lines = shortages.slice(0, 6).map((d) => `${d.code} need ${fmtNum(d.req)} ${d.uom}, have ${fmtNum(d.avail)}`).join("\n");
        toast.error(`QC gate failed:\n${lines}${shortages.length > 6 ? `\n…+${shortages.length - 6} more` : ``}`);
        return null;
      }

      const { data: gate, error: gateErr } = await supabase.rpc("product_qc_gate_ok", { p_product_id: selected.id });
      if (gateErr) throw gateErr;
      if (gate === false) {
        const { data: deficits, error: defErr } = await supabase.rpc("product_qc_gate_deficits", { p_product_id: selected.id });
        if (!defErr && deficits?.length) {
          const lines = deficits.map((d) => `${d.material_code} need ${fmtNum(d.required_qty)} ${d.uom}, have ${fmtNum(d.available_qty)}`).join("\n");
          toast.error(`QC gate failed:\n${lines}`);
        } else toast.error("QC gate failed");
        return null;
      }

      const payload = { p_product_id: selected.id, p_kind: orderKind };
      const res = await toast.promise(
        supabase.rpc("create_process_order_from_bom", payload),
        { loading: "Creating process order…", success: "Process order created", error: (e) => `Create failed: ${e.message || e}` }
      );
      if (res?.error) throw res.error;
      const orderId = res?.data || res;

      const allocation = await allocateAfterCreate(orderId);
      if (Array.isArray(allocation)) {
        const missing = allocation.filter((r) => Number(r.missing_qty) > 0).length;
        if (missing > 0) toast(`Allocation complete with ${missing} shortage line${missing > 1 ? "s" : ""}.`, { icon: "⚠️" });
      }

      await reloadOrders();
      await fetchAvailability(bomRows.map((r) => r.material_code));
      setTab("preview");
      return orderId;
    } catch (e) {
      toast.error(String(e?.message || e));
      return null;
    } finally {
      setCreating(false);
    }
  };

  const createMultipleOrdersCore = async () => {
    if (!selected?.id) { toast.error("Pick a product"); return { rows: [], orderIds: [] }; }
    if (!bomRows?.length) { toast.error("No BOM rows for this product"); return { rows: [], orderIds: [] }; }

    const count = Math.max(1, Number(plan || 1));

    setCreating(true);
    try {
      const p = { p_product_id: selected.id, p_kind: orderKind, p_count: count };
      const { data, error } = await toast.promise(
        supabase.rpc("create_and_reserve_multiple_orders", p),
        { loading: `Creating & reserving ${count} order(s)…`, success: "Multi-create finished", error: (e) => `Multi-create failed: ${e.message || e}` }
      );
      if (error) throw error;

      const rows = Array.isArray(data) ? data : [];

      const ids = rows.map((r) => r.order_id).filter(Boolean);
      let poById = {};
      if (ids.length) {
        const { data: poRows, error: poErr } = await supabase
          .from("manufacturing_process_orders")
          .select("id, po_code, kind")
          .in("id", ids);
        if (poErr) {
          console.warn("Fetch PO codes error", poErr);
        } else {
          poById = Object.fromEntries((poRows || []).map((r) => [r.id, { po_code: r.po_code, kind: r.kind }]));
        }
      }
      const withPO = rows.map((r) => ({ ...r, po_code: poById[r.order_id]?.po_code || "-", kind: poById[r.order_id]?.kind || orderKind }));
      setMultiResult(withPO);

      const ok = rows.filter((r) => r.reserved_ok).length;
      const partial = rows.length - ok;

      let msg = `Created ${rows.length}/${count} order(s).`;
      if (ok) msg += ` ${ok} fully reserved.`;
      if (partial) msg += ` ${partial} with shortages.`;
      toast(msg, { icon: partial ? "⚠️" : "✅" });

      await reloadOrders();
      await fetchAvailability(bomRows.map((r) => r.material_code));
      setTab("preview");
      return { rows: withPO, orderIds: ids };
    } catch (e) {
      toast.error(String(e?.message || e));
      return { rows: [], orderIds: [] };
    } finally {
      setCreating(false);
    }
  };

  const toggleStatusCore = async (row) => {
    if (!canAdmin) {
      toast.error("Only Admin can activate or void process orders.");
      return { next: null };
    }
    const next = row.status === "ACTIVE" ? "VOID" : "ACTIVE";
    await toastWrite(
      supabase.from("manufacturing_process_orders").update({ status: next }).eq("id", row.id),
      { loading: "Updating status…", success: "Status updated", error: "Update failed" }
    );
    await reloadOrders();
    return { next };
  };

  const deleteOrderCore = async (row) => {
    if (!canAdmin) {
      toast.error("Only Admin can delete process orders.");
      return { deleted: false };
    }
    if (!confirm(`Delete ${row.po_code}?`)) return { deleted: false };
    await toastWrite(
      supabase.from("manufacturing_process_orders").delete().eq("id", row.id),
      { loading: "Deleting…", success: "Deleted", error: "Delete failed" }
    );
    await reloadOrders();
    if (statusOrder?.id === row.id) {
      setStatusOrder(null);
      setStatusLines([]);
      setStatusReservations([]);
    }
    return { deleted: true };
  };

  /* ───────────── e-sign wrapper ───────────── */

  const openEsign = (type, payload) => {
    setEsignAction({ type, payload });
    setSignInitials("");
    setSignFullName("");
    setSignRemark("");
    setEsignOpen(true);
  };

  const handleEsignConfirm = async () => {
    if (!esignAction) return;
    if (!signInitials || !signFullName) {
      toast.error("Initials and full name are required.");
      return;
    }
    setEsignBusy(true);
    try {
      if (esignAction.type === "CREATE_SINGLE") {
        const orderId = await createSingleOrderCore();
        if (orderId) {
          let poCode = "UNKNOWN";
          let kindLocal = orderKind;
          try {
            const { data: order, error: orderErr } = await supabase
              .from("manufacturing_process_orders")
              .select("id,po_code,kind")
              .eq("id", orderId)
              .maybeSingle();
            if (orderErr) { console.warn("Fetch order for history failed", orderErr); }
            if (order) {
              poCode = order.po_code || poCode;
              kindLocal = order.kind || kindLocal;
            }
          } catch (err) {
            console.warn("Order lookup failed", err);
          }

          await logOrderHistory({
            order_id: orderId,
            po_code: poCode,
            kind: kindLocal,
            action: "CREATE",
            remark: signRemark || `Created ${orderKind} process order`,
            details: {
              plan: 1,
              product_id: selected?.id,
              product_sku: selected?.sku,
              product_name: selected?.name
            }
          });
        }
      } else if (esignAction.type === "CREATE_MULTI") {
        const { rows } = await createMultipleOrdersCore();
        if (rows.length) {
          const entries = rows.map((r) => ({
            order_id: r.order_id,
            po_code: r.po_code,
            kind: r.kind || orderKind,
            action: "MULTI_CREATE",
            remark: signRemark || `Created in multi-run (${rows.length} orders, plan=${plan})`,
            details: {
              order_no: r.order_no,
              reserved_ok: r.reserved_ok,
              missing_lines: r.missing_lines
            }
          }));
          await logOrderHistory(entries);
        }
      } else if (esignAction.type === "TOGGLE_STATUS") {
        const row = esignAction.payload;
        const { next } = await toggleStatusCore(row);
        if (next) {
          await logOrderHistory({
            order_id: row.id,
            po_code: row.po_code,
            kind: row.kind,
            action: next === "ACTIVE" ? "ACTIVATE" : "VOID",
            remark: signRemark || `Status changed from ${row.status} to ${next}`,
            details: { prev_status: row.status, next_status: next }
          });
        }
      } else if (esignAction.type === "DELETE") {
        const row = esignAction.payload;
        const { deleted } = await deleteOrderCore(row);
        if (deleted) {
          await logOrderHistory({
            order_id: row.id,
            po_code: row.po_code,
            kind: row.kind,
            action: "DELETE",
            remark: signRemark || "Order deleted",
            details: null
          });
        }
      }
      setEsignOpen(false);
      setEsignAction(null);
    } catch (e) {
      console.error(e);
      toast.error(e?.message || "E-sign action failed");
    } finally {
      setEsignBusy(false);
    }
  };

  /* ───────────── original handlers → now just open e-sign ───────────── */

  const onCreateSingle = () => {
    if (!selected?.id) { toast.error("Pick a product"); return; }
    if (!bomRows?.length) { toast.error("No BOM rows for this product"); return; }
    openEsign("CREATE_SINGLE", null);
  };

  const onCreateMultiple = () => {
    if (!selected?.id) { toast.error("Pick a product"); return; }
    if (!bomRows?.length) { toast.error("No BOM rows for this product"); return; }
    openEsign("CREATE_MULTI", null);
  };

  const onToggleActive = (row) => {
    if (!canAdmin) {
      toast.error("Only Admin can activate or void process orders.");
      return;
    }
    openEsign("TOGGLE_STATUS", row);
  };

  const onDelete = (row) => {
    if (!canAdmin) {
      toast.error("Only Admin can delete process orders.");
      return;
    }
    openEsign("DELETE", row);
  };

  const onRefreshAll = async () => {
    await Promise.all([
      reloadOrders(),
      tab === "history" ? reloadHistory() : Promise.resolve(),
      statusOrder ? loadOrderStatus(statusOrder) : Promise.resolve()
    ]);
  };

  /* ───────────── render ───────────── */
  return (
    <div className="w-full">
      <InstructionModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* GMP Pharma Header with Blue Gradient */}
      <div className="w-full bg-gradient-to-r from-blue-700 to-blue-800 p-6 rounded-b-2xl shadow-lg border-b-2 border-blue-400">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-6 h-6 text-blue-100" />
              <h1 className="text-white text-2xl font-semibold tracking-tight">
                Process Orders
              </h1>
              <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full ml-2 border border-blue-300">
                GMP
              </span>
            </div>
            <p className="text-blue-100 text-sm mt-1 max-w-2xl">
              Create process orders from approved BOM structure, reserve QC-released stock, and review execution readiness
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
              onClick={onRefreshAll}
              className="bg-white/10 text-white px-3 border border-white/20 hover:bg-white/20 transition-colors"
            >
              <RefreshCcw className="w-4 h-4 mr-1" />
              Refresh
            </Button>

            <CompleteLearningStepButton
              flowKey="manufacturing"
              stepId="process-order"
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
            This screen allows controlled process order creation for available products. Edit, activate, void, and delete actions are restricted to Admin users only. Standard users can create and review orders but cannot remove data. All actions require e-sign confirmation.
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="px-4 pt-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            onClick={() => setTab("manage")}
            className={cls(
              "px-4 py-2 rounded-lg border text-sm font-medium transition-colors",
              tab === "manage"
                ? "bg-blue-600 text-white border-blue-700 shadow-md"
                : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            )}
          >
            <Settings className="w-4 h-4 inline mr-1" />
            Manage
          </button>
          <button
            onClick={() => setTab("preview")}
            className={cls(
              "px-4 py-2 rounded-lg border text-sm font-medium transition-colors",
              tab === "preview"
                ? "bg-blue-600 text-white border-blue-700 shadow-md"
                : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            )}
          >
            <Layers className="w-4 h-4 inline mr-1" />
            Preview All
          </button>
          <button
            onClick={() => {
              setTab("history");
              if (!history.length) { reloadHistory(); }
            }}
            className={cls(
              "px-4 py-2 rounded-lg border text-sm font-medium transition-colors",
              tab === "history"
                ? "bg-blue-600 text-white border-blue-700 shadow-md"
                : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            )}
          >
            <History className="w-4 h-4 inline mr-1" />
            History
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-4">
        {/* MANAGE TAB */}
        {tab === "manage" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="space-y-6">
              {/* Product Selection Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">Product</Label>
                  <div className="relative mt-1">
                    <select
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:border-blue-500 focus:ring-blue-500 bg-white appearance-none"
                      onChange={(e) => onPickProduct(e.target.value)}
                      defaultValue=""
                    >
                      <option value="" disabled>Select a product…</option>
                      {products.map((p) => (
                        <option key={p.product_id} value={p.product_id}>
                          {p.product_name} ({p.product_sku})
                        </option>
                      ))}
                    </select>
                    <ChevronUp className="w-4 h-4 text-gray-400 absolute right-3 top-3 rotate-180 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Order Type</Label>
                  <div className="mt-1 flex gap-2">
                    <Button
                      variant={orderKind === "FG" ? "default" : "outline"}
                      onClick={() => setOrderKind("FG")}
                      className={orderKind === "FG" ? "bg-blue-600 hover:bg-blue-700 text-white" : "border-gray-300"}
                    >
                      FG
                    </Button>
                    <Button
                      variant={orderKind === "SFG" ? "default" : "outline"}
                      onClick={() => setOrderKind("SFG")}
                      className={orderKind === "SFG" ? "bg-blue-600 hover:bg-blue-700 text-white" : "border-gray-300"}
                    >
                      SFG
                    </Button>
                  </div>
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Batch Info</Label>
                  <div className="mt-1 p-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-gray-50 min-h-[42px]">
                    {selected?.batch_qty ? (
                      <span className="flex items-center gap-1">
                        <Package className="w-4 h-4 text-gray-500" />
                        {selected.batch_size_text || `${fmtNum(selected.batch_qty)} ${selected.batch_uom || ""}`}
                      </span>
                    ) : (
                      <span className="text-gray-500">No batch info configured</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Planning Panel */}
              {selected?.id && !!bomRows.length && (
                <div className="border border-blue-200 rounded-xl p-4 bg-blue-50">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-blue-800">
                      <BarChart2 className="w-5 h-5" />
                      <span className="font-medium">Planning & Availability</span>
                    </div>
                    <div className="text-sm text-blue-700 bg-white px-3 py-1 rounded-full border border-blue-200">
                      Max makeable now: <span className="font-semibold">{planning.max}</span> order{planning.max === 1 ? "" : "s"}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 md:flex md:items-center">
                    <div className="flex items-center gap-2">
                      <Label className="text-sm text-gray-700 whitespace-nowrap">Planned orders</Label>
                      <Input
                        type="number"
                        min={1}
                        value={plan}
                        onChange={(e) => setPlan(Math.max(1, Number(e.target.value || 1)))}
                        className="w-24 border-gray-300 focus:border-blue-500"
                      />
                      <Button
                        variant="outline"
                        onClick={() => setPlan(planning.max || 1)}
                        disabled={planning.max < 1}
                        className="border-blue-200 text-blue-700 hover:bg-blue-100"
                      >
                        <Target className="w-4 h-4 mr-1" /> Set to max
                      </Button>
                    </div>
                    <div className="text-sm">
                      {plan > planning.max ? (
                        <span className="text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                          Plan exceeds net availability ({planning.max} max)
                        </span>
                      ) : (
                        <span className="text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                          Plan within net availability
                        </span>
                      )}
                    </div>
                  </div>

                  {!!planning.bottlenecks.length && (
                    <div className="mt-4">
                      <div className="text-xs font-medium text-gray-600 mb-2">Top bottlenecks</div>
                      <div className="flex flex-wrap gap-2">
                        {planning.bottlenecks.map((b) => (
                          <span
                            key={b.code}
                            className={cls(
                              "px-3 py-1 rounded-full border text-xs font-medium",
                              pillClassFrom(b.net, b.perOrder)
                            )}
                          >
                            <span className="font-mono">{b.code}</span>
                            <span className="ml-2 opacity-70">
                              net {fmtNum(b.net)} / req {fmtNum(b.perOrder)}/order
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full text-sm border border-blue-200 rounded-lg">
                      <thead className="bg-blue-100">
                        <tr>
                          <th className="text-left px-3 py-2 border border-blue-200">Code</th>
                          <th className="text-left px-3 py-2 border border-blue-200">Material</th>
                          <th className="text-right px-3 py-2 border border-blue-200">Per Order</th>
                          <th className="text-right px-3 py-2 border border-blue-200">Planned Req</th>
                          <th className="text-right px-3 py-2 border border-blue-200">Net Avail</th>
                          <th className="text-right px-3 py-2 border border-blue-200">Projected</th>
                          <th className="text-right px-3 py-2 border border-blue-200">Deficit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planning.items.map((r) => {
                          const deficit = Number(r.deficit || 0);
                          const projected = Number(r.projected || 0);
                          return (
                            <tr key={r.code} className="bg-white">
                              <td className="px-3 py-2 border border-blue-200 font-mono text-xs">{r.code}</td>
                              <td className="px-3 py-2 border border-blue-200">{r.name}</td>
                              <td className="px-3 py-2 border border-blue-200 text-right">
                                {fmtNum(r.perOrder)} <span className="text-gray-500">{r.uom}</span>
                              </td>
                              <td className="px-3 py-2 border border-blue-200 text-right">
                                {fmtNum(r.required)} <span className="text-gray-500">{r.uom}</span>
                              </td>
                              <td className="px-3 py-2 border border-blue-200 text-right">
                                {fmtNum(r.net)} <span className="text-gray-500">{r.uom}</span>
                              </td>
                              <td className="px-3 py-2 border border-blue-200 text-right">
                                <span className={projected >= 0 ? "text-emerald-700" : "text-amber-700"}>
                                  {fmtNum(projected)}
                                </span>{" "}
                                <span className="text-gray-500">{r.uom}</span>
                              </td>
                              <td className={cls(
                                "px-3 py-2 border border-blue-200 text-right font-medium",
                                deficit > 0 ? "text-rose-700" : "text-gray-700"
                              )}>
                                {fmtNum(deficit)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Shortage Warning */}
              {!!shortages.length && (
                <div className="p-4 border border-amber-200 rounded-xl bg-amber-50 text-amber-800 text-sm flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium">{shortages.length} material{shortages.length > 1 ? "s" : ""} below QC-released availability</div>
                    <div className="mt-2 grid gap-1.5">
                      {shortages.slice(0, 4).map((s) => (
                        <div key={s.code} className="font-mono text-xs bg-white/50 p-1.5 rounded border border-amber-200">
                          {s.code} — need {fmtNum(s.req)} {s.uom}, have {fmtNum(s.avail)}
                        </div>
                      ))}
                      {shortages.length > 4 && (
                        <div className="text-xs text-amber-700">…+{shortages.length - 4} more</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* BOM Materials Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-sm text-gray-700">
                    <Package className="w-4 h-4 text-blue-600" />
                    <span className="font-medium">BOM Materials</span>
                  </div>
                  <button
                    className="text-xs inline-flex items-center gap-1 text-gray-600 hover:text-gray-900 bg-gray-100 px-2 py-1 rounded-full"
                    onClick={() => setExpanded((v) => !v)}
                  >
                    {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronUp className="w-3 h-3 rotate-180" />}
                    {expanded ? "Collapse" : "Expand"}
                  </button>
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  {loading ? (
                    <div className="p-4 space-y-2">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-gray-50 text-gray-600">
                          <tr>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Code</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Material</th>
                            <th className="text-right px-4 py-3 border-b border-gray-200">Qty/Order</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">UOM</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Category</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Status</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Availability</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(expanded ? bomRows : bomRows.slice(0, 10)).map((r) => {
                            const key = String(r.material_code || "").toUpperCase();
                            const avail = availMap[key] ?? 0;
                            const req = Number(r.qty || 0);
                            return (
                              <tr key={r.material_id} className="border-b border-gray-100 hover:bg-gray-50">
                                <td className="px-4 py-3 font-mono text-xs">{r.material_code}</td>
                                <td className="px-4 py-3">{r.material_name}</td>
                                <td className="px-4 py-3 text-right">{fmtNum(r.qty)}</td>
                                <td className="px-4 py-3">{r.unit}</td>
                                <td className="px-4 py-3">{r.category || "-"}</td>
                                <td className="px-4 py-3">
                                  <span className={cls(
                                    "px-2 py-1 rounded-full border text-xs font-medium",
                                    r.material_status === "Active"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-gray-50 text-gray-700 border-gray-200"
                                  )}>
                                    {r.material_status || "-"}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <span className={cls(
                                    "px-2 py-1 rounded-full border text-xs font-medium inline-flex items-center gap-1",
                                    pillClassFrom(avail, req)
                                  )}>
                                    <span className="font-mono">{fmtNum(avail)} / {fmtNum(req)}</span>
                                    <span className="text-[10px] opacity-75">{r.unit}</span>
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                          {!bomRows.length && (
                            <tr>
                              <td className="px-4 py-6 text-center text-gray-500" colSpan={7}>
                                No materials in BOM
                              </td>
                            </tr>
                          )}
                          {!expanded && bomRows.length > 10 && (
                            <tr>
                              <td className="px-4 py-2 text-center text-gray-500 text-xs border-t border-gray-200" colSpan={7}>
                                Showing 10 of {bomRows.length} materials. Click "Expand" to see all.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-gray-200">
                <Button
                  onClick={onCreateSingle}
                  disabled={creating || !selected?.id || shortages.length > 0}
                  title={shortages.length > 0 ? "Resolve shortages before creating the order" : ""}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Create {orderKind} Order
                </Button>

                <Button
                  variant="outline"
                  onClick={onCreateMultiple}
                  disabled={creating || !selected?.id}
                  title={plan > planning.max ? "Will create even though plan exceeds net availability" : "Create multiple orders"}
                  className="border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                  <Layers className="w-4 h-4 mr-1" />
                  Create {plan} Orders
                </Button>
              </div>

              {/* Multi-create Results */}
              {!!multiResult.length && (
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700 border-b border-gray-200">
                    Latest multi-create summary
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="text-left px-4 py-2">#</th>
                          <th className="text-left px-4 py-2">PO Code</th>
                          <th className="text-left px-4 py-2">Order ID</th>
                          <th className="text-left px-4 py-2">Result</th>
                          <th className="text-right px-4 py-2">Missing lines</th>
                        </tr>
                      </thead>
                      <tbody>
                        {multiResult.map((r) => (
                          <tr key={r.order_id} className="border-t border-gray-100">
                            <td className="px-4 py-2">{r.order_no}</td>
                            <td className="px-4 py-2 font-mono text-xs">{r.po_code || "-"}</td>
                            <td className="px-4 py-2 font-mono text-xs">{r.order_id}</td>
                            <td className="px-4 py-2">
                              {r.reserved_ok ? (
                                <span className="px-2 py-1 rounded-full border text-xs bg-emerald-50 text-emerald-700 border-emerald-200">
                                  Fully reserved
                                </span>
                              ) : (
                                <span className="px-2 py-1 rounded-full border text-xs bg-amber-50 text-amber-700 border-amber-200">
                                  Shortages
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2 text-right">{r.missing_lines}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {/* PREVIEW TAB */}
        {tab === "preview" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="flex items-center gap-2 mb-4">
              <div className="relative flex-1">
                <Input
                  ref={searchRef}
                  placeholder="Search by PO code, product, type…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="pl-10 border-gray-300 focus:border-blue-500"
                />
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              </div>
            </div>

            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Code</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Type</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Product</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Batch</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Created</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Status</th>
                    <th className="text-right px-4 py-3 border-b border-gray-200">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((r) => (
                    <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs">{r.po_code}</td>
                      <td className="px-4 py-3">
                        <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">
                          {r.kind}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {r.product_name} <span className="text-gray-500 text-xs">({r.product_sku})</span>
                      </td>
                      <td className="px-4 py-3">
                        {r.batch_qty ? `${fmtNum(r.batch_qty)} ${r.batch_uom || ""}` : "-"}
                      </td>
                      <td className="px-4 py-3 text-xs">{fmtDT(r.created_at)}</td>
                      <td className="px-4 py-3">
                        <span className={cls(
                          "px-2 py-1 rounded-full border text-xs font-medium",
                          badge(r.status)
                        )}>
                          {r.status || "-"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => loadOrderStatus(r)}
                            className="border-blue-200 text-blue-700 hover:bg-blue-50 text-xs"
                          >
                            <BarChart2 className="w-3 h-3 mr-1" />
                            Status
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!canAdmin}
                            onClick={() => {
                              if (!canAdmin) {
                                toast.error("Only Admin can edit process orders.");
                                return;
                              }
                              toast("Edit flow can open a detail drawer later.");
                            }}
                            className="border-gray-200 text-gray-700 hover:bg-gray-50 text-xs"
                            title={!canAdmin ? "Admin only" : undefined}
                          >
                            <Edit2 className="w-3 h-3 mr-1" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!canAdmin}
                            onClick={() => onToggleActive(r)}
                            className={cls(
                              "text-xs",
                              r.status === "ACTIVE"
                                ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            )}
                            title={!canAdmin ? "Admin only" : undefined}
                          >
                            {r.status === "ACTIVE" ? (
                              <XCircle className="w-3 h-3 mr-1" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                            )}
                            {r.status === "ACTIVE" ? "Void" : "Activate"}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={!canAdmin}
                            onClick={() => onDelete(r)}
                            className="bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-xs"
                            title={!canAdmin ? "Admin only" : undefined}
                          >
                            <Trash2 className="w-3 h-3 mr-1" />
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!filteredOrders.length && (
                    <tr>
                      <td className="px-4 py-6 text-center text-gray-500" colSpan={7}>
                        No process orders found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Material Status Panel */}
            {!!statusOrder && (
              <div className="mt-4 border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-200">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-800">Material status for</span>
                      <span className="font-mono text-sm bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                        {statusOrder.po_code}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {statusOrder.product_name} <span className="font-mono">({statusOrder.product_sku})</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-lg border border-gray-200 bg-white overflow-hidden text-xs">
                      <button
                        type="button"
                        onClick={() => setStatusSubTab("lines")}
                        className={cls(
                          "px-3 py-1.5",
                          statusSubTab === "lines"
                            ? "bg-blue-600 text-white"
                            : "text-gray-600 hover:bg-gray-50"
                        )}
                      >
                        Lines
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusSubTab("labels")}
                        className={cls(
                          "px-3 py-1.5 border-l border-gray-200",
                          statusSubTab === "labels"
                            ? "bg-blue-600 text-white"
                            : "text-gray-600 hover:bg-gray-50"
                        )}
                      >
                        Labels
                      </button>
                    </div>
                    {statusLoading && <Loader2 className="w-4 h-4 animate-spin text-gray-600" />}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setStatusOrder(null);
                        setStatusLines([]);
                        setStatusReservations([]);
                      }}
                      className="text-xs border-gray-300"
                    >
                      <X className="w-3 h-3 mr-1" />
                      Close
                    </Button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  {statusLoading ? (
                    <div className="p-4 flex items-center gap-2 text-sm text-gray-600">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading material status…</span>
                    </div>
                  ) : statusSubTab === "lines" ? (
                    <table className="min-w-full text-xs">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Line</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Code</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Material</th>
                          <th className="text-right px-3 py-2 border-b border-gray-200">Required</th>
                          <th className="text-right px-3 py-2 border-b border-gray-200">Reserved</th>
                          <th className="text-right px-3 py-2 border-b border-gray-200">Remaining</th>
                          <th className="text-right px-3 py-2 border-b border-gray-200">Avail (QC)</th>
                          <th className="text-right px-3 py-2 border-b border-gray-200">Projected Free</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statusLines.map((ln) => (
                          <tr key={ln.order_line_id} className="border-b border-gray-100 hover:bg-gray-50">
                            <td className="px-3 py-2">{ln.line_no}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">{ln.material_code}</td>
                            <td className="px-3 py-2">{ln.material_name}</td>
                            <td className="px-3 py-2 text-right">
                              {fmtNum(ln.required_qty)} <span className="text-gray-500">{ln.uom}</span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <span className={cls(
                                "px-2 py-0.5 rounded-full border inline-flex items-center gap-1 text-[11px]",
                                reservePillFrom(ln.reserved_qty, ln.required_qty)
                              )}>
                                <span>{fmtNum(ln.reserved_qty)}</span>
                                <span className="text-[9px] text-gray-500">{ln.uom}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <span className={cls(
                                "px-2 py-0.5 rounded-full border inline-flex items-center gap-1 text-[11px]",
                                Number(ln.remaining_to_reserve) > 0
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              )}>
                                <span>{fmtNum(ln.remaining_to_reserve)}</span>
                                <span className="text-[9px] text-gray-500">{ln.uom}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <span className={cls(
                                "px-2 py-0.5 rounded-full border inline-flex items-center gap-1 text-[11px]",
                                pillClassFrom(ln.available_qty_global, ln.required_qty)
                              )}>
                                <span>{fmtNum(ln.available_qty_global)}</span>
                                <span className="text-[9px] text-gray-500">{ln.uom}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              {fmtNum(ln.projected_free_qty)} <span className="text-gray-500">{ln.uom}</span>
                            </td>
                          </tr>
                        ))}
                        {!statusLines.length && (
                          <tr>
                            <td className="px-3 py-4 text-center text-gray-500" colSpan={8}>
                              No material lines found for this order
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="min-w-full text-xs">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Line</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Label UID</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Material</th>
                          <th className="text-right px-3 py-2 border-b border-gray-200">Qty Reserved</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Reserved At</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">Reserved By</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">QC</th>
                          <th className="text-left px-3 py-2 border-b border-gray-200">FEFO</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statusReservations.map((ln) => {
                          const qcStatus = ln.quality_status || ln.qc_status || ln.qc_state || null;
                          const fefoRank = ln.fefo_rank ?? ln.fefo_index ?? null;
                          const expRaw = ln.expiry_date || ln.expiry_dt || ln.expiry || null;
                          let expText = null;
                          if (expRaw) {
                            try {
                              const d = new Date(expRaw);
                              if (!isNaN(d.getTime())) {
                                const p = (n) => String(n).padStart(2, "0");
                                expText = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
                              }
                            } catch { }
                          }
                          let daysToExp = null;
                          if (expRaw) {
                            const t = new Date(expRaw).getTime();
                            if (!isNaN(t)) {
                              daysToExp = Math.round((t - Date.now()) / 86400000);
                            }
                          }
                          const fefoLabel = fefoRank != null ? `FEFO #${fefoRank}` : null;
                          const fefoDetail = daysToExp != null ? (daysToExp >= 0 ? `${daysToExp}d to EXP` : `${Math.abs(daysToExp)}d past EXP`) : null;

                          return (
                            <tr key={ln.reservation_id || `${ln.order_line_id}-${ln.label_uid}`} className="border-b border-gray-100 hover:bg-gray-50">
                              <td className="px-3 py-2">{ln.line_no}</td>
                              <td className="px-3 py-2 font-mono text-[11px]">{ln.label_uid}</td>
                              <td className="px-3 py-2">
                                <div className="flex flex-col">
                                  <span>{ln.material_name}</span>
                                  <span className="font-mono text-[10px] text-gray-500">{ln.material_code}</span>
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right">
                                {fmtNum(ln.qty_reserved)} <span className="text-gray-500">{ln.uom}</span>
                              </td>
                              <td className="px-3 py-2 font-mono text-[11px]">
                                {ln.reserved_at ? fmtDT(ln.reserved_at) : "–"}
                              </td>
                              <td className="px-3 py-2 text-[11px]">
                                {ln.reserved_by || "—"}
                              </td>
                              <td className="px-3 py-2">
                                {qcStatus ? (
                                  <span className={cls(
                                    "px-2 py-0.5 rounded-full border inline-flex items-center gap-1 text-[11px]",
                                    qcPillClass(qcStatus)
                                  )}>
                                    <span>{qcStatus}</span>
                                  </span>
                                ) : (
                                  <span className="text-gray-400 text-[11px]">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {(fefoLabel || expText) ? (
                                  <div className="flex flex-col gap-0.5">
                                    {fefoLabel && (
                                      <span className="px-2 py-0.5 rounded-full border text-[11px] bg-sky-50 text-sky-700 border-sky-200 inline-flex items-center gap-1">
                                        {fefoLabel}
                                      </span>
                                    )}
                                    {expText && (
                                      <span className="px-2 py-0.5 rounded-full border text-[10px] bg-gray-50 text-gray-700 border-gray-200 inline-flex items-center gap-1">
                                        <span>EXP {expText}</span>
                                        {fefoDetail && (
                                          <span className="text-[9px] text-gray-500">{fefoDetail}</span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-gray-400 text-[11px]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {!statusReservations.length && (
                          <tr>
                            <td className="px-3 py-4 text-center text-gray-500" colSpan={8}>
                              No label-level reservations for this order
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}

        {/* HISTORY TAB */}
        {tab === "history" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-blue-800">
                <History className="w-5 h-5" />
                <span className="font-semibold">Process Order History</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={reloadHistory}
                className="border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                {historyLoading && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
                <RefreshCcw className="w-3 h-3 mr-1" />
                Refresh
              </Button>
            </div>

            {/* Filters */}
            <div className="grid gap-3 mb-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label className="text-xs text-gray-600">PO Code</Label>
                <div className="relative mt-1">
                  <Input
                    value={histPo}
                    onChange={(e) => setHistPo(e.target.value)}
                    placeholder="e.g. PO-2025-001"
                    className="pl-8 h-9 text-xs border-gray-300"
                  />
                  <Hash className="w-3 h-3 text-gray-400 absolute left-2.5 top-3" />
                </div>
              </div>
              <div>
                <Label className="text-xs text-gray-600">From Date</Label>
                <div className="relative mt-1">
                  <Input
                    type="date"
                    value={histFrom}
                    onChange={(e) => setHistFrom(e.target.value)}
                    className="pl-8 h-9 text-xs border-gray-300"
                  />
                  <Calendar className="w-3 h-3 text-gray-400 absolute left-2.5 top-3" />
                </div>
              </div>
              <div>
                <Label className="text-xs text-gray-600">To Date</Label>
                <div className="relative mt-1">
                  <Input
                    type="date"
                    value={histTo}
                    onChange={(e) => setHistTo(e.target.value)}
                    className="pl-8 h-9 text-xs border-gray-300"
                  />
                  <Calendar className="w-3 h-3 text-gray-400 absolute left-2.5 top-3" />
                </div>
              </div>
              <div className="flex flex-col justify-end gap-1">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className={cls(
                      "text-xs px-3 py-1",
                      histActionFilter === "ALL"
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-gray-300 text-gray-600"
                    )}
                    onClick={() => setHistActionFilter("ALL")}
                  >
                    All actions
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className={cls(
                      "text-xs px-3 py-1",
                      histActionFilter === "EBR"
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-gray-300 text-gray-600"
                    )}
                    onClick={() => setHistActionFilter("EBR")}
                  >
                    EBR only
                  </Button>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setHistPo("");
                      setHistFrom("");
                      setHistTo("");
                      setHistActionFilter("ALL");
                    }}
                    className="text-xs px-2 py-1 border-gray-300"
                  >
                    Clear filters
                  </Button>
                  <div className="text-xs text-gray-500">
                    Showing {filteredHistory.length}/{history.length}
                  </div>
                </div>
              </div>
            </div>

            {/* History Table */}
            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="text-left px-4 py-3 border-b border-gray-200">When</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">PO Code</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Type</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Action</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">EBR/BMR/BPR No.</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Remark</th>
                    <th className="text-left px-4 py-3 border-b border-gray-200">Signed by</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((h) => (
                    <tr key={h.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs">{fmtDT(h.created_at)}</td>
                      <td className="px-4 py-3 font-mono text-xs">{h.po_code}</td>
                      <td className="px-4 py-3">
                        <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">
                          {h.kind}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span>{h.action}</span>
                          {isEbrAction(h.action, h.remark, h.ebr_no || h.ebr_kind) && (
                            <span className="px-1.5 py-0.5 rounded-full border text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200">
                              EBR
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {h.ebr_no ? (
                          <div className="flex flex-col">
                            <span className="font-mono text-[11px]">{h.ebr_no}</span>
                            {h.ebr_kind && (
                              <span className="text-[10px] text-indigo-700">{h.ebr_kind}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-md truncate" title={h.remark || ""}>
                        {h.remark || "-"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full mr-1">
                          {h.signed_initials}
                        </span>
                        <span className="text-gray-600">{h.signed_full_name}</span>
                      </td>
                    </tr>
                  ))}
                  {!filteredHistory.length && !historyLoading && (
                    <tr>
                      <td className="px-4 py-6 text-center text-gray-500" colSpan={7}>
                        No history records match your filters
                      </td>
                    </tr>
                  )}
                  {historyLoading && (
                    <tr>
                      <td className="px-4 py-6 text-center text-gray-500" colSpan={7}>
                        <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                        Loading history...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* GMP e-sign modal */}
      {esignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-blue-800">GMP e-sign confirmation</h2>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Confirm your identity and add a short remark before proceeding. This electronic signature will be stored with timestamp in compliance with 21 CFR Part 11.
            </p>

            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">Initials (as per training record)</Label>
                <Input
                  value={signInitials}
                  onChange={(e) => setSignInitials(e.target.value.toUpperCase())}
                  placeholder="e.g. GCS"
                  className="mt-1 border-gray-300 focus:border-blue-500"
                  maxLength={10}
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Full name</Label>
                <Input
                  value={signFullName}
                  onChange={(e) => setSignFullName(e.target.value)}
                  placeholder="Type your full name"
                  className="mt-1 border-gray-300 focus:border-blue-500"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Reason / remark</Label>
                <Input
                  value={signRemark}
                  onChange={(e) => setSignRemark(e.target.value)}
                  placeholder="Optional remark"
                  className="mt-1 border-gray-300 focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <Button
                variant="outline"
                disabled={esignBusy}
                onClick={() => {
                  if (esignBusy) return;
                  setEsignOpen(false);
                  setEsignAction(null);
                }}
                className="border-gray-300"
              >
                Cancel
              </Button>
              <Button
                disabled={esignBusy || !signInitials || !signFullName}
                onClick={handleEsignConfirm}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {esignBusy && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Confirm Signature
              </Button>
            </div>

            <p className="text-xs text-gray-500 mt-4 pt-3 border-t border-gray-200">
              This electronic signature will be recorded with timestamp, IP address, and user agent information as required by 21 CFR Part 11.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default Processorder;

/* ---------- Inline Instruction Modal ---------- */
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
              <div className="font-semibold">Process Order Instructions</div>
              <div className="text-blue-100 text-sm">
                Create and review controlled manufacturing process orders with QC stock gating
              </div>
            </div>
          </div>

          <button
            type="button"
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center transition-colors"
            onClick={onClose}
          >
            <X className="w-4 h-4 mr-1" />Close
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-auto">
          <div className="rounded-xl border-l-4 border-blue-600 bg-blue-50 p-4">
            <div className="font-semibold text-blue-800">Purpose</div>
            <div className="text-sm text-blue-900 mt-1">
              This screen creates manufacturing process orders only when the selected product has enough QC-released material available. It also provides planning insight, reservation visibility, and a GMP-style audit trail for order creation and admin actions.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">1</div>
                Select product & type
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Select the product from the BOM-enabled product list.</li>
                <li>Choose whether the order is <b>FG</b> or <b>SFG</b>.</li>
                <li>Batch information is shown if configured for the product.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">2</div>
                Review BOM & planning
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>The planning panel calculates how many orders can be created from currently available QC-released stock.</li>
                <li>The BOM table shows per-order required quantity versus available quantity.</li>
                <li>Shortage banner appears if even one required material is below availability.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">3</div>
                Create process order
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Use <b>Create FG/SFG Order</b> for one order.</li>
                <li>Use <b>Create n Orders</b> to generate multiple orders in one run.</li>
                <li>Each create action requires GMP e-sign confirmation.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">4</div>
                Review created orders
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Preview All shows created process orders.</li>
                <li>The <b>Status</b> button opens line-level and label-level reservation details.</li>
                <li>This is useful for checking required quantity, reserved quantity, QC state, and FEFO details.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
              <div className="font-semibold flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                Control behavior
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>All users can create process orders if material gating passes.</li>
                <li>Only Admin users can edit, activate, void, or delete process orders.</li>
                <li>History tab records creation, multi-create, activation, void, delete, and EBR-related audit references.</li>
                <li>All actions require e-sign confirmation for compliance with 21 CFR Part 11.</li>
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