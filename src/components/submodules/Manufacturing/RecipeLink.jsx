// src/components/submodules/Manufacturing/RecipeLink.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import toast from "react-hot-toast";
import {
  Search,
  Package,
  BookOpenCheck,
  ChevronDown,
  Link2,
  Save,
  Trash2,
  Edit2,
  ListFilter,
  Info,
  Barcode,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  History as HistoryIcon,
  User,
  FileText,
  RefreshCcw,
  X,
  Calendar,
  Hash,
  CheckCircle,
  XCircle,
  Clock,
  ArrowRight,
  Layers,
  Shield
} from "lucide-react";

import { supabase } from "../../../utils/supabaseClient";
import { useAuth } from "../../../contexts/AuthContext";
import { Card } from "../../ui/card";
import Button from "../../ui/button";
import Input from "../../ui/input";
import Label from "../../ui/label";
import { Skeleton } from "../../ui/skeleton";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* ───────────── helpers/style ───────────── */
const cls = (...a) => a.filter(Boolean).join(" ");
const fmtNum = (n) => {
  const x = Number(n ?? 0);
  if (!isFinite(x)) return "0.000";
  return x.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
};
const fmtDT = (v) => {
  try {
    const d = new Date(v);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return String(v || "-");
  }
};
const statusPill = (s) =>
  s === "LINKED"
    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
    : "bg-gray-50 text-gray-700 border-gray-200";

const eventPill = (e) => {
  const v = String(e || "").toUpperCase();
  if (v === "LINK") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (v === "UNLINK") return "bg-red-50 text-red-700 border-red-200";
  return "bg-slate-50 text-slate-600 border-slate-200";
};

const isAdminLike = (role) => {
  if (Array.isArray(role)) return role.some((r) => ["Super Admin", "Admin"].includes(String(r || "")));
  return ["Super Admin", "Admin"].includes(String(role || ""));
};

/* normalize code helper used by open-order logic */
const normCode = (v) => String(v || "").trim().toUpperCase();

/* EBR & formatting */
const ebrKindOfOrder = (order) => (String(order?.kind || "FG").toUpperCase() === "SFG" ? "BMR" : "BPR");
const getOrderCode = (o) => o?.product_sku || o?.product_code || "";

const shortHash = (s) => {
  const t = String(s || "");
  let h = 0;
  for (let i = 0; i < t.length; i++) {
    h = (h << 5) - h + t.charCodeAt(i);
    h |= 0;
  }
  return (Math.abs(h).toString(36) + Math.random().toString(36).slice(2, 6)).toUpperCase().slice(0, 6);
};

/* Fallback generators (format keeps BMR/BPR visible up front) */
const makeBatchNoFallback = ({ kind, product_code, po_code }) => {
  const k = ebrKindOfOrder({ kind });
  const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9\-]/g, "");
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const sku = clean(product_code).slice(0, 10) || "NA";
  const potail = clean(po_code).slice(-6) || "PO";
  return `${k}-${y}${m}${dd}-${sku}-${potail}-${shortHash(kind + product_code + po_code)}`;
};
const makeEbrNoFallback = ({ kind, product_code, po_code }) => {
  const k = ebrKindOfOrder({ kind });
  const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9\-]/g, "");
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const sku = clean(product_code).slice(0, 10) || "NA";
  const potail = clean(po_code).slice(-6) || "PO";
  return `${k}-${y}${m}${dd}-${sku}-${potail}-${shortHash("EBR" + kind + product_code + po_code)}`;
};

const makeLinkCode = ({ product_code, po_code, recipe_no, batch_no }) => {
  const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9\-]/g, "");
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const tail = shortHash(product_code + po_code + recipe_no + batch_no);
  return `RL-${y}${m}${dd}-${clean(product_code).slice(0, 6)}-${clean(po_code).slice(-4)}-${clean(batch_no).slice(-6)}-${tail}`;
};

/* normalize recipe key (works with id or recipe_id) */
const recipeNoOf = (r) => `${r?.product_code || ""}-v${r?.version || 1}`;
const normalizeRecipe = (r) => ({
  ...r,
  recipe_pk: r.recipe_id || r.id
});

/* debounce */
const useDebounced = (fn, delay) => useCallback(debounce(fn, delay), [fn, delay]);
function debounce(fn, delay = 250) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

/* SQL helper if link table is missing */
const MISSING_TABLE_SQL = `-- Run in your DB once (adjust uuid types if needed)
alter table public.recipe_order_links
  add column if not exists ebr_no text; -- new
create index if not exists idx_rol_ebr_no on public.recipe_order_links(ebr_no);`;

const LINK_TABLE = "recipe_order_links";

/* ───────────── helpers talking to Supabase ───────────── */

/* Robust APPROVED recipe fetch */
const fetchApprovedRecipesForCode = async (code) => {
  const selects = [
    "recipe_id,product_code,product_name,version,effective_date,status",
    "id,product_code,product_name,version,effective_date,status"
  ];

  const isApprovedStatus = (s) => {
    const v = String(s || "").toUpperCase();
    if (!v) return false;
    if (v.startsWith("APPROVED")) return true;
    const extra = ["RELEASED"];
    return extra.includes(v);
  };

  for (const sel of selects) {
    try {
      const { data, error } = await supabase
        .from("recipes")
        .select(sel)
        .eq("product_code", code)
        .order("effective_date", { ascending: false })
        .order("version", { ascending: false })
        .limit(100);

      if (error) {
        console.warn("[RecipeLink] recipes query failed for select", sel, error.message);
        continue;
      }

      const rows = (data || []).filter((r) => isApprovedStatus(r.status));
      if (rows.length) {
        const out = rows.map((r) => normalizeRecipe(r));
        console.log("[RecipeLink] recipes for", code, out);
        return out;
      }
    } catch (e) {
      console.warn("[RecipeLink] recipes query exception for select", sel, e);
    }
  }

  console.log("[RecipeLink] no APPROVED-like recipes for", code);
  return [];
};

