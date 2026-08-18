// src/components/submodules/Procurement/VendorManagement.jsx
import React, { useEffect, useMemo, useState, useRef } from "react";
import toast from "react-hot-toast";
import {
  Building2,
  Plus,
  Search,
  Save,
  Trash2,
  Edit,
  RefreshCw,
  Mail,
  Phone,
  MapPin,
  Star,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Printer,
  FileText,
  Hash,
  Tags,
  Clock3,
  Info,
  Sparkles,
  LockKeyhole,
  AlertTriangle,
  X,
  Eye,
  User,
  Shield,
  Filter,
  ChevronDown,
  ChevronUp,
  Download,
  Upload,
  Copy,
  Globe,
  Package,
  Calendar
} from "lucide-react";

import { supabase } from "../../../utils/supabaseClient";
import { useAuth } from "../../../contexts/AuthContext";
import Button from "../../ui/button";
import { Card } from "../../ui/card";
import Input from "../../ui/input";
import Label from "../../ui/label";

import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";
import logo from "../../../assets/logo.png";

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
const StatusBadge = ({ status, size = "md" }) => {
  const getStyles = () => {
    switch(status?.toLowerCase()) {
      case "active":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "inactive":
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-600 border-gray-200";
    }
  };

  const sizeClasses = size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs";

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border ${getStyles()} ${sizeClasses}`}>
      {status?.toLowerCase() === "active" && <CheckCircle2 size={size === "sm" ? 10 : 12} />}
      {status}
    </span>
  );
};

/* ---------- CategoryBadge component ---------- */
const CategoryBadge = ({ category }) => {
  const getColor = () => {
    switch(category) {
      case "Raw Materials":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "Packaging Materials":
        return "bg-green-100 text-green-800 border-green-200";
      case "Miscellaneous Items":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "Spare Parts":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "Equipment":
        return "bg-rose-100 text-rose-800 border-rose-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  return (
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs border ${getColor()}`}>
      {category}
    </span>
  );
};

/* ---------- RatingStars component ---------- */
const RatingStars = ({ rating }) => {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`w-4 h-4 ${
            n <= Number(rating || 0)
              ? "fill-yellow-400 stroke-yellow-400"
              : "stroke-gray-300 fill-transparent"
          }`}
        />
      ))}
    </div>
  );
};

/* ---------- WhiteChip component for brand header ---------- */
const WhiteChip = ({ children }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 text-blue-800 px-2 py-[2px] text-[11px] border border-white/70 shadow-sm">
    {children}
  </span>
);

/* ---------- SkeletonLine component ---------- */
const SkeletonLine = ({ w = "w-40", h = "h-5" }) => (
  <div className={`animate-pulse bg-gray-200 rounded ${w} ${h}`} />
);

const CATEGORIES = [
  "Raw Materials",
  "Packaging Materials",
  "Miscellaneous Items",
  "Spare Parts",
  "Equipment",
];

const PAGE_SIZES = [10, 25, 50];

const emptyVendor = {
  vendor_code: "",
  name: "",
  category: "Raw Materials",
  contact_person: "",
  email: "",
  phone: "",
  gstin: "",
  address1: "",
  address2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "",
  payment_terms: "Net 30",
  lead_time_days: 7,
  rating: 3,
  status: "Active",
  notes: "",
};

const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ""));

