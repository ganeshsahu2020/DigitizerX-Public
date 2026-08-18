// PMScheduler.jsx — DigitizerX
// - Centered, non-overlapping tables (table-fixed + colgroup + truncate)
// - Asset dropdown in New Assignment
// - Work Order: user must set a token before Save/Submit
//   • type any code -> UUIDv5(token) stored in work_order_uid
//   • click Auto -> UUIDv4 stored in work_order_uid
// - Human-readable WO placeholder + summary text
// - Actions visible; Edit icon shown
// - Print Label: QR encodes FULL PM payload; window never blank; logo shown

import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
  Plus,
  Save,
  Edit3,
  CalendarDays,
  Search,
  Upload,
  FileDown,
  Printer,
  Download,
  Filter,
  Edit,
  ChevronDown,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  RefreshCw,
  Tag,
  Layers,
  FileText,
  Wrench,
  Settings,
  BarChart3,
  Home,
  Activity,
  CheckCircle,
  Shield,
  Info,
  X
} from 'lucide-react';

import { supabase } from '../../../utils/supabaseClient';
import Button from '../../ui/button';
import logo from '../../../assets/logo.png';

/* ---------- GMP Styled Components ---------- */
const GMPBadge = ({ children }) => (
  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
    {children}
  </span>
);

const StatusBadge = ({ status }) => {
  const s = (status || '').toLowerCase();
  const config = {
    planned: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', icon: Clock },
    issued: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', icon: AlertCircle },
    done: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', icon: CheckCircle },
    verified: { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', icon: CheckCircle2 },
    canceled: { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200', icon: XCircle }
  };
  const { bg, text, border, icon: Icon } = config[s] || config.planned;
  
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${bg} ${text} ${border}`}>
      <Icon size={12} />
      {status}
    </span>
  );
};

const RiskBadge = ({ level }) => {
  const config = {
    Low: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
    Medium: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
    High: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' }
  };
  const { bg, text, border } = config[level] || config.Medium;
  
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${bg} ${text} ${border}`}>
      {level}
    </span>
  );
};

/* ---------- utils ---------- */
const downloadText = (filename, text, mime = 'text/csv') => {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const csvLine = (arr) =>
  arr
    .map((v) => String(v ?? '').replace(/"/g, '""'))
    .map((v) => (/[,\"\n]/.test(v) ? `"${v}"` : v))
    .join(',');

const downloadPMAssignTemplate = () => {
  const headers = ['asset_code', 'template_name', 'frequency_code', 'next_due_date', 'notes'];
  const sample = ['AHU-01', 'HVAC Filter Change', '6M', '2025-09-01', 'EU Annex 1 risk-based'];
  const csv = [csvLine(headers), csvLine(sample)].join('\n');
  downloadText('pm_assignments_template.csv', csv);
};

const fmtDate = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.toISOString().slice(0, 10);
};

const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const shortId = (u) => (u ? String(u).slice(0, 8) + '…' : '-');

/* ---------- UUID helpers (deterministic v5 for typed WO codes) ---------- */
// RFC4122 DNS namespace (stable constant)
const NS_DNS = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
const enc = new TextEncoder();
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const parseUUID = (u) => {
  const s = u.replace(/-/g, '');
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};
const unparseUUID = (b) => {
  const s = hex(b);
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
};
const isUUID = (v) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v || ''));
const uuidFromText = async (text) => {
  if (!text) {
    return null;
  }
  if (isUUID(text)) {
    return text.toLowerCase();
  }
  const ns = parseUUID(NS_DNS);
  const name = enc.encode(String(text));
  const buf = new Uint8Array(ns.length + name.length);
  buf.set(ns, 0);
  buf.set(name, ns.length);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', buf));
  const out = hash.slice(0, 16);
  out[6] = (out[6] & 0x0f) | 0x50; // version 5
  out[8] = (out[8] & 0x3f) | 0x80; // RFC4122 variant
  return unparseUUID(out);
};

/* ---------- Human-readable Work Order number (display only) ---------- */
const hrWO = (u) => {
  if (!u || !isUUID(u)) {
    return '-';
  }
  const n = parseInt(String(u).replace(/-/g, '').slice(0, 8), 16);
  return 'WO-' + n.toString(36).toUpperCase().padStart(5, '0');
};

/* ---------- Skeleton Loader ---------- */
const SkeletonBlock = ({ rows = 3, cols = 4 }) => {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-2">
          {Array.from({ length: cols }).map((_, j) => (
            <div key={j} className="h-8 bg-gray-200 rounded flex-1 animate-pulse" />
          ))}
        </div>
      ))}
    </div>
  );
};

/* ---------- Mobile Card Component ---------- */
const MobileAssignmentCard = ({ assignment }) => {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2 shadow-sm">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <Wrench size={16} className="text-blue-600" />
          <span className="font-mono text-xs font-medium text-gray-900">{assignment.asset_code}</span>
        </div>
        <span className="text-xs text-gray-500">{assignment.next_due_date}</span>
      </div>
      <h3 className="font-medium text-gray-900 text-sm mb-1">{assignment.asset_name}</h3>
      <p className="text-xs text-gray-600 mb-2">{assignment.template_name}</p>
    </div>
  );
};