/* open orders */
const fetchOpenOrders = async (code) => {
  const target = normCode(code);
  if (!target) {
    console.log("[RecipeLink] fetchOpenOrders: empty code");
    return [];
  }

  const isOpenStatus = (s) => {
    const v = normCode(s);
    const closed = ["VOID", "CANCEL", "CANCELLED", "CLOSED", "DONE", "COMPLETE", "COMPLETED"];
    if (!v) return true;
    return !closed.includes(v);
  };

  let collected = [];

  // 1) Direct product_sku match
  try {
    const rSku = await supabase
      .from("manufacturing_process_orders")
      .select("id,po_code,product_sku,product_name,status,kind,batch_qty,batch_uom,created_at")
      .eq("product_sku", code)
      .order("created_at", { ascending: false })
      .limit(200);

    if (rSku.error) {
      console.warn("[RecipeLink] open orders by product_sku error", rSku.error.message);
    } else {
      const raw = rSku.data || [];
      console.log("[RecipeLink] raw sku orders", raw);
      collected = raw.filter((o) => isOpenStatus(o.status));
      if (collected.length) {
        console.log("[RecipeLink] open orders via product_sku", collected);
        return collected;
      }
    }
  } catch (e) {
    console.warn("[RecipeLink] open orders by product_sku exception", e);
  }

  // 2) Wide scan + client-side filter by product_sku
  try {
    const { data, error } = await supabase
      .from("manufacturing_process_orders")
      .select("id,po_code,product_sku,product_name,status,kind,batch_qty,batch_uom,created_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) {
      console.warn("[RecipeLink] wide-scan orders error", error.message);
      return [];
    }

    const raw = data || [];
    const filtered = raw.filter((o) => {
      const skuNorm = normCode(o.product_sku);
      return isOpenStatus(o.status) && skuNorm === target;
    });

    console.log("[RecipeLink] wide-scan orders for", target, filtered);
    return filtered;
  } catch (e) {
    console.warn("[RecipeLink] wide-scan orders exception", e);
    return [];
  }
};

