// src/components/submodules/Manufacturing/ProductBOM.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Package, Plus, Trash2, Save, Upload, Download, Search, Printer, Copy, Trash,
  CheckCircle, RotateCcw, Info, Layers, Scale, Tag, FileText, Ruler,
  Coins, Clock3, FileDown, Sparkles, BadgeCheck, Percent,
  User as UserIcon, Building2, AlertTriangle, Eye, X, Edit3, RefreshCw,
  ChevronDown, ChevronUp, Filter, Calendar, Shield, Lock, Unlock
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

import { supabase } from '../../../utils/supabaseClient';
import { getIsAdmin } from '../../../utils/permissions';
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

import Button from '../../ui/button';
import { Card } from '../../ui/card';
import Input from '../../ui/input';
import Label from '../../ui/label';
import { Skeleton } from '../../ui/skeleton';
import fallbackLogo from '../../../assets/logo.png';

/* ---------- formatting helpers ---------- */
const fmt3 = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });

/* ---------- FieldShell component for consistent icon padding ---------- */
const FieldShell = ({ icon: Icon, colorClass = 'text-blue-600', children }) => (
  <div className="relative">
    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
      <Icon className={`h-5 w-5 ${colorClass}`} aria-hidden="true" />
    </div>
    <div className="pl-10">{children}</div>
  </div>
);