/* ------------------------------ Printable ------------------------------ */
const PrintableVendor = React.forwardRef(({ row }, ref) => {
  if (!row) return null;
  return (
    <div id="print-root" ref={ref}>
      <div className="rx-sheet bg-white text-black p-6">
        {/* Letterhead */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b">
          <div className="flex items-center gap-3">
            <img src={logo} alt="DigitizerX" className="w-12 h-12 object-contain" />
            <div className="text-xl font-semibold">DigitizerX</div>
          </div>
          <div className="text-sm text-gray-600 text-right">
            <div className="font-medium">Vendor Details</div>
            <div>Printed: {new Date().toLocaleString()}</div>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-2 gap-6 text-sm">
          {/* Identity */}
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900 mb-2">Identity</h3>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-gray-600">Vendor Code:</span>
              <span className="font-medium">{row.vendor_code || "—"}</span>
              <span className="text-gray-600">Name:</span>
              <span className="font-medium">{row.name}</span>
              <span className="text-gray-600">Category:</span>
              <span className="font-medium">{row.category}</span>
              <span className="text-gray-600">Status:</span>
              <span className="font-medium">{row.status}</span>
              <span className="text-gray-600">Rating:</span>
              <span className="font-medium">{Number(row.rating || 0)}/5</span>
            </div>
          </div>

          {/* Contact */}
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900 mb-2">Contact</h3>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-gray-600">Contact Person:</span>
              <span className="font-medium">{row.contact_person || "—"}</span>
              <span className="text-gray-600">Email:</span>
              <span className="font-medium">{row.email || "—"}</span>
              <span className="text-gray-600">Phone:</span>
              <span className="font-medium">{row.phone || "—"}</span>
              <span className="text-gray-600">GSTIN:</span>
              <span className="font-medium">{row.gstin || "—"}</span>
            </div>
          </div>

          {/* Address */}
          <div className="col-span-2 space-y-2">
            <h3 className="font-semibold text-gray-900 mb-2">Address</h3>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-gray-600">Address Line 1:</span>
              <span className="font-medium">{row.address1 || "—"}</span>
              <span className="text-gray-600">Address Line 2:</span>
              <span className="font-medium">{row.address2 || ""}</span>
              <span className="text-gray-600">City/State/Zip:</span>
              <span className="font-medium">
                {[row.city, row.state, row.postal_code].filter(Boolean).join(", ") || "—"}
              </span>
              <span className="text-gray-600">Country:</span>
              <span className="font-medium">{row.country || "—"}</span>
            </div>
          </div>

          {/* Commercial */}
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900 mb-2">Commercial</h3>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-gray-600">Payment Terms:</span>
              <span className="font-medium">{row.payment_terms || "—"}</span>
              <span className="text-gray-600">Lead Time:</span>
              <span className="font-medium">
                {row.lead_time_days ? `${row.lead_time_days} days` : "—"}
              </span>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900 mb-2">Notes</h3>
            <div className="whitespace-pre-wrap border p-2 rounded min-h-[60px]">
              {row.notes || "—"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
PrintableVendor.displayName = "PrintableVendor";

/* ------------------------------ main ------------------------------ */
const VendorManagement = () => {
  const { user, acl } = useAuth();

  // ✅ Only Admin/Super Admin can Edit/Delete/Status changes
  const isAdmin = useMemo(() => {
    const role = String(acl?.role || "").toLowerCase();
    return !!acl?.isAdmin || role === "admin" || role === "super admin" || role === "superadmin";
  }, [acl]);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);

  // Add/Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyVendor });

  // Quick Edit palette (hidden searchable dropdown)
  const [showQuickEdit, setShowQuickEdit] = useState(false);
  const [quickVal, setQuickVal] = useState("");

  const [previewRow, setPreviewRow] = useState(null);
  const printRef = useRef(null);
  const loadToastId = useRef("vendors-load");

  const filters = useMemo(
    () => ({ q, category, status, page, pageSize }),
    [q, category, status, page, pageSize]
  );

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const load = async () => {
    setLoading(true);
    const p = (async () => {
      let query = supabase.from("vendors").select("*", { count: "exact" });

      if (category !== "All") {
        query = query.eq("category", category);
      }
      if (status !== "All") {
        query = query.eq("status", status);
      }
      if (q.trim()) {
        const like = "%" + q.trim() + "%";
        query = query.or(
          "name.ilike." + like + ",vendor_code.ilike." + like + ",email.ilike." + like
        );
      }

      query = query
        .order("updated_at", { ascending: false })
        .range((page - 1) * pageSize, (page - 1) * pageSize + pageSize - 1);

      const { data, error, count } = await query;
      if (error) throw error;
      setRows(data || []);
      setTotal(count || 0);
      return "Loaded " + String(count || 0) + " vendors";
    })();

    toast.promise(
      p,
      {
        loading: "Loading vendors...",
        success: (m) => m,
        error: (e) => e.message || "Failed to load vendors",
      },
      { id: loadToastId.current }
    );

    try {
      await p;
    } catch {
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({ ...emptyVendor });
    setEditingId(null);
  };

  const openAdd = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (row) => {
    if (!isAdmin) {
      toast.error("Edit is restricted to Admin accounts.");
      return;
    }
    setEditingId(row.id);
    setForm({ ...emptyVendor, ...row });
    setFormOpen(true);
  };

  const validate = () => {
    if (!form.name.trim()) {
      toast.error("Vendor name is required");
      return false;
    }
    if (!CATEGORIES.includes(form.category)) {
      toast.error("Pick a valid category");
      return false;
    }
    if (form.email && !isEmail(form.email)) {
      toast.error("Email looks invalid");
      return false;
    }
    return true;
  };

  const save = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!validate()) return;

    // ✅ Pro users can add, but cannot edit existing vendors
    if (editingId && !isAdmin) {
      toast.error("Update is restricted to Admin accounts.");
      return;
    }

    const payload = {
      ...form,
      lead_time_days: parseInt(form.lead_time_days || 0, 10),
      rating: parseInt(form.rating || 0, 10),
      created_by: user?.id || null,
    };

    const p = (async () => {
      if (editingId) {
        const { error } = await supabase
          .from("vendors")
          .update(payload)
          .eq("id", editingId)
          .select()
          .single();
        if (error) throw error;
        return "updated";
      } else {
        const { error } = await supabase
          .from("vendors")
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        return "created";
      }
    })();

    toast
      .promise(p, {
        loading: "Saving...",
        success: (m) => "Vendor " + m,
        error: (e) => e.message || "Save failed",
      })
      .then(() => {
        setFormOpen(false);
        resetForm();
        load();
      })
      .catch(() => { });
  };

  const remove = (row) => {
    if (!isAdmin) {
      toast.error("Delete is restricted to Admin accounts.");
      return;
    }

    if (!confirm(`Are you sure you want to delete vendor "${row.name}"?`)) return;

    const p = (async () => {
      const { error } = await supabase.from("vendors").delete().eq("id", row.id);
      if (error) throw error;
      return "deleted";
    })();

    toast
      .promise(p, {
        loading: "Deleting...",
        success: "Vendor deleted",
        error: (e) => e.message || "Delete failed",
      })
      .then(() => load())
      .catch(() => { });
  };

  const toggleStatus = (row) => {
    if (!isAdmin) {
      toast.error("Status change is restricted to Admin accounts.");
      return;
    }

    const next = row.status === "Active" ? "Inactive" : "Active";
    const p = (async () => {
      const { error } = await supabase
        .from("vendors")
        .update({ status: next })
        .eq("id", row.id);
      if (error) throw error;
      return next;
    })();

    toast
      .promise(p, {
        loading: "Updating...",
        success: (s) => "Marked " + s,
        error: (e) => e.message || "Update failed",
      })
      .then(() => load())
      .catch(() => { });
  };

  const openPreview = (row) => {
    setPreviewRow(row);
  };

  const printRow = (row) => {
    setPreviewRow(row);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const nextPage = () => setPage((p) => Math.min(totalPages, p + 1));
  const prevPage = () => setPage((p) => Math.max(1, p - 1));

  // Quick Edit: find by code or name (case-insensitive)
  const quickGo = () => {
    if (!isAdmin) {
      toast.error("Quick Edit is restricted to Admin accounts.");
      return;
    }
    const val = (quickVal || "").trim().toLowerCase();
    if (!val) {
      toast.error("Type name or code");
      return;
    }
    const row =
      rows.find((r) => (r.vendor_code || "").toLowerCase() === val) ||
      rows.find((r) => (r.name || "").toLowerCase().includes(val));
    if (!row) {
      toast.error("No match in current list");
      return;
    }
    openEdit(row);
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* Print styles */}
      <style
        dangerouslySetInnerHTML={{
          __html:
            ".screen-hidden{display:none;} @media print{ .screen-hidden{display:block;} }" +
            "@media print{" +
            "@page{size:A4 portrait;margin:12mm;}" +
            "body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}" +
            "body *{visibility:hidden !important;}" +
            "#print-root, #print-root *{visibility:visible !important;}" +
            "#print-root{position:absolute;left:0;top:0;width:100%;}" +
            "header,nav,aside,footer,.no-print{display:none !important;}" +
            "}" +
            ".rx-sheet{max-width:900px;margin:0 auto;}",
        }}
      />

      {/* Brand header */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-800 text-white sticky top-0 z-10 shadow-md no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Building2 className="h-6 w-6 text-blue-200" />
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Vendor Management</h1>
            </div>

            {/* White chips for branding */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-2">
                <WhiteChip><Sparkles className="w-3 h-3" /> Pro UI</WhiteChip>
                <WhiteChip><Info className="w-3 h-3" /> Blue accents</WhiteChip>
                {!isAdmin && (
                  <WhiteChip><LockKeyhole className="w-3 h-3" /> Edit/Delete restricted</WhiteChip>
                )}
              </div>
              <CompleteLearningStepButton flowKey="procurement" stepId="vendor-management" />
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Print-only island */}
        <div className="screen-hidden">
          <PrintableVendor ref={printRef} row={previewRow} />
        </div>

        {/* Main Card */}
        <Card className="p-4 sm:p-6 no-print">
          {/* Toggle filters button for mobile */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="md:hidden flex items-center justify-between w-full px-4 py-3 bg-gray-50 rounded-lg mb-4"
          >
            <span className="text-sm font-medium flex items-center gap-2">
              <Filter size={16} className="text-blue-600" />
              Filters & Controls
            </span>
            {showFilters ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          <div className={`${showFilters ? 'block' : 'hidden'} md:block`}>
            <div className="grid grid-cols-1 lg:grid-cols-6 gap-4 items-end">
              {/* Search */}
              <div className="lg:col-span-2">
                <Label className="text-sm font-medium mb-1">Search Vendors</Label>
                <FieldShell icon={Search} colorClass="text-blue-600">
                  <Input
                    placeholder="name, email, code..."
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                  />
                </FieldShell>
              </div>

              {/* Category */}
              <div>
                <Label className="text-sm font-medium mb-1">Category</Label>
                <FieldShell icon={Tags} colorClass="text-emerald-600">
                  <Input
                    list="categoryList"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setPage(1);
                    }}
                    placeholder="All"
                  />
                  <datalist id="categoryList">
                    <option>All</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </FieldShell>
              </div>

              {/* Status */}
              <div>
                <Label className="text-sm font-medium mb-1">Status</Label>
                <FieldShell icon={CheckCircle2} colorClass="text-purple-600">
                  <Input
                    list="statusList"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                    placeholder="All"
                  />
                  <datalist id="statusList">
                    <option>All</option>
                    <option>Active</option>
                    <option>Inactive</option>
                  </datalist>
                </FieldShell>
              </div>

              {/* Action Buttons */}
              <div className="lg:col-span-2 flex items-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQ("");
                    setCategory("All");
                    setStatus("All");
                    setPage(1);
                  }}
                  className="flex-1"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Reset
                </Button>
                <Button onClick={openAdd} className="flex-1">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Vendor
                </Button>
              </div>
            </div>

            {/* Quick Edit toggle */}
            <div className="mt-4 flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => setShowQuickEdit((s) => !s)}
                disabled={!isAdmin}
                title={!isAdmin ? "Admin only" : "Open quick edit"}
                className="inline-flex items-center"
              >
                <Edit className="w-4 h-4 mr-2" />
                {showQuickEdit ? "Hide Quick Edit" : "Quick Edit"}
              </Button>
            </div>
          </div>

          {/* Quick Edit palette */}
          {showQuickEdit && (
            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div className="md:col-span-2">
                  <Label className="text-sm font-medium mb-1">Find Vendor to Edit</Label>
                  <FieldShell icon={Search} colorClass="text-blue-600">
                    <Input
                      list="vendorsList"
                      placeholder="Type vendor code or name..."
                      value={quickVal}
                      onChange={(e) => setQuickVal(e.target.value)}
                    />
                    <datalist id="vendorsList">
                      {rows.map((r) => (
                        <option
                          key={r.id}
                          value={(r.vendor_code ? `${r.vendor_code} ` : "") + r.name}
                        />
                      ))}
                    </datalist>
                  </FieldShell>
                </div>
                <div className="flex gap-2">
                  <Button onClick={quickGo} className="flex-1">
                    <Edit className="w-4 h-4 mr-2" />
                    Edit
                  </Button>
                  <Button variant="secondary" onClick={() => setQuickVal("")}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Pagination controls */}
          <div className="mt-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <span>Rows per page:</span>
              <select
                className="border rounded-lg px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(parseInt(e.target.value, 10));
                  setPage(1);
                }}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={prevPage} disabled={page === 1}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-sm">
                Page {page} of {totalPages}
              </span>
              <Button size="sm" variant="outline" onClick={nextPage} disabled={page === totalPages}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </Card>

        {/* Vendors Table */}
        <Card className="mt-4 overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left p-3">Vendor Code</th>
                  <th className="text-left p-3">Name</th>
                  <th className="text-left p-3">Category</th>
                  <th className="text-left p-3">Contact</th>
                  <th className="text-left p-3">GSTIN</th>
                  <th className="text-left p-3">Lead Time</th>
                  <th className="text-left p-3">Rating</th>
                  <th className="text-left p-3">Status</th>
                  <th className="p-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={"s-" + String(i)} className="border-t">
                      {Array.from({ length: 9 }).map((__, j) => (
                        <td key={`sk-${i}-${j}`} className="p-3">
                          <SkeletonLine w="w-full" h="h-5" />
                        </td>
                      ))}
                    </tr>
                  ))}

                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-gray-500">
                      No vendors found. Click "Add Vendor" to create one.
                    </td>
                  </tr>
                )}

                {!loading &&
                  rows.map((r) => (
                    <tr key={r.id} className="border-t hover:bg-gray-50 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <Hash className="w-4 h-4 text-blue-600" />
                          <span className="font-medium">{r.vendor_code || "—"}</span>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{r.name}</div>
                      </td>
                      <td className="p-3">
                        <CategoryBadge category={r.category} />
                      </td>
                      <td className="p-3">
                        <div className="space-y-1">
                          {r.contact_person && (
                            <div className="flex items-center gap-1 text-xs">
                              <User className="w-3 h-3 text-gray-500" />
                              {r.contact_person}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-2">
                            {r.email && (
                              <span className="inline-flex items-center gap-1 text-xs text-blue-600">
                                <Mail className="w-3 h-3" />
                                {r.email}
                              </span>
                            )}
                            {r.phone && (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                                <Phone className="w-3 h-3" />
                                {r.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-xs">{r.gstin || "—"}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1 text-xs">
                          <Clock3 className="w-3 h-3 text-orange-600" />
                          {r.lead_time_days ? `${r.lead_time_days}d` : "—"}
                        </span>
                      </td>
                      <td className="p-3">
                        <RatingStars rating={r.rating} />
                      </td>
                      <td className="p-3">
                        <StatusBadge status={r.status} size="sm" />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Preview"
                            onClick={() => openPreview(r)}
                            className="inline-flex items-center p-2"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Print"
                            onClick={() => printRow(r)}
                            className="inline-flex items-center p-2"
                          >
                            <Printer className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEdit(r)}
                            disabled={!isAdmin}
                            title={!isAdmin ? "Admin only" : "Edit vendor"}
                            className="inline-flex items-center p-2"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleStatus(r)}
                            disabled={!isAdmin}
                            title={!isAdmin ? "Admin only" : r.status === "Active" ? "Deactivate" : "Activate"}
                            className="inline-flex items-center p-2"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => remove(r)}
                            disabled={!isAdmin}
                            title={!isAdmin ? "Admin only" : "Delete vendor"}
                            className="inline-flex items-center p-2 text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Inline Preview */}
        {previewRow && (
          <Card className="mt-4 p-6 no-print">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <img src={logo} alt="DigitizerX" className="w-10 h-10 object-contain" />
                <div>
                  <h3 className="text-lg font-semibold">Vendor Details Preview</h3>
                  <p className="text-sm text-gray-500">{previewRow.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button onClick={() => window.print()}>
                  <Printer className="w-4 h-4 mr-2" />
                  Print
                </Button>
                <Button variant="secondary" onClick={() => setPreviewRow(null)}>
                  <X className="w-4 h-4 mr-2" />
                  Close
                </Button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h4 className="font-medium text-gray-700 mb-2">Identity</h4>
                  <div className="space-y-1 text-sm">
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Vendor Code:</span>
                      <span className="font-medium">{previewRow.vendor_code || "—"}</span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Name:</span>
                      <span className="font-medium">{previewRow.name}</span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Category:</span>
                      <span><CategoryBadge category={previewRow.category} /></span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Status:</span>
                      <span><StatusBadge status={previewRow.status} /></span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Rating:</span>
                      <span><RatingStars rating={previewRow.rating} /></span>
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h4 className="font-medium text-gray-700 mb-2">Contact</h4>
                  <div className="space-y-1 text-sm">
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Contact Person:</span>
                      <span>{previewRow.contact_person || "—"}</span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Email:</span>
                      <span className="text-blue-600">{previewRow.email || "—"}</span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Phone:</span>
                      <span className="text-emerald-600">{previewRow.phone || "—"}</span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">GSTIN:</span>
                      <span>{previewRow.gstin || "—"}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h4 className="font-medium text-gray-700 mb-2 flex items-center gap-1">
                    <MapPin className="w-4 h-4" /> Address
                  </h4>
                  <div className="text-sm space-y-1">
                    <div>{previewRow.address1 || "—"}</div>
                    {previewRow.address2 && <div>{previewRow.address2}</div>}
                    <div>
                      {[previewRow.city, previewRow.state, previewRow.postal_code].filter(Boolean).join(", ") || "—"}
                    </div>
                    <div className="flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      {previewRow.country || "—"}
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h4 className="font-medium text-gray-700 mb-2">Commercial</h4>
                  <div className="space-y-1 text-sm">
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Payment Terms:</span>
                      <span>{previewRow.payment_terms || "—"}</span>
                    </div>
                    <div className="grid grid-cols-2">
                      <span className="text-gray-500">Lead Time:</span>
                      <span>{previewRow.lead_time_days ? `${previewRow.lead_time_days} days` : "—"}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h4 className="font-medium text-gray-700 mb-2">Notes</h4>
                  <p className="text-sm whitespace-pre-wrap">{previewRow.notes || "—"}</p>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Add/Edit Modal */}
        {formOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 no-print">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[90vh] overflow-y-auto">
              <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  {editingId ? <Edit className="w-5 h-5 text-blue-600" /> : <Plus className="w-5 h-5 text-green-600" />}
                  {editingId ? "Edit Vendor" : "Add New Vendor"}
                </h2>
                <button
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={save} className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Building2 className="w-4 h-4 text-blue-600" /> Name *
                    </Label>
                    <FieldShell icon={Building2} colorClass="text-blue-600">
                      <Input
                        required
                        value={form.name}
                        onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                        placeholder="Vendor name"
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Tags className="w-4 h-4 text-emerald-600" /> Category *
                    </Label>
                    <FieldShell icon={Tags} colorClass="text-emerald-600">
                      <Input
                        list="catFormList"
                        value={form.category}
                        onChange={(e) => setForm((s) => ({ ...s, category: e.target.value }))}
                        placeholder="Select category"
                      />
                      <datalist id="catFormList">
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Hash className="w-4 h-4 text-indigo-600" /> Vendor Code
                    </Label>
                    <FieldShell icon={Hash} colorClass="text-indigo-600">
                      <Input
                        value={form.vendor_code}
                        onChange={(e) => setForm((s) => ({ ...s, vendor_code: e.target.value }))}
                        placeholder="e.g., VND001"
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <User className="w-4 h-4 text-purple-600" /> Contact Person
                    </Label>
                    <FieldShell icon={User} colorClass="text-purple-600">
                      <Input
                        value={form.contact_person}
                        onChange={(e) => setForm((s) => ({ ...s, contact_person: e.target.value }))}
                        placeholder="Contact person"
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Mail className="w-4 h-4 text-blue-600" /> Email
                    </Label>
                    <FieldShell icon={Mail} colorClass="text-blue-600">
                      <Input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                        placeholder="email@example.com"
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Phone className="w-4 h-4 text-emerald-600" /> Phone
                    </Label>
                    <FieldShell icon={Phone} colorClass="text-emerald-600">
                      <Input
                        value={form.phone}
                        onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                        placeholder="Phone number"
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Hash className="w-4 h-4 text-amber-600" /> GSTIN
                    </Label>
                    <FieldShell icon={Hash} colorClass="text-amber-600">
                      <Input
                        value={form.gstin}
                        onChange={(e) => setForm((s) => ({ ...s, gstin: e.target.value }))}
                        placeholder="GSTIN"
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Clock3 className="w-4 h-4 text-orange-600" /> Lead Time (days)
                    </Label>
                    <FieldShell icon={Clock3} colorClass="text-orange-600">
                      <Input
                        type="number"
                        min={0}
                        value={form.lead_time_days}
                        onChange={(e) => setForm((s) => ({ ...s, lead_time_days: e.target.value }))}
                      />
                    </FieldShell>
                  </div>

                  <div>
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Star className="w-4 h-4 text-yellow-600" /> Rating (1-5)
                    </Label>
                    <FieldShell icon={Star} colorClass="text-yellow-600">
                      <Input
                        type="number"
                        min={1}
                        max={5}
                        value={form.rating}
                        onChange={(e) => setForm((s) => ({ ...s, rating: e.target.value }))}
                      />
                    </FieldShell>
                  </div>

                  <div className="md:col-span-3">
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <MapPin className="w-4 h-4 text-rose-600" /> Address
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <FieldShell icon={MapPin} colorClass="text-rose-600">
                        <Input
                          value={form.address1}
                          onChange={(e) => setForm((s) => ({ ...s, address1: e.target.value }))}
                          placeholder="Address line 1"
                        />
                      </FieldShell>
                      <Input
                        value={form.address2}
                        onChange={(e) => setForm((s) => ({ ...s, address2: e.target.value }))}
                        placeholder="Address line 2"
                      />
                      <Input
                        value={form.city}
                        onChange={(e) => setForm((s) => ({ ...s, city: e.target.value }))}
                        placeholder="City"
                      />
                      <Input
                        value={form.state}
                        onChange={(e) => setForm((s) => ({ ...s, state: e.target.value }))}
                        placeholder="State"
                      />
                      <Input
                        value={form.postal_code}
                        onChange={(e) => setForm((s) => ({ ...s, postal_code: e.target.value }))}
                        placeholder="Postal code"
                      />
                      <Input
                        value={form.country}
                        onChange={(e) => setForm((s) => ({ ...s, country: e.target.value }))}
                        placeholder="Country"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-3">
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <Package className="w-4 h-4 text-purple-600" /> Payment Terms
                    </Label>
                    <FieldShell icon={Package} colorClass="text-purple-600">
                      <Input
                        value={form.payment_terms}
                        onChange={(e) => setForm((s) => ({ ...s, payment_terms: e.target.value }))}
                        placeholder="Net 30 / Net 45 / Advance"
                      />
                    </FieldShell>
                  </div>

                  <div className="md:col-span-3">
                    <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                      <FileText className="w-4 h-4 text-gray-600" /> Notes
                    </Label>
                    <FieldShell icon={FileText} colorClass="text-gray-600">
                      <textarea
                        value={form.notes}
                        onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm min-h-[80px]"
                        placeholder="Additional notes"
                      />
                    </FieldShell>
                  </div>
                </div>

                {!isAdmin && editingId ? (
                  <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-sm text-amber-700 flex items-center gap-2">
                      <AlertTriangle size={16} />
                      Editing an existing vendor is restricted to Admin accounts. Close this dialog and request an update from your Admin.
                    </p>
                  </div>
                ) : null}

                <div className="mt-6 flex gap-2 justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setFormOpen(false);
                      resetForm();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="inline-flex items-center">
                    <Save className="w-4 h-4 mr-2" />
                    {editingId ? "Update" : "Create"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VendorManagement;