/* ───────────── component ───────────── */
const RecipeLink = () => {
  const { user, role } = useAuth();
  const canAdmin = isAdminLike(role);

  const [tab, setTab] = useState("manage");
  const [loading, setLoading] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // typeahead
  const [productCode, setProductCode] = useState("");
  const [productName, setProductName] = useState("");
  const [fgSfg, setFgSfg] = useState({ fg_code: "-", sfg_code: "-" });
  const [prodOpts, setProdOpts] = useState([]);
  const [optsOpen, setOptsOpen] = useState(false);
  const [optsBusy, setOptsBusy] = useState(false);
  const [optIdx, setOptIdx] = useState(-1);
  const typeaheadRef = useRef(null);

  const [orders, setOrders] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [pickedOrderId, setPickedOrderId] = useState("");
  const [pickedRecipeId, setPickedRecipeId] = useState("");

  const [materials, setMaterials] = useState([]);
  const [matLoading, setMatLoading] = useState(false);

  const [links, setLinks] = useState([]);
  const [q, setQ] = useState("");
  const [tableBusy, setTableBusy] = useState(true);
  const [linkStoreAvailable, setLinkStoreAvailable] = useState(true);
  const searchRef = useRef(null);

  // 🔒 GMP e-sign modal for creating link
  const [esign, setEsign] = useState({
    open: false,
    signedBy: "",
    remark: "",
    tsText: ""
  });
  const [esignSubmitting, setEsignSubmitting] = useState(false);

  // 🔒 history state
  const [history, setHistory] = useState([]);
  const [histBusy, setHistBusy] = useState(false);
  const [histFilter, setHistFilter] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);

  /* 🔒 history logger for recipe_order_link_history */
  const logRecipeOrderLinkHistory = useCallback(async ({ link_id, link_code, event_type, actor_esign, remark, snapshot }) => {
    try {
      const safeLinkCode = link_code || snapshot?.link?.link_code || snapshot?.link_code || "UNKNOWN";
      const payload = {
        link_id: link_id || null,
        link_code: safeLinkCode,
        order_id: snapshot?.order_id || snapshot?.order?.id || null,
        po_code: snapshot?.po_code || snapshot?.order?.po_code || null,
        recipe_id: snapshot?.recipe_id || snapshot?.recipe?.recipe_pk || null,
        recipe_no: snapshot?.recipe_no || snapshot?.recipe?.recipe_no || null,
        product_code: snapshot?.product_code || snapshot?.order?.product_sku || snapshot?.recipe?.product_code || null,
        batch_no: snapshot?.batch_no || snapshot?.link?.batch_no || null,
        ebr_kind: snapshot?.ebr_kind || snapshot?.link?.ebr_kind || null,
        ebr_no: snapshot?.ebr_no || snapshot?.link?.ebr_no || null,
        event_type,
        actor_email: user?.email || "unknown",
        actor_esign: actor_esign || null,
        remark: remark || null,
        snapshot: snapshot || null
      };
      const { error } = await supabase.from("recipe_order_link_history").insert(payload);
      if (error) {
        console.error("[RecipeLink] history insert failed", error);
      }
    } catch (e) {
      console.error("[RecipeLink] history unexpected", e);
    }
  }, [user]);

  /* 🔒 NEW: Process Order EBR audit into process_order_history (LINK_EBR / UNLINK_EBR) */
  const logProcessOrderEbrEvent = useCallback(async ({ order_id, po_code, kind, action, ebr_no, remark, actor_esign }) => {
    try {
      const payload = {
        order_id: order_id || null,
        po_code: po_code || null,
        kind: kind || null,
        action,
        remark: remark || null,
        signed_initials: actor_esign || null,
        signed_full_name: null,
        details: ebr_no ? { ebr_no } : null
      };
      const { error } = await supabase.from("process_order_history").insert(payload);
      if (error) {
        console.error("[RecipeLink] EBR audit insert failed", error);
      }
    } catch (e) {
      console.error("[RecipeLink] EBR audit unexpected", e);
    }
  }, []);

  /* preview links */
  const loadLinks = async () => {
    setTableBusy(true);
    try {
      const { data, error } = await supabase
        .from(LINK_TABLE)
        .select("id,link_code,order_id,po_code,recipe_id,product_code,created_at,recipe_no,ebr_no,batch_no,ebr_kind")
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      setLinks(data || []);
      setLinkStoreAvailable(true);
    } catch (e) {
      const msg = String(e?.message || "");
      if (msg.includes("schema cache") || msg.includes("does not exist") || msg.includes("relation")) {
        setLinkStoreAvailable(false);
      }
      setLinks([]);
    } finally {
      setTableBusy(false);
    }
  };

  useEffect(() => {
    loadLinks();
  }, []);

  const filteredLinks = useMemo(() => {
    const t = (q || "").trim().toLowerCase();
    if (!t) return links;
    return links.filter(
      (r) =>
        (r.link_code || "").toLowerCase().includes(t) ||
        (r.po_code || "").toLowerCase().includes(t) ||
        (r.product_code || "").toLowerCase().includes(t) ||
        (r.recipe_no || "").toLowerCase().includes(t) ||
        (r.ebr_no || "").toLowerCase().includes(t)
    );
  }, [q, links]);

  /* history load + filters */
  const loadHistory = useCallback(async () => {
    setHistBusy(true);
    try {
      const { data, error } = await supabase
        .from("recipe_order_link_history")
        .select("id,link_id,link_code,po_code,product_code,recipe_no,batch_no,ebr_no,ebr_kind,event_type,actor_email,actor_esign,remark,created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      setHistory(data || []);
      setHistoryLoaded(true);
    } catch (e) {
      toast.error(`Load history failed: ${e.message || e}`);
    } finally {
      setHistBusy(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "history" && !historyLoaded) {
      loadHistory();
    }
  }, [tab, historyLoaded, loadHistory]);

  const filteredHistory = useMemo(() => {
    const t = (histFilter || "").trim().toLowerCase();
    if (!t) return history;
    return history.filter((h) => {
      const ev = String(h.event_type || "").toLowerCase();
      return (
        (h.link_code || "").toLowerCase().includes(t) ||
        (h.po_code || "").toLowerCase().includes(t) ||
        (h.product_code || "").toLowerCase().includes(t) ||
        (h.recipe_no || "").toLowerCase().includes(t) ||
        (h.ebr_no || "").toLowerCase().includes(t) ||
        (h.actor_email || "").toLowerCase().includes(t) ||
        (h.actor_esign || "").toLowerCase().includes(t) ||
        ev.includes(t)
      );
    });
  }, [histFilter, history]);

  const histStats = useMemo(() => {
    const s = { total: history.length, link: 0, unlink: 0 };
    history.forEach((h) => {
      const ev = String(h.event_type || "").toUpperCase();
      if (ev === "LINK") s.link++;
      else if (ev === "UNLINK") s.unlink++;
    });
    return s;
  }, [history]);

  /* resolve product name (best effort) */
  const resolveProductMeta = async (code) => {
    setProductName("");
    setFgSfg({ fg_code: "-", sfg_code: "-" });
    try {
      const { data: rec0 } = await supabase
        .from("recipes")
        .select("product_code,product_name")
        .eq("product_code", code)
        .limit(1);
      if (rec0?.[0]?.product_name) setProductName(rec0[0].product_name);
    } catch { }
    try {
      const { data: ord0 } = await supabase
        .from("manufacturing_process_orders")
        .select("product_sku,product_name")
        .eq("product_sku", code)
        .limit(1);
      if (ord0?.[0]?.product_name) setProductName((v) => v || ord0[0].product_name);
    } catch { }
  };

  /* TYPEAHEAD — ONLY products with APPROVED recipes (view) */
  const fetchProductOptions = useCallback(async (term) => {
    const t = (term || "").trim();
    if (!t) {
      setProdOpts([]);
      return;
    }
    setOptsBusy(true);
    try {
      const { data, error } = await supabase
        .from("v_products_with_approved_recipes")
        .select("product_code,product_name")
        .or(`product_code.ilike.%${t}%,product_name.ilike.%${t}%`)
        .limit(25);
      if (error) throw error;

      const opts = (data || []).map((r) => ({
        product_id: r.product_code,
        product_sku: r.product_code,
        product_name: r.product_name || r.product_code
      }));

      setProdOpts(opts);
      setOptsOpen(true);
    } catch {
      setProdOpts([]);
      setOptsOpen(false);
    } finally {
      setOptsBusy(false);
    }
  }, []);
  const debouncedProductFetch = useDebounced(fetchProductOptions, 250);

  const onProductInput = (e) => {
    const v = e.target.value.toUpperCase();
    setProductCode(v);
    setPickedOrderId("");
    setPickedRecipeId("");
    setOrders([]);
    setRecipes([]);
    setMaterials([]);
    if (v.length >= 2) debouncedProductFetch(v);
    else {
      setProdOpts([]);
      setOptsOpen(false);
    }
  };
  const pickProductFromOpts = (opt) => {
    setProductCode(opt.product_sku || "");
    setProductName(opt.product_name || "");
    setOptsOpen(false);
    resolveProductMeta(opt.product_sku || "");
  };
  const onProductKeyDown = (e) => {
    if (!optsOpen || !prodOpts.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOptIdx((i) => Math.min(i + 1, prodOpts.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOptIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const sel = prodOpts[Math.max(optIdx, 0)];
      if (sel) pickProductFromOpts(sel);
    } else if (e.key === "Escape") {
      setOptsOpen(false);
    }
  };

  /** OPEN ORDERS */
  const onPickOrder = async (orderId) => {
    setPickedOrderId(orderId);
    setMaterials([]);
    if (!orderId) return;
    setMatLoading(true);
    try {
      const { data, error } = await supabase
        .from("manufacturing_process_order_lines")
        .select("line_no, material_code, material_name, qty, uom, category")
        .eq("order_id", orderId)
        .order("line_no", { ascending: true });
      if (error) throw error;
      setMaterials(data || []);
    } catch (e) {
      toast.error(`Load materials failed: ${e.message || e}`);
    } finally {
      setMatLoading(false);
    }
  };

  /** SEARCH — selects latest PO and the APPROVED recipe(s) */
  const onSearch = async () => {
    const raw = (productCode || "").trim();
    if (raw === "") return toast.error("Enter Product Code / SKU");

    setLoading(true);
    setPickedOrderId("");
    setPickedRecipeId("");
    setMaterials([]);

    try {
      const code = raw.toUpperCase();

      await resolveProductMeta(code);

      const recRes = await fetchApprovedRecipesForCode(code);
      let open = await fetchOpenOrders(code);

      if (linkStoreAvailable) {
        try {
          const { data: existing } = await supabase.from(LINK_TABLE).select("order_id");
          if (existing) {
            const linkedIds = new Set(existing.map((r) => r.order_id));
            open = open.filter((r) => !linkedIds.has(r.id));
          }
        } catch (e) {
          const msg = String(e?.message || "");
          if (msg.includes("schema cache") || msg.includes("does not exist") || msg.includes("relation")) {
            setLinkStoreAvailable(false);
          }
        }
      }

      console.log("[RecipeLink] final open orders", open);
      console.log("[RecipeLink] final approved recipes", recRes);

      setOrders(open);
      setRecipes(recRes);

      if (recRes.length === 0) {
        toast("No APPROVED recipes found for this product code", { icon: "ℹ️" });
      } else if (recRes.length === 1) {
        setPickedRecipeId(recRes[0].recipe_pk);
      }

      if (open.length === 0) {
        toast("No open process orders matched this product code", { icon: "ℹ️" });
      } else {
        const latest = open[0];
        setPickedOrderId(latest.id);
        onPickOrder(latest.id);
      }
    } catch (e) {
      toast.error(`Search failed: ${e.message || e}`);
    } finally {
      setLoading(false);
    }
  };

  /* Batch No. generation (RPC first, then client fallback) */
  const generateBatchNumber = async (order) => {
    const k = ebrKindOfOrder(order);
    const tryRpcs = [
      ["create_batch_no", { kind: k, product_code: getOrderCode(order), po_code: order.po_code }],
      ["create_batch_number", { p_kind: k, p_product_code: getOrderCode(order), p_po_code: order.po_code }]
    ];
    for (const [fn, args] of tryRpcs) {
      try {
        const { data, error } = await supabase.rpc(fn, args);
        if (!error && data) return { batchNo: String(data), kind: k, server: true };
      } catch { }
    }
    return {
      batchNo: makeBatchNoFallback({
        kind: order.kind,
        product_code: getOrderCode(order),
        po_code: order.po_code
      }),
      kind: k,
      server: false
    };
  };

  /* EBR No. generation (RPC first, then client fallback) */
  const generateEbrNo = async (order) => {
    const k = ebrKindOfOrder(order);
    const args = { kind: k, product_code: getOrderCode(order), po_code: order.po_code };
    const tryRpcs = [
      ["create_ebr_no", args],
      ["create_bpr_no", args],
      ["create_bmr_no", args],
      ["create_ebr_number", { p_kind: k, p_product_code: args.product_code, p_po_code: args.po_code }]
    ];
    for (const [fn, payload] of tryRpcs) {
      try {
        const { data, error } = await supabase.rpc(fn, payload);
        if (!error && data) return { ebrNo: String(data), kind: k, server: true };
      } catch { }
    }
    return {
      ebrNo: makeEbrNoFallback({ kind: order.kind, product_code: getOrderCode(order), po_code: order.po_code }),
      kind: k,
      server: false
    };
  };

  /* persist batch + EBR info to order (best effort) */
  const persistBatchAndEbrOnOrder = async (orderId, { kind }, { ebrNo }) => {
    const body = (() => {
      if (kind === "BMR") {
        return {
          ebr_no: ebrNo,
          bmr_no: ebrNo
        };
      }
      if (kind === "BPR") {
        return {
          ebr_no: ebrNo,
          bpr_no: ebrNo
        };
      }
      return {
        ebr_no: ebrNo
      };
    })();

    console.log("[RecipeLink] persistBatchAndEbrOnOrder body", orderId, kind, body);

    try {
      const { data, error } = await supabase
        .from("manufacturing_process_orders")
        .update(body)
        .eq("id", orderId)
        .select("id,po_code,kind,ebr_no,bpr_no,bmr_no")
        .maybeSingle();

      if (error) {
        console.warn("[RecipeLink] persistBatchAndEbrOnOrder error", error);
        return { ok: false, row: null };
      }

      console.log("[RecipeLink] persistBatchAndEbrOnOrder updated row", data);
      return { ok: true, row: data };
    } catch (e) {
      console.warn("[RecipeLink] persistBatchAndEbrOnOrder exception", e);
      return { ok: false, row: null };
    }
  };

  /* 🔒 core save link with history + e-sign */
  const onSaveLink = async ({ signedBy, remark } = {}) => {
    if (!linkStoreAvailable) {
      console.warn("[RecipeLink] Link storage table is missing. SQL:\n", MISSING_TABLE_SQL);
      return toast.error("Link storage table is missing. Ask an admin to run the migration (check console).");
    }
    const order = orders.find((o) => o.id === pickedOrderId);
    const recipe = recipes.find((r) => r.recipe_pk === pickedRecipeId);
    if (!order) return toast.error("Pick a Process Order");
    if (!recipe) return toast.error("Pick an APPROVED Recipe");

    const batchInfo = await generateBatchNumber(order);
    const ebrInfo = await generateEbrNo(order);

    const recipe_no = recipeNoOf(recipe);
    const codeForLink = getOrderCode(order);
    const link_code = makeLinkCode({
      product_code: codeForLink,
      po_code: order.po_code,
      recipe_no,
      batch_no: batchInfo.batchNo
    });

    const recipeIdForDb = recipe.recipe_id || recipe.id;

    const doLinkWrite = async () => {
      const tryRpcs = [
        [
          "create_recipe_order_link_with_batch",
          {
            p_order_id: order.id,
            p_recipe_id: recipeIdForDb,
            p_link_code: link_code,
            p_batch_no: batchInfo.batchNo,
            p_ebr_kind: batchInfo.kind,
            p_ebr_no: ebrInfo.ebrNo
          }
        ],
        [
          "create_recipe_order_link2",
          {
            order_id: order.id,
            recipe_id: recipeIdForDb,
            link_code: link_code,
            batch_no: batchInfo.batchNo,
            ebr_kind: batchInfo.kind,
            ebr_no: ebrInfo.ebrNo
          }
        ],
        ["create_recipe_order_link", { p_order_id: order.id, p_recipe_id: recipeIdForDb, p_link_code: link_code }]
      ];
      for (const [fn, args] of tryRpcs) {
        try {
          const { error } = await supabase.rpc(fn, args);
          if (!error) return;
        } catch { }
      }
      const baseRow = {
        link_code,
        order_id: order.id,
        po_code: order.po_code,
        recipe_id: recipeIdForDb,
        recipe_no,
        product_code: codeForLink,
        batch_no: batchInfo.batchNo,
        ebr_kind: batchInfo.kind,
        ebr_no: ebrInfo.ebrNo,
        created_at: new Date().toISOString()
      };
      const { error } = await supabase.from(LINK_TABLE).insert(baseRow, { count: "exact" });
      if (error) throw error;
    };

    const p = (async () => {
      await doLinkWrite();

      let linkRow = null;
      try {
        const { data, error } = await supabase
          .from(LINK_TABLE)
          .select("id,link_code,order_id,po_code,recipe_id,recipe_no,product_code,batch_no,ebr_kind,ebr_no,created_at")
          .eq("link_code", link_code)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!error && data) linkRow = data;
      } catch (e) {
        console.warn("[RecipeLink] fetch link row for history failed", e);
      }

      const snapshot = {
        order: {
          id: order.id,
          po_code: order.po_code,
          product_sku: getOrderCode(order),
          product_name: order.product_name || null,
          kind: order.kind || null,
          batch_qty: order.batch_qty || null,
          batch_uom: order.batch_uom || null
        },
        recipe: {
          recipe_pk: recipeIdForDb,
          product_code: recipe.product_code || null,
          product_name: recipe.product_name || null,
          version: recipe.version || null,
          status: recipe.status || null,
          effective_date: recipe.effective_date || null,
          recipe_no
        },
        link: {
          link_code,
          batch_no: batchInfo.batchNo,
          ebr_no: ebrInfo.ebrNo,
          ebr_kind: batchInfo.kind,
          id: linkRow?.id || null
        },
        esign: {
          actor_email: user?.email || "unknown",
          actor_esign: signedBy || null,
          remark: remark || null,
          ts: new Date().toISOString()
        }
      };

      await logRecipeOrderLinkHistory({
        link_id: linkRow?.id || null,
        link_code,
        event_type: "LINK",
        actor_esign: signedBy || null,
        remark: remark || null,
        snapshot
      });

      persistBatchAndEbrOnOrder(order.id, batchInfo, ebrInfo)
        .then(async (res) => {
          if (res?.ok) {
            await logProcessOrderEbrEvent({
              order_id: order.id,
              po_code: order.po_code,
              kind: order.kind || null,
              action: "LINK_EBR",
              ebr_no: ebrInfo.ebrNo,
              remark: remark || "EBR linked via RecipeLink",
              actor_esign: signedBy || null
            });
          }
        })
        .catch(() => { });

      await loadLinks();
      if (historyLoaded) {
        loadHistory();
      }
    })();

    await toast.promise(p, {
      loading: "Linking recipe…",
      success: "Linked successfully.",
      error: (e) => `Link failed: ${e.message || e}`
    });
  };

  /* delete link (with history entry) */
  const onDeleteLink = async (link) => {
    if (!canAdmin) {
      toast.error("Only Admin can delete recipe links.");
      return;
    }
    if (!linkStoreAvailable) return toast.error("Link storage table is missing.");
    if (!confirm(`Unlink ${link.link_code}?`)) return;

    const snapshot = {
      order_id: link.order_id,
      po_code: link.po_code,
      recipe_id: link.recipe_id,
      recipe_no: link.recipe_no,
      product_code: link.product_code,
      batch_no: link.batch_no,
      ebr_no: link.ebr_no,
      ebr_kind: link.ebr_kind,
      link_code: link.link_code
    };

    const p = (async () => {
      const { error } = await supabase.from(LINK_TABLE).delete().eq("id", link.id);
      if (error) throw error;

      await logRecipeOrderLinkHistory({
        link_id: link.id,
        link_code: link.link_code,
        event_type: "UNLINK",
        actor_esign: null,
        remark: "Link deleted",
        snapshot
      });

      await logProcessOrderEbrEvent({
        order_id: link.order_id,
        po_code: link.po_code,
        kind: null,
        action: "UNLINK_EBR",
        ebr_no: link.ebr_no,
        remark: "Recipe link deleted via RecipeLink",
        actor_esign: null
      });

      await loadLinks();
      if (historyLoaded) {
        loadHistory();
      }
    })();

    await toast.promise(p, {
      loading: "Deleting…",
      success: "Deleted",
      error: (e) => `Delete failed: ${e.message || e}`
    });
  };

  /* 🔒 open e-sign modal before Save Link */
  const handleSaveClick = () => {
    if (!pickedOrderId) {
      toast.error("Pick a Process Order");
      return;
    }
    if (!pickedRecipeId) {
      toast.error("Pick an APPROVED Recipe");
      return;
    }
    if (!linkStoreAvailable) {
      toast.error("Link storage table is missing.");
      return;
    }
    setEsign({
      open: true,
      signedBy: "",
      remark: "",
      tsText: new Date().toLocaleString()
    });
  };

  const handleEsignCancel = () => {
    setEsign((prev) => ({
      ...prev,
      open: false,
      signedBy: "",
      remark: ""
    }));
  };

  const handleEsignConfirm = async () => {
    const signed = esign.signedBy.trim();
    if (!signed) {
      toast.error("Enter your initials or full name to e-sign.");
      return;
    }
    setEsignSubmitting(true);
    try {
      await onSaveLink({
        signedBy: signed,
        remark: esign.remark.trim()
      });
      setEsign((prev) => ({
        ...prev,
        open: false,
        signedBy: "",
        remark: ""
      }));
    } finally {
      setEsignSubmitting(false);
    }
  };

  const onRefreshAll = async () => {
    await Promise.all([
      loadLinks(),
      tab === "history" ? loadHistory() : Promise.resolve()
    ]);
  };

  return (
    <div className="w-full">
      <InstructionModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* GMP Pharma Header with Blue Gradient */}
      <div className="w-full bg-gradient-to-r from-blue-700 to-blue-800 p-6 rounded-b-2xl shadow-lg border-b-2 border-blue-400">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-6 h-6 text-blue-100" />
              <h1 className="text-white text-2xl font-semibold tracking-tight">
                Recipe ↔ Process Order Link
              </h1>
              <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full ml-2 border border-blue-300">
                21 CFR Part 11
              </span>
            </div>
            <p className="text-blue-100 text-sm mt-1 max-w-2xl">
              Map approved recipes to open manufacturing process orders with EBR-aware traceability and GMP e-sign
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
              stepId="recipe-link"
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
            All users can create a controlled Recipe ↔ Process Order link using GMP e-sign. Only Admin users can edit or delete an existing link. All actions are logged in the audit trail.
          </div>
        </div>
      </div>

      {/* Missing-table banner */}
      {!linkStoreAvailable && (
        <div className="px-4 pt-2">
          <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">Link storage table is missing: public.{LINK_TABLE}</div>
              <div className="mt-1">Ask an admin to run the migration. Open dev console to copy the SQL printed by the app.</div>
            </div>
          </div>
        </div>
      )}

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
            <Link2 className="w-4 h-4 inline mr-1" />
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
            onClick={() => setTab("history")}
            className={cls(
              "px-4 py-2 rounded-lg border text-sm font-medium transition-colors inline-flex items-center justify-center",
              tab === "history"
                ? "bg-blue-600 text-white border-blue-700 shadow-md"
                : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            )}
          >
            <HistoryIcon className="w-4 h-4 mr-1" />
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
              {/* Form row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="relative">
                  <Label className="text-sm font-medium text-gray-700">Product Code / SKU</Label>
                  <div className="flex gap-2 mt-1">
                    <div className="relative flex-1" ref={typeaheadRef}>
                      <Input
                        value={productCode}
                        onChange={onProductInput}
                        onFocus={() => {
                          if (productCode?.length >= 2) setOptsOpen(true);
                        }}
                        onKeyDown={onProductKeyDown}
                        placeholder="Type to search… (only SKUs with APPROVED recipe)"
                        className="pr-10 border-gray-300 focus:border-blue-500"
                      />
                      <Barcode className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" />
                      {optsOpen && (
                        <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-72 overflow-auto">
                          {optsBusy ? (
                            <div className="p-3 text-sm text-gray-500">Searching…</div>
                          ) : prodOpts.length ? (
                            prodOpts.map((o, idx) => (
                              <button
                                key={o.product_id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  pickProductFromOpts(o);
                                }}
                                className={cls(
                                  "w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors",
                                  idx === optIdx ? "bg-blue-50" : ""
                                )}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="font-mono text-xs text-blue-700">{o.product_sku}</span>
                                  <span className="text-xs text-gray-600 truncate">{o.product_name}</span>
                                </div>
                              </button>
                            ))
                          ) : (
                            <div className="p-3 text-sm text-gray-500">No matches with APPROVED recipe</div>
                          )}
                        </div>
                      )}
                    </div>
                    <Button
                      onClick={onSearch}
                      className="bg-blue-600 hover:bg-blue-700 text-white"
                      disabled={loading}
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Search className="w-4 h-4 mr-1" />}
                      Search
                    </Button>
                  </div>
                  {!!productName && (
                    <div className="mt-2 text-xs text-gray-700">
                      <div className="font-medium">{productName}</div>
                      <div className="flex flex-wrap gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded-full border text-xs bg-white text-blue-700 border-blue-200">
                          FG: {fgSfg.fg_code}
                        </span>
                        <span className="px-2 py-0.5 rounded-full border text-xs bg-white text-blue-700 border-blue-200">
                          SFG: {fgSfg.sfg_code}
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="mt-2 text-xs text-gray-500 flex items-center gap-1">
                    <Info className="w-3 h-3" />
                    <span>Only products with APPROVED recipes appear here.</span>
                  </div>
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Process Order (open)</Label>
                  <div className="relative mt-1">
                    <select
                      className="w-full border border-gray-300 rounded-lg p-2.5 pr-8 appearance-none focus:border-blue-500 focus:ring-blue-500 bg-white"
                      value={pickedOrderId}
                      onChange={(e) => onPickOrder(e.target.value)}
                      disabled={loading || !orders.length}
                    >
                      <option value="">{orders.length ? `Select order (${orders.length})` : "No open orders"}</option>
                      {orders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.po_code} — {o.product_name || getOrderCode(o)} [{String(o.kind || "").toUpperCase()} → {ebrKindOfOrder(o)}]
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 absolute right-3 top-3.5 text-gray-400 pointer-events-none" />
                  </div>
                  <div className="mt-2 text-xs text-gray-500 flex items-center gap-1">
                    <BookOpenCheck className="w-3 h-3" />
                    <span>EBR: SFG → BMR, FG → BPR. Batch & EBR Nos. auto-derived.</span>
                  </div>
                </div>

                <div>
                  <Label className="text-sm font-medium text-gray-700">Recipe No. (APPROVED)</Label>
                  <div className="relative mt-1">
                    <select
                      className="w-full border border-gray-300 rounded-lg p-2.5 pr-8 appearance-none focus:border-blue-500 focus:ring-blue-500 bg-white"
                      value={pickedRecipeId}
                      onChange={(e) => setPickedRecipeId(e.target.value)}
                      disabled={loading || !recipes.length}
                    >
                      <option value="">{recipes.length ? `Select recipe (${recipes.length})` : "No approved recipes"}</option>
                      {recipes.map((r) => (
                        <option key={r.recipe_pk} value={r.recipe_pk}>
                          {recipeNoOf(r)} — eff. {r.effective_date ? new Date(r.effective_date).toLocaleDateString() : "-"}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 absolute right-3 top-3.5 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Materials Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-sm text-gray-700">
                    <Package className="w-4 h-4 text-blue-600" />
                    <span className="font-medium">Raw/Packing Material Details</span>
                  </div>
                  <div className="text-xs text-gray-500 flex items-center gap-1">
                    <Info className="w-3 h-3" />
                    <span>From manufacturing_process_order_lines</span>
                  </div>
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  {matLoading ? (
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
                            <th className="text-left px-4 py-3 border-b border-gray-200">Line</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Material Code</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Material Description</th>
                            <th className="text-right px-4 py-3 border-b border-gray-200">Quantity</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">UOM</th>
                            <th className="text-left px-4 py-3 border-b border-gray-200">Category</th>
                          </tr>
                        </thead>
                        <tbody>
                          {materials.map((m, idx) => (
                            <tr key={`${m.material_code}-${idx}`} className="border-b border-gray-100 hover:bg-gray-50">
                              <td className="px-4 py-3">{m.line_no ?? "-"}</td>
                              <td className="px-4 py-3 font-mono text-xs">{m.material_code || "-"}</td>
                              <td className="px-4 py-3">{m.material_name || "-"}</td>
                              <td className="px-4 py-3 text-right">{fmtNum(m.qty)}</td>
                              <td className="px-4 py-3">{m.uom || "-"}</td>
                              <td className="px-4 py-3">{m.category || "-"}</td>
                            </tr>
                          ))}
                          {!materials.length && (
                            <tr>
                              <td className="px-4 py-6 text-center text-gray-500" colSpan={6}>
                                {pickedOrderId ? "No material rows for this order" : "Pick a Process Order to view materials"}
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
                  onClick={handleSaveClick}
                  disabled={!pickedOrderId || !pickedRecipeId || !linkStoreAvailable}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                  title={!linkStoreAvailable ? "Link storage table missing" : undefined}
                >
                  <Save className="w-4 h-4 mr-1" />
                  Save Link
                </Button>
              </div>

              {/* EBR note */}
              <div className="text-xs text-gray-600 flex items-start gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <Info className="w-4 h-4 mt-0.5 text-blue-600" />
                <div>
                  <div className="font-medium mb-1">EBR handling</div>
                  <ul className="list-disc ml-5 space-y-1">
                    <li><span className="font-mono">SFG</span> → <b>BMR</b>, <span className="font-mono">FG</span> → <b>BPR</b>.</li>
                    <li>Tries server RPCs for Batch/EBR, falls back to deterministic client format if absent.</li>
                    <li>Persists numbers to order via RPCs or common column names and writes LINK_EBR audit.</li>
                  </ul>
                </div>
              </div>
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
                  placeholder="Search by link code, PO, product, recipe, EBR…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="pl-10 border-gray-300 focus:border-blue-500"
                />
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              </div>
              <div className="text-xs text-gray-600 inline-flex items-center gap-1 bg-gray-100 px-2 py-1 rounded-full">
                <ListFilter className="w-3 h-3" />
                Live filter
              </div>
            </div>

            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              {tableBusy ? (
                <div className="p-4 space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : (
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Link Code</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Product</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Recipe No.</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">PO Code</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">EBR No.</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Created</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Status</th>
                      <th className="text-right px-4 py-3 border-b border-gray-200">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLinks.map((r) => (
                      <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono text-xs">{r.link_code}</td>
                        <td className="px-4 py-3">{r.product_code}</td>
                        <td className="px-4 py-3">{r.recipe_no || "-"}</td>
                        <td className="px-4 py-3">{r.po_code}</td>
                        <td className="px-4 py-3 font-mono text-xs">{r.ebr_no || "-"}</td>
                        <td className="px-4 py-3 text-xs">{fmtDT(r.created_at)}</td>
                        <td className="px-4 py-3">
                          <span className={cls("px-2 py-1 rounded-full border text-xs font-medium", statusPill("LINKED"))}>
                            LINKED
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!canAdmin}
                              onClick={() => {
                                if (!canAdmin) {
                                  toast.error("Only Admin can edit recipe links.");
                                  return;
                                }
                                setTab("manage");
                                setProductCode(r.product_code || "");
                              }}
                              className="border-blue-200 text-blue-700 hover:bg-blue-50 text-xs"
                              title={!canAdmin ? "Admin only" : undefined}
                            >
                              <Edit2 className="w-3 h-3 mr-1" />
                              Edit
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => onDeleteLink(r)}
                              className="bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-xs"
                              disabled={!linkStoreAvailable || !canAdmin}
                              title={!canAdmin ? "Admin only" : undefined}
                            >
                              <Trash2 className="w-3 h-3 mr-1" />
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!filteredLinks.length && (
                      <tr>
                        <td className="px-4 py-6 text-center text-gray-500" colSpan={8}>
                          {linkStoreAvailable ? "No links found" : "Link storage table is missing"}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        )}

        {/* HISTORY TAB */}
        {tab === "history" && (
          <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-blue-50 border border-blue-100">
                  <HistoryIcon className="w-4 h-4 text-blue-700" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-gray-800">GMP Audit Trail</div>
                  <div className="text-xs text-gray-500">
                    LINK / UNLINK actions for Recipe ↔ Process Order mapping with e-sign capture.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-1 rounded-full border border-gray-200 bg-gray-50">
                  Total: <b>{histStats.total}</b>
                </span>
                <span className="px-2 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
                  LINK: <b>{histStats.link}</b>
                </span>
                <span className="px-2 py-1 rounded-full border border-red-200 bg-red-50 text-red-700">
                  UNLINK: <b>{histStats.unlink}</b>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 mb-4">
              <div className="relative flex-1">
                <Input
                  placeholder="Filter by link code, PO, product, recipe, EBR, user, e-sign, event…"
                  value={histFilter}
                  onChange={(e) => setHistFilter(e.target.value)}
                  className="pl-10 border-gray-300 focus:border-blue-500"
                />
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={loadHistory}
                disabled={histBusy}
                className="border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                {histBusy && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                <RefreshCcw className="w-3 h-3 mr-1" />
                Reload
              </Button>
            </div>

            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              {histBusy && !history.length ? (
                <div className="p-4 space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : (
                <table className="min-w-full text-xs md:text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Date/Time</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Event</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Link Code</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">PO</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Product</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Recipe</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Batch</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">EBR</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">User</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">E-sign</th>
                      <th className="text-left px-4 py-3 border-b border-gray-200">Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map((h) => (
                      <tr key={h.id} className="border-b border-gray-100 hover:bg-gray-50 align-top">
                        <td className="px-4 py-3 whitespace-nowrap text-xs">{fmtDT(h.created_at)}</td>
                        <td className="px-4 py-3">
                          <span className={cls(
                            "px-2 py-1 rounded-full border text-xs font-medium uppercase tracking-wide",
                            eventPill(h.event_type)
                          )}>
                            {String(h.event_type || "-")}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{h.link_code || "-"}</td>
                        <td className="px-4 py-3 font-mono text-xs">{h.po_code || "-"}</td>
                        <td className="px-4 py-3">{h.product_code || "-"}</td>
                        <td className="px-4 py-3">{h.recipe_no || "-"}</td>
                        <td className="px-4 py-3 font-mono text-xs">{h.batch_no || "-"}</td>
                        <td className="px-4 py-3 font-mono text-xs">{h.ebr_no || "-"}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            <User className="w-3 h-3 text-gray-500" />
                            <span className="truncate max-w-[160px]" title={h.actor_email || ""}>
                              {h.actor_email || "-"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                            {h.actor_esign || "-"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs block max-w-xs truncate" title={h.remark || ""}>
                            {h.remark || "-"}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!filteredHistory.length && !histBusy && (
                      <tr>
                        <td className="px-4 py-6 text-center text-gray-500" colSpan={11}>
                          No history records yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-3 text-xs text-gray-500 flex items-start gap-2">
              <Info className="w-3 h-3 mt-0.5" />
              <span>
                Each row is a GMP-significant event. For full JSON snapshot, query
                <span className="font-mono px-1">recipe_order_link_history.snapshot</span> directly in the database.
              </span>
            </div>
          </Card>
        )}
      </div>

      {/* 🔒 GMP e-sign modal – Create Recipe ↔ Order Link */}
      {esign.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 border border-gray-200">
            <div className="mb-4 flex items-start gap-3">
              <div className="bg-blue-100 rounded-full p-2">
                <Shield className="w-5 h-5 text-blue-700" />
              </div>
              <div>
                <div className="text-lg font-semibold text-blue-800">GMP e-sign • Recipe ↔ Process Order Link</div>
                <div className="text-xs text-gray-500 mt-1">
                  Confirm creation of Recipe ↔ Process Order link with your initials and timestamp.
                </div>
              </div>
            </div>

            <div className="space-y-3 text-sm mb-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
              <div className="flex justify-between gap-2">
                <span className="text-gray-600">Product Code</span>
                <span className="font-mono font-medium text-blue-700">{productCode || "—"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-600">Process Order</span>
                <span className="font-mono font-medium text-blue-700">
                  {orders.find((o) => o.id === pickedOrderId)?.po_code || "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-600">Recipe (APPROVED)</span>
                <span className="font-mono font-medium text-blue-700">
                  {recipes.find((r) => r.recipe_pk === pickedRecipeId) ? recipeNoOf(recipes.find((r) => r.recipe_pk === pickedRecipeId)) : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-600">Timestamp</span>
                <span className="font-mono text-gray-700">{esign.tsText}</span>
              </div>
            </div>

            <div className="space-y-4 mb-4">
              <div className="space-y-1">
                <Label className="text-sm font-medium text-gray-700">
                  Your initials / full name <span className="text-red-500">*</span>
                </Label>
                <Input
                  placeholder="Type your initials or full name to e-sign"
                  value={esign.signedBy}
                  onChange={(e) => setEsign((prev) => ({ ...prev, signedBy: e.target.value }))}
                  className="border-gray-300 focus:border-blue-500"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-sm font-medium text-gray-700">Remark (optional)</Label>
                <textarea
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 min-h-[80px] resize-y"
                  placeholder="Short remark / reason for linking (optional)"
                  value={esign.remark}
                  onChange={(e) => setEsign((prev) => ({ ...prev, remark: e.target.value }))}
                />
              </div>
              <div className="flex items-start gap-2 text-xs text-gray-600 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                <Info className="w-3 h-3 mt-0.5 text-blue-600 shrink-0" />
                <span>
                  By confirming, you attest that the selected APPROVED recipe is suitable for the chosen Process Order and batch.
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={handleEsignCancel}
                disabled={esignSubmitting}
                className="border-gray-300"
              >
                Cancel
              </Button>
              <Button
                onClick={handleEsignConfirm}
                disabled={esignSubmitting || !esign.signedBy.trim()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {esignSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
                <Shield className="w-4 h-4 mr-1" />
                Confirm & e-sign
              </Button>
            </div>

            <p className="text-xs text-gray-500 mt-4 pt-3 border-t border-gray-200">
              This electronic signature will be recorded with timestamp in compliance with 21 CFR Part 11.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecipeLink;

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
              <div className="font-semibold">Recipe ↔ Process Order Link Instructions</div>
              <div className="text-blue-100 text-sm">
                Controlled linking of approved recipes to open process orders with EBR and GMP audit trail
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
              This screen links an <b>APPROVED recipe</b> with an <b>open manufacturing process order</b>. During link creation, the system derives batch and EBR identifiers, writes the relationship, and records a GMP-style audit trail using e-sign.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">1</div>
                Search product code
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Enter or search the Product Code / SKU.</li>
                <li>Only products that have an <b>APPROVED recipe</b> appear in typeahead.</li>
                <li>Search loads matching open process orders and approved recipes.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">2</div>
                Select order and recipe
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Select the open Process Order.</li>
                <li>Select the correct approved recipe version.</li>
                <li>The materials section shows the current process order line items for review.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">3</div>
                Save controlled link
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Click <b>Save Link</b>.</li>
                <li>Enter initials or full name in the GMP e-sign modal.</li>
                <li>The system writes the recipe-order link, derives batch/EBR numbers, and logs LINK / LINK_EBR history.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">4</div>
                Review linked records
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li><b>Preview All</b> shows active recipe-order links.</li>
                <li><b>History</b> shows LINK and UNLINK GMP audit events.</li>
                <li>Use history filter to search by link code, PO, recipe, EBR, or user.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
              <div className="font-semibold flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                Control behavior
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>All users can create a new link with e-sign confirmation.</li>
                <li>Only Admin users can edit or delete an existing link.</li>
                <li>For EBR type mapping: <b>SFG → BMR</b> and <b>FG → BPR</b>.</li>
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