// src/pages/TermsConditions.jsx
import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  ShieldCheck,
  CheckCircle2,
  FileText,
  LockKeyhole,
  Scale,
  BookOpen,
  Mail,
  Phone,
  Globe,
  AlertCircle,
  ChevronRight,
  Award,
  Cpu,
  Building2,
  CalendarClock,
  Users,
  Database,
  CheckSquare,
  XCircle,
  Download
} from "lucide-react";

import PublicHeader from "../components/public/PublicHeader";

const Pill = ({ children, variant = "default", className = "" }) => {
  const cls = variant === "blue"
    ? "bg-blue-50 text-blue-800 border-blue-200"
    : variant === "emerald"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : variant === "amber"
        ? "bg-amber-50 text-amber-900 border-amber-200"
        : variant === "purple"
          ? "bg-purple-50 text-purple-800 border-purple-200"
          : variant === "rose"
            ? "bg-rose-50 text-rose-800 border-rose-200"
            : "bg-white text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${cls} ${className}`}>
      {children}
    </span>
  );
};

const SectionDivider = ({ icon: Icon, title }) => (
  <div className="flex items-center gap-3 mt-8 mb-4">
    <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 grid place-items-center border border-blue-100">
      <Icon className="h-4 w-4 text-blue-700" />
    </div>
    <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
    <div className="flex-1 h-px bg-gradient-to-r from-blue-200 to-transparent" />
  </div>
);

const TermSection = ({ title, children, variant = "default" }) => (
  <div className="mb-6 last:mb-0">
    <h3 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-2">
      <div className={`h-5 w-1 rounded-full ${
        variant === "blue" ? "bg-blue-600" :
        variant === "emerald" ? "bg-emerald-600" :
        variant === "amber" ? "bg-amber-600" :
        "bg-slate-600"
      }`} />
      {title}
    </h3>
    <div className="text-xs text-slate-600 leading-relaxed space-y-2 pl-3">
      {children}
    </div>
  </div>
);

const HighlightBox = ({ icon: Icon, children, variant = "blue" }) => {
  const variantClasses = {
    blue: "bg-blue-50 border-blue-200 text-blue-800",
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-800",
    amber: "bg-amber-50 border-amber-200 text-amber-900",
    purple: "bg-purple-50 border-purple-200 text-purple-800"
  };

  return (
    <div className={`rounded-xl border p-4 ${variantClasses[variant]}`}>
      <div className="flex items-start gap-3">
        <Icon className="h-5 w-5 mt-0.5 flex-shrink-0" />
        <div className="text-xs leading-relaxed">{children}</div>
      </div>
    </div>
  );
};