/* ---------- StatusBadge component for consistent status display ---------- */
const StatusBadge = ({ status, type = "default", size = "md" }) => {
  const getStyles = () => {
    if (type === "product") {
      switch(status?.toLowerCase()) {
        case "active": return "bg-emerald-100 text-emerald-800 border-emerald-200";
        case "inactive": return "bg-gray-100 text-gray-800 border-gray-200";
        case "discontinued": return "bg-red-100 text-red-800 border-red-200";
        default: return "bg-gray-100 text-gray-600 border-gray-200";
      }
    }
    
    if (type === "material") {
      switch(status?.toLowerCase()) {
        case "active": return "bg-emerald-100 text-emerald-800 border-emerald-200";
        default: return "bg-gray-100 text-gray-800 border-gray-200";
      }
    }
    
    switch(status) {
      case "Pass": return "bg-green-100 text-green-800 border-green-200";
      case "Fail": return "bg-red-100 text-red-800 border-red-200";
      case "Saved": return "bg-blue-100 text-blue-800 border-blue-200";
      case "Pending": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      default: return "bg-gray-100 text-gray-600 border-gray-200";
    }
  };

  const sizeClasses = size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs";

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border ${getStyles()} ${sizeClasses}`}>
      {status?.toLowerCase() === "active" && <BadgeCheck size={size === "sm" ? 10 : 12} />}
      {status?.toLowerCase() === "pass" && <CheckCircle size={size === "sm" ? 10 : 12} />}
      {status?.toLowerCase() === "fail" && <AlertTriangle size={size === "sm" ? 10 : 12} />}
      {status}
    </span>
  );
};

/* ---------- WhiteChip component for brand header ---------- */
const WhiteChip = ({ children }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 text-blue-800 px-2 py-[2px] text-[11px] border border-white/70 shadow-sm">
    {children}
  </span>
);

/* ---------- local persistence fallback (only if DB columns are missing) ---------- */
const metaKey = (pid) => `dx.bomMeta.${pid}`;
const readMeta = (pid) => {
  if (!pid) return null;
  try {
    const raw = localStorage.getItem(metaKey(pid));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const writeMeta = (pid, meta) => {
  try {
    if (pid) localStorage.setItem(metaKey(pid), JSON.stringify(meta || {}));
  } catch {}
};

/* ---------- helpers ---------- */
const computeUnitsFromKg = (batchKg, unitWeightMg) => {
  const b = Number(batchKg), w = Number(unitWeightMg);
  if (b <= 0 || w <= 0) return 0;
  return Math.floor((b * 1_000_000) / w);
};
const computeScaleFromUnits = (units, basisUnits) => {
  const u = Number(units || 0), bs = Number(basisUnits || 0);
  return u > 0 && bs > 0 ? u / bs : 1;
};

/* ---------- product → fallback batch units ---------- */
const norm = (s = '') => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const PRODUCT_BATCH_UNITS_FALLBACK = {
  [norm('METOPROLOL SUCCINATE ER TAB IP 50MG')]: 1200000,
  [norm('METOPROLOL SUCCINATE ER TAB IP 25MG')]: 2000000,
  [norm('ROSUVASTATIN & CLOPIDOGREL CAP 10/75MG')]: 500000,
  [norm("METXL AM TAB 50/5MG,20'S")]: 1400000,
  [norm('SILD CIT ORAL JELLY 100MG/5GM,BSC')]: 980000,
  [norm("FEBURIC TAB 40MG,15'S")]: 50000,
  [norm("EFONTA TAB 40 MG, 15'S")]: 8333,
  [norm("FEBURIC TAB 80 MG,15'S")]: 25000,
  [norm("TIBAN TAB 20 MG,15'S")]: 60000,
  [norm("FEBURIC TAB 20 MG,15'S")]: 50000,
};
const guessUnitsFromProduct = (prod) => {
  if (!prod) return 0;
  if (Number(prod.batch_size_units) > 0) return Math.floor(Number(prod.batch_size_units));
  const byName = PRODUCT_BATCH_UNITS_FALLBACK[norm(prod.name || '')];
  if (byName) return byName;
  const bySku = PRODUCT_BATCH_UNITS_FALLBACK[norm(prod.sku || '')];
  if (bySku) return bySku;
  return 0;
};

/* ---------- INR dummy prices by UOM ---------- */
const DEFAULT_RATE_INR = {
  KG: 1000, G: 1, MG: 0.01, L: 500, ML: 0.5, NOS: 2, PCS: 2, PC: 2, BL: 0,
};
const pickDefaultRate = (unitRaw) => {
  const u = (unitRaw || '').toString().trim().toUpperCase();
  if (!u) return 0;
  if (DEFAULT_RATE_INR[u] !== undefined) return DEFAULT_RATE_INR[u];
  if (u === 'NOS.' || u === 'NO' || u === 'UNIT' || u === 'UNITS') return DEFAULT_RATE_INR.NOS;
  if (u === 'ML.') return DEFAULT_RATE_INR.ML;
  if (u === 'GMS' || u === 'GM') return DEFAULT_RATE_INR.G;
  if (u === 'LTR' || u === 'LTRS') return DEFAULT_RATE_INR.L;
  return 0;
};

const ProductBOM = () => {
  /* ---------- Masters ---------- */
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);

  /* ---------- Auth / user ---------- */
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    (async () => {
      setCheckingAuth(true);
      const { data } = await supabase.auth.getUser();
      if (data?.user) setUser(data.user);
      setCheckingAuth(false);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setUser(s?.user ?? null);
    });
    return () => sub?.subscription?.unsubscribe?.();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const v = await getIsAdmin();
        setIsAdmin(!!v);
      } catch {
        setIsAdmin(false);
      }
    })();
  }, [user?.id]);

  /* ---------- UI state ---------- */
  const [loadingMasters, setLoadingMasters] = useState(true);
  const [loadingBOM, setLoadingBOM] = useState(false);
  const [productId, setProductId] = useState('');
  const [filter, setFilter] = useState('');
  const [materialType, setMaterialType] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // currency + FX date + currencies list + fetchedAt
  const [currency, setCurrency] = useState(() => localStorage.getItem('dx.bomCurrency') || 'INR');
  const [fxDate, setFxDate] = useState(() =>
    localStorage.getItem('dx.bomFxDate') || new Date().toISOString().slice(0, 10)
  );
  const [currencies, setCurrencies] = useState(['INR']);
  const [fxFetchedAt, setFxFetchedAt] = useState(null);

  // feature-detection results for optional cols
  const [bomHasOverage, setBomHasOverage] = useState(false);
  const [bomHasLabel, setBomHasLabel] = useState(false);

  // BOM lines
  const [lines, setLines] = useState([]);
  const [saving, setSaving] = useState(false);

  // Planner state
  const [batchMode, setBatchMode] = useState('UNITS'); // 'UNITS' | 'KG'
  const [batchUnits, setBatchUnits] = useState(0);
  const [batchKg, setBatchKg] = useState(0);
  const [unitWeightMg, setUnitWeightMg] = useState(0);
  const [basisUnits, setBasisUnits] = useState(1000);

  // Modals & helpers
  const [showProductModal, setShowProductModal] = useState(false);
  const [productDraft, setProductDraft] = useState({ id: null, sku: '', name: '' });
  const [cloneFromId, setCloneFromId] = useState(null);
  const [modalTitle, setModalTitle] = useState('Create Product (SKU)');
  const [showPreview, setShowPreview] = useState(false);
  const [previewEdit, setPreviewEdit] = useState(false);

  // stamps
  const [lastEditedAt, setLastEditedAt] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [lastDeletedAt, setLastDeletedAt] = useState(null);

  const fileRef = useRef(null);
  const previewScrollRef = useRef(null);

  // Re-entrancy guard for loader
  const isLoadingRef = useRef(false);

  // Org identity
  const [companyName] = useState(
    localStorage.getItem('dx.companyName') || 'DigitizerX · Pharma Material Tracking'
  );
  const [companyLogoUrl] = useState(localStorage.getItem('dx.companyLogoUrl') || '');

  const userEmail = user?.email || 'unknown@user';

  /* ---------- Activity log ---------- */
  const logAction = async (action, details = {}) => {
    try {
      await supabase.from('activity_log').insert({
        module: 'manufacturing',
        feature: 'product_bom',
        action,
        product_id: productId || null,
        user_id: user?.id || null,
        user_email: userEmail,
        details,
      });
    } catch {}
  };
  const markEdited = () => setLastEditedAt(new Date().toISOString());

  /* ---------- Load masters ---------- */
  useEffect(() => {
    (async () => {
      setLoadingMasters(true);
      try {
        const [p, m] = await Promise.all([
          supabase.from('products')
            .select('id,sku,name,status,currency,batch_size_units')
            .order('sku'),
          supabase.from('materials')
            .select('id,code,name,unit,rate,category,status')
            .order('code'),
        ]);
        if (p.error) throw p.error;
        if (m.error) throw m.error;
        setProducts(p.data || []);
        setMaterials(m.data || []);
      } catch (e) {
        console.error(e);
        toast.error('Failed to load masters');
      } finally {
        setLoadingMasters(false);
      }
    })();
  }, []);

  /* ---------- Optional: detect optional columns once ---------- */
  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.rpc('has_table_columns', {
          p_schema: 'public',
          p_table: 'product_bom',
          p_cols: ['overage_pct', 'line_label'],
        });
        if (!error && Array.isArray(data)) {
          setBomHasOverage(!!data.find(d => d.column_name === 'overage_pct' && d.present));
          setBomHasLabel(!!data.find(d => d.column_name === 'line_label' && d.present));
        }
      } catch {
        // Helper RPC not present — ignore
      }
    })();
  }, []);

  /* ---------- Load currencies ---------- */
  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from('fx_rates')
          .select('currency')
          .order('currency', { ascending: true });
        if (Array.isArray(data) && data.length) {
          const uniq = Array.from(new Set(data.map((x) => x.currency))).filter(Boolean);
          if (uniq.length) setCurrencies(uniq);
        }
      } catch {}
    })();
  }, []);

  /* ---------- Derived helpers ---------- */
  const filteredMaterials = useMemo(() => {
    const q = (filter || '').trim().toLowerCase();
    return materials.filter((m) => {
      if (materialType && m.category !== materialType) return false;
      if (!q) return true;
      return (m.code || '').toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q);
    });
  }, [materials, filter, materialType]);

  const findMaterialById = (id) => materials.find((m) => m.id === id);
  const findMaterialByCode = (code) =>
    materials.find((m) => (m.code || '').toLowerCase() === String(code || '').toLowerCase());

  const activeProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );

  /* ---------- Persist currency/date ---------- */
  useEffect(() => {
    localStorage.setItem('dx.bomCurrency', currency);
    if (productId && isAdmin) supabase.from('products').update({ currency }).eq('id', productId);
  }, [currency, productId, isAdmin]);

  useEffect(() => {
    localStorage.setItem('dx.bomFxDate', fxDate);
  }, [fxDate]);

  /* ---------- Derived values ---------- */
  const units = useMemo(() => (
    batchMode === 'UNITS'
      ? Math.floor(Number(batchUnits) || 0)
      : computeUnitsFromKg(batchKg, unitWeightMg)
  ), [batchMode, batchUnits, batchKg, unitWeightMg]);

  const scale = useMemo(() => computeScaleFromUnits(units, basisUnits), [units, basisUnits]);

  const autoQty = (qty, overPct, sc) =>
    Math.round(Number(qty || 0) * (sc ?? scale) * (1 + Number(overPct || 0) / 100) * 1000) / 1000;

  /* ---------- Load BOM (RPC → fallback) ---------- */
  const loadBOM = async (pid, showToast = false) => {
    if (!pid) {
      setLines([]);
      setBatchMode('UNITS');
      setBatchUnits(0);
      setBatchKg(0);
      setUnitWeightMg(0);
      setBasisUnits(1000);
      return;
    }

    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    setLoadingBOM(true);

    const runner = async () => {
      let plan = { batch: 0, unitW: 0, basis: 0, batchUnitsDB: 0 };
      let prod = null;

      try {
        const _prod = await supabase
          .from('products')
          .select('sku,name,batch_size_units,batch_size_kg,unit_weight_mg,basis_units')
          .eq('id', pid)
          .single();
        if (!_prod.error) prod = _prod;

        if (!(_prod?.error)) {
          plan = {
            batch: Number(_prod.data?.batch_size_kg || 0),
            unitW: Number(_prod.data?.unit_weight_mg || 0),
            basis: Number(_prod.data?.basis_units || 0),
            batchUnitsDB: Math.floor(Number(_prod.data?.batch_size_units || 0)),
          };
        } else {
          const p = readMeta(pid);
          if (p)
            plan = {
              batch: Number(p.batchKg || 0),
              unitW: Number(p.unitWeightMg || 0),
              basis: Number(p.basisUnits || 0),
              batchUnitsDB: Math.floor(Number(p.batchUnits || 0)),
            };
        }
      } catch {
        const p = readMeta(pid);
        if (p)
          plan = {
            batch: Number(p.batchKg || 0),
            unitW: Number(p.unitWeightMg || 0),
            basis: Number(p.basisUnits || 0),
            batchUnitsDB: Math.floor(Number(p.batchUnits || 0)),
          };
      }

      let localUnits = 0;
      let unitsFromDB = Math.floor(Number(plan.batchUnitsDB || 0));
      if (!unitsFromDB && prod && !prod.error) {
        const guessed = guessUnitsFromProduct(prod.data || {});
        if (guessed > 0) unitsFromDB = guessed;
      }
      if (!unitsFromDB && !(plan.batch > 0 && plan.unitW > 0)) {
        unitsFromDB = Math.max(1, Number(plan.basis || 1000));
      }

      if (unitsFromDB > 0) {
        setBatchMode('UNITS');
        setBatchUnits(unitsFromDB);
        localUnits = unitsFromDB;
        setBatchKg(Number(plan.batch || 0));
        setUnitWeightMg(Number(plan.unitW || 0));
      } else if (plan.batch > 0 && plan.unitW > 0) {
        setBatchMode('KG');
        setBatchKg(plan.batch);
        setUnitWeightMg(plan.unitW);
        localUnits = computeUnitsFromKg(plan.batch, plan.unitW);
      } else {
        setBatchMode('UNITS');
        setBatchUnits(Math.max(1, Number(plan.basis || 1000)));
        localUnits = Math.max(1, Number(plan.basis || 1000));
      }

      let basisToUse = Number(plan.basis || 0);
      if (!(basisToUse > 0)) basisToUse = localUnits;
      setBasisUnits(basisToUse);
      const localScale = computeScaleFromUnits(localUnits, basisToUse);

      let rows = [];
      let rpcFailed = false;
      try {
        const rpc = await supabase.rpc('product_bom_enriched_fx', {
          p_currency: currency,
          p_on: fxDate,
          p_product_id: [pid],
          p_scale: 1,
        });
        if (rpc.error) {
          rpcFailed = true;
          throw rpc.error;
        }
        rows = rpc.data || [];
      } catch (e) {
        rpcFailed = true;
        console.warn('RPC failed, using fallback:', e?.message || e);
      }

      if (!rpcFailed) {
        rows = rows.map((r) => ({
          ...r,
          overage_pct: r.overage_pct ?? 0,
          line_label: r.line_label ?? null,
        }));
      } else {
        const cols = ['material_id', 'qty', 'unit'];
        if (bomHasOverage) cols.push('overage_pct');
        if (bomHasLabel) cols.push('line_label');

        const bom = await supabase
          .from('product_bom')
          .select(cols.join(','))
          .eq('product_id', pid);

        if (bom.error) throw bom.error;

        rows = (bom.data || []).map((b) => {
          const m = findMaterialById(b.material_id);
          return {
            material_id: b.material_id,
            material_code: m?.code || '',
            material_name: m?.name || '',
            unit: b.unit || m?.unit || '',
            qty: Number(b.qty || 0),
            rate_base: Number(m?.rate || 0),
            overage_pct: Number(b.overage_pct || 0),
            line_label: b.line_label || null,
          };
        });
      }

      const mapped = rows.map((r) => {
        const unit = r.unit || '';
        const label = r.line_label || r.label || null;
        const descName = `${r.material_code || ''} ${r.material_name || ''}`.trim();
        const desc = label ? `${descName} — ${label}` : descName;

        const base = {
          material_id: r.material_id,
          material_code: r.material_code || '',
          description: desc,
          unit,
          qty: Number(r.qty || 0),
          rate: Number(r.rate_in_currency || r.rate_inr || r.rate_fx || r.rate_base || 0),
          overage_pct: Number(r.overage_pct || 0),
          manual: false,
          label: label || null,
        };
        if (!(base.rate > 0)) base.rate = pickDefaultRate(unit);
        return { ...base, req_qty: autoQty(base.qty, base.overage_pct, localScale) };
      });

      setLines(mapped);

      try {
        const meta = await supabase
          .from('fx_rates')
          .select('updated_at, as_of, currency')
          .eq('currency', currency)
          .lte('as_of', fxDate)
          .order('as_of', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!meta.error) setFxFetchedAt(meta.data?.updated_at || null);
      } catch {}
    };

    try {
      if (showToast) {
        await toast.promise(runner(), {
          loading: 'Loading BOM…',
          success: 'BOM loaded',
          error: 'Failed to load BOM',
        });
      } else {
        await runner();
      }
    } finally {
      isLoadingRef.current = false;
      setLoadingBOM(false);
    }
  };

  useEffect(() => {
    if (productId) {
      loadBOM(productId, true);
    } else {
      setLines([]);
      setBatchMode('UNITS');
      setBatchUnits(0);
      setBatchKg(0);
      setUnitWeightMg(0);
      setBasisUnits(1000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, currency, fxDate]);

  /* ---------- Recalc all when scale changes ---------- */
  useEffect(() => {
    setLines((prev) =>
      prev.map((l) => (l.manual ? l : { ...l, req_qty: autoQty(l.qty, l.overage_pct) }))
    );
  }, [scale]);

  /* ---------- Backfill zero rates ---------- */
  useEffect(() => {
    setLines(prev =>
      prev.map(l => {
        if (!l.material_id) return l;
        const m = materials.find(mm => mm.id === l.material_id);
        const current = Number(l.rate || 0);
        if (current > 0) return l;
        const fromMat = Number(m?.rate ?? 0);
        return { ...l, rate: fromMat > 0 ? fromMat : pickDefaultRate(l.unit) };
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materials]);

  /* ---------- Line ops ---------- */
  const addEmptyLine = () => {
    markEdited();
    setLines((p) => [
      ...p,
      {
        material_id: '',
        material_code: '',
        description: '',
        unit: '',
        qty: 1,
        rate: 0,
        overage_pct: 0,
        req_qty: autoQty(1, 0),
        manual: false,
        label: null,
      },
    ]);
  };
  const removeLine = (idx) => { markEdited(); setLines((p) => p.filter((_, i) => i !== idx)); };
  const updateLine = (idx, patch) => {
    markEdited();
    setLines((p) => p.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const onSelectMaterial = (idx, val) => {
    markEdited();
    const m = findMaterialById(val);
    setLines((p) =>
      p.map((l, i) => {
        if (i !== idx) return l;
        if (!m) {
          return {
            ...l,
            material_id: '',
            material_code: '',
            description: '',
            unit: '',
            rate: 0,
            req_qty: l.manual ? l.req_qty : autoQty(l.qty, l.overage_pct),
          };
        }
        const next = {
          ...l,
          material_id: m.id,
          material_code: m.code || '',
          description: `${m.code || ''} ${m.name || ''}`.trim(),
          unit: m.unit || '',
          rate: Number(m.rate ?? 0) > 0 ? Number(m.rate) : pickDefaultRate(m.unit),
        };
        if (!next.manual) next.req_qty = autoQty(next.qty, next.overage_pct);
        return next;
      })
    );
  };

  const onEditReqQty = (idx, val) => { markEdited(); updateLine(idx, { req_qty: Number(val) || 0, manual: true }); };
  const onResetReqQty = (idx) => {
    markEdited();
    setLines((p) =>
      p.map((l, i) =>
        i === idx ? { ...l, req_qty: autoQty(l.qty, l.overage_pct), manual: false } : l
      )
    );
  };
  const onChangeOverage = (idx, val) => {
    markEdited();
    const pct = Number(val) || 0;
    setLines((p) =>
      p.map((l, i) => {
        if (i !== idx) return l;
        return l.manual
          ? { ...l, overage_pct: pct }
          : { ...l, overage_pct: pct, req_qty: autoQty(l.qty, pct) };
      })
    );
  };
  const onChangeBaseQty = (idx, val) => {
    markEdited();
    const qty = parseFloat(val) || 0;
    setLines((p) =>
      p.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, qty };
        if (!next.manual) next.req_qty = autoQty(qty, next.overage_pct);
        return next;
      })
    );
  };

  /* ---------- Save helpers ---------- */
  const saveBOMTo = async (targetProductId) => {
    const valid = lines.filter((l) => l.material_id && Number(l.qty) > 0);

    if (!isAdmin && targetProductId === productId) {
      throw new Error('Public users are not allowed to update an existing BOM. Use "Save as New SKU".');
    }

    try {
      await supabase
        .from('products')
        .update({
          batch_size_units: batchMode === 'UNITS' ? Math.floor(Number(batchUnits || 0)) : null,
          batch_size_kg: batchKg,
          unit_weight_mg: unitWeightMg,
          basis_units: basisUnits,
          last_modified_by: user?.id ?? null,
          last_modified_email: userEmail,
          last_modified_at: new Date().toISOString(),
        })
        .eq('id', targetProductId);
    } catch {}

    const del = await supabase.from('product_bom').delete().eq('product_id', targetProductId);
    if (del.error) throw del.error;

    const payload = valid.map((l) => ({
      product_id: targetProductId,
      material_id: l.material_id,
      qty: Number(l.qty || 0),
      unit: l.unit || null,
      overage_pct: Number(l.overage_pct || 0),
      line_label: l.label || null,
    }));

    try {
      const ins = await supabase.from('product_bom').insert(payload);
      if (ins.error) throw ins.error;
    } catch (e) {
      const msg = String(e?.message || ''), code = e?.code || '';
      if (
        code === '42703' ||
        msg.toLowerCase().includes('overage_pct') ||
        msg.toLowerCase().includes('line_label')
      ) {
        const payloadFallback = valid.map((l) => ({
          product_id: targetProductId,
          material_id: l.material_id,
          qty: Number(l.qty || 0),
          unit: l.unit || null,
        }));
        const ins2 = await supabase.from('product_bom').insert(payloadFallback);
        if (ins2.error) throw ins2.error;
      } else {
        throw e;
      }
    }
  };

  const saveBOM = async (saveAsNew = false) => {
    if (!productId) return toast.error('Select a Product');
    const valid = lines.filter((l) => l.material_id && Number(l.qty) > 0);
    if (!valid.length) return toast.error('Add at least one valid line');

    setSaving(true);
    try {
      if (saveAsNew) {
        const src = products.find((x) => x.id === productId);
        const suggestedSku =
          (src?.sku ? `${src.sku}-B${Math.floor(Number(units || 0))}` : 'NEW-SKU').replace(/\s+/g, '');
        setCloneFromId(productId);
        setProductDraft({ id: null, sku: suggestedSku, name: src?.name || '' });
        setModalTitle('Save changes as New SKU');
        setShowProductModal(true);
        return;
      }

      if (!isAdmin) return toast.error('Public users cannot update existing data. Use "Save as New SKU".');

      await toast.promise(
        (async () => { await saveBOMTo(productId); await loadBOM(productId, false); })(),
        { loading: 'Saving BOM…', success: 'BOM saved', error: (e) => e?.message || 'Failed to save BOM' }
      );
      setLastSavedAt(new Date().toISOString());
      await logAction('save', { lines: lines.length });
    } finally {
      setSaving(false);
    }
  };

  /* ---------- New / Clone / Delete ---------- */
  const openNewProductModal = () => {
    setCloneFromId(null);
    setProductDraft({ id: null, sku: '', name: '' });
    setModalTitle('Create Product (SKU)');
    setShowProductModal(true);
    setLines([]);
    setBatchMode('UNITS'); setBatchUnits(0); setBatchKg(0); setUnitWeightMg(0); setBasisUnits(1000);
  };

  const openCloneAsNewSku = () => {
    if (!productId) return toast.error('Select product to clone');
    const p = products.find((x) => x.id === productId);
    setCloneFromId(productId);
    setProductDraft({ id: null, sku: p?.sku ? `${p.sku}-NEW` : '', name: p?.name || '' });
    setModalTitle('Create New SKU from Existing');
    setShowProductModal(true);
  };

  const upsertProduct = async () => {
    const sku = (productDraft.sku || '').trim();
    const name = (productDraft.name || '').trim();
    if (!sku || !name) return toast.error('SKU & Name required');

    const runner = async () => {
      let newId = null;
      if (cloneFromId) {
        const { data, error } = await supabase.rpc('clone_product_as_new_sku', {
          p_source_product_id: cloneFromId,
          p_new_sku: sku,
          p_new_name: name,
          p_currency: currency,
        });
        if (error) throw error;
        newId = data;
      } else {
        const ins = await supabase
          .from('products')
          .insert([{
            sku, name, status: 'Active', currency,
            created_by: user?.id ?? null,
            created_email: userEmail,
            created_at: new Date().toISOString(),
          }])
          .select('id')
          .single();
        if (ins.error) {
          const ins2 = await supabase
            .from('products')
            .insert([{ sku, name, status: 'Active', currency }])
            .select('id')
            .single();
          if (ins2.error) throw ins2.error;
          newId = ins2.data.id;
        } else {
          newId = ins.data.id;
        }
      }

      await saveBOMTo(newId);

      const p = await supabase
        .from('products')
        .select('id,sku,name,status,currency,batch_size_units')
        .order('sku');
      if (p.error) throw p.error;

      setProducts(p.data || []);
      setProductId(newId);
      setShowProductModal(false);
      setCloneFromId(null);
      writeMeta(newId, {
        batchMode, batchUnits, batchKg, unitWeightMg, basisUnits, overages: {},
      });
      await loadBOM(newId, false);
      await logAction('create_product', { product_id: newId, sku, name });
    };

    await toast.promise(runner(), {
      loading: cloneFromId ? 'Cloning SKU…' : 'Creating SKU…',
      success: cloneFromId ? 'New SKU cloned' : 'SKU created',
      error: (e) => e?.message || 'Failed to create SKU',
    });
  };

  const deleteProduct = async () => {
    if (!isAdmin) return toast.error('Only Admin can delete data.');
    const p = products.find((x) => x.id === productId);
    if (!p) return toast.error('Select product');
    if (!confirm(`Delete product "${p.sku} · ${p.name}" and its BOM?`)) return;

    await toast.promise(
      (async () => {
        const delB = await supabase.from('product_bom').delete().eq('product_id', productId);
        if (delB.error) throw delB.error;
        const delP = await supabase.from('products').delete().eq('id', productId);
        if (delP.error) throw delP.error;
        writeMeta(productId, {
          batchMode: 'UNITS', batchUnits: 0, batchKg: 0, unitWeightMg: 0, basisUnits: 1000, overages: {}
        });
        setProductId('');
        setLines([]);
        const list = await supabase
          .from('products')
          .select('id,sku,name,status,currency,batch_size_units')
          .order('sku');
        if (list.error) throw list.error;
        setProducts(list.data || []);
        setLastDeletedAt(new Date().toISOString());
        await logAction('delete_product', { sku: p.sku, name: p.name });
      })(),
      { loading: 'Deleting…', success: 'Product deleted', error: (e) => e?.message || 'Delete failed' }
    );
  };

  /* ---------- CSV ---------- */
  const exportCSV = () => {
    if (!productId) return toast.error('Select a Product');
    const header = 'material_id,material_code,qty,unit,overage_pct,label';
    const rows = lines.map((l) =>
      [
        `"${l.material_id || ''}"`,
        `"${l.material_code || ''}"`,
        `"${Number(l.qty || 0).toFixed(3)}"`,
        `"${l.unit || ''}"`,
        `"${Number(l.overage_pct || 0).toFixed(2)}"`,
        `"${(l.label || '').toString().replace(/"/g, '')}"`,
      ].join(',')
    );
    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `BOM_${productId}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const onFilePicked = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { onCsvParsed(await f.text()); }
    catch { toast.error('Failed to read CSV'); }
    finally { if (fileRef.current) fileRef.current.value = ''; }
  };

  const onCsvParsed = (csvText) => {
    const linesArr = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (linesArr.length <= 1) return toast.error('CSV empty');

    const header = linesArr[0].split(',').map((s) => s.replaceAll('"', '').trim().toLowerCase());
    const idx = {
      material_id: header.indexOf('material_id'),
      material_code: header.indexOf('material_code'),
      qty: header.indexOf('qty'),
      unit: header.indexOf('unit'),
      overage_pct: header.indexOf('overage_pct'),
      label: header.indexOf('label'),
    };
    if (idx.material_id < 0 && idx.material_code < 0) return toast.error('CSV must include material_id or material_code');
    if (idx.qty < 0) return toast.error('CSV must include qty');

    const next = [];
    for (let i = 1; i < linesArr.length; i++) {
      const cols = linesArr[i].split(',').map((s) => s.replaceAll('"', '').trim());
      if (cols.length < header.length) continue;
      const matId = idx.material_id >= 0 ? cols[idx.material_id] : '';
      const matCode = idx.material_code >= 0 ? cols[idx.material_code] : '';
      const qty = parseFloat(cols[idx.qty] || '0');
      const unit = idx.unit >= 0 ? cols[idx.unit] || '' : '';
      const over = idx.overage_pct >= 0 ? parseFloat(cols[idx.overage_pct] || '0') : 0;
      const label = idx.label >= 0 ? (cols[idx.label] || '') : '';

      let m = null;
      if (matId) m = findMaterialById(matId);
      if (!m && matCode) m = findMaterialByCode(matCode);
      if (!m) continue;

      const descName = `${m.code || ''} ${m.name || ''}`.trim();
      const desc = label ? `${descName} — ${label}` : descName;

      next.push({
        material_id: m.id,
        material_code: m.code || '',
        description: desc,
        unit: unit || m.unit || '',
        qty: Number.isFinite(qty) ? qty : 0,
        rate: Number(m.rate || 0),
        overage_pct: Number.isFinite(over) ? over : 0,
        req_qty: autoQty(Number.isFinite(qty) ? qty : 0, Number.isFinite(over) ? over : 0),
        manual: false,
        label: label || null,
      });
    }
    setLines(next);
    markEdited();
    toast.success(`Loaded ${next.length} line(s) from CSV`);
  };

  /* ---------- PDF ---------- */
  const toImageDataURL = async (url) => {
    if (!url) return null;
    if (/^data:image\/(png|jpeg|jpg);base64,/.test(url)) return url;
    try {
      const r = await fetch(url, { mode: 'cors' });
      const b = await r.blob();
      return await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = rej;
        fr.readAsDataURL(b);
      });
    } catch { return null; }
  };

  const exportPDF = async () => {
    if (!productId) return toast.error('Select a Product');
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 40;
    const contentW = pageW - margin * 2;
    let cursorY = margin;

    const logoData = await toImageDataURL(companyLogoUrl || fallbackLogo);
    if (logoData) { doc.addImage(logoData, 'PNG', margin, cursorY, 26, 26); }
    else { doc.setFillColor(20, 23, 31); doc.rect(margin, cursorY, 26, 26, 'F'); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    doc.text(companyName, margin + 34, cursorY + 17); cursorY += 40;

    doc.setFontSize(16); doc.text('Bill of Materials (BOM)', margin, cursorY);
    doc.setFontSize(10); doc.setTextColor(90);
    doc.text(`Generated: ${new Date().toLocaleString()} • User: ${userEmail}`, pageW - margin, cursorY, { align: 'right' });
    cursorY += 16;

    const p = activeProduct || {};
    const blockLines = [
      ['Product', `${p.sku || ''}  ·  ${p.name || ''}`],
      ['Currency', 'INR'],
      ['FX as of', fxDate + (fxFetchedAt ? `  (fetched ${new Date(fxFetchedAt).toLocaleString()})` : '')],
      ['Batch Mode', batchMode],
      ...(batchMode === 'KG'
        ? [['Batch Size (kg)', fmt3(batchKg)], ['Unit Weight (mg/tab)', fmt3(unitWeightMg)]]
        : [['Batch Size (units)', `${units}`]]
      ),
      ['BOM Basis (units)', `${basisUnits}`],
      ['Total Units (auto)', `${units}`],
      ['Scale (units/basis)', fmt3(scale)],
    ];

    autoTable(doc, {
      startY: cursorY,
      head: [['Label', 'Value']],
      body: blockLines,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [7, 89, 133], textColor: 255 },
      columnStyles: { 0: { cellWidth: 170, fontStyle: 'bold' } },
      margin: { left: margin, right: margin },
      tableWidth: contentW - 2,
    });
    cursorY = doc.lastAutoTable.finalY + 14;

    const head = [[
      'Code','Material','Unit','Base Qty /1000','Overage %',
      `Required Qty ×${fmt3(scale)}`, 'Rate (INR)', 'Line Cost (INR)',
    ]];

    const base = [50, 165, 28, 55, 45, 70, 50, 52];
    const FUDGE = 6;
    const sum = base.reduce((a,b)=>a+b,0);
    const k = (contentW - FUDGE) / sum;
    const w = base.map(v => Math.floor(v * k));

    const colStyles = {
      0: { cellWidth: w[0] },
      1: { cellWidth: w[1] },
      2: { cellWidth: w[2],  halign: 'center' },
      3: { cellWidth: w[3],  halign: 'right'  },
      4: { cellWidth: w[4],  halign: 'right'  },
      5: { cellWidth: w[5],  halign: 'right'  },
      6: { cellWidth: w[6],  halign: 'right'  },
      7: { cellWidth: w[7],  halign: 'right'  },
    };

    const body = lines.map((l) => {
      const mat = findMaterialById(l.material_id);
      const name = l.description || `${mat?.code || ''} ${mat?.name || ''}`;
      const lineCost = Number(l.req_qty || 0) * Number(l.rate || 0);
      return [
        l.material_code || mat?.code || '',
        name,
        l.unit || mat?.unit || '',
        fmt3(l.qty),
        `${Number(l.overage_pct || 0).toFixed(2)}`,
        fmt3(l.req_qty),
        fmt3(l.rate),
        fmt3(lineCost),
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      head, body,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3, overflow: 'linebreak' },
      headStyles: { fillColor: [7, 89, 133], textColor: 255 },
      bodyStyles: { valign: 'middle' },
      columnStyles: colStyles,
      margin: { left: margin, right: margin },
      tableWidth: contentW - FUDGE,
      rowPageBreak: 'auto',
      didDrawPage: () => {
        const page = doc.getNumberOfPages();
        doc.setFontSize(9); doc.setTextColor(120);
        doc.text(`Page ${page}`, pageW - margin, pageH - 18, { align: 'right' });
      },
    });

    const totalBaseCost = lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.rate || 0), 0);
    const totalReqCost  = lines.reduce((s, l) => s + Number(l.req_qty || 0) * Number(l.rate || 0), 0);
    const y = doc.lastAutoTable.finalY + 10;

    doc.setFontSize(11); doc.setTextColor(30); doc.setFont('helvetica', 'bold');
    doc.text('Totals (INR)', margin, y + 14);

    autoTable(doc, {
      startY: y + 20,
      head: [['Metric', 'Amount']],
      body: [['Base Cost', fmt3(totalBaseCost)], ['Required Cost', fmt3(totalReqCost)]],
      styles: { fontSize: 9, cellPadding: 4 }, headStyles: { fillColor: [7, 89, 133], textColor: 255 },
      theme: 'grid',
      columnStyles: { 0: { cellWidth: 120, fontStyle: 'bold' }, 1: { cellWidth: 120, halign: 'right' } },
      margin: { left: margin, right: margin }, tableWidth: 258,
    });

    const file = `BOM_${(activeProduct?.sku || 'Product')}_${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(file);
  };

  /* ---------- Print ---------- */
  const printBOM = () => window.print();

  /* ---------- Totals (screen) ---------- */
  const totalBaseCost = useMemo(
    () => lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.rate || 0), 0),
    [lines]
  );
  const totalReqCost = useMemo(
    () => lines.reduce((s, l) => s + Number(l.req_qty || 0) * Number(l.rate || 0), 0),
    [lines]
  );

  /* ---------- Keyboard shortcuts ---------- */
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveBOM(true);
      }
      if (e.key === 'Escape' && showPreview) setShowPreview(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPreview, productId, lines, units, batchMode, batchUnits, batchKg, unitWeightMg, basisUnits]);

  /* ---------- Loading state ---------- */
  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 bg-white/20 rounded-lg" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-48 bg-white/20 rounded" />
                <Skeleton className="h-3 w-24 bg-white/20 rounded" />
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="space-y-4">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* Print styles */}
      <style>{`
        @media print{
          @page { size: A4 portrait; margin: 12mm; }
          body{background:#fff;}
          .print-container{width: 190mm; margin: 0 auto;}
          .card-print{box-shadow:none;border:1px solid #e5e7eb;}
          .no-print{display:none !important;}
          .modal-visible{display:none !important;}
          tr, td, th { page-break-inside: avoid !important; break-inside: avoid !important; }
          .print-container table{min-width: auto !important; width: 100% !important; font-size: 11px;}
          .print-container img{max-width:100%;}
        }
      `}</style>

      {/* Brand header */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white sticky top-0 z-10 shadow-md no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Package className="h-6 w-6 text-blue-200" />
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Product BOM</h1>
            </div>

            {/* White chips for branding */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-2">
                <WhiteChip><Sparkles className="w-3 h-3" /> Pro UI</WhiteChip>
                <WhiteChip>Blue accents</WhiteChip>
                <WhiteChip>White chips</WhiteChip>
              </div>
              <CompleteLearningStepButton flowKey="procurement" stepId="product-bom" />
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 print-container">
        {/* Org header (prints) */}
        <div className="flex items-center gap-3 pb-2 border-b print:mt-2 no-print">
          <img src={companyLogoUrl || fallbackLogo} alt="Logo" className="h-7 w-auto rounded" />
          <div className="text-sm md:text-base font-semibold">{companyName}</div>
        </div>

        {/* Title row + badges */}
        <div className="flex items-center gap-3 flex-wrap mt-4 no-print">
          <Package className="w-6 h-6 text-blue-600" />
          {loadingMasters ? <Skeleton className="h-6 w-48" /> : <h1 className="text-xl font-semibold">Product BOM</h1>}
          
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border bg-slate-50 text-slate-700 border-slate-200">
              <UserIcon className="w-3.5 h-3.5" /> {userEmail}
            </span>
            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border bg-blue-50 text-blue-700 border-blue-200">
              <Info className="w-3.5 h-3.5" /> Rates as of {fxDate}
            </span>
            {fxFetchedAt && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border bg-slate-50 text-slate-700 border-slate-200">
                <Clock3 className="w-3.5 h-3.5" /> Fetched at {new Date(fxFetchedAt).toLocaleString()}
              </span>
            )}
            {activeProduct && <StatusBadge status={activeProduct.status} type="product" />}
            
            {/* Admin indicator */}
            {isAdmin ? (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border bg-purple-50 text-purple-700 border-purple-200">
                <Shield size={12} /> Admin
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
                <UserIcon size={12} /> Public
              </span>
            )}
            
            <span className="text-sm opacity-70">
              {lines.length} line(s) · Base {fmt3(totalBaseCost)} INR · Required {fmt3(totalReqCost)} INR
            </span>
          </div>
        </div>

        {/* Main Filters Card */}
        <Card className="p-4 card-print mt-4 no-print">
          <div className="flex flex-col gap-4">
            {/* Toggle filters button for mobile */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="md:hidden flex items-center justify-between w-full px-3 py-2 bg-gray-50 rounded-lg"
            >
              <span className="text-sm font-medium">Filters & Controls</span>
              {showFilters ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            <div className={`${showFilters ? 'block' : 'hidden'} md:block`}>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
                {/* Product */}
                <div className="min-w-0">
                  <Label>Product (SKU)</Label>
                  {loadingMasters ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <FieldShell icon={Package} colorClass="text-blue-600">
                      <select
                        className="border rounded-lg px-3 py-2.5 w-full min-w-0 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        value={productId}
                        onChange={(e) => setProductId(e.target.value)}
                      >
                        <option value="">Select product</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                        ))}
                      </select>
                    </FieldShell>
                  )}
                </div>

                {/* Material Type */}
                <div className="min-w-0">
                  <Label>Material Type</Label>
                  {loadingMasters ? <Skeleton className="h-10 w-full" /> : (
                    <FieldShell icon={Layers} colorClass="text-purple-600">
                      <select 
                        className="border rounded-lg px-3 py-2.5 w-full min-w-0 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500" 
                        value={materialType} 
                        onChange={(e) => setMaterialType(e.target.value)}
                      >
                        <option value="">All Types</option>
                        <option>Raw Material</option>
                        <option>Packaging Material</option>
                        <option>Miscellaneous Items</option>
                      </select>
                    </FieldShell>
                  )}
                </div>

                {/* Search */}
                <div className="min-w-0">
                  <Label>Material quick filter</Label>
                  <FieldShell icon={Search} colorClass="text-blue-600">
                    <Input 
                      className="w-full" 
                      placeholder="Search material code/name" 
                      value={filter} 
                      onChange={(e) => setFilter(e.target.value)} 
                    />
                  </FieldShell>
                </div>

                {/* Currency */}
                <div className="min-w-0">
                  <Label>Currency</Label>
                  <FieldShell icon={Coins} colorClass="text-green-600">
                    <Input
                      list="currency-list"
                      className="uppercase tracking-wider"
                      placeholder="e.g., USD"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))}
                    />
                    <datalist id="currency-list">
                      {currencies.map((c) => <option key={c} value={c} />)}
                    </datalist>
                  </FieldShell>
                </div>

                {/* FX date */}
                <div className="min-w-0">
                  <Label>FX effective date</Label>
                  <FieldShell icon={Calendar} colorClass="text-orange-600">
                    <Input type="date" value={fxDate} onChange={(e) => setFxDate(e.target.value)} />
                  </FieldShell>
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <Button className="shrink-0 inline-flex items-center" onClick={addEmptyLine} variant="secondary">
                <Plus className="w-4 h-4 mr-2" />Add Line
              </Button>
              <Button
                className="shrink-0 inline-flex items-center"
                onClick={() => saveBOM(true)}
                disabled={!productId || saving || loadingBOM}
                title="Save as New SKU"
              >
                <Save className="w-4 h-4 mr-2" />Save as New SKU
              </Button>
              <Button className="shrink-0 inline-flex items-center" onClick={exportCSV} disabled={!productId}>
                <Download className="w-4 h-4 mr-2" />Export CSV
              </Button>
              <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={onFilePicked} />
              <Button className="shrink-0 inline-flex items-center" onClick={() => fileRef.current?.click()} variant="outline">
                <Upload className="w-4 h-4 mr-2" />Import CSV
              </Button>
              <Button className="shrink-0 inline-flex items-center" onClick={() => { setPreviewEdit(false); setShowPreview(true); }} variant="outline">
                <Eye className="w-4 h-4 mr-2" />Preview
              </Button>
              <Button className="shrink-0 inline-flex items-center" onClick={exportPDF} variant="outline">
                <FileDown className="w-4 h-4 mr-2" />Export PDF
              </Button>
              <Button className="shrink-0 inline-flex items-center" onClick={printBOM} variant="outline">
                <Printer className="w-4 h-4 mr-2" />Print
              </Button>
            </div>

            {/* Product action buttons */}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={openNewProductModal} className="inline-flex items-center">
                <Plus className="w-4 h-4 mr-1" />New Product (SKU)
              </Button>
              <Button variant="outline" onClick={openCloneAsNewSku} className="inline-flex items-center" disabled={!productId}>
                <Copy className="w-4 h-4 mr-1" />Clone SKU
              </Button>
              <Button
                variant="destructive"
                onClick={deleteProduct}
                className="inline-flex items-center"
                disabled={!productId || !isAdmin}
                title={!isAdmin ? 'Only Admin can delete' : 'Delete'}
              >
                <Trash className="w-4 h-4 mr-1" />Delete
              </Button>
            </div>

            {/* Permission hint */}
            {!isAdmin && (
              <div className="text-xs text-amber-600 bg-amber-50 p-3 rounded-lg border border-amber-200">
                <Lock size={14} className="inline mr-1" />
                Public access: you can create new SKUs and add BOM data. Editing/deleting existing records is restricted to Admin.
              </div>
            )}
          </div>
        </Card>

        {/* Batch planner card */}
        <Card className="p-4 card-print mt-4 no-print">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div className="min-w-0">
              <Label>Batch input mode</Label>
              <FieldShell icon={Scale} colorClass="text-blue-600">
                <select
                  className="border rounded-lg px-3 py-2.5 w-full text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  value={batchMode}
                  onChange={(e) => setBatchMode(e.target.value)}
                >
                  <option value="UNITS">Units (nos / bl)</option>
                  <option value="KG">Mass (kg) + Unit weight</option>
                </select>
              </FieldShell>
            </div>

            {batchMode === 'UNITS' && (
              <>
                <div className="min-w-0">
                  <Label>Batch Size (units)</Label>
                  <FieldShell icon={Package} colorClass="text-emerald-600">
                    <Input
                      type="number" min={0} step="1"
                      value={Number(batchUnits || 0)}
                      onChange={(e) => setBatchUnits(parseInt(e.target.value || '0', 10) || 0)}
                    />
                  </FieldShell>
                </div>
                <div className="min-w-0">
                  <Label>BOM Basis (units)</Label>
                  <FieldShell icon={Layers} colorClass="text-purple-600">
                    <Input
                      type="number" min={1} step="1"
                      value={basisUnits}
                      onChange={(e) => setBasisUnits(Number(e.target.value || 1))}
                    />
                  </FieldShell>
                </div>
                <div className="min-w-0">
                  <Label>Total Units (auto)</Label>
                  <FieldShell icon={CheckCircle} colorClass="text-green-600">
                    <Input readOnly value={units || 0} />
                  </FieldShell>
                </div>
                <div className="text-sm bg-blue-50 p-3 rounded-lg border border-blue-200 min-w-0 md:col-span-1">
                  <div className="font-medium text-blue-800">Scale = {units} / {basisUnits} = <b>{Number(scale).toLocaleString()}</b></div>
                  <div className="text-xs text-blue-600 mt-1">Required = Base × Scale × (1 + Over%)</div>
                </div>
              </>
            )}

            {batchMode === 'KG' && (
              <>
                <div className="min-w-0">
                  <Label>Batch Size (kg)</Label>
                  <FieldShell icon={Scale} colorClass="text-emerald-600">
                    <Input
                      type="number" min={0} step="0.001"
                      value={Number(batchKg || 0).toFixed(3)}
                      onChange={(e) => setBatchKg(parseFloat(e.target.value) || 0)}
                    />
                  </FieldShell>
                </div>
                <div className="min-w-0">
                  <Label>Unit Weight (mg)</Label>
                  <FieldShell icon={Ruler} colorClass="text-orange-600">
                    <Input
                      type="number" min={0} step="0.001"
                      value={Number(unitWeightMg || 0).toFixed(3)}
                      onChange={(e) => setUnitWeightMg(parseFloat(e.target.value) || 0)}
                    />
                  </FieldShell>
                </div>
                <div className="min-w-0">
                  <Label>BOM Basis (units)</Label>
                  <FieldShell icon={Layers} colorClass="text-purple-600">
                    <Input
                      type="number" min={1} step="1"
                      value={basisUnits}
                      onChange={(e) => setBasisUnits(Number(e.target.value || 1))}
                    />
                  </FieldShell>
                </div>
                <div className="min-w-0">
                  <Label>Total Units (auto)</Label>
                  <FieldShell icon={CheckCircle} colorClass="text-green-600">
                    <Input readOnly value={units || 0} />
                  </FieldShell>
                </div>
                <div className="text-sm bg-blue-50 p-3 rounded-lg border border-blue-200 min-w-0 md:col-span-1">
                  <div className="font-medium text-blue-800">Units = (kg × 1M) / mg</div>
                  <div className="text-xs text-blue-600 mt-1">Scale = {units} / {basisUnits} = <b>{Number(scale).toLocaleString()}</b></div>
                </div>
              </>
            )}
          </div>
        </Card>

        {/* BOM Lines Table */}
        <Card className="p-0 overflow-x-auto card-print mt-4">
          <div className="min-w-[1500px]">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr className="align-middle">
                  <th className="text-left p-3 w-[320px]">
                    <div className="flex items-center gap-1">
                      <Tag size={14} className="text-blue-600" />
                      Material
                    </div>
                  </th>
                  <th className="text-left p-3 w-[260px]">
                    <div className="flex items-center gap-1">
                      <FileText size={14} className="text-amber-600" />
                      Description
                    </div>
                  </th>
                  <th className="text-center p-3 w-28">
                    <div className="flex items-center justify-center gap-1">
                      <Ruler size={14} className="text-orange-600" />
                      Unit
                    </div>
                  </th>
                  <th className="text-center p-3 w-32">
                    <div className="flex items-center justify-center gap-1">
                      <BadgeCheck size={14} className="text-emerald-600" />
                      Status
                    </div>
                  </th>
                  <th className="text-center p-3 w-32">
                    <div className="flex items-center justify-center gap-1">
                      <Percent size={14} className="text-fuchsia-600" />
                      Overages (%)
                    </div>
                  </th>
                  <th className="text-center p-3 w-72">
                    <div className="flex items-center justify-center gap-1">
                      <Scale size={14} className="text-cyan-600" />
                      Quantity (×{fmt3(scale)})
                    </div>
                  </th>
                  <th className="text-center p-3 w-36">
                    <div className="flex items-center justify-center gap-1">
                      <Coins size={14} className="text-green-600" />
                      Rate (INR)
                    </div>
                  </th>
                  <th className="text-center p-3 w-40">
                    <div className="flex items-center justify-center gap-1">
                      <Package size={14} className="text-blue-600" />
                      Line Cost (INR)
                    </div>
                  </th>
                  <th className="p-3 w-24 text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingBOM && (
                  <>
                    {[...Array(3)].map((_, i) => (
                      <tr key={`sk-${i}`} className="border-t">
                        {Array.from({ length: 9 }).map((__, j) => (
                          <td key={`sk-${i}-${j}`} className="p-3"><Skeleton className="h-8 w-full" /></td>
                        ))}
                      </tr>
                    ))}
                  </>
                )}

                {!loadingBOM && lines.length === 0 && (
                  <tr><td colSpan={9} className="p-6 text-center text-gray-500">No BOM lines yet. Click "Add Line" to get started.</td></tr>
                )}

                {!loadingBOM && lines.map((l, idx) => {
                  const mat = findMaterialById(l.material_id);
                  const matStatus = mat?.status || 'Inactive';
                  return (
                    <tr key={idx} className="border-t hover:bg-gray-50 transition-colors">
                      <td className="p-2">
                        <FieldShell icon={Tag} colorClass="text-blue-600">
                          <select
                            className="border rounded-lg px-3 py-2 w-full text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            value={l.material_id || ''}
                            onChange={(e) => onSelectMaterial(idx, e.target.value)}
                            title={l.material_code}
                          >
                            <option value="">Select material</option>
                            {filteredMaterials.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
                          </select>
                        </FieldShell>
                      </td>

                      <td className="p-2">
                        <Input
                          value={l.description}
                          onChange={(e) => updateLine(idx, { description: e.target.value })}
                          title={l.description}
                          className="text-sm"
                          placeholder="Description"
                        />
                      </td>

                      <td className="p-2 text-center">
                        <Input
                          value={l.unit}
                          onChange={(e) => updateLine(idx, { unit: e.target.value })}
                          className="text-center text-sm"
                          placeholder="unit"
                        />
                      </td>

                      <td className="p-2 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <StatusBadge status={matStatus} type="material" size="sm" />
                        </div>
                      </td>

                      <td className="p-2 text-center">
                        <Input
                          type="number"
                          min={0}
                          step="0.1"
                          value={Number(l.overage_pct || 0)}
                          onChange={(e) => onChangeOverage(idx, e.target.value)}
                          className="text-center text-sm"
                        />
                      </td>

                      <td className="p-2">
                        <div className="flex items-center justify-center gap-2">
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            value={Number(l.req_qty || 0).toFixed(3)}
                            onChange={(e) => onEditReqQty(idx, parseFloat(e.target.value) || 0)}
                            className="text-center text-sm"
                          />
                          <Button size="sm" variant="ghost" title="Reset to auto" onClick={() => onResetReqQty(idx)}>
                            <RefreshCw className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>

                      <td className="p-2 text-center">
                        <Input
                          type="number"
                          min={0}
                          step="0.001"
                          value={Number(l.rate || 0).toFixed(3)}
                          onChange={(e) => updateLine(idx, { rate: parseFloat(e.target.value) || 0 })}
                          className="text-center text-sm"
                        />
                      </td>

                      <td className="p-2 text-center font-mono">
                        {fmt3(Number(l.req_qty || 0) * Number(l.rate || 0))} INR
                      </td>

                      <td className="p-2 text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeLine(idx)}
                          title="Delete line"
                          className="inline-flex items-center text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals footer */}
          <div className="p-4 border-t bg-gray-50 flex flex-wrap gap-6 justify-end">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">Lines:</span>
              <span className="font-medium">{lines.length}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">Base Cost:</span>
              <span className="font-mono font-medium">{fmt3(totalBaseCost)} INR</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">Required Cost:</span>
              <span className="font-mono font-medium">{fmt3(totalReqCost)} INR</span>
            </div>
          </div>
        </Card>

        {/* Product Modal */}
        {showProductModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="text-lg font-semibold flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-600" />
                  {modalTitle}
                </div>
                <button onClick={() => setShowProductModal(false)} className="p-1 hover:bg-gray-100 rounded">
                  <X size={20} />
                </button>
              </div>
              
              <div className="space-y-4">
                <FieldShell icon={Tag} colorClass="text-blue-600">
                  <Input 
                    placeholder="SKU" 
                    value={productDraft.sku} 
                    onChange={(e) => setProductDraft((d) => ({ ...d, sku: e.target.value }))} 
                  />
                </FieldShell>
                <FieldShell icon={Package} colorClass="text-emerald-600">
                  <Input 
                    placeholder="Name" 
                    value={productDraft.name} 
                    onChange={(e) => setProductDraft((d) => ({ ...d, name: e.target.value }))} 
                  />
                </FieldShell>
              </div>
              
              {cloneFromId && (
                <div className="mt-3 p-3 bg-blue-50 rounded-lg text-sm text-blue-700">
                  <Info size={14} className="inline mr-1" />
                  This will clone the existing product’s BOM into the new SKU.
                </div>
              )}
              
              <div className="mt-6 flex items-center gap-2 justify-end">
                <Button variant="outline" onClick={() => setShowProductModal(false)}>Cancel</Button>
                <Button onClick={upsertProduct} className="inline-flex items-center">
                  <CheckCircle className="w-4 h-4 mr-2" />Create
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Preview Modal */}
        {showPreview && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl shadow-lg w-full max-w-6xl p-0 flex flex-col max-h-[90vh]">
              <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b px-5 py-3 flex items-center justify-between gap-2">
                <div className="text-lg font-semibold flex items-center gap-2">
                  <Eye className="w-5 h-5 text-blue-600" /> BOM Preview
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant={previewEdit ? 'secondary' : 'outline'} onClick={() => setPreviewEdit((v) => !v)}>
                    {previewEdit ? <Lock className="w-4 h-4 mr-2" /> : <Edit3 className="w-4 h-4 mr-2" />}
                    {previewEdit ? 'View Mode' : 'Edit in Preview'}
                  </Button>
                  {previewEdit && (
                    <>
                      <Button variant="outline" onClick={addEmptyLine}><Plus className="w-4 h-4 mr-2" />Add Line</Button>
                      <Button onClick={() => saveBOM(true)} disabled={!productId || saving || loadingBOM}>
                        <Save className="w-4 h-4 mr-2" />Save as New SKU
                      </Button>
                    </>
                  )}
                  <Button variant="outline" onClick={printBOM}><Printer className="w-4 h-4 mr-2" />Print</Button>
                  <Button variant="outline" onClick={() => setShowPreview(false)}>Close</Button>
                </div>
              </div>

              <div ref={previewScrollRef} className="px-5 pb-4 overflow-y-auto">
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="p-2 text-left">Code</th>
                        <th className="p-2 text-left">Material</th>
                        <th className="p-2 text-center">Unit</th>
                        <th className="p-2 text-right">Base Qty /1000</th>
                        <th className="p-2 text-right">Overage %</th>
                        <th className="p-2 text-right">Required Qty ×{fmt3(scale)}</th>
                        <th className="p-2 text-right">Rate (INR)</th>
                        <th className="p-2 text-right">Line Cost (INR)</th>
                        {previewEdit && <th className="p-2 text-center">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((l, i) => {
                        const mat = findMaterialById(l.material_id);
                        const name = l.description || `${mat?.code || ''} ${mat?.name || ''}`;
                        const lineCost = Number(l.req_qty || 0) * Number(l.rate || 0);

                        if (!previewEdit) {
                          return (
                            <tr key={i} className="border-t hover:bg-gray-50">
                              <td className="p-2">{l.material_code || mat?.code || ''}</td>
                              <td className="p-2">{name}</td>
                              <td className="p-2 text-center">{l.unit || mat?.unit || ''}</td>
                              <td className="p-2 text-right">{fmt3(l.qty)}</td>
                              <td className="p-2 text-right">{Number(l.overage_pct || 0).toFixed(2)}</td>
                              <td className="p-2 text-right">{fmt3(l.req_qty)}</td>
                              <td className="p-2 text-right">{fmt3(l.rate)}</td>
                              <td className="p-2 text-right">{fmt3(lineCost)}</td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={i} className="border-t hover:bg-gray-50 align-middle">
                            <td className="p-2 font-mono">{l.material_code || mat?.code || ''}</td>
                            <td className="p-2">
                              <select
                                className="border rounded-lg px-2 py-1.5 w-full text-sm"
                                value={l.material_id || ''}
                                onChange={(e) => onSelectMaterial(i, e.target.value)}
                                title={name}
                              >
                                <option value="">Select material</option>
                                {materials.map((m) => (
                                  <option key={m.id} value={m.id}>{m.code} · {m.name}</option>
                                ))}
                              </select>
                            </td>
                            <td className="p-2 text-center">
                              <Input value={l.unit} onChange={(e) => updateLine(i, { unit: e.target.value })} className="text-center text-sm" />
                            </td>
                            <td className="p-2">
                              <Input type="number" min={0} step="0.001" value={Number(l.qty || 0).toFixed(3)} onChange={(e) => onChangeBaseQty(i, e.target.value)} className="text-right text-sm" />
                            </td>
                            <td className="p-2">
                              <Input type="number" min={0} step="0.1" value={Number(l.overage_pct || 0)} onChange={(e) => onChangeOverage(i, e.target.value)} className="text-right text-sm" />
                            </td>
                            <td className="p-2">
                              <div className="flex items-center justify-end gap-1">
                                <Input type="number" min={0} step="0.001" value={Number(l.req_qty || 0).toFixed(3)} onChange={(e) => onEditReqQty(i, parseFloat(e.target.value) || 0)} className="text-right text-sm" />
                                <Button size="sm" variant="ghost" title="Reset" onClick={() => onResetReqQty(i)}>
                                  <RefreshCw className="w-4 h-4" />
                                </Button>
                              </div>
                            </td>
                            <td className="p-2">
                              <Input type="number" min={0} step="0.001" value={Number(l.rate || 0).toFixed(3)} onChange={(e) => updateLine(i, { rate: parseFloat(e.target.value) || 0 })} className="text-right text-sm" />
                            </td>
                            <td className="p-2 text-right font-mono">{fmt3(lineCost)}</td>
                            <td className="p-2 text-center">
                              <Button size="sm" variant="ghost" onClick={() => removeLine(i)} title="Delete" className="text-red-600">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 text-sm flex flex-wrap gap-6 justify-end">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600">Base Cost:</span>
                    <span className="font-mono font-medium">{fmt3(totalBaseCost)} INR</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600">Required Cost:</span>
                    <span className="font-mono font-medium">{fmt3(totalReqCost)} INR</span>
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 z-10 bg-white/95 backdrop-blur border-t px-5 py-3 flex items-center justify-end gap-2">
                {previewEdit && (
                  <>
                    <Button variant="outline" onClick={addEmptyLine}><Plus className="w-4 h-4 mr-2" />Add Line</Button>
                    <Button onClick={() => saveBOM(true)} disabled={!productId || saving || loadingBOM}>
                      <Save className="w-4 h-4 mr-2" />Save as New SKU
                    </Button>
                  </>
                )}
                <Button variant="outline" onClick={printBOM}><Printer className="w-4 h-4 mr-2" />Print</Button>
                <Button variant="outline" onClick={() => setShowPreview(false)}>Close</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductBOM;