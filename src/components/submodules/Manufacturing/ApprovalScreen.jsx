// src/components/submodules/production/ApprovalScreen.jsx
import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Search,
  CheckCircle2,
  XCircle,
  RefreshCcw,
  Eye,
  ChevronDown,
  ChevronUp,
  FileText,
  Info,
  X,
  UserCheck,
  Clock,
  AlertCircle,
  Shield,
  CheckCircle,
  Users,
  User,
  ArrowRight,
  Inbox
} from "lucide-react";

import { supabase } from "../../../utils/supabaseClient";
import Button from "../../ui/button";
import { Card } from "../../ui/card";
import Input from "../../ui/input";
import Label from "../../ui/label";
import { Skeleton } from "../../ui/skeleton";
import CompleteLearningStepButton from "../../pro/CompleteLearningStepButton";

/* utils */
const toPill = (s) => ({
  DRAFT: "bg-gray-100 text-gray-700",
  UNDER_REVIEW: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-rose-100 text-rose-800",
  RETIRED: "bg-gray-100 text-gray-700",
  PENDING: "bg-blue-100 text-blue-800",
  COMPLETED: "bg-emerald-100 text-emerald-800"
}[s] || "bg-gray-100 text-gray-700");

const ApprovalScreen = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [list, setList] = useState([]); // all approvals for me (pending + completed)
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState(null); // approver_row + recipe header
  const [approvers, setApprovers] = useState([]);
  const [steps, setSteps] = useState([]);
  const [reason, setReason] = useState("");
  const [signing, setSigning] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  // e-sign modal state
  const [esignOpen, setEsignOpen] = useState(false);
  const [esignName, setEsignName] = useState("");
  const [esignInitials, setEsignInitials] = useState("");
  const [esignRemark, setEsignRemark] = useState("");
  const [pendingDecision, setPendingDecision] = useState(null); // "APPROVED" | "REJECTED"

  useEffect(() => {
    (async () => {
      try {
        const u = (await supabase.auth.getUser()).data?.user || null;
        if (!u) {
          setLoading(false);
          return;
        }
        setUser(u);
        await loadInbox(u.email);
      } catch (e) {
        toast.error(e.message || "Load failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadInbox = async (email) => {
    const em = (email || "").toLowerCase();
    if (!em) {
      setList([]);
      return;
    }

    const { data, error } = await supabase
      .from("recipe_approvers")
      .select(`
        id,recipe_id,approver_id,approver_email,state,signed_at,reason,role_hint,created_at,
        recipes:recipe_id (recipe_id,product_code,product_name,version,status,process_type,created_at,effective_date)
      `)
      .eq("approver_email", em)
      .order("created_at", { ascending: false });

    if (error) throw error;
    setList(data || []);
  };

  const filtered = useMemo(() => {
    const t = (q || "").trim().toLowerCase();
    if (!t) return list;
    return list.filter((r) =>
      r.recipes?.product_code?.toLowerCase().includes(t) ||
      r.recipes?.product_name?.toLowerCase().includes(t) ||
      (r.recipes?.process_type || "").toLowerCase().includes(t) ||
      (r.state || "").toLowerCase().includes(t)
    );
  }, [q, list]);

  const openItem = async (row) => {
    setSelected(row);
    const [apprRes, opsRes, reqRes] = await Promise.all([
      supabase
        .from("recipe_approvers")
        .select("id,approver_id,approver_email,state,signed_at,reason,role_hint,created_at")
        .eq("recipe_id", row.recipe_id)
        .order("id", { ascending: true }),
      supabase
        .from("recipe_operations")
        .select("operation_id,sequence_number,operations(operation_name)")
        .eq("recipe_id", row.recipe_id)
        .order("sequence_number", { ascending: true }),
      supabase
        .from("operation_requirements")
        .select("*")
        .eq("recipe_id", row.recipe_id)
    ]);
    if (apprRes.error) {
      toast.error(apprRes.error.message);
    } else {
      setApprovers(apprRes.data || []);
    }
    if (opsRes.error || reqRes.error) {
      if (opsRes.error) toast.error(opsRes.error.message);
      if (reqRes.error) toast.error(reqRes.error.message);
      setSteps([]);
    } else {
      const mapReq = new Map((reqRes.data || []).map((x) => [x.operation_id, x]));
      const merged = (opsRes.data || []).map((r) => ({
        operation_id: r.operation_id,
        operation_name: r.operations?.operation_name || "",
        sequence_number: r.sequence_number,
        req: {
          weigh: !!mapReq.get(r.operation_id)?.requires_weighing,
          sample: !!mapReq.get(r.operation_id)?.requires_sampling,
          label: !!mapReq.get(r.operation_id)?.requires_label_printing,
          verify: !!mapReq.get(r.operation_id)?.requires_verification
        }
      }));
      setSteps(merged);
    }
  };

  const groupedApprovers = useMemo(() => {
    if (!approvers?.length) {
      return { creator: null, reviewers: [], approvers: [] };
    }

    const norm = (s) => (s || "").toLowerCase();
    let creator = null;
    const reviewers = [];
    const rest = [];

    approvers.forEach((a) => {
      const rh = norm(a.role_hint);
      if (rh.includes("creator")) {
        creator = a;
        return;
      }
      if (
        rh.includes("review") ||
        rh.includes("qa") ||
        rh.includes("quality") ||
        rh.includes("supervisor")
      ) {
        reviewers.push(a);
        return;
      }
      rest.push(a);
    });

    if (!creator && approvers.length) {
      const sorted = [...approvers].sort((a, b) => {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        return ta - tb;
      });
      creator = sorted[0];
      const id = creator.id;
      const idxRev = reviewers.findIndex((x) => x.id === id);
      const idxRest = rest.findIndex((x) => x.id === id);
      if (idxRev >= 0) reviewers.splice(idxRev, 1);
      if (idxRest >= 0) rest.splice(idxRest, 1);
    }

    return { creator, reviewers, approvers: rest };
  }, [approvers]);

  const myRow = useMemo(() => {
    if (!user || !user.email || !approvers?.length) { return null; }
    const em = (user.email || "").toLowerCase();
    return (
      approvers.find(
        (a) => (a.approver_email || "").toLowerCase() === em
      ) || null
    );
  }, [user, approvers]);

  const myState = myRow?.state || null;
  const mySignedAt = myRow?.signed_at || null;
  const hasFinalized = myState === "APPROVED" || myState === "REJECTED";
  const recipeStatus = selected?.recipes?.status || null;
  const recipeFinal = recipeStatus === "APPROVED" || recipeStatus === "REJECTED" || recipeStatus === "RETIRED";
  const signDisabled = signing || hasFinalized || recipeFinal;

  const logHistory = async ({ recipeId, action, remark, extras }) => {
    if (!recipeId) { return; }
    try {
      const email = user?.email || null;
      const defaultName = user?.user_metadata?.full_name || null;
      const name = extras?.name || defaultName || email;
      const initialsRaw = extras?.initials || (name ? name.split(" ").map((p) => p[0]).join("") : null);
      const payload = {
        recipe_id: recipeId,
        action,
        remark: remark || null,
        actor_email: email,
        actor_name: name,
        actor_initials: initialsRaw ? initialsRaw.toUpperCase() : null,
        snapshot: {
          header: selected?.recipes || null,
          steps
        }
      };
      await supabase.from("recipe_history").insert(payload);
    } catch (err) {
      console.warn("Recipe history insert failed (ApprovalScreen)", err);
    }
  };

  const sign = async (decision, esign) => {
    if (!selected) { return; }
    if (!user?.email) {
      toast.error("No logged-in email.");
      return;
    }

    if (hasFinalized) {
      toast.error(
        myState === "APPROVED"
          ? "You already approved this recipe."
          : "You already rejected this recipe."
      );
      return;
    }
    if (recipeFinal) {
      toast.error("This recipe is already finalized; no further approvals allowed.");
      return;
    }

    setSigning(true);

    const run = async () => {
      const now = new Date().toISOString();
      const emailLower = (user.email || "").toLowerCase();

      const existing = (approvers || []).find(
        (a) => (a.approver_email || "").toLowerCase() === emailLower
      );

      if (existing && (existing.state === "APPROVED" || existing.state === "REJECTED")) {
        throw new Error(
          existing.state === "APPROVED"
            ? "You already approved this recipe."
            : "You already rejected this recipe."
        );
      }

      const row = {
        recipe_id: selected.recipe_id,
        approver_id: user.id,
        approver_email: emailLower,
        role_hint: existing?.role_hint || "Inbox Approver",
        state: decision,
        signed_at: now,
        reason: decision === "REJECTED"
          ? (reason || esign?.remark || "Rejected via inbox screen")
          : null,
        signature_method: "session_auth",
        ip: null,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null
      };

      const { error: e1 } = await supabase
        .from("recipe_approvers")
        .upsert(row, { onConflict: "recipe_id,approver_email" });
      if (e1) throw e1;

      await supabase.from("recipe_audit").insert({
        recipe_id: selected.recipe_id,
        actor: (await supabase.auth.getUser()).data.user?.id,
        action: decision === "APPROVED" ? "APPROVE" : "REJECT",
        details: {
          by: emailLower,
          esign: {
            name: esign?.name || null,
            initials: esign?.initials || null,
            remark: esign?.remark || null
          }
        }
      });

      const histRemark = decision === "APPROVED"
        ? (esign?.remark || "Approved via inbox screen")
        : (reason || esign?.remark || "Rejected via inbox screen");

      await logHistory({
        recipeId: selected.recipe_id,
        action: decision,
        remark: histRemark,
        extras: { name: esign?.name, initials: esign?.initials }
      });

      const { data: fin, error: fe } = await supabase.rpc(
        "finalize_recipe_if_all_approved",
        { p_recipe: selected.recipe_id }
      );
      if (fe) throw fe;

      if (fin) {
        toast.success("All approvals collected. Recipe approved.");
      } else {
        toast.success(
          decision === "APPROVED" ? "Approval recorded." : "Rejection recorded."
        );
      }

      setReason("");
      await loadInbox(user.email);
      if (selected) {
        await openItem(selected);
      }
    };

    await toast.promise(run(), {
      loading: "Signing...",
      success: "Done",
      error: (e) => e.message || "Sign failed"
    });
    setSigning(false);
  };

  const { creator, reviewers, approvers: finalApprovers } = groupedApprovers;

  return (
    <div className="w-full">
      <InstructionModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* GMP Pharma Header with Blue Gradient */}
      <div className="w-full bg-gradient-to-r from-blue-700 to-blue-800 p-6 rounded-b-2xl shadow-lg border-b-2 border-blue-400">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <Shield className="w-6 h-6 text-blue-100" />
              <h1 className="text-white text-2xl font-semibold tracking-tight">
                Recipe Approvals
              </h1>
              <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full ml-2 border border-blue-300">
                21 CFR Part 11
              </span>
            </div>
            <p className="text-blue-100 text-sm mt-1 max-w-2xl">
              Review submitted recipes, inspect process steps, and record controlled approval or rejection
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
              onClick={() => loadInbox(user?.email)}
              className="bg-white/10 text-white px-3 border border-white/20 hover:bg-white/20 transition-colors"
            >
              <RefreshCcw className="w-4 h-4 mr-1" />
              Refresh
            </Button>

            <CompleteLearningStepButton
              flowKey="manufacturing"
              stepId="approval-screen"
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
            <span className="font-semibold">Electronic Signature Compliance:</span>{" "}
            This screen is approval-only. Users can review submitted recipe content and record an e-signed approve or reject decision. No recipe data can be edited or deleted here. All actions are logged with timestamp and signature method.
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
        {/* Inbox Panel */}
        <Card className="p-5 border-t-4 border-t-blue-600 shadow-md h-fit">
          <div className="flex items-center gap-2 mb-4">
            <div className="relative flex-1">
              <Input
                className="pl-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by product, status, process..."
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {filtered.map((row) => (
                <div
                  key={row.id}
                  className={`border rounded-lg p-4 transition-all ${
                    selected?.id === row.id
                      ? "border-blue-600 bg-blue-50 shadow-md"
                      : "border-gray-200 hover:border-blue-300 hover:shadow-sm bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-gray-800">
                          {row.recipes?.product_code}
                        </span>
                        <span className="text-xs text-gray-500">
                          v{row.recipes?.version}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(row.recipes?.status)}`}>
                          {row.recipes?.status}
                        </span>
                      </div>
                      <div className="text-sm text-gray-600 mb-2">
                        {row.recipes?.product_name}
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-gray-500">Your state:</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(row.state)}`}>
                          {row.state}
                        </span>
                        {row.role_hint && (
                          <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full text-xs">
                            {row.role_hint}
                          </span>
                        )}
                      </div>
                      {row.signed_at && (
                        <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(row.signed_at).toLocaleString()}
                        </div>
                      )}
                    </div>
                    <Button
                      onClick={() => openItem(row)}
                      className={`ml-2 ${
                        selected?.id === row.id
                          ? "bg-blue-600 text-white"
                          : "bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                      }`}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                  <Inbox className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p>No approvals found for your account.</p>
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Detail Panel */}
        <Card className="p-5 border-t-4 border-t-blue-600 shadow-md">
          {!selected ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center">
              <div className="bg-blue-50 rounded-full p-4 mb-4">
                <Eye className="w-12 h-12 text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2">No Recipe Selected</h3>
              <p className="text-sm text-gray-500 max-w-sm">
                Select a recipe from your approvals list to review its details and record your decision.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Recipe Header */}
              <div className="border-b border-gray-200 pb-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-2xl font-semibold text-gray-800">
                      {selected.recipes?.product_code}
                      <span className="text-lg text-gray-500 ml-2">v{selected.recipes?.version}</span>
                    </div>
                    <div className="text-gray-600">{selected.recipes?.product_name}</div>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-sm font-medium ${toPill(selected.recipes?.status)}`}>
                    {selected.recipes?.status}
                  </span>
                </div>

                {selected.recipes?.process_type && (
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs font-medium text-gray-500">Process:</span>
                    <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full text-xs">
                      {selected.recipes?.process_type}
                    </span>
                  </div>
                )}

                {myState && (
                  <div className="mt-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-blue-600" />
                      <span className="text-sm font-medium">Your Decision:</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(myState)}`}>
                        {myState}
                      </span>
                      {mySignedAt && (
                        <span className="text-xs text-gray-500 ml-2">
                          {new Date(mySignedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Approvers Section */}
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  Approval Chain
                </h3>

                <div className="space-y-3">
                  {/* Creator */}
                  {creator && (
                    <div className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                      <div className="text-xs font-medium text-gray-500 mb-1">Creator</div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-gray-400" />
                          <div>
                            <div className="text-sm font-medium">{creator.approver_email}</div>
                            {creator.role_hint && (
                              <div className="text-xs text-gray-500">{creator.role_hint}</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(creator.state)}`}>
                            {creator.state}
                          </span>
                          {creator.signed_at && (
                            <span className="text-xs text-gray-500">
                              {new Date(creator.signed_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Reviewers */}
                  {reviewers.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-gray-500 mb-1">Reviewers</div>
                      <div className="space-y-2">
                        {reviewers.map((a) => (
                          <div key={a.id} className="border border-gray-200 rounded-lg p-3 bg-white">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <UserCheck className="w-4 h-4 text-amber-500" />
                                <div>
                                  <div className="text-sm">{a.approver_email}</div>
                                  {a.role_hint && (
                                    <div className="text-xs text-gray-500">{a.role_hint}</div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(a.state)}`}>
                                  {a.state}
                                </span>
                                {a.signed_at && (
                                  <span className="text-xs text-gray-500">
                                    {new Date(a.signed_at).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Approvers */}
                  {finalApprovers.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-gray-500 mb-1">Approvers</div>
                      <div className="space-y-2">
                        {finalApprovers.map((a) => (
                          <div key={a.id} className="border border-gray-200 rounded-lg p-3 bg-white">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <CheckCircle className="w-4 h-4 text-emerald-500" />
                                <div>
                                  <div className="text-sm">{a.approver_email}</div>
                                  {a.role_hint && (
                                    <div className="text-xs text-gray-500">{a.role_hint}</div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${toPill(a.state)}`}>
                                  {a.state}
                                </span>
                                {a.signed_at && (
                                  <span className="text-xs text-gray-500">
                                    {new Date(a.signed_at).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(!creator && reviewers.length === 0 && finalApprovers.length === 0) && (
                    <div className="text-sm text-gray-500 text-center py-4 bg-gray-50 rounded-lg">
                      No approvers listed for this recipe.
                    </div>
                  )}
                </div>
              </div>

              {/* Process Steps */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => setDetailsOpen(!detailsOpen)}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <span className="font-medium text-gray-800 flex items-center gap-2">
                    <ArrowRight className="w-4 h-4 text-blue-600" />
                    Process Steps
                  </span>
                  {detailsOpen ? (
                    <ChevronUp className="w-4 h-4 text-gray-600" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-600" />
                  )}
                </button>
                {detailsOpen && (
                  <div className="p-4 space-y-2 bg-white">
                    {steps.map((s) => (
                      <div
                        key={s.operation_id}
                        className="flex items-center justify-between border border-gray-200 rounded-lg p-3 hover:bg-blue-50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <span className="bg-blue-100 text-blue-800 text-xs font-medium px-2 py-0.5 rounded-full">
                            #{s.sequence_number}
                          </span>
                          <span className="font-medium text-gray-800">{s.operation_name}</span>
                        </div>
                        <div className="flex gap-1">
                          {s.req.weigh && (
                            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Weigh</span>
                          )}
                          {s.req.sample && (
                            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Sample</span>
                          )}
                          {s.req.label && (
                            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Label</span>
                          )}
                          {s.req.verify && (
                            <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">Verify</span>
                          )}
                          {!s.req.weigh && !s.req.sample && !s.req.label && !s.req.verify && (
                            <span className="text-xs text-gray-400">No requirements</span>
                          )}
                        </div>
                      </div>
                    ))}
                    {steps.length === 0 && (
                      <div className="text-sm text-gray-500 text-center py-4">
                        No steps listed for this recipe.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Rejection Reason Input */}
              <div>
                <Label className="text-sm font-medium text-gray-700">Reason for Rejection</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter reason if rejecting (optional)"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                  disabled={signDisabled}
                />
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <div className="flex gap-3">
                  <Button
                    disabled={signDisabled}
                    onClick={() => {
                      setPendingDecision("APPROVED");
                      setEsignRemark("");
                      setEsignOpen(true);
                    }}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-1" />
                    Approve
                  </Button>
                  <Button
                    disabled={signDisabled}
                    onClick={() => {
                      setPendingDecision("REJECTED");
                      setEsignRemark(reason || "");
                      setEsignOpen(true);
                    }}
                    className="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2"
                  >
                    <XCircle className="w-4 h-4 mr-1" />
                    Reject
                  </Button>
                </div>

                {/* Status Messages */}
                {hasFinalized && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="text-sm text-amber-800">
                      You already recorded a final decision ({myState}). No further changes are allowed.
                    </div>
                  </div>
                )}
                {!hasFinalized && recipeFinal && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="text-sm text-amber-800">
                      This recipe is already in a final status ({recipeStatus}); new approvals or rejections are blocked.
                    </div>
                  </div>
                )}

                <div className="text-xs text-gray-500 flex items-start gap-2 p-2 bg-gray-50 rounded">
                  <Info className="w-3 h-3 mt-0.5 shrink-0" />
                  <span>
                    Signature uses your current login session plus typed name and initials. All actions are logged with timestamp and method in compliance with 21 CFR Part 11.
                  </span>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Modal: e-sign before Approve/Reject */}
      {esignOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-semibold text-blue-800">
                {pendingDecision === "APPROVED"
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
              </h3>
            </div>

            <p className="text-sm text-gray-600 mb-4">
              By typing your name and initials, you confirm this decision as an
              electronic signature for the selected recipe in compliance with 21 CFR Part 11.
            </p>

            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">Full Name (e-sign)</Label>
                <Input
                  value={esignName}
                  onChange={(e) => setEsignName(e.target.value)}
                  placeholder="Type your full name"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Initials</Label>
                <Input
                  value={esignInitials}
                  onChange={(e) => setEsignInitials(e.target.value)}
                  placeholder="e.g. GCS"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Remark / Purpose</Label>
                <Input
                  value={esignRemark}
                  onChange={(e) => setEsignRemark(e.target.value)}
                  placeholder="Optional remark or purpose"
                  className="border-gray-300 focus:border-blue-500 mt-1"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setEsignOpen(false);
                  setPendingDecision(null);
                  setEsignName("");
                  setEsignInitials("");
                  setEsignRemark("");
                }}
                className="border-gray-300"
              >
                Cancel
              </Button>
              <Button
                disabled={
                  signing ||
                  !pendingDecision ||
                  !esignName.trim() ||
                  !esignInitials.trim()
                }
                onClick={async () => {
                  if (!pendingDecision) { return; }
                  if (!esignName.trim() || !esignInitials.trim()) {
                    toast.error("Name and initials are required.");
                    return;
                  }
                  await sign(pendingDecision, {
                    name: esignName.trim(),
                    initials: esignInitials.trim(),
                    remark: esignRemark.trim() || null
                  });
                  setEsignOpen(false);
                  setPendingDecision(null);
                  setEsignName("");
                  setEsignInitials("");
                  setEsignRemark("");
                }}
                className={
                  pendingDecision === "APPROVED"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-rose-600 hover:bg-rose-700 text-white"
                }
              >
                {pendingDecision === "APPROVED"
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
              </Button>
            </div>

            <p className="text-xs text-gray-500 mt-4 pt-3 border-t border-gray-200">
              This electronic signature will be stored with timestamp, IP address, and user agent information as required by 21 CFR Part 11.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default ApprovalScreen;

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
              <div className="font-semibold">Recipe Approval Instructions</div>
              <div className="text-blue-100 text-sm">
                Review submitted recipe content and record controlled approval decisions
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
              This screen is used by reviewers and approvers to inspect a submitted recipe, confirm the operation flow, and record an e-signed decision. It is intentionally read-only for recipe content so approval actions remain controlled.
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">1</div>
                Open your approval inbox
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>The left panel shows recipe approvals assigned to your email.</li>
                <li>Use search to filter by product code, product name, process type, or state.</li>
                <li>Open any item to inspect the recipe details.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">2</div>
                Review approval chain
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>The screen groups Creator, Reviewers, and Approvers.</li>
                <li>Status pills show whether each person is still pending or already signed.</li>
                <li>Your own latest decision is displayed clearly in the detail panel.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">3</div>
                Review process steps
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Expand the Process Steps section to inspect the configured manufacturing flow.</li>
                <li>Each step shows the operation sequence and required controls such as weighing, sampling, label, and verification.</li>
                <li>This section is review-only.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="font-semibold flex items-center gap-2">
                <div className="bg-blue-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center">4</div>
                Approve or Reject
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>Click Approve or Reject to open the e-sign confirmation modal.</li>
                <li>Type your full name and initials as electronic signature confirmation.</li>
                <li>Add an optional remark. Rejection reason can also be captured from the main screen.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
              <div className="font-semibold flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                Control behavior
              </div>
              <ul className="mt-2 text-sm text-gray-700 list-disc pl-5 space-y-1">
                <li>This screen does not allow editing or deleting recipe master data.</li>
                <li>Each user can record only one final decision for a recipe.</li>
                <li>Once the recipe reaches a final status, additional approval actions are blocked.</li>
                <li>All decisions are written to the recipe approval table, audit log, and recipe history for traceability.</li>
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