const DataTable = ({ data }) => (
  <div className="overflow-hidden rounded-xl border bg-white">
    <table className="min-w-full divide-y divide-slate-200">
      <thead className="bg-slate-50">
        <tr>
          {data.headers.map((header, idx) => (
            <th key={idx} className="px-4 py-3 text-left text-[10px] font-semibold text-slate-700 uppercase tracking-wider">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {data.rows.map((row, idx) => (
          <tr key={idx} className="hover:bg-slate-50/50">
            {row.map((cell, cellIdx) => (
              <td key={cellIdx} className="px-4 py-2.5 text-xs text-slate-700">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default function TermsConditions() {
  const navigate = useNavigate();
  const [accepted, setAccepted] = useState(false);
  const [showAcceptance, setShowAcceptance] = useState(false);

  const handleAccept = () => {
    if (accepted) {
      setShowAcceptance(true);
      setTimeout(() => {
        navigate("/register");
      }, 1500);
    }
  };

  const dataProcessingTable = {
    headers: ["Data Category", "Purpose", "Retention Period", "GMP Compliance"],
    rows: [
      ["Personal Identifiers (Name, Email)", "Account creation, communication", "Active account + 3 years", "21 CFR Part 11"],
      ["Professional Details (Company, Role)", "Role-based access, department routing", "Active account + 3 years", "GAMP 5"],
      ["Usage & Workflow Data", "Audit trails, process improvements", "7 years (regulatory)", "GDP/GLP"],
      ["Authentication Logs", "Security, access control", "2 years", "ISO 27001"],
      ["Training Records", "Competency tracking, certifications", "Permanent record", "GxP training requirements"]
    ]
  };

  const userObligationsTable = {
    headers: ["Obligation", "Requirement", "Consequence of Non-compliance"],
    rows: [
      ["Accurate Information", "Provide true professional details", "Account suspension"],
      ["Credential Security", "Maintain password confidentiality", "Liability for breaches"],
      ["Proper System Use", "Use only for authorized GMP training", "Access revocation"],
      ["Data Accuracy", "Update changes within 30 days", "Audit discrepancies"],
      ["Confidentiality", "Protect proprietary workflows", "Legal action"]
    ]
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Legal & Compliance" />

      <div className="px-4 sm:px-6 py-6 sm:py-8">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-6 w-1 bg-blue-600 rounded-full" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">DigitizerX Legal</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Terms & Conditions</h1>
            <p className="text-sm text-slate-600 mt-1">
              GMP-aligned terms, data processing agreements, and user obligations for pharmaceutical simulation platform
            </p>
          </div>

          {/* Last Updated & Version */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 p-4 rounded-xl bg-slate-50 border">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <CalendarClock className="h-4 w-4 text-blue-600" />
                <span>Last Updated: <span className="font-medium text-slate-900">February 25, 2026</span></span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Award className="h-4 w-4 text-blue-600" />
                <span>Version: <span className="font-medium text-slate-900">2.1.0 (GMP Certified)</span></span>
              </div>
            </div>
            <div className="flex gap-2">
              <Pill variant="blue">21 CFR Part 11</Pill>
              <Pill variant="emerald">GAMP 5</Pill>
            </div>
          </div>

          {/* Main Content */}
          <div className="border rounded-2xl bg-white shadow-sm overflow-hidden">
            {/* Executive Summary */}
            <div className="p-5 border-b bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-8 w-8 text-white/90" />
                <div>
                  <h2 className="text-base font-semibold mb-1">GMP-Compliant Digital Platform Agreement</h2>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    By accessing DigitizerX, you acknowledge that this is a regulated pharmaceutical training and simulation platform. 
                    All activities are logged, auditable, and subject to GxP requirements. These terms establish the legal framework 
                    for your use of our industrial simulation environment.
                  </p>
                </div>
              </div>
            </div>

            {/* Terms Content */}
            <div className="p-5 sm:p-6">
              {/* 1. Platform Overview */}
              <SectionDivider icon={Cpu} title="1. Platform Purpose & Scope" />
              <TermSection title="GMP Simulation Environment" variant="blue">
                DigitizerX is a controlled digital platform designed to bridge pharmaceutical education and industrial GMP workflows. 
                It provides simulation-based training, role-specific process flows, and audit-ready documentation for pharmaceutical 
                operations. The platform is not a substitute for actual manufacturing systems but serves as a training and competency 
                development tool.
              </TermSection>
              
              <TermSection title="Regulatory Alignment">
                The platform is designed with awareness of:
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>21 CFR Part 11 (Electronic Records; Electronic Signatures)</li>
                  <li>EU GMP Annex 11 (Computerised Systems)</li>
                  <li>GAMP 5 (Good Automated Manufacturing Practice)</li>
                  <li>GDPR & Data Protection Regulations</li>
                  <li>WHO GMP Guidelines for Training</li>
                </ul>
              </TermSection>

              {/* 2. Account & Registration */}
              <SectionDivider icon={Users} title="2. Account Registration & Management" />
              
              <HighlightBox icon={AlertCircle} variant="amber" className="mb-4">
                <strong>Important:</strong> Account creation requires email verification. All users must provide accurate 
                professional information. Multiple accounts per individual are prohibited. Accounts are non-transferable.
              </HighlightBox>

              <TermSection title="Registration Requirements" variant="emerald">
                To create an account, you must:
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>Provide accurate personal and professional information</li>
                  <li>Use a valid email address (work email recommended)</li>
                  <li>Specify your correct role and department for access routing</li>
                  <li>Be at least 18 years of age</li>
                  <li>Accept these terms via explicit checkbox during registration</li>
                </ul>
              </TermSection>

              <TermSection title="Role-Based Access Control">
                Your designated role and department determine module access. DigitizerX maintains strict segregation of duties 
                aligned with pharmaceutical organizational structures. Attempting to access unauthorized modules triggers security 
                alerts and may result in account suspension.
              </TermSection>

              {/* 3. Data Processing & Database Awareness */}
              <SectionDivider icon={Database} title="3. Data Processing & Database Architecture" />
              
              <TermSection title="Data Collection & Storage">
                The following data categories are collected and stored in our regulated database environment:
              </TermSection>
              
              <DataTable data={dataProcessingTable} />

              <TermSection title="Database Triggers & Automated Processing" className="mt-4">
                <div className="bg-slate-50 p-3 rounded-xl border mt-2">
                  <p className="text-xs text-slate-700">
                    <strong className="text-blue-700">Note:</strong> Account creation triggers automated database operations including:
                  </p>
                  <ul className="list-disc pl-5 mt-2 text-xs text-slate-600 space-y-1">
                    <li>Creation of user_profiles record with professional metadata</li>
                    <li>Initialization of user_management table with access controls</li>
                    <li>Audit log entry generation for compliance tracking</li>
                    <li>Role-based permission assignment via server-side triggers</li>
                    <li>Email verification queue processing</li>
                  </ul>
                </div>
              </TermSection>

              <TermSection title="Data Retention & Disposal">
                Data is retained according to pharmaceutical industry standards:
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>Active account data: Retained throughout account lifecycle</li>
                  <li>Inactive accounts: 3-year retention post-last activity</li>
                  <li>Audit logs: 7 years minimum (regulatory requirement)</li>
                  <li>Training records: Permanent for certification validation</li>
                  <li>Account deletion requests: Processed within 30 days, with archival of required records</li>
                </ul>
              </TermSection>

              {/* 4. User Obligations */}
              <SectionDivider icon={CheckSquare} title="4. User Obligations & Acceptable Use" />
              
              <DataTable data={userObligationsTable} />

              <TermSection title="Prohibited Activities" variant="rose" className="mt-4">
                The following activities are strictly prohibited:
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>Sharing access credentials or allowing unauthorized access</li>
                  <li>Attempting to bypass security controls or access restrictions</li>
                  <li>Using platform data for commercial purposes without written consent</li>
                  <li>Introducing malicious code or attempting to compromise system integrity</li>
                  <li>Falsifying training records or simulation outcomes</li>
                  <li>Reverse engineering platform workflows or proprietary processes</li>
                </ul>
              </TermSection>

              {/* 5. Subscription & Payments */}
              <SectionDivider icon={CalendarClock} title="5. Subscription Terms & Payments" />
              
              <TermSection title="Plan Types">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                  <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-5 w-5 rounded-full bg-blue-100 grid place-items-center">
                        <span className="text-[9px] font-bold text-blue-700">S</span>
                      </div>
                      <span className="text-xs font-semibold">Starter (Free)</span>
                    </div>
                    <ul className="text-[10px] text-slate-600 space-y-1">
                      <li>• Basic module access</li>
                      <li>• Limited simulations</li>
                      <li>• Community support</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border p-3 bg-gradient-to-br from-blue-50 to-indigo-50">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-5 w-5 rounded-full bg-blue-600 grid place-items-center">
                        <span className="text-[9px] font-bold text-white">P</span>
                      </div>
                      <span className="text-xs font-semibold">Pro (Paid)</span>
                    </div>
                    <ul className="text-[10px] text-slate-600 space-y-1">
                      <li>• Full module library</li>
                      <li>• Advanced simulations</li>
                      <li>• Priority support & audit packs</li>
                    </ul>
                  </div>
                </div>
              </TermSection>

              <TermSection title="Billing & Cancellation">
                Paid subscriptions are billed monthly or annually. Cancellations take effect at the end of the current billing period. 
                Refunds are handled according to our refund policy. Subscription fees are non-transferable.
              </TermSection>

              {/* 6. Intellectual Property */}
              <SectionDivider icon={Scale} title="6. Intellectual Property Rights" />
              
              <TermSection title="Platform Ownership">
                DigitizerX, including all workflows, simulations, modules, documentation, and underlying code, is the exclusive 
                property of DigitizerX Technologies. Users receive a limited, non-exclusive, non-transferable license to access 
                and use the platform for training purposes only.
              </TermSection>

              <TermSection title="User-Generated Content">
                Any notes, annotations, or training records created within the platform remain user data but may be used in 
                aggregated, anonymized form for platform improvement and audit compliance.
              </TermSection>

              {/* 7. Compliance & Audits */}
              <SectionDivider icon={ShieldCheck} title="7. Regulatory Compliance & Audits" />
              
              <HighlightBox icon={FileText} variant="blue">
                DigitizerX maintains audit trails for all significant actions. These logs are timestamped, immutable, and 
                available for inspection. Users consent to having their activities logged for compliance purposes.
              </HighlightBox>

              <TermSection title="Audit Trail Requirements">
                The following actions are permanently logged:
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>Account creation and modifications</li>
                  <li>Module access and workflow initiation</li>
                  <li>Data entries and approvals</li>
                  <li>Simulation completions and certifications</li>
                  <li>Administrative actions</li>
                </ul>
              </TermSection>

              {/* 8. Contact & Support */}
              <SectionDivider icon={Mail} title="8. Contact Information & Support" />
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div className="rounded-xl border p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-8 w-8 rounded-full bg-blue-50 grid place-items-center">
                      <Mail className="h-4 w-4 text-blue-700" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Email Support</div>
                      <div className="text-[10px] text-slate-500">For queries and concerns</div>
                    </div>
                  </div>
                  <a 
                    href="mailto:contact@digitizerx.space" 
                    className="text-sm font-medium text-blue-700 hover:underline break-all"
                  >
                    contact@digitizerx.space
                  </a>
                  <p className="text-[10px] text-slate-500 mt-2">
                    Response within 24 hours for compliance-related inquiries
                  </p>
                </div>

                <div className="rounded-xl border p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-8 w-8 rounded-full bg-emerald-50 grid place-items-center">
                      <Globe className="h-4 w-4 text-emerald-700" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Data Protection Officer</div>
                      <div className="text-[10px] text-slate-500">Privacy & GDPR</div>
                    </div>
                  </div>
                  <a 
                    href="mailto:dpo@digitizerx.space" 
                    className="text-sm font-medium text-emerald-700 hover:underline"
                  >
                    dpo@digitizerx.space
                  </a>
                </div>

                <div className="rounded-xl border p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-8 w-8 rounded-full bg-amber-50 grid place-items-center">
                      <Building2 className="h-4 w-4 text-amber-700" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Registered Office</div>
                      <div className="text-[10px] text-slate-500">Legal correspondence</div>
                    </div>
                  </div>
                  <address className="text-xs text-slate-600 not-italic">
                    DigitizerX Technologies<br />
                    123 Pharma Innovation Park<br />
                    San Francisco, CA 94105<br />
                    United States
                  </address>
                </div>

                <div className="rounded-xl border p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-8 w-8 rounded-full bg-purple-50 grid place-items-center">
                      <Phone className="h-4 w-4 text-purple-700" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Emergency Contact</div>
                      <div className="text-[10px] text-slate-500">Security incidents</div>
                    </div>
                  </div>
                  <a 
                    href="tel:+18005550123" 
                    className="text-sm font-medium text-purple-700 hover:underline"
                  >
                    +1 (800) 555-0123
                  </a>
                  <p className="text-[10px] text-slate-500 mt-2">
                    24/7 for security-related issues
                  </p>
                </div>
              </div>

              {/* 9. Acceptance & Registration */}
              <SectionDivider icon={CheckCircle2} title="9. Acceptance & Registration Continuation" />
              
              <div className="rounded-xl border-2 border-blue-200 bg-blue-50/50 p-5 mt-4">
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-full bg-blue-600 grid place-items-center flex-shrink-0">
                    <CheckCircle2 className="h-5 w-5 text-white" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Acceptance Required to Proceed</h3>
                    <p className="text-xs text-slate-600 mb-4">
                      By checking the box below and continuing to registration, you acknowledge that you have read, 
                      understood, and agree to be bound by these Terms & Conditions. This acceptance is recorded in our 
                      database and forms a legally binding agreement.
                    </p>
                    
                    <div className="flex items-start gap-3 mb-4">
                      <div className="flex items-center h-5">
                        <input
                          type="checkbox"
                          id="acceptTerms"
                          checked={accepted}
                          onChange={(e) => setAccepted(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </div>
                      <label htmlFor="acceptTerms" className="text-xs text-slate-700">
                        I have read and agree to the <span className="text-blue-700 font-medium">Terms & Conditions</span>, 
                        <span className="text-blue-700 font-medium"> Data Processing Agreement</span>, and 
                        <span className="text-blue-700 font-medium"> GMP Compliance Requirements</span>.
                      </label>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        onClick={handleAccept}
                        disabled={!accepted}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-medium hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-blue-600/20"
                      >
                        Accept & Continue to Registration
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                      
                      <button
                        onClick={() => window.print()}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border bg-white text-xs font-medium hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </button>
                    </div>

                    {showAcceptance && (
                      <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                        <div className="flex items-center gap-2 text-xs text-emerald-800">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Acceptance recorded. Redirecting to registration...</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer Note */}
              <div className="mt-6 text-[10px] text-slate-500 border-t pt-4">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-3 w-3 text-blue-600 mt-0.5" />
                  <span>
                    These Terms & Conditions are governed by the laws of the State of California. Any disputes shall be 
                    resolved through binding arbitration. For compliance-related questions, contact our Data Protection Officer 
                    at <a href="mailto:compliance@digitizerx.space" className="text-blue-700 hover:underline">compliance@digitizerx.space</a>.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}