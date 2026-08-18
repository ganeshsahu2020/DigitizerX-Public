// src/components/submodules/Engineering/AssetManagement.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
  Search, Plus, Upload, Save, Edit3, ShieldCheck, Package, AlertTriangle, Database, RefreshCw,
  Trash2, Info, X, Printer, FileDown, Download, CheckSquare, Square, QrCode,
  Tag, Layers, CalendarCheck, CalendarClock, Building2, Factory, Briefcase, Grid3X3, Copy, ExternalLink,
  ChevronDown, Filter, Home, Activity, Clock, CheckCircle, AlertCircle, FileText,
  ChevronLeft, ChevronRight, MoreVertical
} from 'lucide-react';
import QRCode from 'qrcode';

import Button from '../../ui/button';
import { supabase } from '../../../utils/supabaseClient';
import logo from '../../../assets/logo.png';
import { openQRForRow } from '../../../utils/qr';
import { useAuthz } from '../../../services/supaAuthz';

/* ────────────────────────────────────────────────────────────────────────── */
/* App deep-link & public URL settings
/* ────────────────────────────────────────────────────────────────────────── */
const APP_ORIGIN = typeof window !== 'undefined' ? window.location.origin : '';
const EQUIP_ROUTE_PREFIX = '/equipment/';
const SUPA_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || 'https://ymjnholeztepjnbcbjcr.supabase.co';
const PUBLIC_QR_PAGE = 'https://ymjnholeztepjnbcbjcr.supabase.co/storage/v1/object/public/qr/index.html';
const PREFER_PUBLIC = true;

/* ----------------- tiny utils ----------------- */
const cls = (...a) => a.filter(Boolean).join(' ');
const toBool = (v) => String(v).toLowerCase() === 'true';
const fmtDate = (d) => { try { if (!d) return '—'; const dt = new Date(d); if (isNaN(dt)) return '—'; return dt.toLocaleDateString(); } catch { return '—'; } };

const isUrl = (s) => { try { new URL(String(s)); return true; } catch { return false; } };
const prettyBarcode = (s) => {
  if (!s) { return ''; }
  const str = String(s);
  try {
    const u = new URL(str);
    const tok = u.searchParams.get('id');
    if (tok && tok.length > 8) { return `QR • ${tok.slice(0, 4)}…${tok.slice(-4)}`; }
    const path = u.pathname.replace(/^\/+|\/+$/g, '');
    const short = path.length > 18 ? `${path.slice(0, 18)}…` : path;
    return `${u.hostname}/${short}`;
  } catch {
    return str.length > 24 ? `${str.slice(0, 24)}…` : str;
  }
};
const prettyRfid = (s) => {
  if (!s) { return ''; }
  const str = String(s);
  if (isUrl(str)) { return prettyBarcode(str); }
  return str.length > 20 ? `RFID • ${str.slice(0, 6)}…${str.slice(-4)}` : `RFID • ${str}`;
};
const copyToClipboard = (t) => {
  if (!t) { return; }
  navigator.clipboard.writeText(t).then(() => toast.success('Copied to clipboard')).catch(() => toast.error('Copy failed'));
};

/* ---------- GMP Styled Components ---------- */
const GMPBadge = ({ critical }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
    critical 
      ? 'bg-red-100 text-red-800 border border-red-200' 
      : 'bg-blue-50 text-blue-700 border border-blue-100'
  }`}>
    {critical ? 'GMP Critical' : 'GMP'}
  </span>
);

const StatusBadge = ({ status }) => {
  const s = (status || 'Active').toLowerCase();
  const config = {
    active: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', icon: CheckCircle },
    'out of service': { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', icon: Clock },
    retired: { bg: 'bg-slate-50', text: 'text-slate-600', border: 'border-slate-200', icon: AlertCircle }
  };
  const { bg, text, border, icon: Icon } = config[s] || config.active;
  
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${bg} ${text} ${border}`}>
      <Icon size={12} />
      {status || '—'}
    </span>
  );
};

/* ---------- Icon inputs/selects ---------- */
const IconInput = ({ icon: Icon, value, onChange, placeholder, type = 'text', required = false, color = 'text-blue-600' }) => (
  <div className="relative">
    <div className={`absolute inset-y-0 left-2 flex items-center pointer-events-none ${color}`}>
      <Icon className="h-4 w-4" />
    </div>
    <input
      type={type}
      required={required}
      value={value || ''}
      onChange={onChange}
      placeholder={placeholder}
      autoComplete="off"
      className="border border-gray-300 rounded-lg text-sm w-full p-2 pl-8 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white shadow-sm"
    />
  </div>
);

const IconSelect = ({ icon: Icon, value, onChange, children, disabled = false, leftColor = 'text-blue-600' }) => (
  <div className="relative">
    <div className={`absolute inset-y-0 left-2 flex items-center pointer-events-none ${leftColor}`}>
      <Icon className="h-4 w-4" />
    </div>
    <select
      value={value || ''}
      onChange={onChange}
      disabled={disabled}
      className="border border-gray-300 rounded-lg text-sm w-full p-2 pl-8 pr-8 appearance-none bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all disabled:bg-gray-50 disabled:text-gray-500 shadow-sm"
    >
      {children}
    </select>
    <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
      <ChevronDown size={16} className="text-gray-500" />
    </div>
  </div>
);

/* ----------------- Category options ----------------- */
const FALLBACK_CATEGORIES = [
  'Processing Equipment',
  'Formulation Equipment',
  'Sterilization Equipment',
  'Packaging Equipment',
  'Quality Control and Analytical Equipment',
  'Cleanroom Equipment',
  'Material Handling Equipment',
  'Laboratory Equipment',
  'Utility Equipment',
  'Filling and Sealing Equipment'
];
const DISALLOWED_CATEGORY_NAMES = new Set(['portable', 'immovable']);

