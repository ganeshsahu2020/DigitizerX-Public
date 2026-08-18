// src/utils/labels.js
import { supabase } from "./supabaseClient";

// Normalize scan text (strip "uid:", trailing ":n", zero-widths, trim)
const normalizeUid = (s) =>
  String(s || "")
    .replace(/^uid:\s*/i, "")
    .replace(/:\d+$/, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();

const VIEW_SELECT =
  "uid,grn_no,line_no,kind,item_code,material_code,material_desc,uom,net_qty,num_containers,container_index,item_batch_no,invoice_no,printed_by,printed_at,vendor_code,vendor_batch_no,manufacturer,mfg_date,exp_date,next_inspection_date,lr_no,lr_date,transporter_name,vehicle,storage_condition,pack_size";

const BASE_SELECT =
  "uid,grn_no,line_no,kind,item_code,material_code,material_desc,uom,net_qty,num_containers,container_index,item_batch_no,invoice_no,printed_by,printed_at,vendor_code,vendor_batch_no,manufacturer,mfg_date,exp_date,next_inspection_date,lr_no,lr_date,transporter_name,vehicle,storage_condition,pack_size";

// Map vw_palletize_cards shape → label shape
const fromCards = (r) =>
  r && {
    uid: r.uid,
    grn_no: r.grn_no ?? null,
    line_no: r.line_no ?? null,
    kind: r.kind ?? null,
    item_code: r.item_code ?? null,
    material_code: r.material_code ?? null,
    material_desc: r.material_desc ?? null,
    uom: r.uom ?? null,
    net_qty: r.label_net_qty ?? null,
    num_containers: r.label_containers ?? null,
    container_index: r.container_index ?? null,
    item_batch_no: r.item_batch_no ?? null,
    invoice_no: r.invoice_no ?? null,
    printed_by: r.printed_by ?? null,
    printed_at: r.printed_at ?? null,
    vendor_code: r.vendor_code ?? null,
    vendor_batch_no: r.vendor_batch_no ?? null,
    manufacturer: r.manufacturer ?? null,
    mfg_date: r.mfg_date ?? null,
    exp_date: r.exp_date ?? null,
    next_inspection_date: r.next_inspection_date ?? null,
    lr_no: r.lr_no ?? null,
    lr_date: r.lr_date ?? null,
    transporter_name: r.transporter_name ?? null,
    vehicle: r.vehicle ?? null,
    storage_condition: r.storage_condition ?? null,
    pack_size: r.pack_size ?? null,
  };

/**
 * Robust lookup order:
 *  1) vw_label_prints_latest (exact, then ILIKE)
 *  2) label_prints          (latest by printed_at, exact then ILIKE)
 *  3) vw_palletize_cards    (fallback to cards)
 *  4) material_location     (as last-ditch: minimal object)
 *  5) material_location_events (last-ditch: minimal object)
 */
export const getLabelByUid = async (uidInput) => {
  const raw = normalizeUid(uidInput);
  if (!raw) return null;
  const U = raw.toUpperCase();

  // 1) latest view
  try {
    let q = await supabase
      .from("vw_label_prints_latest")
      .select(VIEW_SELECT)
      .eq("uid", U)
      .maybeSingle();
    if (q.data) return q.data;

    q = await supabase
      .from("vw_label_prints_latest")
      .select(VIEW_SELECT)
      .ilike("uid", U)
      .maybeSingle();
    if (q.data) return q.data;
  } catch (_) {}

  // 2) base table
  try {
    let q = await supabase
      .from("label_prints")
      .select(BASE_SELECT)
      .eq("uid", U)
      .order("printed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (q.data) return q.data;

    q = await supabase
      .from("label_prints")
      .select(BASE_SELECT)
      .ilike("uid", U)
      .order("printed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (q.data) return q.data;
  } catch (_) {}

  // 3) cards
  try {
    const q = await supabase
      .from("vw_palletize_cards")
      .select(
        "uid, grn_no, line_no, kind, item_code, material_code, material_desc, uom, label_net_qty, label_containers, container_index, item_batch_no, invoice_no, vendor_code, vendor_batch_no, manufacturer, mfg_date, exp_date, next_inspection_date, lr_no, lr_date, transporter_name, vehicle, storage_condition, pack_size, printed_by, printed_at"
      )
      .eq("uid", U)
      .maybeSingle();
    if (q.data) return fromCards(q.data);
  } catch (_) {}

  // 4) material_location (minimal)
  try {
    const q = await supabase
      .from("material_location")
      .select("label_uid")
      .eq("label_uid", U)
      .limit(1)
      .maybeSingle();
    if (q.data) return { uid: U };
  } catch (_) {}

  // 5) events (minimal)
  try {
    const q = await supabase
      .from("material_location_events")
      .select("label_uid")
      .eq("label_uid", U)
      .limit(1)
      .maybeSingle();
    if (q.data) return { uid: U };
  } catch (_) {}

  return null;
};
