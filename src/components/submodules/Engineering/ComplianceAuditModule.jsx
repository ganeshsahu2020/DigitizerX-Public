// src/components/submodules/Engineering/ComplianceAuditModule.jsx
import React, { useEffect, useMemo, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
  ShieldCheck, Plus, Save, Edit3, Search, Filter, X, AlertCircle,
  CheckCircle, Clock, XCircle, FileText, Layers, ChevronDown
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
    open: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', icon: AlertCircle },
    'under review': { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', icon: Clock },
    closed: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', icon: CheckCircle },
    canceled: { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200', icon: XCircle }
  };
  const { bg, text, border, icon: Icon } = config[s] || config.open;
  
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${bg} ${text} ${border}`}>
      <Icon size={12} />
      {status}
    </span>
  );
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

/* ---------- Mobile Card Components ---------- */
const MobileDeviationCard = ({ deviation, onEdit }) => {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2 shadow-sm">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <AlertCircle size={16} className="text-blue-600" />
          <span className="font-mono text-xs font-medium text-gray-900">{deviation.dev_code}</span>
        </div>
        <StatusBadge status={deviation.status} />
      </div>

      <h3 className="font-medium text-gray-900 text-sm mb-1">{deviation.title}</h3>
      <p className="text-xs text-gray-600 mb-3 line-clamp-2">{deviation.description || 'No description'}</p>

      {/* Action Buttons */}
      <div className="flex gap-2">
        <button
          onClick={() => onEdit(deviation)}
          className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium"
        >
          <Edit3 size={14} /> Edit
        </button>
      </div>
    </div>
  );
};

const MobileCAPACard = ({ capa }) => {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2 shadow-sm">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <FileText size={16} className="text-blue-600" />
          <span className="font-mono text-xs font-medium text-gray-900">{capa.capa_code}</span>
        </div>
        <StatusBadge status={capa.status} />
      </div>

      <h3 className="font-medium text-gray-900 text-sm mb-1">{capa.title}</h3>
      {capa.due_date && (
        <div className="text-xs text-gray-500">
          Due: {new Date(capa.due_date).toLocaleDateString()}
        </div>
      )}
    </div>
  );
};

/* ---------- Main Component ---------- */
const ComplianceAuditModule = () => {
  const [dev, setDev] = useState([]);
  const [capa, setCapa] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState({ id: null, dev_code: '', title: '', description: '', status: 'Open' });
  const [editing, setEditing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Fetching data from Supabase
  const fetchAll = async () => {
    setLoading(true);
    try {
      const d = await supabase.from('deviation').select('*').order('opened_at', { ascending: false });
      if (!d.error) {
        setDev(d.data || []);
      } else {
        toast.error('Failed to load deviations');
      }
      
      const c = await supabase.from('capa').select('*').order('created_at', { ascending: false });
      if (!c.error) {
        setCapa(c.data || []);
      } else {
        toast.error('Failed to load CAPAs');
      }
    } catch (e) {
      toast.error(e.message || 'Load failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let filtered = dev;
    
    // Apply search filter
    if (s) {
      filtered = filtered.filter((r) => 
        [r.dev_code, r.title, r.status].some((x) => String(x || '').toLowerCase().includes(s))
      );
    }
    
    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }
    
    return filtered;
  }, [dev, q, statusFilter]);

  const upsert = async () => {
    try {
      if (!form.dev_code.trim()) throw new Error('Deviation Code required');
      if (!form.title.trim()) throw new Error('Title required');

      const payload = { 
        dev_code: form.dev_code.trim(), 
        title: form.title.trim(), 
        description: form.description.trim() || null, 
        status: form.status 
      };
      
      if (form.id) {
        const { error } = await supabase.from('deviation').update(payload).eq('id', form.id);
        if (error) throw error;
        toast.success('Deviation updated');
      } else {
        const { error } = await supabase.from('deviation').insert([payload]);
        if (error) throw error;
        toast.success('Deviation created');
      }
      
      setEditing(false);
      setForm({ id: null, dev_code: '', title: '', description: '', status: 'Open' });
      fetchAll();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const statusOptions = [
    { value: 'all', label: 'All Statuses' },
    { value: 'Open', label: 'Open' },
    { value: 'Under Review', label: 'Under Review' },
    { value: 'Closed', label: 'Closed' },
    { value: 'Canceled', label: 'Canceled' }
  ];

  return (
    <div className="min-h-screen bg-gray-100">
      <Toaster position="top-right" toastOptions={{ className: 'border-l-4 border-blue-600' }} />

      {/* Header with blue gradient */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 sm:px-6 py-4 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck size={24} className="text-blue-100" />
            <h1 className="text-xl font-semibold">Compliance & Audit</h1>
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
                placeholder='Search deviations...'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            <select
              className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {statusOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>

            <Button onClick={() => setEditing(true)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 font-medium">
              <Plus size={16} className='mr-1' />New Deviation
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
                placeholder='Search deviations...'
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select
              className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 w-full"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {statusOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <Button onClick={() => setEditing(true)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0 w-full">
              <Plus size={14} className='mr-1' />New Deviation
            </Button>
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Deviation List */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 font-semibold text-gray-900 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
              <AlertCircle size={16} className="text-blue-600" />
              Deviations
              <span className="ml-auto text-xs font-normal text-gray-500">
                {filtered.length} record(s)
              </span>
            </div>

            {loading ? (
              <div className="p-4">
                <SkeletonBlock rows={4} cols={4} />
              </div>
            ) : (
              <>
                {/* Desktop table view */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="p-3 text-left font-medium text-gray-600">Code</th>
                        <th className="p-3 text-left font-medium text-gray-600">Title</th>
                        <th className="p-3 text-left font-medium text-gray-600">Status</th>
                        <th className="p-3 text-left font-medium text-gray-600">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((r) => (
                        <tr key={r.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                          <td className="p-3 font-mono text-xs text-gray-900">{r.dev_code}</td>
                          <td className="p-3 text-gray-700 max-w-xs truncate">{r.title}</td>
                          <td className="p-3"><StatusBadge status={r.status} /></td>
                          <td className="p-3">
                            <button
                              onClick={() => {
                                setForm({ 
                                  id: r.id, 
                                  dev_code: r.dev_code, 
                                  title: r.title, 
                                  description: r.description || '', 
                                  status: r.status 
                                });
                                setEditing(true);
                              }}
                              className="p-1.5 hover:bg-blue-50 rounded-lg text-blue-600 transition-colors"
                              title="Edit"
                            >
                              <Edit3 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!filtered.length && (
                        <tr>
                          <td className="p-8 text-center text-gray-500" colSpan={4}>
                            No deviations found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card view */}
                <div className="lg:hidden p-3">
                  {filtered.map((r) => (
                    <MobileDeviationCard
                      key={r.id}
                      deviation={r}
                      onEdit={(dev) => {
                        setForm({ 
                          id: dev.id, 
                          dev_code: dev.dev_code, 
                          title: dev.title, 
                          description: dev.description || '', 
                          status: dev.status 
                        });
                        setEditing(true);
                      }}
                    />
                  ))}
                  {!filtered.length && (
                    <div className="text-sm text-gray-500 text-center py-8">No deviations found.</div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* CAPA List */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 font-semibold text-gray-900 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
              <FileText size={16} className="text-blue-600" />
              Recent CAPA
              <span className="ml-auto text-xs font-normal text-gray-500">
                {capa.length} record(s)
              </span>
            </div>

            {loading ? (
              <div className="p-4">
                <SkeletonBlock rows={4} cols={3} />
              </div>
            ) : (
              <>
                {/* Desktop table view */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="p-3 text-left font-medium text-gray-600">Code</th>
                        <th className="p-3 text-left font-medium text-gray-600">Title</th>
                        <th className="p-3 text-left font-medium text-gray-600">Status</th>
                        <th className="p-3 text-left font-medium text-gray-600">Due Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {capa.map((r) => (
                        <tr key={r.id} className="border-t border-gray-100 hover:bg-gray-50 transition-colors">
                          <td className="p-3 font-mono text-xs text-gray-900">{r.capa_code}</td>
                          <td className="p-3 text-gray-700 max-w-xs truncate">{r.title}</td>
                          <td className="p-3"><StatusBadge status={r.status} /></td>
                          <td className="p-3 text-gray-600">
                            {r.due_date ? new Date(r.due_date).toLocaleDateString() : '-'}
                          </td>
                        </tr>
                      ))}
                      {!capa.length && (
                        <tr>
                          <td className="p-8 text-center text-gray-500" colSpan={4}>
                            No CAPAs found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card view */}
                <div className="lg:hidden p-3">
                  {capa.map((r) => (
                    <MobileCAPACard key={r.id} capa={r} />
                  ))}
                  {!capa.length && (
                    <div className="text-sm text-gray-500 text-center py-8">No CAPAs found.</div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <AlertCircle size={20} className="text-blue-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Open Deviations</div>
                <div className="text-2xl font-semibold text-gray-900">
                  {dev.filter(d => d.status === 'Open').length}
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
                <div className="text-xs text-gray-500">Under Review</div>
                <div className="text-2xl font-semibold text-gray-900">
                  {dev.filter(d => d.status === 'Under Review').length}
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-100 rounded-lg">
                <CheckCircle size={20} className="text-emerald-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Closed Deviations</div>
                <div className="text-2xl font-semibold text-gray-900">
                  {dev.filter(d => d.status === 'Closed').length}
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 rounded-lg">
                <FileText size={20} className="text-purple-700" />
              </div>
              <div>
                <div className="text-xs text-gray-500">Total CAPA</div>
                <div className="text-2xl font-semibold text-gray-900">{capa.length}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Deviation Form Modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-xl shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                {form.id ? 'Edit' : 'New'} Deviation
              </h3>
              <button 
                onClick={() => {
                  setEditing(false);
                  setForm({ id: null, dev_code: '', title: '', description: '', status: 'Open' });
                }}
                className="text-gray-500 hover:text-gray-700"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Deviation Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                    placeholder="DEV-001"
                    value={form.dev_code}
                    onChange={(e) => setForm({ ...form, dev_code: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                  <select
                    className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option>Open</option>
                    <option>Under Review</option>
                    <option>Closed</option>
                    <option>Canceled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Title <span className="text-rose-500">*</span>
                </label>
                <input
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="Deviation title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  className="w-full border border-gray-300 rounded-lg p-2 bg-white shadow-sm focus:ring-2 focus:ring-blue-500"
                  rows={4}
                  placeholder="Detailed description of the deviation..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              {/* GMP Compliance Note */}
              <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 text-xs text-blue-800">
                <strong>GMP Note:</strong> All deviations must be documented with appropriate root cause analysis and CAPA if applicable.
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button 
                variant="outline" 
                onClick={() => {
                  setEditing(false);
                  setForm({ id: null, dev_code: '', title: '', description: '', status: 'Open' });
                }}
                className="border-gray-300"
              >
                Cancel
              </Button>
              <Button onClick={upsert} className="bg-blue-600 hover:bg-blue-700">
                <Save size={16} className="mr-1" /> Save Deviation
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ComplianceAuditModule;