/* ------- helpers: download + csv compose ------- */
const downloadText = (filename, text, mime = 'text/csv') => {
  const blob = new Blob([text], { type: mime }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
};
const csvLine = (arr) => arr.map((v) => String(v ?? '').replace(/"/g, '""')).map((v) => /[,\"\n]/.test(v) ? `"${v}"` : v).join(',');
const downloadAssetTemplate = () => {
  const headers = [
    'asset_code', 'name', 'category_name', 'equip_type',
    'serial_no', 'manufacturer', 'model', 'install_date',
    'calibration_done_on', 'calibration_due_on',
    'plant_code', 'subplant_code', 'department_code', 'area_code',
    'barcode', 'rfid', 'gmp_critical', 'warranty_expiry', 'status'
  ];
  const sample = [
    'HVAC-001', 'Air Handler AHU-1', 'Processing Equipment', 'Immovable',
    'SN-123', 'Trane', 'T-500', '2024-04-01',
    '2024-09-01', '2025-09-01',
    'PLANT1', 'SP1', 'ENG', 'AREA-A',
    'ABC123', '', 'true', '2026-04-01', 'Active'
  ];
  const csv = [csvLine(headers), csvLine(sample)].join('\n');
  downloadText('asset_import_template.csv', csv);
};

/* ──────────────────────────────────────────────────────────────────────────
   PRINT LABELS (with QR + Logo) - GMP Style
   ────────────────────────────────────────────────────────────────────────── */
const printAssetLabels = async (rows, { w = 62, h = 29, cols = 2, useQR = true } = {}) => {
  const pick = (r, keys) => { for (const k of keys) { const v = r?.[k]; if (v !== undefined && v !== null && String(v).trim() !== '') return String(v); } return ''; };
  const short = (s) => !s ? '' : (s.length > 12 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s);
  const getLogoDataURL = async () => {
    try {
      const res = await fetch(logo);
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const rd = new FileReader();
        rd.onload = () => resolve(rd.result);
        rd.readAsDataURL(blob);
      });
    } catch { return ''; }
  };

  const items = [];
  for (const r of rows || []) {
    const token = r.qr_token || r.public_token || null;
    const fallbackCode = r.asset_code ? `EQ:${r.asset_code}` : '';
    const payload = useQR ? (token || fallbackCode) : fallbackCode;
    if (!payload) continue;
    items.push({
      payload,
      title: pick(r, ['name', 'equipment_name']) || pick(r, ['asset_code', 'equipment_id']),
      equipId: pick(r, ['asset_code', 'equipment_id']),
      caption: token ? `QR • ${short(token)}` : (fallbackCode || ''),
      gmp: r.gmp_critical
    });
  }
  if (!items.length) { alert('No rows with a token or asset code to print.'); return; }

  let qrSrc = [];
  if (useQR) {
    try { qrSrc = await Promise.all(items.map((it) => QRCode.toDataURL(it.payload, { margin: 0 }))); }
    catch { qrSrc = items.map(() => ''); }
  } else {
    qrSrc = items.map(() => '');
  }

  const logoURL = await getLogoDataURL();
  const grid = items.map((it, i) => `
    <div class="label ${it.gmp ? 'gmp-critical' : ''}">
      <div class="hdr">
        ${logoURL ? `<img src="${logoURL}" alt="logo"/>` : ''}
        <div class="meta">
          <div class="ttl">${(it.title || '').replace(/</g, '&lt;')}</div>
          <div class="sub">ID: ${(it.equipId || '').replace(/</g, '&lt;')}</div>
        </div>
      </div>
      ${
        qrSrc[i]
          ? `<div class="qrcode">
               <img src="${qrSrc[i]}" alt="QR"/>
               ${it.caption ? `<div class="cap">${(it.caption || '').replace(/</g, '&lt;')}</div>` : ''}
             </div>`
          : `<div class="code">${(it.equipId || '').replace(/</g, '&lt;')}</div>`
      }
      ${it.gmp ? '<div class="gmp-badge">GMP</div>' : ''}
    </div>
  `).join('');

  const html = `
    <!doctype html>
    <html><head><meta charset="utf-8"/><title>Asset Labels - GMP</title>
    <style>
      @page{margin:6mm}
      body{font-family:Inter,Arial,sans-serif;-webkit-print-color-adjust:exact;color-adjust:exact;background:#f8fafc}
      .grid{display:grid;grid-template-columns:repeat(${cols},${w}mm);gap:4mm;padding:2mm}
      .label{width:${w}mm;height:${h}mm;border:1px solid #e2e8f0;padding:2mm;display:flex;flex-direction:column;justify-content:space-between;background:white;border-radius:2mm;position:relative}
      .label.gmp-critical{border-left:3mm solid #ef4444}
      .hdr{display:flex;gap:3mm;align-items:flex-start}
      .hdr img{height:8mm}
      .meta{line-height:1.1}
      .ttl{font-weight:700;font-size:3mm;color:#1e293b}
      .sub{font-size:2.5mm;color:#475569}
      .qrcode{display:flex;flex-direction:column;align-items:center;justify-content:center}
      .qrcode img{max-height:14mm;max-width:100%}
      .cap{font-size:2.5mm;color:#334155;margin-top:1mm}
      .code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:4mm;letter-spacing:.5mm;text-align:center;border:1px dashed #cbd5e1;padding:2mm 1mm;margin-top:1mm;border-radius:1mm}
      .gmp-badge{position:absolute;top:2mm;right:2mm;background:#ef4444;color:white;font-size:2mm;padding:1mm 2mm;border-radius:1mm;font-weight:600}
    </style></head>
    <body><div class="grid">${grid}</div></body></html>
  `;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed'; iframe.style.right = '0'; iframe.style.bottom = '0';
  iframe.style.width = '0'; iframe.style.height = '0'; iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  doc.open(); doc.write(html); doc.close();
  iframe.onload = async () => {
    const w = iframe.contentWindow;
    try { await w.document.fonts?.ready; } catch { }
    const imgs = Array.from(w.document.images || []);
    await Promise.all(imgs.map((img) => img.decode ? img.decode().catch(() => { }) : (img.complete ? Promise.resolve() : new Promise((res) => img.addEventListener('load', res, { once: true })))));
    w.focus(); w.print();
    setTimeout(() => document.body.removeChild(iframe), 800);
  };
};

/* ----------------- Snackbar ----------------- */
const Snackbar = ({ open, message, onClose }) => {
  if (!open) { return null; }
  return (
    <div className='fixed bottom-4 right-4 z-50 animate-slide-up'>
      <div className='bg-white text-gray-900 px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 border-l-4 border-blue-600'>
        <span className='text-sm whitespace-pre-line'>{message}</span>
        <button onClick={onClose} className='opacity-70 hover:opacity-100 text-gray-500'><X size={16} /></button>
      </div>
    </div>
  );
};

/* ----------------- E-Sign Modal ----------------- */
const ESignModal = ({ open, onClose, recordTable, recordId, action, onSigned }) => {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const sign = async () => {
    try {
      setLoading(true);
      const { data: user } = await supabase.auth.getUser();
      const uid = user?.user?.id; const name = user?.user?.email || 'user';
      if (!uid) { throw new Error('Not authenticated'); }
      const payload = { record_table: recordTable, record_id: recordId, action, signer_uid: uid, signer_name: name, reason };
      const hash = btoa(`${recordTable}|${recordId}|${action}|${uid}|${new Date().toISOString()}|${reason}`);
      const op = supabase.from('electronic_signature').insert([{ ...payload, hash }]);
      await toast.promise(op, { loading: 'Signing...', success: 'Signed', error: (e) => e?.message || 'Sign error' });
      onSigned?.(); onClose?.();
    } catch (e) { /* toast already handled */ }
    finally { setLoading(false); }
  };
  if (!open) { return null; }
  return (
    <div className='fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4'>
      <div className='bg-white rounded-xl p-6 w-full max-w-md shadow-2xl'>
        <h3 className='text-lg font-semibold mb-2 text-gray-900'>Electronic Signature</h3>
        <p className='text-sm mb-4 text-gray-600'>Action: <span className='font-mono text-blue-600 bg-blue-50 px-2 py-1 rounded'>{action}</span></p>
        <textarea 
          className='w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white shadow-sm' 
          rows={4} 
          placeholder='Reason/justification (required for GMP compliance)' 
          value={reason} 
          onChange={(e) => setReason(e.target.value)}
        />
        <div className='mt-4 flex gap-2 justify-end'>
          <Button onClick={onClose} variant='outline'>Cancel</Button>
          <Button onClick={sign} disabled={loading || !reason.trim()} className="bg-blue-600 hover:bg-blue-700">
            <ShieldCheck size={16} className='mr-1' />Sign & Approve
          </Button>
        </div>
      </div>
    </div>
  );
};

/* ----------------- Migrations Panel ----------------- */
const MigrationsPanel = ({ open, onClose, setSnack, setSnackOpen, refreshAssets, selectedAssetCodes }) => {
  const [batches, setBatches] = useState([]);
  const [maps, setMaps] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dryStats, setDryStats] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [companyName, setCompanyName] = useState('DigitizerX');
  const [userEmail, setUserEmail] = useState('');
  const [logs, setLogs] = useState([]);
  const [useSelectedOnly, setUseSelectedOnly] = useState(false);

  const { hasAny } = useAuthz();
  const isAdmin = hasAny(['Super Admin', 'Admin']);

  const appendLog = (line) => setLogs((arr) => [...arr, `${new Date().toLocaleString()} — ${line}`]);

  const loadUser = async () => {
    try {
      const { data: user } = await supabase.auth.getUser();
      setUserEmail(user?.user?.email || '');
    } catch { /* ignore */ }
  };

  const loadBatches = async () => {
    const { data: bs, error: be } = await supabase.from('asset_migration_batch').select('id,initiated_by,initiated_at,notes').order('initiated_at', { ascending: false });
    if (!be && bs) { setBatches(bs); }
    const ids = bs?.map((b) => b.id) || [];
    if (ids.length) {
      const { data: ms, error: me } = await supabase.from('asset_migration_map').select('equipment_uid,asset_uid,batch_uid').in('batch_uid', ids);
      if (!me && ms) { setMaps(ms); }
    } else { setMaps([]); }
  };

  useEffect(() => { if (open) { loadUser(); loadBatches(); } }, [open]);

  const conflictCheck = async () => {
    const eqRes = await supabase.from('equipment_master').select('id,equipment_id,equipment_name').limit(10000);
    if (eqRes.error) { throw eqRes.error; }
    const eq = eqRes.data || [];
    if (!eq.length) { return { conflicts: [], sample: [] }; }
    const codes = Array.from(new Set(eq.map((e) => e.equipment_id).filter(Boolean)));
    const asRes = await supabase.from('asset').select('id,asset_code,migration_batch_uid').in('asset_code', codes);
    if (asRes.error) { throw asRes.error; }
    const as = asRes.data || [];
    const eqIds = eq.map((e) => e.id);
    const mapRes = await supabase.from('asset_migration_map').select('equipment_uid,asset_uid,batch_uid').in('equipment_uid', eqIds);
    if (mapRes.error) { throw mapRes.error; }
    const mp = mapRes.data || [];
    const mappedEquip = new Set(mp.map((m) => m.equipment_uid));
    const assetsByCode = new Map(as.map((a) => [a.asset_code, a]));
    const found = [];
    for (const e of eq) {
      const hasAsset = assetsByCode.has(e.equipment_id);
      const wasMapped = mappedEquip.has(e.id);
      if (hasAsset && !wasMapped) {
        const a = assetsByCode.get(e.equipment_id);
        found.push({ equipment_uid: e.id, asset_id: a.id, asset_code: e.equipment_id, equipment_name: e.equipment_name });
      }
    }
    const sample = found.slice(0, 20);
    return { conflicts: found, sample };
  };

  const runDryRun = async () => {
    try {
      if (!isAdmin) { toast.error('Admin only'); return; }
      setBusy(true);
      const { data, error } = await toast.promise(
        supabase.rpc('migrate_equipment_to_asset', { p_dry_run: true }),
        { loading: 'Dry run…', success: 'Dry run complete', error: (e) => e?.message || 'Dry run failed' }
      );
      if (error) { throw error; }
      setDryStats(data);
      appendLog(`Dry run → to_insert=${data.to_insert}, already_present=${data.already_present}`);
      setSnack(`✅ Dry run complete:\nTo insert: ${data.to_insert}\nAlready present: ${data.already_present}`); setSnackOpen(true);
    } catch (e) { /* toast handled */ }
    finally { setBusy(false); }
  };

  const runMigrate = async () => {
    try {
      if (!isAdmin) { toast.error('Admin only'); return; }
      setBusy(true);
      setSnack('Checking for conflicts…'); setSnackOpen(true);
      const { conflicts: found, sample } = await conflictCheck();
      setConflicts(found);
      if (found.length) {
        const msg = `⚠️ Migration blocked.\nConflicts for ${found.length} equipment_id(s).\nExamples: ${sample.map((s) => s.asset_code).join(', ')}`;
        setSnack(msg); setSnackOpen(true);
        appendLog(`Migration blocked due to ${found.length} conflict(s).`);
        alert(`Migration blocked.\nFound ${found.length} conflicting asset_code(s).\nExamples: ${sample.map((s) => s.asset_code).join(', ')}`);
        return;
      }
      const { data, error } = await toast.promise(
        supabase.rpc('migrate_equipment_to_asset', { p_dry_run: false }),
        { loading: 'Migrating…', success: 'Migration complete', error: (e) => e?.message || 'Migration failed' }
      );
      if (error) { throw error; }
      setSnack(`✅ Migration complete.\nBatch: ${data.batch_uid}\nInserted: ${data.inserted}\nAlready present: ${data.already_present}\nCategories: ${data.categories_inserted}`); setSnackOpen(true);
      appendLog(`Migration complete. batch=${data.batch_uid}, inserted=${data.inserted}, already_present=${data.already_present}, categories=${data.categories_inserted}`);
      await loadBatches();
      await refreshAssets?.();
    } catch (e) { /* toast handled */ }
    finally { setBusy(false); }
  };

  const rollbackBatch = async (batchId) => {
    try {
      if (!isAdmin) { toast.error('Admin only'); return; }
      const ok = confirm(`Rollback batch ${batchId}? This deletes migrated assets for this batch.`);
      if (!ok) { return; }
      setBusy(true);
      const { data, error } = await toast.promise(
        supabase.rpc('rollback_migrated_equipment', { p_batch_uid: batchId, p_force: false }),
        { loading: 'Rolling back…', success: 'Rollback complete', error: (e) => e?.message || 'Rollback failed' }
      );
      if (error) { throw error; }
      setSnack(`✅ Rollback complete.\nRolled back: ${data.rolled_back}\nBatch: ${data.batch_uid}`); setSnackOpen(true);
      appendLog(`Rollback complete for batch=${data.batch_uid}, rolled_back=${data.rolled_back}`);
      await loadBatches();
      await refreshAssets?.();
    } catch (e) { /* toast handled */ }
    finally { setBusy(false); }
  };

  if (!open) { return null; }
  return (
    <div className='fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4'>
      <div className='bg-white rounded-xl p-6 w-full max-w-4xl shadow-2xl max-h-[90vh] overflow-auto'>
        <div className='flex items-center justify-between mb-4'>
          <h3 className='text-lg font-semibold flex items-center gap-2 text-gray-900'>
            <Database size={18} className='text-blue-600' /> Migrations
          </h3>
          <button onClick={onClose} className='opacity-70 hover:opacity-100 text-gray-500'><X size={18} /></button>
        </div>

        {!isAdmin && (
          <div className='mb-4 p-3 rounded-lg bg-amber-50 text-amber-800 text-sm flex items-center gap-2 border border-amber-200'>
            <AlertTriangle size={16} /> Admin/Super Admin required to run migrations or rollbacks.
          </div>
        )}

        <div className='grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4'>
          <div className='lg:col-span-1 bg-gray-50 rounded-lg p-4 border border-gray-200'>
            <div className='text-sm font-semibold mb-3 flex items-center gap-2 text-gray-700'>
              <Info size={14} className='text-blue-600' /> Actions
            </div>
            <div className='flex flex-col gap-3'>
              <label className='text-xs text-gray-600'>Company Name</label>
              <input className='border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white shadow-sm' value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder='Your company or site name' />
              <label className='flex items-center gap-2 text-xs mb-2'>
                <input type='checkbox' checked={useSelectedOnly} onChange={(e) => setUseSelectedOnly(e.target.checked)} className='rounded text-blue-600' />
                Include selected assets only in CSV/PDF
              </label>

              <Button onClick={runDryRun} disabled={busy || !isAdmin} variant='outline' className="w-full">
                <RefreshCw size={14} className='mr-1' />Dry Run
              </Button>
              <Button onClick={runMigrate} disabled={busy || !isAdmin} className="w-full bg-blue-600 hover:bg-blue-700">
                <Database size={14} className='mr-1' />Migrate
              </Button>

              <div className='flex gap-2 mt-2'>
                <Button
                  variant='outline'
                  onClick={() => {
                    const rows = conflicts;
                    if (!rows.length) { toast.error('No conflicts to export.'); return; }
                    const headers = ['equipment_uid', 'asset_id', 'asset_code', 'equipment_name'];
                    const csv = [headers.join(',')].concat(rows.map((c) => headers.map((h) => `${String(c[h] ?? '').replace(/"/g, '""')}`).join(','))).join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' }); const url = URL.createObjectURL(blob);
                    const a = document.createElement('a'); a.href = url; a.download = `conflicts_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`; a.click(); URL.revokeObjectURL(url);
                    toast.success(`Exported ${rows.length} conflict(s)`);
                  }}
                  disabled={!conflicts.length}
                  className="flex-1"
                >
                  <FileDown size={14} className='mr-1' />Export
                </Button>

                <Button
                  variant='outline'
                  onClick={() => {
                    const rows = conflicts;
                    if (!rows.length && (!logs || !logs.length)) { toast.error('Nothing to include in report.'); return; }
                    const title = `${companyName} — CMMS Migration Report`;
                    const w = window.open('', '_blank', 'noopener,noreferrer');
                    if (!w) { alert('Popup blocked.'); return; }
                    const style = `
                      <style>
                        @media print {.no-print{display:none}}
                        body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:24px;color:#222;background:#fff}
                        .hdr{display:flex;align-items:center;gap:12px;margin-bottom:16px;padding-bottom:16px;border-bottom:2px solid #e2e8f0}
                        .hdr img{height:40px}
                        .title{font-size:20px;font-weight:600;color:#1e40af}
                        .muted{color:#64748b;font-size:12px}
                        h2{font-size:16px;margin:16px 0 8px;color:#1e293b}
                        table{width:100%;border-collapse:collapse;font-size:12px}
                        th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left}
                        th{background:#f8fafc;font-weight:600;color:#334155}
                        .log{white-space:pre-wrap;background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:8px;font-family:monospace}
                        .footer{margin-top:16px;font-size:12px;color:#64748b;text-align:right}
                        .chip{display:inline-block;padding:2px 8px;border-radius:999px;background:#e2e8f0;color:#334155}
                      </style>
                    `;
                    const conflictsTable = rows.length ? `
                      <h2>Conflicts (${rows.length})</h2>
                      <table>
                        <thead><tr><th>Equipment UID</th><th>Asset ID</th><th>Asset Code</th><th>Equipment Name</th></tr></thead>
                        <tbody>${rows.map((c) => `<tr><td>${c.equipment_uid || ''}</td><td>${c.asset_id || ''}</td><td>${c.asset_code || ''}</td><td>${(c.equipment_name || '').toString().replace(/</g, '&lt;')}</td></tr>`).join('')}</tbody>
                      </table>
                    ` : `<div class="muted">No conflicts detected.</div>`;
                    const logsBlock = logs.length ? `
                      <h2>Log</h2>
                      <div class="log">${logs.map((l) => `• ${l}`).join('\n')}</div>
                    ` : `<div class="muted">No log entries.</div>`;
                    const html = `
                      <!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${style}</head>
                      <body>
                        <div class="hdr">
                          <img src="${logo}" alt="Logo"/>
                          <div>
                            <div class="title">${title}</div>
                            <div class="muted">Generated: ${new Date().toLocaleString()} • User: ${userEmail || '-'}</div>
                          </div>
                          <div style="margin-left:auto" class="no-print">
                            <button onclick="window.print()" style="padding:8px 16px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer;color:#1e293b">Print / Save PDF</button>
                          </div>
                        </div>
                        ${conflictsTable}
                        ${logsBlock}
                        <div class="footer">Report summarizes migration readiness/activity for equipment_master → asset.</div>
                      </body></html>
                    `;
                    w.document.open(); w.document.write(html); w.document.close();
                    toast.success('Opened PDF preview');
                  }}
                  disabled={!conflicts.length && !logs.length}
                  className="flex-1"
                >
                  <Printer size={14} className='mr-1' />Preview
                </Button>
              </div>

              <div className='text-xs text-gray-500 mt-1'>Conflicts appear after a blocked Migrate.</div>
            </div>

            {dryStats && (
              <div className='mt-3 text-xs bg-blue-50 border border-blue-200 rounded-lg p-3'>
                <div>To insert: <b className='text-blue-700'>{dryStats.to_insert}</b></div>
                <div>Already present: <b className='text-blue-700'>{dryStats.already_present}</b></div>
              </div>
            )}

            <div className='mt-3'>
              <div className='text-xs font-semibold mb-1 text-gray-700'>Log</div>
              <div className='max-h-36 overflow-auto text-xs bg-gray-50 border border-gray-200 rounded-lg p-2 whitespace-pre-wrap'>
                {logs.length ? logs.map((l, i) => (<div key={i} className="text-gray-600">• {l}</div>)) : <span className='text-gray-500'>No log entries yet.</span>}
              </div>
            </div>
          </div>

          <div className='lg:col-span-2 bg-gray-50 rounded-lg p-4 border border-gray-200'>
            <div className='text-sm font-semibold mb-3 text-gray-700'>Batches</div>
            <div className='max-h-64 overflow-auto'>
              <table className='w-full text-sm'>
                <thead className='bg-white sticky top-0'>
                  <tr>
                    <th className='p-2 text-left font-medium text-gray-600'>Batch</th>
                    <th className='p-2 text-left font-medium text-gray-600'>Inserted</th>
                    <th className='p-2 text-left font-medium text-gray-600'>Initiated</th>
                    <th className='p-2 text-left font-medium text-gray-600'>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.length === 0 && (<tr><td className='p-2 text-gray-500' colSpan={4}>No batches yet.</td></tr>)}
                  {batches.map((b) => (
                    <tr key={b.id} className='border-t border-gray-200'>
                      <td className='p-2 font-mono text-xs text-gray-600'>{b.id}</td>
                      <td className='p-2'>{maps.filter((m) => m.batch_uid === b.id).length}</td>
                      <td className='p-2'>{new Date(b.initiated_at).toLocaleString()}</td>
                      <td className='p-2'>
                        <Button variant='outline' onClick={() => rollbackBatch(b.id)} disabled={busy || !isAdmin} size="sm">
                          <Trash2 size={14} className='mr-1' />Rollback
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className='text-xs text-gray-500 mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100'>
              <div><b>Conflict guard:</b> migration is blocked if any <code className='bg-white px-1 rounded'>equipment_master.equipment_id</code> matches an <code className='bg-white px-1 rounded'>asset.asset_code</code> not mapped.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ----------------- Mobile Asset Card Component ----------------- */
const MobileAssetCard = ({ asset, onEdit, onRetire, onPrint, onQR, isSelected, onSelect }) => {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2 shadow-sm">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onSelect(asset.id)}
            className="rounded text-blue-600"
          />
          <div>
            <span className="font-mono text-xs font-medium text-gray-900">{asset.asset_code}</span>
            <h3 className="font-medium text-gray-900">{asset.name}</h3>
          </div>
        </div>
        <StatusBadge status={asset.status} />
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        <div className="text-gray-500">Category:</div>
        <div className="text-gray-900">{asset.category_name || '—'}</div>
        
        <div className="text-gray-500">Type:</div>
        <div>
          <span className={`px-2 py-0.5 rounded-full text-xs ${
            asset.equip_type === 'Portable' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
          }`}>
            {asset.equip_type || '—'}
          </span>
        </div>
        
        <div className="text-gray-500">GMP:</div>
        <div><GMPBadge critical={asset.gmp_critical} /></div>
        
        {asset.calibration_due_on && (
          <>
            <div className="text-gray-500">Calib Due:</div>
            <div className={new Date(asset.calibration_due_on) < new Date() ? 'text-red-600 font-medium' : 'text-gray-900'}>
              {fmtDate(asset.calibration_due_on)}
            </div>
          </>
        )}
      </div>

      {/* Horizontal scrollable actions */}
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-2 min-w-max">
          <button
            onClick={() => onEdit(asset)}
            className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium"
          >
            <Edit3 size={14} /> Edit
          </button>
          <button
            onClick={() => onRetire(asset.id)}
            className="flex items-center gap-1 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-sm font-medium"
          >
            <ShieldCheck size={14} /> Retire
          </button>
          <button
            onClick={() => onPrint(asset)}
            className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium"
          >
            <Printer size={14} /> Print
          </button>
          <button
            onClick={() => onQR(asset)}
            className="flex items-center gap-1 px-3 py-1.5 bg-purple-50 text-purple-700 rounded-lg text-sm font-medium"
          >
            <QrCode size={14} /> QR
          </button>
        </div>
      </div>

      {/* Barcode/RFID if present */}
      {(asset.barcode || asset.rfid) && (
        <div className="mt-2 pt-2 border-t border-gray-100 text-xs">
          {asset.barcode && (
            <div className="flex items-center gap-1 text-gray-600">
              <span className="truncate flex-1">{prettyBarcode(asset.barcode)}</span>
              <button className="p-1 hover:bg-gray-100 rounded" onClick={() => copyToClipboard(asset.barcode)}>
                <Copy size={12} />
              </button>
            </div>
          )}
          {asset.rfid && (
            <div className="flex items-center gap-1 text-gray-600 mt-1">
              <span className="truncate flex-1">{prettyRfid(asset.rfid)}</span>
              <button className="p-1 hover:bg-gray-100 rounded" onClick={() => copyToClipboard(asset.rfid)}>
                <Copy size={12} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ----------------- Main Component ----------------- */
const AssetManagement = () => {
  const [rows, setRows] = useState([]);
  const [assetIds, setAssetIds] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [dbCategories, setDbCategories] = useState([]);
  const [form, setForm] = useState({
    id: null, asset_code: '', name: '', category_name: '', equip_type: 'Immovable',
    serial_no: '', manufacturer: '', model: '', install_date: '',
    calibration_done_on: '', calibration_due_on: '',
    plant_code: '', subplant_code: '', department_code: '', area_code: '',
    barcode: '', rfid: '', gmp_critical: false, warranty_expiry: '', status: 'Active'
  });

  const [selPlantId, setSelPlantId] = useState('');
  const [selSubplantId, setSelSubplantId] = useState('');
  const [selDepartmentId, setSelDepartmentId] = useState('');
  const [selAreaId, setSelAreaId] = useState('');

  const [plants, setPlants] = useState([]);
  const [subplants, setSubplants] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [areas, setAreas] = useState([]);
  const [lookupErrors, setLookupErrors] = useState([]);

  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  const [showSign, setShowSign] = useState(false);
  const [showMigrations, setShowMigrations] = useState(false);
  const [snack, setSnack] = useState(''); const [snackOpen, setSnackOpen] = useState(false);
  const [qrMode, setQrMode] = useState(true);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const fileRef = useRef(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');

  useEffect(() => { setQrMode(localStorage.getItem('dx_asset_label_qr') === '1'); }, []);
  useEffect(() => { localStorage.setItem('dx_asset_label_qr', qrMode ? '1' : '0'); }, [qrMode]);

  const loadCategories = async () => {
    const { data, error } = await supabase
      .from('asset_category')
      .select('id,name')
      .order('name', { ascending: true });
    if (error) {
      toast.error(`Category load failed: ${error.message}`);
      setDbCategories([]);
      return [];
    }
    setDbCategories(data || []);
    return data || [];
  };

  const categoryMap = useMemo(() => new Map(
    dbCategories
      .filter((c) => !DISALLOWED_CATEGORY_NAMES.has(String(c.name || '').toLowerCase()))
      .map((c) => [String(c.id), c.name])
  ), [dbCategories]);

  const categoryOptions = useMemo(() => {
    const raw = new Set([...(dbCategories || []).map((c) => c.name), ...FALLBACK_CATEGORIES]);
    const cleaned = Array.from(raw).filter((n) => !DISALLOWED_CATEGORY_NAMES.has(String(n || '').toLowerCase()));
    return cleaned.sort((a, b) => a.localeCompare(b));
  }, [dbCategories]);

  const normPlant = (r) => ({ id: r.id, code: r.plant_id || r.plant_code || String(r.id), name: r.description || r.name || '' });
  const normSubplant = (r) => ({ id: r.id, code: r.subplant_id || r.subplant_code || String(r.id), name: r.subplant_name || r.name || '', plant_uid: r.plant_uid ?? null });
  const normDepartment = (r) => ({ id: r.id, code: r.department_id || r.department_code || String(r.id), name: r.department_name || r.name || '', subplant_uid: r.subplant_uid ?? null });
  const normArea = (r) => ({ id: r.id, code: r.area_id || r.area_code || String(r.id), name: r.area_name || r.name || '', department_uid: r.department_uid ?? null, subplant_uid: r.subplant_uid ?? null, plant_uid: r.plant_uid ?? null });

  const loadLookups = async () => {
    const errs = [];
    try {
      const [p, sp, dp, ar] = await Promise.allSettled([
        supabase.from('plant_master').select('id,plant_id,description').order('plant_id', { ascending: true }),
        supabase.from('subplant_master').select('id,subplant_id,subplant_name,plant_uid').order('subplant_id', { ascending: true }),
        supabase.from('department_master').select('id,department_id,department_name,subplant_uid').order('department_id', { ascending: true }),
        supabase.from('area_master').select('id,area_id,area_name,department_uid,subplant_uid,plant_uid').order('area_id', { ascending: true }),
      ]);
      if (p.status === 'fulfilled' && !p.value.error) setPlants((p.value.data || []).map(normPlant));
      else { errs.push(`plant_master: ${p.value?.error?.message || p.reason?.message || 'unavailable'}`); setPlants([]); }

      if (sp.status === 'fulfilled' && !sp.value.error) setSubplants((sp.value.data || []).map(normSubplant));
      else { errs.push(`subplant_master: ${sp.value?.error?.message || sp.reason?.message || 'unavailable'}`); setSubplants([]); }

      if (dp.status === 'fulfilled' && !dp.value.error) setDepartments((dp.value.data || []).map(normDepartment));
      else { errs.push(`department_master: ${dp.value?.error?.message || dp.reason?.message || 'unavailable'}`); setDepartments([]); }

      if (ar.status === 'fulfilled' && !ar.value.error) setAreas((ar.value.data || []).map(normArea));
      else { errs.push(`area_master: ${ar.value?.error?.message || ar.reason?.message || 'unavailable'}`); setAreas([]); }
    } catch (e) { errs.push(e.message || String(e)); }
    finally { setLookupErrors(errs); }
  };

  const refreshAssets = async (freshCats = null) => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('asset')
        .select('id,asset_code,name,status,barcode,rfid,public_token,qr_token,category_uid,equip_type,serial_no,manufacturer,model,install_date,calibration_done_on,calibration_due_on,created_at,gmp_critical')
        .order('asset_code', { ascending: true })
        .limit(1000);
      if (error) { throw error; }
      const cats = Array.isArray(freshCats) ? freshCats : dbCategories;
      const localCatMap = new Map(
        (cats || [])
          .filter((c) => !DISALLOWED_CATEGORY_NAMES.has(String(c.name || '').toLowerCase()))
          .map((c) => [String(c.id), c.name])
      );
      const arr = (data || []).map((r) => ({
        ...r,
        category_name: r.category_uid ? (localCatMap.get(String(r.category_uid)) || '') : ''
      }));
      setRows(arr);
      setAssetIds(new Set(arr.map((r) => r.id)));
      setSelectedIds(new Set());
      setSnack(`✅ Loaded ${arr.length} record(s)`); setSnackOpen(true);
    } catch (e) { toast.error(e.message || 'Fetch failed'); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    (async () => {
      const cats = await loadCategories();
      await loadLookups();
      await refreshAssets(cats);
    })();
  }, []);

  useEffect(() => {
    if (!rows.length || categoryMap.size === 0) return;
    setRows((prev) => prev.map((r) => ({
      ...r,
      category_name: r.category_uid ? (categoryMap.get(String(r.category_uid)) || '') : r.category_name || ''
    })));
  }, [categoryMap]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let filteredRows = rows;
    
    if (activeFilter !== 'all') {
      filteredRows = filteredRows.filter(r => r.status?.toLowerCase() === activeFilter);
    }
    
    if (!s) { return filteredRows; }
    return filteredRows.filter((r) => [
      r.asset_code, r.name, r.category_name, r.equip_type, r.serial_no, r.manufacturer, r.model, r.barcode, r.rfid
    ].some((x) => String(x || '').toLowerCase().includes(s)));
  }, [rows, q, activeFilter]);

  const resetForm = () => {
    setForm({
      id: null, asset_code: '', name: '', category_name: '', equip_type: 'Immovable',
      serial_no: '', manufacturer: '', model: '', install_date: '',
      calibration_done_on: '', calibration_due_on: '',
      plant_code: '', subplant_code: '', department_code: '', area_code: '',
      barcode: '', rfid: '', gmp_critical: false, warranty_expiry: '', status: 'Active'
    });
    setSelPlantId(''); setSelSubplantId(''); setSelDepartmentId(''); setSelAreaId('');
  };

  const isAssetRow = (r) => assetIds.has(r.id);

  const ensureCategory = async (name) => {
    const n = (name || '').trim();
    if (!n) return null;
    if (DISALLOWED_CATEGORY_NAMES.has(n.toLowerCase())) {
      toast.error('Category cannot be "Portable" or "Immovable" — use the Type field instead.');
      return null;
    }
    const hit = dbCategories.find((c) => (c.name || '').toLowerCase() === n.toLowerCase());
    if (hit) return hit.id;

    const { data: found } = await supabase.from('asset_category').select('id,name').ilike('name', n).maybeSingle();
    if (found?.id) {
      setDbCategories((prev) => prev.some((p) => p.id === found.id) ? prev : [...prev, found]);
      return found.id;
    }
    const ins = await supabase.from('asset_category').insert([{ name: n }]).select('id,name').single();
    if (ins.error) throw ins.error;
    setDbCategories((prev) => [...prev, ins.data]);
    return ins.data.id;
  };

  const upsertAsset = async (override = null) => {
    const src = override ? { ...form, ...override } : { ...form };
    const actionText = src.id && assetIds.has(src.id) ? `Updating ${src.asset_code || '(no code)'}…` : `Saving ${src.asset_code || '(no code)'}…`;
    const successText = src.id && assetIds.has(src.id) ? `Updated ${src.asset_code || 'asset'}` : `Saved ${src.asset_code || 'asset'}`;

    await toast.promise((async () => {
      const category_uid = await ensureCategory(src.category_name);
      const plant_uid = selPlantId || null;
      const subplant_uid = selSubplantId || null;
      const department_uid = selDepartmentId || null;
      const area_uid = selAreaId || null;

      const payload = {
        asset_code: (src.asset_code || '').trim(),
        name: (src.name || '').trim(),
        category_uid: category_uid ?? null,
        serial_no: src.serial_no || null,
        manufacturer: src.manufacturer || null,
        model: src.model || null,
        install_date: src.install_date || null,
        gmp_critical: !!src.gmp_critical,
        warranty_expiry: src.warranty_expiry || null,
        status: src.status || 'Active',
        barcode: src.barcode || null,
        rfid: src.rfid || null,
        equip_type: src.equip_type || 'Immovable',
        calibration_done_on: src.calibration_done_on || null,
        calibration_due_on: src.calibration_due_on || null,
        plant_uid, subplant_uid, department_uid, area_uid
      };

      let assetId = src.id && assetIds.has(src.id) ? src.id : null;
      if (assetId) {
        const { error } = await supabase.from('asset').update(payload).eq('id', assetId);
        if (error) { throw error; }
      } else {
        const { data: exist } = await supabase.from('asset').select('id').eq('asset_code', payload.asset_code).maybeSingle();
        if (exist?.id) {
          assetId = exist.id;
          const { error } = await supabase.from('asset').update(payload).eq('id', assetId);
          if (error) { throw error; }
        } else {
          const ins = await supabase.from('asset').insert([payload]).select('id').single();
          if (ins.error) { throw ins.error; }
          assetId = ins.data.id;
        }
      }

      if (assetId) {
        const { data: tokRow } = await supabase.from('asset').select('public_token,barcode').eq('id', assetId).single();
        const tok = tokRow?.public_token; const currentBarcode = tokRow?.barcode;
        if (!currentBarcode) {
          if (PREFER_PUBLIC && tok) {
            const url = `${PUBLIC_QR_PAGE}?id=${encodeURIComponent(tok)}`;
            await supabase.from('asset').update({ barcode: url }).eq('id', assetId);
          } else {
            const url = `${APP_ORIGIN}${EQUIP_ROUTE_PREFIX}${encodeURIComponent(assetId)}`;
            await supabase.from('asset').update({ barcode: url }).eq('id', assetId);
          }
        }
      }

      await refreshAssets();
      resetForm(); setEditing(false);
    })(), { loading: actionText, success: successText, error: (e) => e?.message || 'Save failed' });
  };

  const migrateFromLegacy = async (r) => {
    const ok = confirm('This record comes from equipment_master (read-only). Import into CMMS Assets so it can be edited and tracked?');
    if (!ok) { return; }
    await upsertAsset({
      id: null,
      asset_code: r.asset_code || r.equipment_id,
      name: r.name || r.equipment_name,
      category_name: r.category_name || r.equipment_type || 'Equipment',
      equip_type: r.equipment_type || 'Immovable',
      serial_no: r.serial_no || '',
      manufacturer: r.manufacturer || '',
      model: r.model || '',
      install_date: r.install_date || null,
      calibration_done_on: r.calibration_done_on || null,
      calibration_due_on: r.calibration_due_on || null,
      plant_code: r.plant_code || '',
      subplant_code: r.subplant_code || '',
      department_code: r.department_code || '',
      area_code: r.area_code || '',
      barcode: r.barcode || '',
      rfid: r.rfid || '',
      gmp_critical: !!r.gmp_critical,
      warranty_expiry: r.warranty_expiry || '',
      status: r.status || 'Active'
    });
  };

  const retireAsset = async (id) => {
    await toast.promise((async () => {
      const { error } = await supabase.from('asset').update({ status: 'Retired' }).eq('id', id);
      if (error) { throw error; }
      await refreshAssets();
    })(), { loading: 'Retiring asset…', success: 'Asset retired', error: (e) => e?.message || 'Retire failed' });
  };

  const onImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) { return; }
    const text = await file.text();
    const [headerLine, ...lines] = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const headers = headerLine.split(',').map((h) => h.trim());
    const parsed = [];
    for (const line of lines) {
      const parts = line.split(',');
      const obj = {}; headers.forEach((h, i) => { obj[h] = parts[i] ? parts[i].trim() : ''; });
      parsed.push(obj);
    }
    await toast.promise((async () => {
      for (const r of parsed) {
        if (r.category_name && DISALLOWED_CATEGORY_NAMES.has(String(r.category_name).toLowerCase())) {
          r.category_name = '';
        }
        await upsertAsset({
          id: null,
          asset_code: r.asset_code, name: r.name, category_name: r.category_name, equip_type: r.equip_type || 'Immovable',
          serial_no: r.serial_no, manufacturer: r.manufacturer, model: r.model, install_date: r.install_date || null,
          calibration_done_on: r.calibration_done_on || null, calibration_due_on: r.calibration_due_on || null,
          plant_code: r.plant_code, subplant_code: r.subplant_code, department_code: r.department_code, area_code: r.area_code,
          barcode: r.barcode, rfid: r.rfid, gmp_critical: toBool(r.gmp_critical), warranty_expiry: r.warranty_expiry, status: r.status || 'Active'
        });
      }
      if (fileRef.current) { fileRef.current.value = ''; }
    })(), { loading: 'Importing CSV…', success: `Imported ${parsed.length} row(s)`, error: (e) => e?.message || 'CSV import failed' });
  };

  const onEditClick = async (r) => {
    if (!isAssetRow(r)) { await migrateFromLegacy(r); return; }
    const catNameRaw = r.category_name || (r.category_uid ? (categoryMap.get(String(r.category_uid)) || '') : '');
    const catName = DISALLOWED_CATEGORY_NAMES.has(String(catNameRaw).toLowerCase()) ? '' : (catNameRaw || '');
    setForm({
      id: r.id, asset_code: r.asset_code || '', name: r.name || '',
      category_name: catName,
      equip_type: r.equip_type || 'Immovable',
      serial_no: r.serial_no || '', manufacturer: r.manufacturer || '', model: r.model || '', install_date: r.install_date || '',
      calibration_done_on: r.calibration_done_on || '', calibration_due_on: r.calibration_due_on || '',
      plant_code: r.plant_code || '', subplant_code: r.subplant_code || '', department_code: r.department_code || '', area_code: r.area_code || '',
      barcode: r.barcode || '', rfid: r.rfid || '', gmp_critical: !!r.gmp_critical, warranty_expiry: r.warranty_expiry || '', status: r.status || 'Active'
    });
    setSelPlantId(r.plant_uid ? String(r.plant_uid) : '');
    setSelSubplantId(r.subplant_uid ? String(r.subplant_uid) : '');
    setSelDepartmentId(r.department_uid ? String(r.department_uid) : '');
    setSelAreaId(r.area_uid ? String(r.area_uid) : '');
    toast.success(`✏️ Editing ${r.asset_code}`);
    setEditing(true);
  };

  const allVisibleIds = useMemo(() => new Set(filtered.map((r) => r.id)), [filtered]);
  const allChecked = selectedIds.size > 0 && [...allVisibleIds].every((id) => selectedIds.has(id));
  const someChecked = selectedIds.size > 0 && !allChecked;

  const filteredSubplants = useMemo(() => {
    if (!selPlantId) return subplants;
    return subplants.filter((sp) => String(sp.plant_uid) === String(selPlantId));
  }, [subplants, selPlantId]);

  const filteredDepartments = useMemo(() => {
    if (!selSubplantId) return departments;
    return departments.filter((d) => String(d.subplant_uid) === String(selSubplantId));
  }, [departments, selSubplantId]);

  const filteredAreas = useMemo(() => {
    if (selDepartmentId) return areas.filter((a) => String(a.department_uid) === String(selDepartmentId));
    if (selSubplantId) return areas.filter((a) => a.subplant_uid != null && String(a.subplant_uid) === String(selSubplantId));
    if (selPlantId) return areas.filter((a) => a.plant_uid != null && String(a.plant_uid) === String(selPlantId));
    return areas;
  }, [areas, selDepartmentId, selSubplantId, selPlantId]);

  const onPlantChange = (plantId) => { setSelPlantId(plantId || ''); setSelSubplantId(''); setSelDepartmentId(''); setSelAreaId(''); };
  const onSubplantChange = (subplantId) => { setSelSubplantId(subplantId || ''); setSelDepartmentId(''); setSelAreaId(''); };
  const onDeptChange = (deptId) => { setSelDepartmentId(deptId || ''); setSelAreaId(''); };
  const onAreaChange = (areaId) => { setSelAreaId(areaId || ''); };

  const filterOptions = [
    { value: 'all', label: 'All Assets', icon: Home },
    { value: 'active', label: 'Active', icon: Activity },
    { value: 'out of service', label: 'Out of Service', icon: Clock },
    { value: 'retired', label: 'Retired', icon: AlertCircle }
  ];

  return (
    <div className='min-h-screen bg-gray-100'>
      <Toaster position="top-right" toastOptions={{ className: 'border-l-4 border-blue-600' }} />

      {/* Header with blue gradient */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 py-4 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <Package size={24} className="text-blue-100" />
            <h1 className="text-xl font-semibold">Asset Management</h1>
            <span className="bg-white/20 text-white text-xs px-2 py-1 rounded-full">GMP</span>
          </div>
          
          {/* Mobile menu button */}
          <button 
            className="md:hidden flex items-center gap-2 text-white/90"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <Filter size={20} />
            <span>Menu</span>
          </button>

          {/* Desktop action bar - FIXED: Improved contrast for buttons */}
          <div className="hidden md:flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search size={14} className='absolute left-3 top-2.5 text-blue-200' />
              <input
                className='bg-white border border-blue-300 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-300 w-64'
                placeholder='Search assets...'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            <Button variant='outline' onClick={() => loadLookups()} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <RefreshCw size={16} className='mr-1' />Reload
            </Button>

            <label className='inline-flex items-center gap-1 cursor-pointer bg-white text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 font-medium transition-colors'>
              <Upload size={16} /> Import
              <input ref={fileRef} type='file' accept='.csv' className='hidden' onChange={onImport} />
            </label>

            <Button variant='outline' onClick={downloadAssetTemplate} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <Download size={16} className='mr-1' />Template
            </Button>

            <label className='flex items-center gap-2 text-sm px-3 py-2 bg-white text-blue-800 rounded-lg cursor-pointer hover:bg-blue-50 font-medium transition-colors'>
              <input type='checkbox' checked={qrMode} onChange={(e) => setQrMode(e.target.checked)} className='rounded text-blue-600' />
              <QrCode size={14} /> QR
            </label>

            <Button variant='outline' onClick={() => { printAssetLabels(filtered, { useQR: qrMode }); toast.success('Opened print preview'); }} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <Printer size={16} className='mr-1' />Print
            </Button>

            <Button onClick={() => { setShowMigrations(true); }} className="bg-amber-500 hover:bg-amber-600 text-white border-0 font-medium">
              <Database size={16} className='mr-1' />Migrations
            </Button>
            
            <Button onClick={() => { resetForm(); setEditing(true); }} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 font-medium">
              <Plus size={16} className='mr-1' />New Asset
            </Button>
          </div>
        </div>

        {/* Mobile action bar - FIXED: Improved contrast for mobile buttons */}
        {mobileMenuOpen && (
          <div className="mt-4 md:hidden flex flex-col gap-3 border-t border-white/20 pt-4">
            <div className="relative">
              <Search size={14} className='absolute left-3 top-2.5 text-gray-500' />
              <input
                className='bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-900 placeholder-gray-500 w-full'
                placeholder='Search assets...'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant='outline' onClick={() => loadLookups()} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
                <RefreshCw size={14} className='mr-1' />Reload
              </Button>
              <label className='inline-flex items-center justify-center gap-1 cursor-pointer bg-white text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 font-medium'>
                <Upload size={14} /> Import
                <input ref={fileRef} type='file' accept='.csv' className='hidden' onChange={onImport} />
              </label>
              <Button variant='outline' onClick={downloadAssetTemplate} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
                <Download size={14} className='mr-1' />Template
              </Button>
              <Button variant='outline' onClick={() => { printAssetLabels(filtered, { useQR: qrMode }); }} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
                <Printer size={14} className='mr-1' />Print
              </Button>
              <Button onClick={() => { setShowMigrations(true); }} className="bg-amber-500 hover:bg-amber-600 text-white border-0 col-span-2 font-medium">
                <Database size={14} className='mr-1' />Migrations
              </Button>
              <Button onClick={() => { resetForm(); setEditing(true); }} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 col-span-2 font-medium">
                <Plus size={14} className='mr-1' />New Asset
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Filter chips */}
      <div className="px-4 sm:px-6 py-4 bg-white border-b border-gray-200">
        <div className="flex flex-wrap gap-2">
          {filterOptions.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setActiveFilter(value)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                activeFilter === value
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div className="p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Stats cards */}
          <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-xl p-3 sm:p-4 shadow-sm border border-gray-200">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Package size={18} className="text-blue-700" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">Total</div>
                  <div className="text-lg sm:text-xl font-semibold text-gray-900">{rows.length}</div>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl p-3 sm:p-4 shadow-sm border border-gray-200">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <Activity size={18} className="text-emerald-700" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">Active</div>
                  <div className="text-lg sm:text-xl font-semibold text-gray-900">
                    {rows.filter(r => r.status?.toLowerCase() === 'active').length}
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl p-3 sm:p-4 shadow-sm border border-gray-200">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-2 bg-red-100 rounded-lg">
                  <AlertCircle size={18} className="text-red-700" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">GMP Critical</div>
                  <div className="text-lg sm:text-xl font-semibold text-gray-900">
                    {rows.filter(r => r.gmp_critical).length}
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl p-3 sm:p-4 shadow-sm border border-gray-200">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-2 bg-amber-100 rounded-lg">
                  <Clock size={18} className="text-amber-700" />
                </div>
                <div>
                  <div className="text-xs text-gray-500">Due Calibration</div>
                  <div className="text-lg sm:text-xl font-semibold text-gray-900">
                    {rows.filter(r => {
                      if (!r.calibration_due_on) return false;
                      const due = new Date(r.calibration_due_on);
                      const today = new Date();
                      return due < today;
                    }).length}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Table View - Hidden on mobile */}
          <div className="hidden lg:block lg:col-span-3">
            <div className={cls('bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden', loading && 'opacity-60 pointer-events-none')}>
              {/* Table header with selection */}
              <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedIds((prev) => {
                        const ids = new Set(filtered.map((r) => r.id));
                        const everySelected = [...ids].every((id) => prev.has(id));
                        if (everySelected) { const n = new Set(prev); ids.forEach((id) => n.delete(id)); return n; }
                        const n = new Set(prev); ids.forEach((id) => n.add(id)); return n;
                      });
                    }}
                    className="text-gray-600 hover:text-gray-900"
                  >
                    {allChecked ? <CheckSquare size={18} className="text-blue-600" /> : someChecked ? <CheckSquare size={18} className="text-blue-400" /> : <Square size={18} />}
                  </button>
                  <span className="text-sm text-gray-600">
                    {selectedIds.size} selected
                  </span>
                </div>
                {selectedIds.size > 0 && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => printAssetLabels(filtered.filter(r => selectedIds.has(r.id)), { useQR: qrMode })}>
                      <Printer size={14} className="mr-1" />Print Selected
                    </Button>
                  </div>
                )}
              </div>

              {/* Desktop table */}
              <div className="overflow-x-auto">
                <table className='w-full text-sm'>
                  <thead className='bg-gray-50'>
                    <tr>
                      <th className='p-3 text-left font-medium text-gray-600 w-8'></th>
                      <th className='p-3 text-left font-medium text-gray-600'>Code</th>
                      <th className='p-3 text-left font-medium text-gray-600'>Name</th>
                      <th className='p-3 text-left font-medium text-gray-600'>Category</th>
                      <th className='p-3 text-left font-medium text-gray-600'>Type</th>
                      <th className='p-3 text-left font-medium text-gray-600'>Status</th>
                      <th className='p-3 text-left font-medium text-gray-600'>GMP</th>
                      <th className='p-3 text-left font-medium text-gray-600'>Calib Due</th>
                      <th className='p-3 text-left font-medium text-gray-600'>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {loading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <tr key={`sk-${i}`} className="animate-pulse border-t border-gray-100">
                          {Array.from({ length: 9 }).map((__, j) => (
                            <td key={j} className="p-3">
                              <div className="h-4 bg-gray-200 rounded w-20" />
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : filtered.length ? (
                      filtered.map((r) => (
                        <tr key={r.id} className='border-t border-gray-100 hover:bg-gray-50 transition-colors'>
                          <td className='p-3'>
                            <input
                              type='checkbox'
                              checked={selectedIds.has(r.id)}
                              onChange={() => {
                                setSelectedIds((prev) => { const n = new Set(prev); if (n.has(r.id)) { n.delete(r.id); } else { n.add(r.id); } return n; });
                              }}
                              className='rounded text-blue-600'
                            />
                          </td>
                          <td className='p-3 font-mono text-xs text-gray-900'>{r.asset_code}</td>
                          <td className='p-3 text-gray-900'>{r.name}</td>
                          <td className='p-3 text-gray-600'>{r.category_name || '—'}</td>
                          <td className='p-3'>
                            <span className={`px-2 py-1 rounded-full text-xs ${
                              r.equip_type === 'Portable' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                            }`}>
                              {r.equip_type || '—'}
                            </span>
                          </td>
                          <td className='p-3'><StatusBadge status={r.status} /></td>
                          <td className='p-3'><GMPBadge critical={r.gmp_critical} /></td>
                          <td className='p-3'>
                            <span className={`text-xs ${r.calibration_due_on && new Date(r.calibration_due_on) < new Date() ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                              {fmtDate(r.calibration_due_on)}
                            </span>
                          </td>
                          <td className='p-3'>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => onEditClick(r)}
                                className="p-1.5 hover:bg-blue-50 rounded-lg text-blue-600 transition-colors"
                                title="Edit"
                              >
                                <Edit3 size={16} />
                              </button>
                              <button
                                onClick={() => setShowSign(r.id)}
                                className="p-1.5 hover:bg-amber-50 rounded-lg text-amber-600 transition-colors"
                                title="Retire"
                              >
                                <ShieldCheck size={16} />
                              </button>
                              <button
                                onClick={() => { printAssetLabels([r], { useQR: qrMode }); }}
                                className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-600 transition-colors"
                                title="Print label"
                              >
                                <Printer size={16} />
                              </button>
                              <button
                                onClick={() => openQRForRow(r)}
                                className="p-1.5 hover:bg-purple-50 rounded-lg text-purple-600 transition-colors"
                                title="QR Code"
                              >
                                <QrCode size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr><td className='p-8 text-center text-gray-500' colSpan={9}>No assets found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Mobile Card View - Visible only on mobile */}
          <div className="lg:hidden lg:col-span-3">
            <div className={cls('space-y-2', loading && 'opacity-60 pointer-events-none')}>
              {/* Selection header */}
              <div className="bg-white rounded-lg p-3 border border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedIds((prev) => {
                        const ids = new Set(filtered.map((r) => r.id));
                        const everySelected = [...ids].every((id) => prev.has(id));
                        if (everySelected) { const n = new Set(prev); ids.forEach((id) => n.delete(id)); return n; }
                        const n = new Set(prev); ids.forEach((id) => n.add(id)); return n;
                      });
                    }}
                    className="text-gray-600 hover:text-gray-900"
                  >
                    {allChecked ? <CheckSquare size={18} className="text-blue-600" /> : someChecked ? <CheckSquare size={18} className="text-blue-400" /> : <Square size={18} />}
                  </button>
                  <span className="text-sm text-gray-600">{selectedIds.size} selected</span>
                </div>
                {selectedIds.size > 0 && (
                  <Button size="sm" variant="outline" onClick={() => printAssetLabels(filtered.filter(r => selectedIds.has(r.id)), { useQR: qrMode })}>
                    <Printer size={14} className="mr-1" />Print
                  </Button>
                )}
              </div>

              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="bg-white rounded-lg p-4 border border-gray-200 animate-pulse">
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                    <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                  </div>
                ))
              ) : filtered.length ? (
                filtered.map((r) => (
                  <MobileAssetCard
                    key={r.id}
                    asset={r}
                    onEdit={onEditClick}
                    onRetire={setShowSign}
                    onPrint={(asset) => printAssetLabels([asset], { useQR: qrMode })}
                    onQR={openQRForRow}
                    isSelected={selectedIds.has(r.id)}
                    onSelect={(id) => {
                      setSelectedIds((prev) => {
                        const n = new Set(prev);
                        if (n.has(id)) {
                          n.delete(id);
                        } else {
                          n.add(id);
                        }
                        return n;
                      });
                    }}
                  />
                ))
              ) : (
                <div className="bg-white rounded-lg p-8 text-center text-gray-500 border border-gray-200">
                  No assets found.
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="hidden lg:block lg:col-span-1">
            <div className="sticky top-6 bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <h3 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                <FileText size={16} className="text-blue-600" />
                Quick Actions
              </h3>
              
              <div className="space-y-3">
                <button
                  onClick={() => { resetForm(); setEditing(true); }}
                  className="w-full flex items-center gap-2 p-2 text-left text-sm text-gray-700 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <Plus size={16} className="text-blue-600" />
                  <span>Add New Asset</span>
                </button>
                
                <button
                  onClick={() => downloadAssetTemplate()}
                  className="w-full flex items-center gap-2 p-2 text-left text-sm text-gray-700 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <Download size={16} className="text-blue-600" />
                  <span>Download Template</span>
                </button>
                
                <button
                  onClick={() => { printAssetLabels(filtered, { useQR: qrMode }); }}
                  className="w-full flex items-center gap-2 p-2 text-left text-sm text-gray-700 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <Printer size={16} className="text-blue-600" />
                  <span>Print All Labels</span>
                </button>
                
                <button
                  onClick={() => setShowMigrations(true)}
                  className="w-full flex items-center gap-2 p-2 text-left text-sm text-gray-700 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <Database size={16} className="text-blue-600" />
                  <span>Migrations</span>
                </button>
              </div>

              {lookupErrors.length > 0 && (
                <div className="mt-4 p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-xs text-amber-800 font-medium mb-1">Lookup Warnings</p>
                  <p className="text-xs text-amber-600">{lookupErrors[0]}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Editor Modal */}
      {editing && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center z-40 p-4 overflow-auto'>
          <div className='bg-white rounded-xl p-6 w-full max-w-4xl shadow-2xl max-h-[90vh] overflow-auto'>
            <div className='flex items-center justify-between mb-4'>
              <h3 className='text-lg font-semibold text-gray-900'>Asset Editor</h3>
              {lookupErrors.length > 0 && (
                <div className='text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg'>
                  Lookup warnings: {lookupErrors.join(' | ')}
                </div>
              )}
            </div>

            <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Asset Code <span className="text-red-500">*</span></label>
                <IconInput icon={Tag} value={form.asset_code} onChange={(e) => setForm({ ...form, asset_code: e.target.value })} placeholder='HVAC-001' required />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Asset Name <span className="text-red-500">*</span></label>
                <IconInput icon={Package} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder='Air Handler AHU-1' required />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
                <IconSelect icon={Layers} value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })}>
                  <option value=''>Select Category</option>
                  {categoryOptions.map((c) => (<option key={c} value={c}>{c}</option>))}
                </IconSelect>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Type</label>
                <IconSelect icon={Layers} value={form.equip_type} onChange={(e) => setForm({ ...form, equip_type: e.target.value })}>
                  <option value='Immovable'>Immovable</option>
                  <option value='Portable'>Portable</option>
                </IconSelect>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Serial No.</label>
                <IconInput icon={Tag} value={form.serial_no} onChange={(e) => setForm({ ...form, serial_no: e.target.value })} placeholder='SN-123' />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Manufacturer</label>
                <IconInput icon={Package} value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} placeholder='Trane' />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Model</label>
                <IconInput icon={Package} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder='T-500' />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Install Date</label>
                <IconInput icon={CalendarCheck} type='date' value={form.install_date} onChange={(e) => setForm({ ...form, install_date: e.target.value })} />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Calibration Done</label>
                <IconInput icon={CalendarCheck} type='date' value={form.calibration_done_on} onChange={(e) => setForm({ ...form, calibration_done_on: e.target.value })} />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Calibration Due</label>
                <IconInput icon={CalendarClock} type='date' value={form.calibration_due_on} onChange={(e) => setForm({ ...form, calibration_due_on: e.target.value })} />
              </div>

              <div>
                <label className='block text-xs font-medium text-gray-700 mb-1'>Plant</label>
                <IconSelect icon={Building2} value={selPlantId} onChange={(e) => onPlantChange(e.target.value)}>
                  <option value=''>Select Plant</option>
                  {plants.map((p) => (<option key={`${p.id}`} value={p.id}>{p.code}{p.name ? ` — ${p.name}` : ''}</option>))}
                </IconSelect>
              </div>

              <div>
                <label className='block text-xs font-medium text-gray-700 mb-1'>Subplant</label>
                <IconSelect icon={Factory} value={selSubplantId} onChange={(e) => onSubplantChange(e.target.value)} disabled={!selPlantId}>
                  <option value=''>{selPlantId ? 'Select Subplant' : 'Select Plant first'}</option>
                  {filteredSubplants.map((sp) => (<option key={`${sp.id}`} value={sp.id}>{sp.code}{sp.name ? ` — ${sp.name}` : ''}</option>))}
                </IconSelect>
              </div>

              <div>
                <label className='block text-xs font-medium text-gray-700 mb-1'>Department</label>
                <IconSelect icon={Briefcase} value={selDepartmentId} onChange={(e) => onDeptChange(e.target.value)} disabled={!selSubplantId}>
                  <option value=''>{selSubplantId ? 'Select Department' : 'Select Subplant first'}</option>
                  {filteredDepartments.map((d) => (<option key={`${d.id}`} value={d.id}>{d.code}{d.name ? ` — ${d.name}` : ''}</option>))}
                </IconSelect>
              </div>

              <div>
                <label className='block text-xs font-medium text-gray-700 mb-1'>Area</label>
                <IconSelect icon={Grid3X3} value={selAreaId} onChange={(e) => onAreaChange(e.target.value)} disabled={!selDepartmentId}>
                  <option value=''>{selDepartmentId ? 'Select Area' : 'Select Department first'}</option>
                  {filteredAreas.map((a) => (<option key={`${a.id}`} value={a.id}>{a.code}{a.name ? ` — ${a.name}` : ''}</option>))}
                </IconSelect>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Barcode</label>
                <IconInput icon={Tag} value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder='(auto if blank)' />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">RFID</label>
                <IconInput icon={QrCode} value={form.rfid} onChange={(e) => setForm({ ...form, rfid: e.target.value })} placeholder='' />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Warranty Expiry</label>
                <IconInput icon={CalendarClock} type='date' value={form.warranty_expiry} onChange={(e) => setForm({ ...form, warranty_expiry: e.target.value })} />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                <IconSelect icon={Layers} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option>Active</option>
                  <option>Out of Service</option>
                  <option>Retired</option>
                </IconSelect>
              </div>

              <div className='flex items-center gap-2 sm:col-span-2 lg:col-span-3'>
                <label className='flex items-center gap-2 text-sm'>
                  <input
                    type='checkbox'
                    checked={!!form.gmp_critical}
                    onChange={(e) => setForm({ ...form, gmp_critical: e.target.checked })}
                    className='rounded text-blue-600'
                  />
                  <span className="text-gray-700">GMP Critical (affects risk & PM)</span>
                </label>
              </div>
            </div>

            <div className='mt-6 flex justify-between items-center'>
              <div className='text-xs text-gray-500'>
                {lookupErrors.length > 0 ? 'Using fallback lists where master tables are unavailable.' : ''}
              </div>
              <div className='flex gap-2'>
                <Button variant='outline' onClick={() => { setEditing(false); resetForm(); }}>Cancel</Button>
                <Button onClick={() => upsertAsset()} className="bg-blue-600 hover:bg-blue-700">
                  <Save size={16} className='mr-1' />Save Asset
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ESignModal open={!!showSign} onClose={() => setShowSign(false)} recordTable='asset' recordId={showSign || ''} action='Retire Asset' onSigned={() => retireAsset(showSign)} />

      <MigrationsPanel
        open={showMigrations}
        onClose={() => setShowMigrations(false)}
        setSnack={setSnack}
        setSnackOpen={setSnackOpen}
        refreshAssets={refreshAssets}
        selectedAssetCodes={new Set()}
      />

      <Snackbar open={snackOpen} message={snack} onClose={() => setSnackOpen(false)} />
    </div>
  );
};

export default AssetManagement;