// src/components/submodules/Engineering/EnvironmentalMonitoringIntegration.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, Plus, Save, Edit3, Search, Upload, Download, CheckCircle2, AlertTriangle,
  Hash, Ruler, FileText, Building2, Layers, Briefcase, MapPin, ArrowDown, ArrowUp, Trash2,
  Filter, X, Clock, RefreshCw, ChevronDown, Home, Thermometer, Gauge, Eye
} from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

import Button from '../../ui/button';
import { supabase } from '../../../utils/supabaseClient';
import Label from '../../ui/label';
import Input from '../../ui/input';
import logo from '../../../assets/logo.png';

import Skeleton from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

/* ---------- GMP Styled Components ---------- */
const GMPBadge = ({ children }) => (
  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
    {children}
  </span>
);

const StatusBadge = ({ status, type }) => {
  if (type === 'alarm') {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
        <AlertTriangle size={12} /> ALARM
      </span>
    );
  }
  if (type === 'acknowledged') {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
        <Clock size={12} /> Acknowledged
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
      <CheckCircle2 size={12} /> OK
    </span>
  );
};

/* ----------------- helpers ----------------- */
const downloadText = (filename, text, mime = 'text/csv') => {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};
const csvLine = (arr) =>
  arr
    .map((v) => String(v ?? '').replace(/"/g, '""'))
    .map((v) => /[,\"\n]/.test(v) ? `"${v}"` : v)
    .join(',');
const downloadEMSTagTemplate = () => {
  const headers = ['tag_code', 'description', 'unit', 'plant_id', 'subplant_id', 'department_id', 'area_id', 'hi_limit', 'lo_limit', 'active'];
  const sample = ['CR1-T', 'Cleanroom 1 Temp', '°C', 'PLANT1', 'SPL-01', 'DEP-PRD', 'CR1', 22, 18, true];
  const csv = [csvLine(headers), csvLine(sample)].join('\n');
  downloadText('ems_tags_template.csv', csv);
};

/* minimal sparkline */
const Sparkline = ({ data, width = 300, height = 80 }) => {
  if (!data?.length) { return <svg width={width} height={height} className="bg-gray-50 rounded" />; }
  const min = Math.min(...data);
  const max = Math.max(...data);
  const norm = (v) => {
    if (max === min) { return height / 2; }
    return height - ((v - min) / (max - min)) * height;
  };
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * width},${norm(v)}`).join(' ');
  return (
    <svg width={width} height={height} style={{ display: 'block' }} className="text-blue-600">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
};

/* shadcn skeleton helpers */
const TableRowSkeleton = () => (
  <tr className="border-t border-gray-200">
    <td className="p-2"><Skeleton className="h-4 w-28 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-4 w-40 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-4 w-56 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-4 w-24 bg-gray-200" /></td>
  </tr>
);
const ReadingRowSkeleton = () => (
  <tr className="border-t border-gray-200">
    <td className="p-2"><Skeleton className="h-4 w-28 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-4 w-16 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-4 w-32 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-4 w-20 bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-5 w-20 rounded-full bg-gray-200" /></td>
    <td className="p-2"><Skeleton className="h-8 w-24 rounded bg-gray-200" /></td>
  </tr>
);

/* Mobile Card Components */
const MobileTagCard = ({ tag, selected, onSelect, onEdit, onDelete }) => {
  const location = [
    tag.plant?.plant_name || tag.plant?.plant_id,
    tag.subplant?.subplant_name || tag.subplant?.subplant_id,
    tag.department?.department_name || tag.department?.department_id,
    tag.area?.area_name || tag.area?.area_id
  ].filter(Boolean).join(' › ');

  return (
    <div 
      className={`bg-white rounded-lg border p-3 mb-2 shadow-sm cursor-pointer transition-all ${
        selected?.id === tag.id ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:border-blue-200'
      }`}
      onClick={() => onSelect(tag)}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <Thermometer size={16} className="text-blue-600" />
          <span className="font-mono text-xs font-medium text-gray-900">{tag.tag_code}</span>
        </div>
        <span className="text-xs text-gray-500">{tag.unit || '-'}</span>
      </div>

      <h3 className="font-medium text-gray-900 text-sm mb-1">{tag.description || 'No description'}</h3>
      
      {location && (
        <p className="text-xs text-gray-500 mb-2">{location}</p>
      )}

      <div className="flex gap-2 mt-2">
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(tag); }}
          className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium"
        >
          <Edit3 size={14} /> Edit
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(tag.id, tag.tag_code); }}
          className="flex items-center gap-1 px-3 py-1.5 bg-rose-50 text-rose-700 rounded-lg text-sm font-medium"
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>
    </div>
  );
};

const MobileReadingCard = ({ reading, onAcknowledge, breach, alarms, statusBadge }) => {
  const isAlarm = breach(reading) || (alarms[reading.tag_uid] === 'Open');
  const isAck = alarms[reading.tag_uid] === 'Acknowledged';
  
  return (
    <div className={`bg-white rounded-lg border p-3 mb-2 shadow-sm ${
      isAlarm ? 'border-rose-200 bg-rose-50' : isAck ? 'border-amber-200 bg-amber-50' : 'border-gray-200'
    }`}>
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <Activity size={16} className="text-blue-600" />
          <span className="font-mono text-xs font-medium text-gray-900">{reading.tag_code}</span>
        </div>
        {statusBadge(reading)}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        <div>
          <span className="text-gray-500">Value:</span>
          <span className="ml-1 font-medium text-gray-900">{reading.value ?? '-'} {reading.unit || ''}</span>
        </div>
        <div>
          <span className="text-gray-500">Time:</span>
          <span className="ml-1 text-gray-700">{reading.ts ? new Date(reading.ts).toLocaleTimeString() : '-'}</span>
        </div>
        <div className="col-span-2">
          <span className="text-gray-500">Limits:</span>
          <span className="ml-1 text-gray-700">{reading.lo_limit ?? '-'} / {reading.hi_limit ?? '-'}</span>
        </div>
      </div>

      {(isAlarm || isAck) && (
        <button
          onClick={() => onAcknowledge(reading.tag_uid)}
          className="w-full mt-2 px-3 py-2 bg-amber-100 text-amber-800 rounded-lg text-sm font-medium hover:bg-amber-200 transition-colors"
        >
          Acknowledge Alarm
        </button>
      )}
    </div>
  );
};

const EnvironmentalMonitoringIntegration = () => {
  /* ---------- state ---------- */
  const [tags, setTags] = useState([]);
  const [now, setNow] = useState([]);
  const [alarms, setAlarms] = useState({});
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [trend, setTrend] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('tags'); // 'tags' or 'readings'

  /* cascading FK option lists */
  const [plants, setPlants] = useState([]);
  const [subplants, setSubplants] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [areas, setAreas] = useState([]);

  /* form captures UUIDs directly */
  const emptyForm = { id: null, tag_code: '', description: '', unit: '', plant_uid: '', subplant_uid: '', department_uid: '', area_uid: '', hi_limit: '', lo_limit: '' };
  const [form, setForm] = useState(emptyForm);

  const fileRef = useRef(null);
  const pollRef = useRef(null);
  const isDev = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV;

  /* ---------- boot fetch ---------- */
  const fetchAll = async () => {
    setLoading(true);
    const t = await supabase.from('ems_tag').select(`
      id,tag_code,description,unit,hi_limit,lo_limit,active,
      plant_uid,subplant_uid,department_uid,area_uid,
      plant:plant_master!ems_tag_plant_uid_fkey(id,plant_id,plant_name),
      subplant:subplant_master!ems_tag_subplant_uid_fkey(id,subplant_id,subplant_name),
      department:department_master!ems_tag_department_uid_fkey(id,department_id,department_name),
      area:area_master!ems_tag_area_uid_fkey(id,area_id,area_name)
    `).order('tag_code');
    const c = await supabase.from('vw_ems_current').select('*');
    const a = await supabase.from('ems_alarm').select('tag_uid,status').in('status', ['Open', 'Acknowledged']);
    const p = await supabase.from('plant_master').select('id,plant_id,plant_name').order('plant_name');

    if (!t.error) { setTags(t.data || []); }
    if (!c.error) { setNow(c.data || []); }
    if (!a.error) {
      const map = {};
      (a.data || []).forEach((x) => { map[x.tag_uid] = x.status; });
      setAlarms(map);
    }
    if (!p.error) { setPlants(p.data || []); }
    setLoading(false);
  };
  useEffect(() => { fetchAll(); }, []);

  /* ---------- dependent dropdown loading ---------- */
  const loadSubplants = async (plant_uid) => {
    if (!plant_uid) { setSubplants([]); return; }
    const r = await supabase.from('subplant_master').select('id,subplant_id,subplant_name,plant_uid').eq('plant_uid', plant_uid).order('subplant_name');
    if (!r.error) { setSubplants(r.data || []); }
  };
  const loadDepartments = async (subplant_uid) => {
    if (!subplant_uid) { setDepartments([]); return; }
    const r = await supabase.from('department_master').select('id,department_id,department_name,subplant_uid').eq('subplant_uid', subplant_uid).order('department_name');
    if (!r.error) { setDepartments(r.data || []); }
  };
  const loadAreas = async (department_uid) => {
    if (!department_uid) { setAreas([]); return; }
    const r = await supabase.from('area_master').select('id,area_id,area_name,department_uid').eq('department_uid', department_uid).order('area_name');
    if (!r.error) { setAreas(r.data || []); }
  };
  useEffect(() => { loadSubplants(form.plant_uid); setForm((f) => ({ ...f, subplant_uid: '', department_uid: '', area_uid: '' })); }, [form.plant_uid]);
  useEffect(() => { loadDepartments(form.subplant_uid); setForm((f) => ({ ...f, department_uid: '', area_uid: '' })); }, [form.subplant_uid]);
  useEffect(() => { loadAreas(form.department_uid); setForm((f) => ({ ...f, area_uid: '' })); }, [form.department_uid]);

  /* ---------- search/filter ---------- */
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) { return tags; }
    return tags.filter((r) => {
      const names = [r.tag_code, r.description, r?.plant?.plant_name, r?.subplant?.subplant_name, r?.department?.department_name, r?.area?.area_name].map((x) => String(x || '').toLowerCase());
      return names.some((x) => x.includes(s));
    });
  }, [tags, q]);

  /* ---------- trend polling ---------- */
  const loadTrend = async (tag_uid) => {
    const r = await supabase.from('ems_reading').select('value,ts').eq('tag_uid', tag_uid).order('ts', { ascending: false }).limit(50);
    if (!r.error) { setTrend((r.data || []).map((x) => Number(x.value)).reverse()); }
  };
  useEffect(() => {
    if (!selected) { return; }
    loadTrend(selected.id);
    clearInterval(pollRef.current);
    pollRef.current = setInterval(() => loadTrend(selected.id), 10000);
    return () => clearInterval(pollRef.current);
  }, [selected]);

  /* ---------- upsert tag (toast.promise) ---------- */
  const upsert = () => toast.promise((async () => {
    const payload = {
      tag_code: form.tag_code,
      description: form.description,
      unit: form.unit,
      plant_uid: form.plant_uid || null,
      subplant_uid: form.subplant_uid || null,
      department_uid: form.department_uid || null,
      area_uid: form.area_uid || null,
      hi_limit: form.hi_limit !== '' ? Number(form.hi_limit) : null,
      lo_limit: form.lo_limit !== '' ? Number(form.lo_limit) : null,
      active: true
    };
    if (!payload.tag_code) { throw new Error('Tag code is required'); }
    setBusy(true);
    if (form.id) {
      const { error } = await supabase.from('ems_tag').update(payload).eq('id', form.id);
      if (error) { throw error; }
    } else {
      const { error } = await supabase.from('ems_tag').insert([payload]);
      if (error) { throw error; }
    }
    setEditing(false); setForm(emptyForm);
    await fetchAll();
  })(), { loading: 'Saving tag…', success: 'Tag saved', error: (e) => e?.message || 'Save failed' }).finally(() => setBusy(false));

  /* ---------- delete tag (toast.promise) ---------- */
  const deleteTag = (id, tag_code) => toast.promise((async () => {
    setBusy(true);
    const { error } = await supabase.from('ems_tag').delete().eq('id', id);
    if (error) { throw error; }
    if (selected?.id === id) { setSelected(null); setTrend([]); }
    await fetchAll();
  })(), { loading: `Deleting ${tag_code}…`, success: 'Tag deleted', error: (e) => e?.message || 'Delete failed' }).finally(() => setBusy(false));

  /* ---------- CSV import (toast.promise) ---------- */
  const parseCSV = (text) => {
    const lines = text.split(/\r?\n/).filter((l) => l != null && String(l).trim().length > 0);
    if (!lines.length) { return []; }
    const headers = lines[0].split(',').map((h) => h.trim());
    return lines.slice(1).map((line) => {
      const cols = line.split(',');
      const obj = {};
      headers.forEach((h, i) => { obj[h] = cols[i] ? cols[i].trim() : ''; });
      return obj;
    });
  };
  const mapCodesToUids = async (row) => {
    let plant_uid = row.plant_uid || null;
    let subplant_uid = row.subplant_uid || null;
    let department_uid = row.department_uid || null;
    let area_uid = row.area_uid || null;

    if (!plant_uid && row.plant_id) {
      const p = await supabase.from('plant_master').select('id').eq('plant_id', row.plant_id).maybeSingle();
      plant_uid = p.data?.id || null;
    }
    if (!subplant_uid && row.subplant_id) {
      const sp = await supabase.from('subplant_master').select('id').eq('subplant_id', row.subplant_id).maybeSingle();
      subplant_uid = sp.data?.id || null;
    }
    if (!department_uid && row.department_id) {
      const d = await supabase.from('department_master').select('id').eq('department_id', row.department_id).maybeSingle();
      department_uid = d.data?.id || null;
    }
    if (!area_uid && row.area_id) {
      const a = await supabase.from('area_master').select('id').eq('area_id', row.area_id).maybeSingle();
      area_uid = a.data?.id || null;
    }
    return { plant_uid, subplant_uid, department_uid, area_uid };
  };
  const importCSV = (e) => {
    const file = e.target.files?.[0]; if (!file) { return; }
    toast.promise((async () => {
      setBusy(true);
      const text = await file.text(); const rows = parseCSV(text);
      for (const r of rows) {
        const { plant_uid, subplant_uid, department_uid, area_uid } = await mapCodesToUids(r);
        const payload = {
          tag_code: r.tag_code, description: r.description, unit: r.unit,
          plant_uid, subplant_uid, department_uid, area_uid,
          hi_limit: r.hi_limit ? Number(r.hi_limit) : null, lo_limit: r.lo_limit ? Number(r.lo_limit) : null,
          active: String(r.active).toLowerCase() !== 'false'
        };
        const exist = await supabase.from('ems_tag').select('id').eq('tag_code', r.tag_code).maybeSingle();
        if (exist.data?.id) {
          const upd = await supabase.from('ems_tag').update(payload).eq('id', exist.data.id);
          if (upd.error) { throw upd.error; }
        } else {
          const ins = await supabase.from('ems_tag').insert([payload]);
          if (ins.error) { throw ins.error; }
        }
      }
      if (fileRef.current) { fileRef.current.value = ''; }
      await fetchAll();
    })(), { loading: 'Importing CSV…', success: 'CSV import complete', error: (err) => err?.message || 'Import failed' }).finally(() => setBusy(false));
  };

  /* ---------- Acknowledge button ---------- */
  const acknowledge = (tag_uid) => toast.promise((async () => {
    const { data: row, error: selErr } = await supabase
      .from('ems_alarm').select('id').eq('tag_uid', tag_uid).eq('status', 'Open')
      .order('opened_at', { ascending: false }).limit(1).maybeSingle();
    if (selErr) { throw selErr; }
    if (!row?.id) { throw new Error('No Open alarm to acknowledge'); }
    const { error: updErr } = await supabase.from('ems_alarm').update({ status: 'Acknowledged' }).eq('id', row.id);
    if (updErr) { throw updErr; }
    const a = await supabase.from('ems_alarm').select('tag_uid,status').in('status', ['Open', 'Acknowledged']);
    if (!a.error) {
      const map = {}; (a.data || []).forEach((x) => { map[x.tag_uid] = x.status; });
      setAlarms(map);
    }
    await fetchAll();
  })(), { loading: 'Acknowledging…', success: 'Alarm acknowledged', error: (e) => e?.message || 'Acknowledge failed' });

  /* ---------- Simulate Reading (DEV only) ---------- */
  const genOkValue = (lo, hi) => {
    if (lo != null && hi != null) { return Number(lo) + (Number(hi) - Number(lo)) * 0.5 + (Math.random() - 0.5) * 0.4; }
    if (hi != null) { return Number(hi) - 1 - (Math.random() * 0.5); }
    if (lo != null) { return Number(lo) + 1 + (Math.random() * 0.5); }
    return 20 + (Math.random() - 0.5);
  };
  const genAlarmValue = (lo, hi) => {
    if (hi != null) { return Number(hi) + 0.8 + (Math.random() * 0.7); }
    if (lo != null) { return Number(lo) - 0.8 - (Math.random() * 0.7); }
    return 999;
  };
  const simulateReading = (tag_uid, type = 'OK') => toast.promise((async () => {
    if (!tag_uid) { throw new Error('Select a tag first'); }
    const { data: tag, error: tErr } = await supabase.from('ems_tag').select('id,hi_limit,lo_limit').eq('id', tag_uid).maybeSingle();
    if (tErr || !tag) { throw tErr || new Error('Tag not found'); }
    const v = type === 'ALARM' ? genAlarmValue(tag.lo_limit, tag.hi_limit) : genOkValue(tag.lo_limit, tag.hi_limit);
    const { error: insErr } = await supabase.from('ems_reading').insert([{ tag_uid, ts: new Date().toISOString(), value: v }]);
    if (insErr) { throw insErr; }
    await fetchAll();
    if (selected?.id === tag_uid) { await loadTrend(tag_uid); }
  })(), { loading: `Simulating ${type}…`, success: `${type} reading inserted`, error: (e) => e?.message || 'Simulation failed' });

  /* ---------- helpers for status styling ---------- */
  const breach = (r) => {
    if (r.value == null) { return false; }
    const v = Number(r.value);
    const hi = r.hi_limit != null ? Number(r.hi_limit) : null;
    const lo = r.lo_limit != null ? Number(r.lo_limit) : null;
    if (hi != null && v > hi) { return true; }
    if (lo != null && v < lo) { return true; }
    return false;
  };
  const rowClass = (r) => {
    const isAlarm = breach(r) || (alarms[r.tag_uid] === 'Open');
    const isAck = alarms[r.tag_uid] === 'Acknowledged';
    if (isAlarm) { return 'bg-rose-50'; }
    if (isAck) { return 'bg-amber-50'; }
    return '';
  };
  const statusBadge = (r) => {
    const isAlarm = breach(r) || (alarms[r.tag_uid] === 'Open');
    const isAck = alarms[r.tag_uid] === 'Acknowledged';
    if (isAlarm) { return <StatusBadge type="alarm" />; }
    if (isAck) { return <StatusBadge type="acknowledged" />; }
    return <StatusBadge type="ok" />;
  };

  /* ---------- iconized input helpers using shadcn Input ---------- */
  const IconInput = ({ icon: Icon, placeholder, value, onChange, type = 'text', id }) => (
    <div className="space-y-1">
      {id && (<Label htmlFor={id} className="text-xs text-gray-600">{placeholder}</Label>)}
      <div className="relative">
        <Icon size={16} className="absolute left-2 top-2.5 text-blue-600" />
        <Input id={id} className="pl-8 border-gray-300 bg-white shadow-sm focus:ring-2 focus:ring-blue-500" placeholder={placeholder} value={value} onChange={onChange} type={type} />
      </div>
    </div>
  );
  const IconSelect = ({ icon: Icon, label, value, onChange, children, disabled = false, id }) => (
    <div className="space-y-1">
      {label && (<Label htmlFor={id} className="text-xs text-gray-600">{label}</Label>)}
      <div className="relative">
        <Icon size={16} className="absolute left-2 top-2.5 text-blue-600" />
        <select
          id={id}
          className="border border-gray-300 p-2 pl-8 rounded-lg w-full disabled:bg-gray-50 bg-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all appearance-none"
          value={value}
          onChange={onChange}
          disabled={disabled}
        >
          {children}
        </select>
        <ChevronDown size={16} className="absolute right-2 top-2.5 text-gray-500 pointer-events-none" />
      </div>
    </div>
  );

  /* ---------- UI ---------- */
  return (
    <div className="min-h-screen bg-gray-100">
      <Toaster position="top-right" toastOptions={{ className: 'border-l-4 border-blue-600' }} />

      {/* Header with blue gradient */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 py-4 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-blue-100" />
            <h1 className="text-xl font-semibold">Environmental Monitoring</h1>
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
                placeholder='Search tag/area/plant'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            <label className='inline-flex items-center gap-1 cursor-pointer bg-white text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 font-medium transition-colors border border-white'>
              <Upload size={16} /> Import CSV
              <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={importCSV} disabled={busy} />
            </label>

            <Button variant='outline' onClick={downloadEMSTagTemplate} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium">
              <Download size={16} className='mr-1' />Template
            </Button>

            <Button onClick={() => { setEditing(true); setForm(emptyForm); }} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 font-medium">
              <Plus size={16} className='mr-1' />New Tag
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
                placeholder='Search tag/area/plant'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <label className='inline-flex items-center justify-center gap-1 cursor-pointer bg-white text-blue-800 px-3 py-2 rounded-lg hover:bg-blue-50 font-medium'>
              <Upload size={14} /> Import CSV
              <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={importCSV} />
            </label>
            <Button variant='outline' onClick={downloadEMSTagTemplate} className="bg-white text-blue-800 border-white hover:bg-blue-50 font-medium w-full">
              <Download size={14} className='mr-1' />Template
            </Button>
            <Button onClick={() => { setEditing(true); setForm(emptyForm); }} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 w-full">
              <Plus size={14} className='mr-1' />New Tag
            </Button>
          </div>
        )}
      </div>

      {/* Mobile Tab Navigation */}
      <div className="lg:hidden px-4 pt-4">
        <div className="flex bg-white rounded-lg border border-gray-200 p-1">
          <button
            onClick={() => setActiveTab('tags')}
            className={`flex-1 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'tags' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Tags
          </button>
          <button
            onClick={() => setActiveTab('readings')}
            className={`flex-1 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'readings' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Current Readings
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="p-4 sm:p-6">
        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 ${busy ? 'opacity-60 pointer-events-none' : ''}`}>
          {/* left: tags list - hidden on mobile when readings tab active */}
          <div className={`${activeTab === 'tags' ? 'block' : 'hidden'} lg:block`}>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 font-semibold text-gray-900 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
                <Thermometer size={16} className="text-blue-600" />
                EMS Tags
                <span className="ml-auto text-xs font-normal text-gray-500">
                  {filtered.length} record(s)
                </span>
              </div>

              <div className="overflow-auto max-h-[600px]">
                <table className="w-full text-sm hidden lg:table">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="p-3 text-left font-medium text-gray-600">Tag</th>
                      <th className="p-3 text-left font-medium text-gray-600">Description</th>
                      <th className="p-3 text-left font-medium text-gray-600">Location</th>
                      <th className="p-3 text-left font-medium text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      Array.from({ length: 5 }).map((_, i) => (<TableRowSkeleton key={`skl-${i}`} />))
                    ) : filtered.map((r) => (
                      <tr
                        key={r.id}
                        className={`border-t border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer ${
                          selected?.id === r.id ? 'bg-blue-50' : ''
                        }`}
                        onClick={() => setSelected(r)}
                      >
                        <td className="p-3 font-mono text-xs text-gray-900">{r.tag_code}</td>
                        <td className="p-3 text-gray-700">{r.description || '-'}</td>
                        <td className="p-3">
                          <div className="text-xs text-gray-600">
                            {[
                              r.plant?.plant_name || r.plant?.plant_id,
                              r.subplant?.subplant_name || r.subplant?.subplant_id,
                              r.department?.department_name || r.department?.department_id,
                              r.area?.area_name || r.area?.area_id
                            ].filter(Boolean).join(' › ') || '-'}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setForm({
                                  id: r.id,
                                  tag_code: r.tag_code,
                                  description: r.description || '',
                                  unit: r.unit || '',
                                  plant_uid: r.plant_uid || '',
                                  subplant_uid: r.subplant_uid || '',
                                  department_uid: r.department_uid || '',
                                  area_uid: r.area_uid || '',
                                  hi_limit: r.hi_limit ?? '',
                                  lo_limit: r.lo_limit ?? ''
                                });
                                setEditing(true);
                              }}
                              className="p-1.5 hover:bg-blue-50 rounded-lg text-blue-600 transition-colors"
                              title="Edit"
                            >
                              <Edit3 size={16} />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); deleteTag(r.id, r.tag_code); }}
                              className="p-1.5 hover:bg-rose-50 rounded-lg text-rose-600 transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!loading && !filtered.length && (
                      <tr><td className="p-8 text-center text-gray-500" colSpan={4}>No tags found.</td></tr>
                    )}
                  </tbody>
                </table>

                {/* Mobile card view for tags */}
                <div className="lg:hidden p-3">
                  {loading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="bg-white rounded-lg p-4 border border-gray-200 animate-pulse mb-2">
                        <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                        <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                      </div>
                    ))
                  ) : filtered.map((r) => (
                    <MobileTagCard
                      key={r.id}
                      tag={r}
                      selected={selected}
                      onSelect={setSelected}
                      onEdit={(tag) => {
                        setForm({
                          id: tag.id,
                          tag_code: tag.tag_code,
                          description: tag.description || '',
                          unit: tag.unit || '',
                          plant_uid: tag.plant_uid || '',
                          subplant_uid: tag.subplant_uid || '',
                          department_uid: tag.department_uid || '',
                          area_uid: tag.area_uid || '',
                          hi_limit: tag.hi_limit ?? '',
                          lo_limit: tag.lo_limit ?? ''
                        });
                        setEditing(true);
                      }}
                      onDelete={deleteTag}
                    />
                  ))}
                  {!loading && !filtered.length && (
                    <div className="text-sm text-gray-500 text-center py-8">No tags found.</div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* right: current + trend - hidden on mobile when tags tab active */}
          <div className={`${activeTab === 'readings' ? 'block' : 'hidden'} lg:block`}>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 font-semibold text-gray-900 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity size={16} className="text-blue-600" />
                  Current Readings & Trend
                </div>
                {isDev && selected?.id && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => simulateReading(selected.id, 'OK')} className="border-gray-300 text-xs">
                      Sim OK
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => simulateReading(selected.id, 'ALARM')} className="border-gray-300 text-xs">
                      Sim Alarm
                    </Button>
                  </div>
                )}
              </div>

              {/* Selected Tag Trend */}
              <div className="p-4 border-b border-gray-200">
                {selected ? (
                  <>
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <span className="font-medium text-gray-900">{selected.tag_code}</span>
                        <span className="ml-2 text-sm text-gray-500">{selected.description || '-'}</span>
                      </div>
                      <div className="text-xs text-gray-600">
                        Limits: {selected.lo_limit ?? '-'} / {selected.hi_limit ?? '-'} {selected.unit || ''}
                      </div>
                    </div>
                    {loading ? (
                      <Skeleton className="h-20 w-full rounded bg-gray-200" />
                    ) : (
                      <div className="bg-gray-50 p-2 rounded-lg">
                        <Sparkline data={trend} />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-gray-500 text-center py-4">Select a tag to view trend.</div>
                )}
              </div>

              {/* Current Readings Table - Desktop */}
              <div className="hidden lg:block overflow-x-auto p-4">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="p-2 text-left font-medium text-gray-600">Tag</th>
                      <th className="p-2 text-left font-medium text-gray-600">Value</th>
                      <th className="p-2 text-left font-medium text-gray-600">Time</th>
                      <th className="p-2 text-left font-medium text-gray-600">Limits</th>
                      <th className="p-2 text-left font-medium text-gray-600">Status</th>
                      <th className="p-2 text-left font-medium text-gray-600">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      Array.from({ length: 6 }).map((_, i) => (<ReadingRowSkeleton key={`rs-${i}`} />))
                    ) : now.map((r) => (
                      <tr key={r.tag_uid} className={`border-t border-gray-100 ${rowClass(r)}`}>
                        <td className="p-2 font-mono text-xs text-gray-900">{r.tag_code}</td>
                        <td className="p-2 font-medium text-gray-900">{r.value ?? '-'} {r.unit || ''}</td>
                        <td className="p-2 text-xs text-gray-600">{r.ts ? new Date(r.ts).toLocaleString() : '-'}</td>
                        <td className="p-2 text-xs text-gray-600">{r.lo_limit ?? '-'} / {r.hi_limit ?? '-'}</td>
                        <td className="p-2">{statusBadge(r)}</td>
                        <td className="p-2">
                          {(breach(r) || alarms[r.tag_uid] === 'Open' || alarms[r.tag_uid] === 'Acknowledged') && (
                            <Button 
                              size="sm" 
                              variant="outline" 
                              onClick={() => acknowledge(r.tag_uid)}
                              className="border-amber-300 text-amber-800 hover:bg-amber-50 text-xs"
                            >
                              Acknowledge
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!loading && !now.length && (
                      <tr><td className="p-8 text-center text-gray-500" colSpan={6}>No readings yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile card view for readings */}
              <div className="lg:hidden p-3">
                {loading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="bg-white rounded-lg p-4 border border-gray-200 animate-pulse mb-2">
                      <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                      <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                    </div>
                  ))
                ) : now.map((r) => (
                  <MobileReadingCard
                    key={r.tag_uid}
                    reading={r}
                    onAcknowledge={acknowledge}
                    breach={breach}
                    alarms={alarms}
                    statusBadge={statusBadge}
                  />
                ))}
                {!loading && !now.length && (
                  <div className="text-sm text-gray-500 text-center py-8">No readings yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Thermometer size={20} className="text-blue-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Total Tags</div>
                <div className="text-2xl font-semibold text-gray-900">{tags.length}</div>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-100 rounded-lg">
                <Activity size={20} className="text-emerald-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Active Readings</div>
                <div className="text-2xl font-semibold text-gray-900">{now.length}</div>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-rose-100 rounded-lg">
                <AlertTriangle size={20} className="text-rose-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Open Alarms</div>
                <div className="text-2xl font-semibold text-gray-900">
                  {Object.values(alarms).filter(s => s === 'Open').length}
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-lg">
                <Clock size={20} className="text-amber-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Acknowledged</div>
                <div className="text-2xl font-semibold text-gray-900">
                  {Object.values(alarms).filter(s => s === 'Acknowledged').length}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* modal: shadcn Dialog for New/Edit Tag */}
      <Dialog open={editing} onOpenChange={(v) => { if (!v) { setEditing(false); setForm(emptyForm); } }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-gray-900">
              <img src={logo} alt="logo" className="h-6" />
              {form.id ? 'Edit' : 'New'} EMS Tag
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <IconInput id="tag_code" icon={Hash} placeholder="Tag Code" value={form.tag_code} onChange={(e) => setForm({ ...form, tag_code: e.target.value })} />
            <IconInput id="unit" icon={Ruler} placeholder="Unit (°C,%RH,Pa)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            <div className="md:col-span-2">
              <IconInput id="desc" icon={FileText} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            <IconSelect id="plant" icon={Building2} label="Plant" value={form.plant_uid} onChange={(e) => setForm({ ...form, plant_uid: e.target.value })}>
              <option value="">Select Plant</option>
              {plants.map((p) => (<option key={p.id} value={p.id}>{p.plant_name || p.plant_id}</option>))}
            </IconSelect>

            <IconSelect
              id="subplant"
              icon={Layers}
              label="Subplant"
              value={form.subplant_uid}
              onChange={(e) => setForm({ ...form, subplant_uid: e.target.value })}
              disabled={!form.plant_uid}
            >
              <option value="">{form.plant_uid ? 'Select Subplant' : 'Select Plant first'}</option>
              {subplants.map((sp) => (<option key={sp.id} value={sp.id}>{sp.subplant_name || sp.subplant_id}</option>))}
            </IconSelect>

            <IconSelect
              id="department"
              icon={Briefcase}
              label="Department"
              value={form.department_uid}
              onChange={(e) => setForm({ ...form, department_uid: e.target.value })}
              disabled={!form.subplant_uid}
            >
              <option value="">{form.subplant_uid ? 'Select Department' : 'Select Subplant first'}</option>
              {departments.map((d) => (<option key={d.id} value={d.id}>{d.department_name || d.department_id}</option>))}
            </IconSelect>

            <IconSelect
              id="area"
              icon={MapPin}
              label="Area"
              value={form.area_uid}
              onChange={(e) => setForm({ ...form, area_uid: e.target.value })}
              disabled={!form.department_uid}
            >
              <option value="">{form.department_uid ? 'Select Area' : 'Select Department first'}</option>
              {areas.map((a) => (<option key={a.id} value={a.id}>{a.area_name || a.area_id}</option>))}
            </IconSelect>

            <IconInput id="lo" icon={ArrowDown} placeholder="Lo Limit" value={form.lo_limit} onChange={(e) => setForm({ ...form, lo_limit: e.target.value })} type="number" />
            <IconInput id="hi" icon={ArrowUp} placeholder="Hi Limit" value={form.hi_limit} onChange={(e) => setForm({ ...form, hi_limit: e.target.value })} type="number" />
          </div>

          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => { setEditing(false); setForm(emptyForm); }} className="border-gray-300">
              Cancel
            </Button>
            <Button onClick={upsert} disabled={busy} className="bg-blue-600 hover:bg-blue-700">
              <Save size={16} className="mr-1" />Save Tag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EnvironmentalMonitoringIntegration;