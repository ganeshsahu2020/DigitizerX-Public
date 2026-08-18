// src/utils/gatepass.js
// Central helpers for Gate Entry: tolerant read via RPC, optional lines view,
// and utilities to flatten/derive bundle info for rendering.

import { supabase } from "./supabaseClient";

/** Extract the first UUID from any messy string like "c8a44c48-...:1" */
export const extractUuid = (s) =>
  (String(s || "").match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  )?.[0]) || null;

/** Safe JSON parse that returns a fallback instead of throwing */
const safeJsonParse = (v, fallback = null) => {
  try {
    if (typeof v !== "string") return fallback;
    return JSON.parse(v);
  } catch {
    return fallback;
  }
};

/** Try each candidate table/view and return the first that exists (HEAD-like probe) */
const firstExistingTable = async (candidates) => {
  for (const name of candidates) {
    try {
      const { error } = await supabase
        .from(name)
        .select("*", { head: true, count: "exact" })
        .limit(1);
      if (!error) return name;
    } catch {
      /* continue */
    }
  }
  return null;
};

/**
 * Load a single inbound gate entry by UUID or gate_pass_no using the tolerant RPC.
 * Options:
 *   createdBy: uuid (to bias post-timeout recovery to the current user)
 *   includeDeleted: boolean (include soft-deleted rows)
 *
 * Implementation notes:
 * - Never uses .single()/.maybeSingle(); we always pick the first row ourselves.
 * - Falls back to commonly named views/tables when the RPC is missing or errors.
 */
export async function getGateEntry(idOrNo, opts = {}) {
  const raw = String(idOrNo || "").trim();
  const uuid = extractUuid(raw);
  const createdBy = Object.prototype.hasOwnProperty.call(opts, "createdBy")
    ? opts.createdBy
    : null;
  const includeDeleted = Object.prototype.hasOwnProperty.call(
    opts,
    "includeDeleted"
  )
    ? opts.includeDeleted
    : true;

  // 1) Preferred: tolerant RPC
  try {
    const { data, error } = await supabase.rpc("fn_get_inbound_gate_entry", {
      p_id_or_no: raw,
      p_created_by: createdBy,
      p_include_deleted: includeDeleted,
    });

    if (!error) {
      // RPC may return an object or array depending on the function definition
      const row = Array.isArray(data) ? data[0] : data;
      if (row) return row;
      // fallthrough if empty
    }
  } catch {
    /* swallow and fallback */
  }

  // 2) Fallback: try likely views/tables
  const table =
    (await firstExistingTable([
      // views first
      "vw_inbound_gate_entries",
      "vw_gate_pass_bundle",
      "vw_gate_pass_headers",
      // then base tables (names vary across installs)
      "inbound_gate_entries",
      "gate_entries",
      "gate_entry",
    ])) || null;

  if (!table)
    throw new Error(
      "Gate pass not found (no RPC and no compatible view/table available)"
    );

  // Build a tolerant query; prefer UUID match, else gate_pass_no
  let q = supabase.from(table).select("*").order("created_at", {
    ascending: false,
    nullsFirst: true,
  });
  q = uuid ? q.eq("id", uuid).limit(1) : q.eq("gate_pass_no", raw).limit(1);

  // Some installs expose `gatepass_no` or `gp_no`—try them if the first column fails.
  const run = async (query) => {
    const { data, error } = await query;
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  };

  // Primary attempt
  let rows = await run(q);

  // Fallbacks for alternate column names (only if nothing found)
  if (!rows.length && !uuid) {
    try {
      rows = await run(
        supabase
          .from(table)
          .select("*")
          .eq("gatepass_no", raw)
          .order("created_at", { ascending: false, nullsFirst: true })
          .limit(1)
      );
    } catch {}
    if (!rows.length) {
      try {
        rows = await run(
          supabase
            .from(table)
            .select("*")
            .eq("gp_no", raw)
            .order("created_at", { ascending: false, nullsFirst: true })
            .limit(1)
        );
      } catch {}
    }
  }

  const row = rows[0];
  if (!row) throw new Error("Gate pass not found");
  return row;
}