const MobileActivityCard = ({ activity, onAction }) => {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2 shadow-sm">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <CalendarDays size={16} className="text-blue-600" />
          <span className="text-xs text-gray-500">{activity.scheduled_for}</span>
        </div>
        <StatusBadge status={activity.status} />
      </div>
      <h3 className="font-medium text-gray-900 text-sm mb-1">{activity.template_name}</h3>
      <p className="text-xs text-gray-600 mb-2">{activity.asset_code} — {activity.asset_name}</p>
      
      {/* Work Order Section */}
      <div className="bg-gray-50 rounded-lg p-2 mb-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-gray-500">Work Order:</span>
          {activity.work_order_uid && (
            <span className="text-xs font-mono text-gray-700">{hrWO(activity.work_order_uid)}</span>
          )}
        </div>
        <div className="flex gap-1">
          <input
            className="flex-1 border border-gray-300 rounded-lg px-2 py-1 text-xs bg-white focus:ring-2 focus:ring-blue-500"
            placeholder="WO code"
            value={onAction.woInput[activity.occurrence_uid] || ''}
            onChange={(e) => onAction.setWoInput(activity.occurrence_uid, e.target.value)}
          />
          <Button size="sm" variant="outline" onClick={() => onAction.setWorkOrder(activity, 'typed')} className="px-2 border-gray-300">
            Set
          </Button>
          <Button size="sm" variant="outline" onClick={() => onAction.setWorkOrder(activity, 'auto')} className="px-2 border-gray-300">
            Auto
          </Button>
        </div>
      </div>

      {/* Action Buttons - Horizontal Scroll */}
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-2 min-w-max">
          {!activity.done_by_uid && activity.status !== 'Canceled' && (
            <Button
              size="sm"
              disabled={onAction.busy[activity.occurrence_uid] || !activity.work_order_uid}
              onClick={() => onAction.markDone(activity)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 text-xs"
            >
              {onAction.busy[activity.occurrence_uid] ? '...' : 'Save'}
            </Button>
          )}
          {activity.status === 'Done' && !activity.verified_by_uid && (
            <Button
              size="sm"
              variant="outline"
              disabled={onAction.busy[activity.occurrence_uid] || !activity.work_order_uid}
              onClick={() => onAction.verifyDone(activity)}
              className="border-blue-300 text-blue-700 px-3 py-1 text-xs"
            >
              {onAction.busy[activity.occurrence_uid] ? '...' : 'Submit'}
            </Button>
          )}
          {activity.status === 'Verified' && (
            <Button size="sm" variant="outline" onClick={() => onAction.printLabel(activity)} className="border-gray-300 px-3 py-1 text-xs">
              <Printer size={14} className="mr-1" />Label
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => onAction.openEdit(activity)} className="text-gray-600 px-3 py-1 text-xs">
            <Edit size={14} />
          </Button>
        </div>
      </div>

      {/* Done/Verified Info */}
      <div className="mt-2 pt-2 border-t border-gray-100 grid grid-cols-2 gap-1 text-xs">
        {activity.done_by_uid && (
          <div>
            <span className="text-gray-500">Done: </span>
            <span className="text-gray-700">{onAction.nameFor(activity.done_by_uid)}</span>
          </div>
        )}
        {activity.verified_by_uid && (
          <div>
            <span className="text-gray-500">Verified: </span>
            <span className="text-gray-700">{onAction.nameFor(activity.verified_by_uid)}</span>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- component ---------- */
const PMScheduler = () => {
  /* data state */
  const [templates, setTemplates] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [assets, setAssets] = useState([]);
  const [activity, setActivity] = useState([]);

  /* ui state */
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState(new Set(['Planned', 'Issued', 'Done', 'Verified', 'Canceled']));
  const [groupByAsset, setGroupByAsset] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editingA, setEditingA] = useState(false);
  const [conflicts, setConflicts] = useState([]);
  const [busy, setBusy] = useState({});
  const fileRef = useRef(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  /* forms */
  const [form, setForm] = useState({
    id: null,
    name: '',
    description: '',
    method: '',
    frequency_code: '6M',
    risk_level: 'Medium',
    doc_url: '',
    active: true,
  });
  const [aForm, setAForm] = useState({
    id: null,
    asset_code: '',
    template_uid: '',
    next_due_date: '',
    notes: '',
    plant_code: '',
  });

  /* date range: last 90d..today */
  const today = fmtDate(new Date());
  const [startDate, setStartDate] = useState(fmtDate(addDays(new Date(), -90)));
  const [endDate, setEndDate] = useState(today);

  /* user + names */
  const [user, setUser] = useState(null);
  const [userBook, setUserBook] = useState({}); // auth_uid -> display name
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data?.user || null);
    });
  }, []);
  
  const nameFor = (uid) => {
    if (!uid) {
      return '-';
    }
    return userBook[uid] || shortId(uid);
  };

  /* work-order UI cache (per-row input) */
  const [woInput, setWoInput] = useState({}); // occurrence_uid -> typed code

  const updateWoInput = (uid, value) => {
    setWoInput((prev) => ({ ...prev, [uid]: value }));
  };

  /* fetches */
  const fetchStatic = async () => {
    const t = await supabase.from('pm_template').select('*').order('name');
    if (!t.error) {
      setTemplates(t.data || []);
    }
    const a = await supabase.from('asset').select('asset_code,name').order('asset_code');
    if (!a.error) {
      setAssets(a.data || []);
    }
    const asg = await supabase.from('vw_pm_due_next').select('*').order('next_due_date');
    if (!asg.error) {
      setAssignments(asg.data || []);
    }
    const um = await supabase.from('user_management').select('auth_uid,first_name,last_name,email');
    if (!um.error) {
      const m = {};
      for (const r of um.data || []) {
        const d =
          [r.first_name, r.last_name].filter(Boolean).join(' ').trim() ||
          r.email ||
          shortId(r.auth_uid);
        if (r.auth_uid) {
          m[r.auth_uid] = d;
        }
      }
      setUserBook(m);
    }
  };
  
  const fetchActivity = async () => {
    const q = await supabase
      .from('vw_pm_activity')
      .select('*')
      .gte('scheduled_for', startDate)
      .lte('scheduled_for', endDate)
      .order('scheduled_for', { ascending: false });
    if (!q.error) {
      setActivity(q.data || []);
    } else {
      setActivity([]);
    }
  };
  
  useEffect(() => {
    fetchStatic();
  }, []);
  
  useEffect(() => {
    fetchActivity();
  }, [startDate, endDate]);

  /* filters & grouping */
  const filteredAssigns = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) {
      return assignments;
    }
    return assignments.filter((r) =>
      [r.asset_code, r.asset_name, r.template_name]
        .some((x) => String(x || '').toLowerCase().includes(s)),
    );
  }, [assignments, q]);
  
  const filteredActivity = useMemo(() => {
    return activity.filter((r) => statusFilter.has(r.status));
  }, [activity, statusFilter]);
  
  const groupedActivity = useMemo(() => {
    if (!groupByAsset) {
      return [];
    }
    const map = new Map();
    for (const r of filteredActivity) {
      const k = `${r.asset_code} — ${r.asset_name}`;
      if (!map.has(k)) {
        map.set(k, []);
      }
      map.get(k).push(r);
    }
    return Array.from(map.entries()).map(([key, rows]) => ({ key, rows }));
  }, [filteredActivity, groupByAsset]);
  
  const toggleStatus = (k) => {
    const next = new Set(statusFilter);
    if (next.has(k)) {
      next.delete(k);
    } else {
      next.add(k);
    }
    setStatusFilter(next);
  };
  
  const setPreset = (preset) => {
    const now = new Date();
    if (preset === '30d') {
      setStartDate(fmtDate(addDays(now, -30)));
      setEndDate(fmtDate(now));
    }
    if (preset === '90d') {
      setStartDate(fmtDate(addDays(now, -90)));
      setEndDate(fmtDate(now));
    }
    if (preset === 'year') {
      const y = new Date(now.getFullYear(), 0, 1);
      setStartDate(fmtDate(y));
      setEndDate(fmtDate(now));
    }
    if (preset === 'all') {
      setStartDate('1900-01-01');
      setEndDate('2999-12-31');
    }
  };

  /* template save */
  const saveTemplate = async () => {
    if (!form.name.trim()) {
      alert('Name required');
      return;
    }
    if (form.id) {
      const { error } = await supabase
        .from('pm_template')
        .update({
          name: form.name,
          description: form.description,
          method: form.method,
          frequency_code: form.frequency_code,
          risk_level: form.risk_level,
          doc_url: form.doc_url,
          active: !!form.active,
        })
        .eq('id', form.id);
      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('pm_template').insert([
        {
          name: form.name,
          description: form.description,
          method: form.method,
          frequency_code: form.frequency_code,
          risk_level: form.risk_level,
          doc_url: form.doc_url,
          active: !!form.active,
        },
      ]);
      if (error) {
        alert(error.message);
        return;
      }
    }
    setEditing(false);
    setForm({
      id: null,
      name: '',
      description: '',
      method: '',
      frequency_code: '6M',
      risk_level: 'Medium',
      doc_url: '',
      active: true,
    });
    fetchStatic();
  };

  /* assignment save */
  const saveAssignment = async () => {
    try {
      if (!aForm.asset_code) {
        throw new Error('Select an asset');
      }
      if (!aForm.template_uid) {
        throw new Error('Select a template');
      }
      if (!aForm.next_due_date) {
        throw new Error('Pick next due date');
      }
      const a = await supabase
        .from('asset')
        .select('id,plant_uid')
        .eq('asset_code', aForm.asset_code)
        .maybeSingle();
      if (a.error) {
        throw a.error;
      }
      if (!a.data) {
        throw new Error('Asset not found');
      }
      const payload = {
        asset_uid: a.data.id,
        template_uid: aForm.template_uid,
        next_due_date: aForm.next_due_date,
        notes: aForm.notes || '',
        plant_uid: a.data.plant_uid,
        active: true,
      };
      if (aForm.id) {
        const u = await supabase.from('pm_assignment').update(payload).eq('id', aForm.id);
        if (u.error) {
          throw u.error;
        }
      } else {
        const i = await supabase.from('pm_assignment').insert([payload]);
        if (i.error) {
          throw i.error;
        }
      }
      setEditingA(false);
      setAForm({
        id: null,
        asset_code: '',
        template_uid: '',
        next_due_date: '',
        notes: '',
        plant_code: '',
      });
      fetchStatic();
      fetchActivity();
    } catch (e) {
      alert(e.message);
    }
  };

  /* CSV import (unchanged) */
  const parseCSV = (text) => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) {
      return [];
    }
    const headers = lines[0].split(',').map((h) => h.trim());
    return lines.slice(1).map((line) => {
      const cols = line.split(',');
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = cols[i] ? cols[i].trim() : '';
      });
      return obj;
    });
  };
  
  const importAssignments = async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    const rows = parseCSV(text);
    const conf = [];
    for (const r of rows) {
      try {
        const a = await supabase
          .from('asset')
          .select('id,plant_uid')
          .eq('asset_code', r.asset_code)
          .maybeSingle();
        if (a.error) {
          throw a.error;
        }
        if (!a.data) {
          conf.push({ type: 'asset_missing', asset_code: r.asset_code, template_name: r.template_name });
          continue;
        }
        let template_uid = null;
        if (r.template_name) {
          const t = await supabase.from('pm_template').select('id').eq('name', r.template_name).maybeSingle();
          if (t.data?.id) {
            template_uid = t.data.id;
          } else {
            const ins = await supabase
              .from('pm_template')
              .insert([
                {
                  name: r.template_name,
                  frequency_code: r.frequency_code || '6M',
                  risk_level: 'Medium',
                  active: true,
                },
              ])
              .select('id')
              .single();
            if (ins.error) {
              throw ins.error;
            }
            template_uid = ins.data.id;
          }
        }
        if (!template_uid) {
          conf.push({ type: 'template_missing', asset_code: r.asset_code, template_name: r.template_name });
          continue;
        }
        const payload = {
          asset_uid: a.data.id,
          template_uid,
          next_due_date: r.next_due_date || null,
          notes: r.notes || '',
          plant_uid: a.data.plant_uid,
          active: true,
        };
        const exist = await supabase
          .from('pm_assignment')
          .select('id')
          .eq('asset_uid', payload.asset_uid)
          .eq('template_uid', payload.template_uid)
          .maybeSingle();
        if (exist.data?.id) {
          const u = await supabase.from('pm_assignment').update(payload).eq('id', exist.data.id);
          if (u.error) {
            throw u.error;
          }
        } else {
          const i = await supabase.from('pm_assignment').insert([payload]);
          if (i.error) {
            throw i.error;
          }
        }
      } catch (err) {
        conf.push({ type: 'error', asset_code: r.asset_code, template_name: r.template_name, error: err.message });
      }
    }
    setConflicts(conf);
    if (conf.length) {
      alert(`Imported with ${conf.length} issues. Use "Export Conflicts".`);
    }
    if (fileRef.current) {
      fileRef.current.value = '';
    }
    fetchStatic();
    fetchActivity();
  };
  
  const exportConflictsCSV = () => {
    if (!conflicts.length) {
      alert('No conflicts');
      return;
    }
    const headers = Object.keys(conflicts[0]);
    const lines = [headers.join(',')].concat(
      conflicts.map((r) => headers.map((h) => String(r[h] ?? '').replace(/,/g, ';')).join(',')),
    );
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pm_assignments_conflicts.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  
  const printConflicts = () => {
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) {
      return;
    }
    const now = new Date().toLocaleString();
    const rows = conflicts
      .map(
        (c) =>
          `      <tr><td>${c.type || ''}</td><td>${c.asset_code || ''}</td><td>${c.template_name || ''}</td><td>${(c.error || '').replace(/</g, '&lt;')}</td></tr>
    `,
      )
      .join('');
    win.document.write(`      <html><head><title>PM Assignment Conflicts</title>
      <style>body{font-family:Arial;padding:16px} th,td{border:1px solid #ccc;padding:6px} table{width:100%;border-collapse:collapse} th{background:#f4f4f4}</style>
      </head><body>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px"><img src="${logo}" style="height:40px"/><div><b>DigitizerX – PM Assignment Conflicts</b><div style="font-size:12px;color:#555">Generated ${now}</div></div></div>
      <table><thead><tr><th>Type</th><th>Asset Code</th><th>Template</th><th>Error</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No conflicts</td></tr>'}</tbody></table>
      <script>window.onload=()=>window.print();</script>
      </body></html>
    `);
    win.document.close();
  };

  /* ---------- Work Order helpers ---------- */
  const setWorkOrder = async (r, mode) => {
    try {
      setBusy((b) => ({ ...b, [r.occurrence_uid]: true }));
      let token = null;
      if (mode === 'auto') {
        token = crypto.randomUUID();
      } else {
        const raw = (woInput[r.occurrence_uid] || '').trim();
        if (!raw) {
          alert('Enter WO code or use Auto');
          return;
        }
        token = await uuidFromText(raw);
      }
      const up = await supabase.from('pm_occurrence').update({ work_order_uid: token }).eq('id', r.occurrence_uid);
      if (up.error) {
        throw up.error;
      }
      await fetchActivity();
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setBusy((b) => ({ ...b, [r.occurrence_uid]: false }));
    }
  };

  /* ---------- actions (RPC first, fallback) ---------- */
  const markDone = async (occ) => {
    if (!occ.work_order_uid) {
      alert('Set Work Order first');
      return;
    }
    try {
      setBusy((b) => ({ ...b, [occ.occurrence_uid]: true }));
      let res = await supabase.rpc('pm_mark_done', { p_occurrence_id: occ.occurrence_uid });
      if (res.error) {
        const me = await supabase.auth.getUser();
        const uid = me?.data?.user?.id;
        if (!uid) {
          throw res.error;
        }
        const up = await supabase
          .from('pm_occurrence')
          .update({
            status: 'Done',
            done_by_uid: uid,
            done_at: new Date().toISOString(),
          })
          .eq('id', occ.occurrence_uid);
        if (up.error) {
          throw res.error;
        }
      }
      await fetchActivity();
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setBusy((b) => ({ ...b, [occ.occurrence_uid]: false }));
    }
  };
  
  const verifyDone = async (occ) => {
    if (!occ.work_order_uid) {
      alert('Set Work Order first');
      return;
    }
    try {
      setBusy((b) => ({ ...b, [occ.occurrence_uid]: true }));
      let res = await supabase.rpc('pm_verify_done', { p_occurrence_id: occ.occurrence_uid });
      if (res.error) {
        const me = await supabase.auth.getUser();
        const uid = me?.data?.user?.id;
        if (!uid) {
          throw res.error;
        }
        const up = await supabase
          .from('pm_occurrence')
          .update({
            status: 'Verified',
            verified_by_uid: uid,
            verified_at: new Date().toISOString(),
          })
          .eq('id', occ.occurrence_uid)
          .in('status', ['Done', 'Verified']);
        if (up.error) {
          throw res.error;
        }
      }
      await fetchActivity();
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setBusy((b) => ({ ...b, [occ.occurrence_uid]: false }));
    }
  };
  
  const adminEdit = async (occ, updates) => {
    try {
      setBusy((b) => ({ ...b, [occ.occurrence_uid]: true }));
      let res = await supabase.rpc('pm_admin_upsert_occurrence', {
        p_occurrence_id: occ.occurrence_uid,
        p_scheduled_for: updates.scheduled_for || null,
        p_status: updates.status || null,
        p_work_order_uid: updates.work_order_uid || null,
      });
      if (res.error) {
        const up = await supabase
          .from('pm_occurrence')
          .update({
            scheduled_for: updates.scheduled_for ?? occ.scheduled_for,
            status: updates.status ?? occ.status,
            work_order_uid: updates.work_order_uid ?? occ.work_order_uid,
          })
          .eq('id', occ.occurrence_uid);
        if (up.error) {
          throw res.error;
        }
      }
      await fetchActivity();
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setBusy((b) => ({ ...b, [occ.occurrence_uid]: false }));
    }
  };

  /* label print: QR encodes FULL PM payload (failsafe writes to the window even on error) */
  const printLabel = async (occ) => {
    try {
      // fetch label data (extended view first, fallback view second)
      let sel = await supabase
        .from('vw_pm_label_ext')
        .select('*')
        .eq('occurrence_uid', occ.occurrence_uid)
        .maybeSingle();
      let data = sel.data;
      if (sel.error || !data) {
        const alt = await supabase
          .from('vw_pm_label')
          .select('*')
          .eq('occurrence_uid', occ.occurrence_uid)
          .maybeSingle();
        if (alt.error || !alt.data) {
          throw new Error(sel.error?.message || alt.error?.message || 'Label data not found');
        }
        data = alt.data;
      }
      const payload = {
        wo: data.work_order_uid || occ.work_order_uid,
        asset: { code: data.asset_code || occ.asset_code, name: data.asset_name || occ.asset_name },
        template: data.template_name || occ.template_name,
        freq: data.frequency_code || null,
        scheduled: data.scheduled_for || occ.scheduled_for || null,
        status: data.status || occ.status || null,
        done_by: data.done_by_name || null,
        done_at: data.done_at || null,
        verified_by: data.verified_by_name || null,
        verified_at: data.verified_at || null,
        sop: data.doc_url || null,
      };
      if (!payload.wo) {
        throw new Error('Work Order token missing');
      }
      // QR as DataURL (local lib first, public fallback)
      let qrDataUrl = null;
      try {
        const QR = await import('qrcode');
        qrDataUrl = await QR.toDataURL(JSON.stringify(payload), { margin: 1, width: 180 });
      } catch (_) {
        qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
          JSON.stringify(payload),
        )}`;
      }
      const now = new Date().toLocaleString();
      const hr = (() => {
        const n = parseInt(String(payload.wo).replace(/-/g, '').slice(0, 8), 16);
        return 'WO-' + n.toString(36).toUpperCase().padStart(5, '0');
      })();
      const html = `      <html><head><title>PM Label</title>
      <style>
        @page{margin:12mm}
        body{font-family:Inter,Arial,sans-serif;padding:16px; background: #f8fafc;}
        .card{width:430px;border:1px solid #e2e8f0;border-radius:12px;padding:12px;margin:0 auto; background: white; box-shadow: 0 2px 8px rgba(0,0,0,0.05);}
        .head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
        .title{font-weight:700; color: #0f172a;}
        .row{display:flex;justify-content:space-between;font-size:12px;margin:2px 0}
        .k{color:#64748b}
        .gmp-badge{background: #2563eb; color: white; font-size: 10px; padding: 2px 8px; border-radius: 999px; display: inline-block; margin-left: 8px;}
        @media print{body{padding:0}.card{box-shadow:none;border-color:#cbd5e1}}
      </style></head><body>
        <div class="card">
          <div class="head">
            <img src="${logo}" style="height:28px"/>
            <div>
              <div class="title">${payload.asset.name || ''} <span class="gmp-badge">GMP</span></div>
              <div class="k">ID: ${payload.asset.code || ''}</div>
            </div>
          </div>
          <div class="row"><div class="k">Template</div><div>${payload.template || ''}</div></div>
          ${payload.freq ? `<div class="row"><div class="k">Frequency</div><div>${payload.freq}</div></div>` : ''}
          ${payload.sop ? `<div class="row"><div class="k">SOP</div><div><a href="${payload.sop}" target="_blank" style="color: #2563eb;">View</a></div></div>` : ''}
          <div class="row"><div class="k">Scheduled</div><div>${payload.scheduled || ''}</div></div>
          <div class="row"><div class="k">Status</div><div><span style="background: #e2e8f0; padding: 2px 8px; border-radius: 999px;">${payload.status || ''}</span></div></div>
          <div class="row"><div class="k">Work Order</div><div>${hr} <span style="color:#94a3b8">(${payload.wo.slice(0,8)}…)</span></div></div>
          ${payload.done_by ? `<div class="row"><div class="k">Done By</div><div>${payload.done_by}${
            payload.done_at ? ' @ ' + new Date(payload.done_at).toLocaleString() : ''
          }</div></div>` : ''}
          ${payload.verified_by ? `<div class="row"><div class="k">Verified By</div><div>${payload.verified_by}${
            payload.verified_at ? ' @ ' + new Date(payload.verified_at).toLocaleString() : ''
          }</div></div>` : ''}
          <div style="display:flex;gap:16px;align-items:center;margin-top:8px; padding-top: 8px; border-top: 1px solid #e2e8f0;">
            <img src="${qrDataUrl}" alt="QR" style="width: 100px; height: 100px;"/>
            <div style="font-size:11px;color:#64748b">Scan for full PM payload</div>
          </div>
          <div class="row" style="margin-top:6px"><div class="k">Printed</div><div>${now}</div></div>
        </div>
        <script>window.onload=()=>setTimeout(()=>window.print(),100);</script>
      </body></html>`;
      // hidden iframe → print dialog (no popup/new tab)
      const frame = document.createElement('iframe');
      frame.style.position = 'fixed';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.width = '0';
      frame.style.height = '0';
      frame.style.border = '0';
      document.body.appendChild(frame);
      const doc = frame.contentWindow?.document;
      doc.open();
      doc.write(html);
      doc.close();
      frame.onload = () => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } finally {
          setTimeout(() => document.body.removeChild(frame), 1200);
        }
      };
    } catch (err) {
      console.error('Label error:', err);
      alert('Label generation failed: ' + (err?.message || String(err)));
    }
  };

  /* Admin edit modal */
  const [editRow, setEditRow] = useState(null);
  const [editData, setEditData] = useState({ scheduled_for: '', status: '', work_order_uid: '' });
  const openEdit = (r) => {
    setEditRow(r);
    setEditData({
      scheduled_for: r.scheduled_for || '',
      status: r.status || '',
      work_order_uid: r.work_order_uid || '',
    });
  };
  const saveEdit = async () => {
    await adminEdit(editRow, editData);
    setEditRow(null);
  };

  const filterOptions = [
    { value: 'Planned', label: 'Planned', icon: Clock },
    { value: 'Issued', label: 'Issued', icon: AlertCircle },
    { value: 'Done', label: 'Done', icon: CheckCircle },
    { value: 'Verified', label: 'Verified', icon: CheckCircle2 },
    { value: 'Canceled', label: 'Canceled', icon: XCircle }
  ];

  /* ---------- render ---------- */
  return (
    <div className="min-h-screen bg-gray-100">
      <Toaster position="top-right" toastOptions={{ className: 'border-l-4 border-blue-600' }} />

      {/* Header with blue gradient */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 py-4 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarDays size={24} className="text-blue-100" />
            <h1 className="text-xl font-semibold">PM Scheduler</h1>
            <GMPBadge>GMP</GMPBadge>
          </div>

          {/* Mobile menu button */}
          <button
            className="md:hidden flex items-center gap-2 text-white/90"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <Filter size={20} />
            <span>Menu</span>
          </button>

          {/* Desktop action bar */}
          <div className="hidden md:flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search size={14} className='absolute left-3 top-2.5 text-gray-500' />
              <input
                className='bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 w-64'
                placeholder='Search assets/templates'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            <label className='inline-flex items-center gap-1 cursor-pointer bg-white text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 font-medium transition-colors border border-white'>
              <Upload size={16} /> Import
              <input ref={fileRef} type='file' accept='.csv' className='hidden' onChange={importAssignments} />
            </label>

            <Button variant='outline' onClick={downloadPMAssignTemplate} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <Download size={16} className='mr-1' />Template
            </Button>

            <Button onClick={exportConflictsCSV} variant='outline' className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <FileDown size={16} className='mr-1' />Export Conflicts
            </Button>

            <Button onClick={printConflicts} variant='outline' className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <Printer size={16} className='mr-1' />Print
            </Button>

            <Button onClick={() => setEditingA(true)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 font-medium">
              <Plus size={16} className='mr-1' />New Assignment
            </Button>

            <Button onClick={() => setEditing(true)} variant='outline' className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <Plus size={16} className='mr-1' />New Template
            </Button>
          </div>
        </div>

        {/* Mobile action bar */}
        {mobileMenuOpen && (
          <div className="mt-4 md:hidden flex flex-col gap-3 border-t border-white/20 pt-4">
            <div className="relative">
              <Search size={14} className='absolute left-3 top-2.5 text-gray-500' />
              <input
                className='bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-900 placeholder-gray-500 w-full'
                placeholder='Search assets/templates'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className='inline-flex items-center justify-center gap-1 cursor-pointer bg-white text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 font-medium'>
                <Upload size={14} /> Import
                <input ref={fileRef} type='file' accept='.csv' className='hidden' onChange={importAssignments} />
              </label>
              <Button variant='outline' onClick={downloadPMAssignTemplate} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
                <Download size={14} />Template
              </Button>
              <Button onClick={exportConflictsCSV} variant='outline' className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
                <FileDown size={14} />Export
              </Button>
              <Button onClick={printConflicts} variant='outline' className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
                <Printer size={14} />Print
              </Button>
              <Button onClick={() => setEditingA(true)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 col-span-2">
                <Plus size={14} />New Assignment
              </Button>
              <Button onClick={() => setEditing(true)} variant='outline' className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium col-span-2">
                <Plus size={14} />New Template
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="p-4 sm:p-6">
        {/* Assignments + Templates - responsive grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          {/* Assignments Card */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 font-semibold text-gray-900 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
              <Wrench size={16} className="text-blue-600" />
              Due / Upcoming
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-fixed">
                <colgroup>
                  <col className="w-2/5" />
                  <col className="w-2/5" />
                  <col className="w-1/5" />
                </colgroup>
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-3 text-left font-medium text-gray-600">Asset</th>
                    <th className="p-3 text-left font-medium text-gray-600">Template</th>
                    <th className="p-3 text-left font-medium text-gray-600">Next Due</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAssigns.length > 0 ? (
                    filteredAssigns.map((r) => (
                      <tr key={r.assignment_uid} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                        <td className="p-3 truncate text-gray-900">
                          {r.asset_code} — {r.asset_name}
                        </td>
                        <td className="p-3 truncate text-gray-700">{r.template_name}</td>
                        <td className="p-3 text-gray-600">{r.next_due_date}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="p-3 text-gray-500 text-center" colSpan={3}>
                        No assignments found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {/* Mobile card view for assignments - hidden on desktop */}
            <div className="lg:hidden p-3 border-t border-gray-200">
              {filteredAssigns.length > 0 ? (
                filteredAssigns.slice(0, 3).map((r) => (
                  <MobileAssignmentCard key={r.assignment_uid} assignment={r} />
                ))
              ) : (
                <div className="text-sm text-gray-500 text-center py-4">No assignments found.</div>
              )}
            </div>
          </div>

          {/* Templates Card */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 font-semibold text-gray-900 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
              <FileText size={16} className="text-blue-600" />
              Templates
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-fixed">
                <colgroup>
                  <col className="w-2/5" />
                  <col className="w-1/5" />
                  <col className="w-1/5" />
                  <col className="w-1/5" />
                </colgroup>
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-3 text-left font-medium text-gray-600">Name</th>
                    <th className="p-3 text-left font-medium text-gray-600">Freq</th>
                    <th className="p-3 text-left font-medium text-gray-600">Risk</th>
                    <th className="p-3 text-left font-medium text-gray-600">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.length > 0 ? (
                    templates.map((t) => (
                      <tr key={t.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                        <td className="p-3 truncate text-gray-900">{t.name}</td>
                        <td className="p-3 text-gray-700">{t.frequency_code}</td>
                        <td className="p-3"><RiskBadge level={t.risk_level} /></td>
                        <td className="p-3">
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setForm(t);
                              setEditing(true);
                            }}
                            title="Edit Template"
                            className="text-blue-600 hover:bg-blue-50"
                          >
                            <Edit3 size={16} />
                          </Button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="p-3 text-gray-500 text-center" colSpan={4}>
                        No templates yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* PM Activity */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-gray-50 border-b border-gray-200">
            <div className="font-semibold text-gray-900 flex items-center gap-2">
              <Filter size={16} className="text-blue-600" /> PM Activity
            </div>
            
            {/* Status filters - scrollable on mobile */}
            <div className="overflow-x-auto pb-1 lg:pb-0">
              <div className="flex items-center gap-2 text-sm min-w-max">
                {filterOptions.map(({ value, label, icon: Icon }) => (
                  <label key={value} className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={statusFilter.has(value)}
                      onChange={() => toggleStatus(value)}
                      className="rounded text-blue-600"
                    />
                    <span className={statusFilter.has(value) ? `px-2 py-0.5 rounded-full text-xs font-medium ${
                      value === 'Planned' ? 'bg-blue-100 text-blue-700' :
                      value === 'Issued' ? 'bg-amber-100 text-amber-700' :
                      value === 'Done' ? 'bg-emerald-100 text-emerald-700' :
                      value === 'Verified' ? 'bg-green-100 text-green-700' :
                      'bg-gray-100 text-gray-700'
                    }` : 'text-gray-500'}>
                      <Icon size={12} className="inline mr-1" />
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Date range controls */}
            <div className="flex items-center gap-2 text-sm flex-wrap">
              <input
                type="date"
                className="border border-gray-300 rounded-lg px-2 py-1 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span className="text-gray-500">to</span>
              <input
                type="date"
                className="border border-gray-300 rounded-lg px-2 py-1 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => setPreset('30d')} className="border-gray-300">30d</Button>
                <Button size="sm" variant="outline" onClick={() => setPreset('90d')} className="border-gray-300">90d</Button>
                <Button size="sm" variant="outline" onClick={() => setPreset('year')} className="border-gray-300">Year</Button>
                <Button size="sm" variant="outline" onClick={() => setPreset('all')} className="border-gray-300">All</Button>
              </div>
              <label className="inline-flex items-center gap-2 ml-2">
                <input
                  type="checkbox"
                  checked={groupByAsset}
                  onChange={(e) => setGroupByAsset(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span className="text-sm text-gray-700">Group by Asset</span>
              </label>
            </div>
          </div>

          {/* Desktop table view - hidden on mobile */}
          <div className="hidden lg:block">
            {groupByAsset ? (
              // Grouped view
              <div className="divide-y divide-gray-200">
                {groupedActivity.map((g) => (
                  <div key={g.key} className="p-4">
                    <div className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                      <Settings size={16} className="text-blue-600" />
                      {g.key}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <colgroup>
                          <col className="w-[12%]" />
                          <col className="w-[24%]" />
                          <col className="w-[10%]" />
                          <col className="w-[18%]" />
                          <col className="w-[18%]" />
                          <col className="w-[18%]" />
                        </colgroup>
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="p-2 text-left font-medium text-gray-600">Date</th>
                            <th className="p-2 text-left font-medium text-gray-600">Template</th>
                            <th className="p-2 text-left font-medium text-gray-600">Status</th>
                            <th className="p-2 text-left font-medium text-gray-600">Work Order</th>
                            <th className="p-2 text-left font-medium text-gray-600">Done By</th>
                            <th className="p-2 text-left font-medium text-gray-600">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.rows.map((r) => (
                            <tr key={r.occurrence_uid} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                              <td className="p-2 text-gray-700">{r.scheduled_for}</td>
                              <td className="p-2 truncate text-gray-900">{r.template_name}</td>
                              <td className="p-2"><StatusBadge status={r.status} /></td>
                              <td className="p-2">
                                <div className="flex items-center gap-1">
                                  <input
                                    className="border border-gray-300 rounded-lg px-2 py-1 w-24 text-center text-sm focus:ring-2 focus:ring-blue-500"
                                    placeholder={r.work_order_uid ? hrWO(r.work_order_uid) : 'WO'}
                                    value={woInput[r.occurrence_uid] ?? ''}
                                    onChange={(e) => updateWoInput(r.occurrence_uid, e.target.value)}
                                  />
                                  <Button size="sm" variant="outline" onClick={() => setWorkOrder(r, 'typed')} className="px-2 border-gray-300">
                                    Set
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => setWorkOrder(r, 'auto')} className="px-2 border-gray-300">
                                    Auto
                                  </Button>
                                </div>
                                <div className="text-xs text-gray-500 mt-1">
                                  {r.work_order_uid ? `${shortId(r.work_order_uid)} • ${hrWO(r.work_order_uid)}` : '-'}
                                </div>
                              </td>
                              <td className="p-2">
                                {nameFor(r.done_by_uid)}
                                {r.done_at && (
                                  <div className="text-[11px] text-gray-500">
                                    {new Date(r.done_at).toLocaleString()}
                                  </div>
                                )}
                              </td>
                              <td className="p-2">
                                <div className="flex items-center gap-1">
                                  {!r.done_by_uid && r.status !== 'Canceled' && (
                                    <Button
                                      size="sm"
                                      disabled={!!busy[r.occurrence_uid] || !r.work_order_uid}
                                      onClick={() => markDone(r)}
                                      className="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 text-xs"
                                    >
                                      {busy[r.occurrence_uid] ? '...' : 'Save'}
                                    </Button>
                                  )}
                                  {r.status === 'Done' && !r.verified_by_uid && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={!!busy[r.occurrence_uid] || !r.work_order_uid}
                                      onClick={() => verifyDone(r)}
                                      className="border-blue-300 text-blue-700 px-2 py-1 text-xs"
                                    >
                                      {busy[r.occurrence_uid] ? '...' : 'Submit'}
                                    </Button>
                                  )}
                                  {r.status === 'Verified' && (
                                    <Button size="sm" variant="outline" onClick={() => printLabel(r)} className="border-gray-300 px-2 py-1 text-xs">
                                      <Printer size={12} className="mr-1" />Print
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openEdit(r)}
                                    title="Admin Edit"
                                    className="text-gray-600 px-2 py-1"
                                  >
                                    <Edit size={14} />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
                {!groupedActivity.length && (
                  <div className="p-8 text-sm text-gray-500 text-center">No activity in range.</div>
                )}
              </div>
            ) : (
              // Flat view
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <colgroup>
                    <col className="w-[10%]" />
                    <col className="w-[22%]" />
                    <col className="w-[18%]" />
                    <col className="w-[10%]" />
                    <col className="w-[16%]" />
                    <col className="w-[12%]" />
                    <col className="w-[12%]" />
                  </colgroup>
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-3 text-left font-medium text-gray-600">Date</th>
                      <th className="p-3 text-left font-medium text-gray-600">Asset</th>
                      <th className="p-3 text-left font-medium text-gray-600">Template</th>
                      <th className="p-3 text-left font-medium text-gray-600">Status</th>
                      <th className="p-3 text-left font-medium text-gray-600">Work Order</th>
                      <th className="p-3 text-left font-medium text-gray-600">Done By</th>
                      <th className="p-3 text-left font-medium text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActivity.map((r) => (
                      <tr key={r.occurrence_uid} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                        <td className="p-3 text-gray-700">{r.scheduled_for}</td>
                        <td className="p-3 truncate text-gray-900">
                          {r.asset_code} — {r.asset_name}
                        </td>
                        <td className="p-3 truncate text-gray-700">{r.template_name}</td>
                        <td className="p-3"><StatusBadge status={r.status} /></td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            <input
                              className="border border-gray-300 rounded-lg px-2 py-1 w-24 text-center text-sm focus:ring-2 focus:ring-blue-500"
                              placeholder={r.work_order_uid ? hrWO(r.work_order_uid) : 'WO'}
                              value={woInput[r.occurrence_uid] ?? ''}
                              onChange={(e) => updateWoInput(r.occurrence_uid, e.target.value)}
                            />
                            <Button size="sm" variant="outline" onClick={() => setWorkOrder(r, 'typed')} className="px-2 border-gray-300">
                              Set
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setWorkOrder(r, 'auto')} className="px-2 border-gray-300">
                              Auto
                            </Button>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            {r.work_order_uid ? `${shortId(r.work_order_uid)} • ${hrWO(r.work_order_uid)}` : '-'}
                          </div>
                        </td>
                        <td className="p-3">{nameFor(r.done_by_uid)}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            {!r.done_by_uid && r.status !== 'Canceled' && (
                              <Button
                                size="sm"
                                disabled={!!busy[r.occurrence_uid] || !r.work_order_uid}
                                onClick={() => markDone(r)}
                                className="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 text-xs"
                              >
                                {busy[r.occurrence_uid] ? '...' : 'Save'}
                              </Button>
                            )}
                            {r.status === 'Done' && !r.verified_by_uid && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={!!busy[r.occurrence_uid] || !r.work_order_uid}
                                onClick={() => verifyDone(r)}
                                className="border-blue-300 text-blue-700 px-2 py-1 text-xs"
                              >
                                {busy[r.occurrence_uid] ? '...' : 'Submit'}
                              </Button>
                            )}
                            {r.status === 'Verified' && (
                              <Button size="sm" variant="outline" onClick={() => printLabel(r)} className="border-gray-300 px-2 py-1 text-xs">
                                <Printer size={12} className="mr-1" />Print
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEdit(r)}
                              title="Admin Edit"
                              className="text-gray-600 px-2 py-1"
                            >
                              <Edit size={14} />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!filteredActivity.length && (
                      <tr>
                        <td className="p-8 text-gray-500 text-center" colSpan={7}>
                          No activity in range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Mobile card view */}
          <div className="lg:hidden p-3">
            {filteredActivity.length > 0 ? (
              filteredActivity.map((r) => (
                <MobileActivityCard
                  key={r.occurrence_uid}
                  activity={r}
                  onAction={{
                    woInput,
                    setWoInput: updateWoInput,
                    setWorkOrder,
                    markDone,
                    verifyDone,
                    printLabel,
                    openEdit,
                    nameFor,
                    busy
                  }}
                />
              ))
            ) : (
              <div className="text-sm text-gray-500 text-center py-8">No activity in range.</div>
            )}
          </div>
        </div>
      </div>

      {/* Template modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-xl shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">{form.id ? 'Edit' : 'New'} PM Template</h3>
              <button onClick={() => setEditing(false)} className="text-gray-500 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Name</label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="Template Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Frequency</label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., 6M"
                  value={form.frequency_code}
                  onChange={(e) => setForm({ ...form, frequency_code: e.target.value })}
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Risk Level</label>
                <select
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  value={form.risk_level}
                  onChange={(e) => setForm({ ...form, risk_level: e.target.value })}
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">SOP/Doc URL</label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="https://..."
                  value={form.doc_url}
                  onChange={(e) => setForm({ ...form, doc_url: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-700 mb-1">Method / Notes</label>
                <textarea
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  rows={3}
                  placeholder="Method / Notes"
                  value={form.method || ''}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="rounded text-blue-600"
                  />
                  <span className="text-gray-700">Active</span>
                </label>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(false)} className="border-gray-300">
                Cancel
              </Button>
              <Button onClick={saveTemplate} className="bg-blue-600 hover:bg-blue-700">
                <Save size={16} className="mr-1" />
                Save Template
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Assignment modal */}
      {editingA && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-xl shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">{aForm.id ? 'Edit' : 'New'} Assignment</h3>
              <button onClick={() => setEditingA(false)} className="text-gray-500 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Asset</label>
                <select
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  value={aForm.asset_code}
                  onChange={(e) => setAForm({ ...aForm, asset_code: e.target.value })}
                >
                  <option value="">Select Asset</option>
                  {assets.map((as) => (
                    <option key={as.asset_code} value={as.asset_code}>
                      {as.asset_code} — {as.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Template</label>
                <select
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  value={aForm.template_uid}
                  onChange={(e) => setAForm({ ...aForm, template_uid: e.target.value })}
                >
                  <option value="">Select Template</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Next Due Date</label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  type="date"
                  value={aForm.next_due_date}
                  onChange={(e) => setAForm({ ...aForm, next_due_date: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes</label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="Notes"
                  value={aForm.notes || ''}
                  onChange={(e) => setAForm({ ...aForm, notes: e.target.value })}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditingA(false)} className="border-gray-300">
                Cancel
              </Button>
              <Button onClick={saveAssignment} className="bg-blue-600 hover:bg-blue-700">
                <Save size={16} className="mr-1" />
                Save Assignment
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Admin edit modal */}
      {editRow && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Edit PM Occurrence</h3>
              <button onClick={() => setEditRow(null)} className="text-gray-500 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Occurrence ID</label>
                <div className="text-sm text-gray-600 bg-gray-50 p-2 rounded-lg">{shortId(editRow.occurrence_uid)}</div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Scheduled For</label>
                  <input
                    className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                    type="date"
                    value={editData.scheduled_for}
                    onChange={(e) => setEditData({ ...editData, scheduled_for: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                  <select
                    className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                    value={editData.status}
                    onChange={(e) => setEditData({ ...editData, status: e.target.value })}
                  >
                    {['Planned', 'Issued', 'Done', 'Verified', 'Canceled'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Work Order UUID</label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="Work Order UUID (optional)"
                  value={editData.work_order_uid || ''}
                  onChange={(e) => setEditData({ ...editData, work_order_uid: e.target.value || null })}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditRow(null)} className="border-gray-300">
                Cancel
              </Button>
              <Button onClick={saveEdit} className="bg-blue-600 hover:bg-blue-700">
                <Save size={16} className="mr-1" />
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PMScheduler;