/**
 * Optional: read flattened lines (materials) if a view exists.
 * Tries, in order:
 *   - vw_inbound_gate_materials
 *   - vw_gate_pass_bundle_lines
 *   - vw_gate_pass_bundle  (older installs sometimes store lines here)
 *
 * Never throws; returns [] when nothing is available.
 */
export async function getGateEntryLines(idOrNo) {
  const raw = String(idOrNo || "").trim();
  const uuid = extractUuid(raw);

  const view =
    (await firstExistingTable([
      "vw_inbound_gate_materials",
      "vw_gate_pass_bundle_lines",
      "vw_gate_pass_bundle",
    ])) || null;

  if (!view) return [];

  const build = () => {
    let q = supabase.from(view).select("*").limit(1000);
    if (uuid) {
      // prefer UUID match when present
      q = q.eq("id", uuid).order("created_at", { ascending: true });
    } else {
      // fallback to gate_pass_no; try alternates if first attempt finds nothing
      q = q.eq("gate_pass_no", raw);
    }
    return q;
  };

  try {
    const { data, error } = await build();
    if (error) throw error;
    let rows = Array.isArray(data) ? data : [];

    // If we queried by gate_pass_no and found nothing, try alternate column names
    if (!uuid && rows.length === 0) {
      const alts = ["gatepass_no", "gp_no"];
      for (const col of alts) {
        try {
          const { data: d2, error: e2 } = await supabase
            .from(view)
            .select("*")
            .eq(col, raw)
            .limit(1000);
          if (!e2 && Array.isArray(d2) && d2.length) {
            rows = d2;
            break;
          }
        } catch {
          /* ignore */
        }
      }
    }

    return rows;
  } catch {
    return [];
  }
}

/**
 * Derive POs, invoices, materials from a gate entry row's bundle (po_bundle_json).
 * Handles arrays, JSON strings, or object-wrapped arrays.
 */
export function deriveBundle(entry) {
  // Normalize bundle → array of { po_no, invoice_no, po_date, materials? }
  let bundle = [];

  const raw = entry?.po_bundle_json ?? entry?.bundle ?? entry?.po_invoices ?? null;

  if (Array.isArray(raw)) {
    bundle = raw;
  } else if (typeof raw === "string") {
    const parsed = safeJsonParse(raw, null);
    if (Array.isArray(parsed)) {
      bundle = parsed;
    } else if (parsed && typeof parsed === "object") {
      // Common wrappers: { bundle: [...] } or { items: [...] }
      const maybe =
        parsed.bundle ||
        parsed.items ||
        parsed.rows ||
        parsed.data ||
        parsed.result ||
        null;
      if (Array.isArray(maybe)) bundle = maybe;
    }
  } else if (raw && typeof raw === "object") {
    const maybe =
      raw.bundle || raw.items || raw.rows || raw.data || raw.result || null;
    if (Array.isArray(maybe)) bundle = maybe;
  }

  // Unique PO numbers
  const pos = [...new Set(bundle.map((b) => b?.po_no).filter(Boolean))];

  // Invoice rows per PO (skip empty)
  const invoices = [
    ...new Map(
      bundle
        .map((b) => [
          `${b?.po_no || ""}#${b?.invoice_no || ""}`,
          {
            po_no: b?.po_no || "",
            invoice_no: b?.invoice_no || "",
            invoice_date: b?.po_date || b?.invoice_date || "",
          },
        ])
        .filter(([k]) => k !== "#")
    ).values(),
  ].filter((x) => x.invoice_no);

  // Materials (flattened)
  const materials = bundle.flatMap((b, idx) => {
    const arr = Array.isArray(b?.materials) ? b.materials : [];
    return arr.map((m, i) => ({
      key: `${b?.po_no || ""}#${b?.invoice_no || ""}#${m?.material_code || m?.id || `${idx}-${i}`}`,
      po_no: b?.po_no || "",
      invoice_no: b?.invoice_no || "",
      invoice_date: b?.po_date || b?.invoice_date || "",
      material_code: m?.material_code || m?.materials?.code || "",
      material_desc:
        m?.material_description || m?.description || m?.materials?.description || "",
      po_qty: m?.po_qty || m?.qty || "",
      uom: m?.uom || m?.unit || "",
    }));
  });

  return { pos, invoices, materials };
}
