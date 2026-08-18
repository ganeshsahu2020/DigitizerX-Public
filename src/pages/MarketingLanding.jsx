import React,{Suspense,lazy}from "react";
import {useNavigate}from "react-router-dom";
import {
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Layers,
  GraduationCap,
  Briefcase,
  Building2,
  Factory,
  BookOpen,
  Users,
  Target,
  TrendingUp,
  Award,
  Cpu
}from "lucide-react";

import PublicHeader from "../components/public/PublicHeader";

const ModuleExplorer=lazy(()=>import("../components/public/ModuleExplorer"));

const faqItems=[
  {
    q:"What is DigitizerX?",
    a:"DigitizerX is a pharmaceutical GMP training and industrial workflow simulation platform that helps learners, professionals, and manufacturers understand real process flows such as dispensing, quality control, production, documentation, and compliance operations."
  },
  {
    q:"Who is DigitizerX for?",
    a:"DigitizerX is designed for pharmaceutical students, QA and QC professionals, production teams, warehouse staff, training institutes, and manufacturers who want practical exposure to GMP workflows and digital process simulation."
  },
  {
    q:"Does DigitizerX support GMP and 21 CFR Part 11 learning?",
    a:"Yes. DigitizerX is built to support pharmaceutical workflow understanding with GMP-aligned process structure and 21 CFR Part 11-ready digital operation concepts for training, documentation, and compliance awareness."
  },
  {
    q:"What pharmaceutical workflows can be learned in DigitizerX?",
    a:"DigitizerX covers workflows such as dispensing, material movement, quality control, production operations, documentation flow, process simulation, and role-based digital learning across pharmaceutical environments."
  }
];

const Pill=({children,variant="default",className=""})=>{
  const cls=variant==="blue"
    ?"bg-blue-50 text-blue-800 border-blue-200"
    :variant==="emerald"
      ?"bg-emerald-50 text-emerald-800 border-emerald-200"
      :variant==="amber"
        ?"bg-amber-50 text-amber-900 border-amber-200"
        :variant==="purple"
          ?"bg-purple-50 text-purple-800 border-purple-200"
          :variant==="rose"
            ?"bg-rose-50 text-rose-800 border-rose-200"
            :"bg-white text-slate-700 border-slate-200";

  return(
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${cls} ${className}`}>
      {children}
    </span>
  );
};

const StatCard=({value,label,icon:Icon,trend})=>(
  <div className="rounded-2xl border bg-white p-4 shadow-sm">
    <div className="flex items-center gap-3">
      <div className="h-10 w-10 rounded-xl bg-blue-50 grid place-items-center border border-blue-100">
        <Icon className="h-5 w-5 text-blue-700"/>
      </div>
      <div>
        <div className="text-2xl font-bold text-slate-900">{value}</div>
        <div className="text-xs text-slate-600">{label}</div>
      </div>
    </div>
    {trend&&(
      <div className="mt-2 text-[10px] text-emerald-600 flex items-center gap-1">
        <TrendingUp className="h-3 w-3"/>
        {trend}
      </div>
    )}
  </div>
);

const colorToneMap={
  blue:{
    icon:"text-blue-700",
    dotWrap:"bg-blue-50",
    dot:"bg-blue-600",
    header:"bg-blue-50 border-blue-200 text-blue-800"
  },
  emerald:{
    icon:"text-emerald-700",
    dotWrap:"bg-emerald-50",
    dot:"bg-emerald-600",
    header:"bg-emerald-50 border-emerald-200 text-emerald-800"
  },
  amber:{
    icon:"text-amber-700",
    dotWrap:"bg-amber-50",
    dot:"bg-amber-600",
    header:"bg-amber-50 border-amber-200 text-amber-900"
  },
  purple:{
    icon:"text-purple-700",
    dotWrap:"bg-purple-50",
    dot:"bg-purple-600",
    header:"bg-purple-50 border-purple-200 text-purple-800"
  },
  rose:{
    icon:"text-rose-700",
    dotWrap:"bg-rose-50",
    dot:"bg-rose-600",
    header:"bg-rose-50 border-rose-200 text-rose-800"
  }
};

const SegmentCard=({title,icon:Icon,audience,challenges,color="blue",badge})=>{
  const tone=colorToneMap[color]||colorToneMap.blue;

  return(
    <div className="rounded-2xl border bg-white overflow-hidden hover:shadow-lg transition-all duration-300 group h-full flex flex-col">
      <div className={`p-5 ${tone.header} border-b`}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/80 grid place-items-center border border-white/60">
              <Icon className={`h-5 w-5 ${tone.icon}`}/>
            </div>
            <div>
              <div className="font-semibold text-sm">{title}</div>
              {badge&&(
                <Pill variant={color} className="mt-1">
                  {badge}
                </Pill>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="space-y-4 flex-1">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Primary Audience
            </div>
            <ul className="space-y-2">
              {audience.map((item,idx)=>(
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                  <div className={`h-4 w-4 rounded-full ${tone.dotWrap} grid place-items-center mt-0.5 flex-shrink-0`}>
                    <div className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}/>
                  </div>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Key Challenge
            </div>
            <div className="flex items-start gap-2 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
              <Target className="h-4 w-4 text-rose-600 mt-0.5 flex-shrink-0"/>
              <span className="leading-relaxed">{challenges}</span>
            </div>
          </div>

          <div className="pt-2">
            <a
              href="https://digitizerx.space/contact"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2 group-hover:border-blue-200 group-hover:text-blue-700 transition-all"
            >
              Explore pharma training solutions <ArrowRight className="h-3.5 w-3.5"/>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

const FeatureCard=({icon:Icon,title,desc,stats})=>(
  <div className="rounded-2xl border bg-white p-5 hover:shadow-md transition-all h-full">
    <div className="flex items-start gap-4">
      <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 grid place-items-center border border-blue-100 flex-shrink-0">
        <Icon className="h-6 w-6 text-blue-700"/>
      </div>
      <div className="flex-1">
        <h3 className="font-semibold text-slate-900 text-base">{title}</h3>
        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{desc}</p>
        {stats&&(
          <div className="mt-3 flex items-center gap-3 text-[10px] text-slate-500">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-emerald-600"/>
              {stats}
            </span>
          </div>
        )}
      </div>
    </div>
  </div>
);

export default function MarketingLanding(){
  const nav=useNavigate();

  const faqSchema={
    "@context":"https://schema.org",
    "@type":"FAQPage",
    mainEntity:faqItems.map((item)=>({
      "@type":"Question",
      name:item.q,
      acceptedAnswer:{
        "@type":"Answer",
        text:item.a
      }
    }))
  };

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{__html:JSON.stringify(faqSchema)}}
      />

      <PublicHeader badge="Industrial Simulation Platform"/>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="relative mb-8">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600/5 to-indigo-600/5 rounded-3xl -m-4"/>
          <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="h-6 w-1 bg-blue-600 rounded-full"/>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                  DigitizerX Platform
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
                Pharmaceutical GMP training software for
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent"> industrial workflow simulation</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 mt-4 leading-relaxed max-w-xl">
                DigitizerX is a pharmaceutical training and process simulation platform for GMP workflows, dispensing, quality control, production, documentation, and 21 CFR Part 11-ready digital operations.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={()=>nav("/register")}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium hover:from-blue-700 hover:to-indigo-700 shadow-lg shadow-blue-600/20"
                >
                  Start free trial <ArrowRight className="h-4 w-4"/>
                </button>

                <a
                  href="https://digitizerx.space/blog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border bg-white text-sm font-medium hover:bg-slate-50"
                >
                  View GMP workflow demos
                </a>
              </div>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatCard value="50+" label="GMP Modules" icon={Layers} trend="+12 this month"/>
                <StatCard value="5k+" label="Active Users" icon={Users} trend="32% growth"/>
                <StatCard value="100%" label="Audit Ready" icon={ShieldCheck}/>
              </div>
            </div>

            <div className="relative">
              <div className="rounded-3xl border bg-white/80 backdrop-blur-sm shadow-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 rounded-full bg-rose-500"/>
                    <div className="h-3 w-3 rounded-full bg-amber-500"/>
                    <div className="h-3 w-3 rounded-full bg-emerald-500"/>
                  </div>
                  <Pill variant="blue" className="text-[9px]">Live Preview</Pill>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50 border border-blue-100">
                    <div className="flex items-center gap-3">
                      <GraduationCap className="h-5 w-5 text-blue-700"/>
                      <div>
                        <div className="text-sm font-medium text-slate-900">Learning Platform</div>
                        <div className="text-[10px] text-slate-600">Theoretical knowledge</div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-blue-600"/>
                  </div>

                  <div className="flex items-center justify-center">
                    <div className="h-8 w-8 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 grid place-items-center">
                      <Cpu className="h-4 w-4 text-white"/>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-100">
                    <div className="flex items-center gap-3">
                      <Factory className="h-5 w-5 text-indigo-700"/>
                      <div>
                        <div className="text-sm font-medium text-slate-900">Industrial Simulation</div>
                        <div className="text-[10px] text-slate-600">Real GMP workflows</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 text-center">
                  <span className="text-[10px] text-slate-500">DigitizerX — The missing bridge</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-slate-900">Designed for every stage of the pharma journey</h2>
            <p className="text-sm text-slate-600 mt-2">From students to manufacturers — tailored solutions for each audience</p>
          </div>

          {/* Centered grid with responsive columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 justify-items-stretch max-w-7xl mx-auto">
            <SegmentCard
              title="Students & Job Seekers"
              icon={GraduationCap}
              color="blue"
              badge="B.Pharm / M.Pharm"
              audience={[
                "B.Pharm / M.Pharm / Diploma students",
                "Industrial pharmacy students",
                "Freshers for QA/QC interviews",
                "🇨🇦 International students"
              ]}
              challenges="No exposure to real GMP workflows and industrial documentation"
            />

            <SegmentCard
              title="Working Professionals"
              icon={Briefcase}
              color="emerald"
              badge="QA / Production"
              audience={[
                "QA, Production, Warehouse staff",
                "Supervisor candidates",
                "Quality officers",
                "Professionals relocating"
              ]}
              challenges="Lack structured workflow understanding across departments"
            />

            <SegmentCard
              title="Training Institutes"
              icon={Building2}
              color="amber"
              badge="Skill Development"
              audience={[
                "Private GMP training centers",
                "Skill development institutes",
                "Industrial pharmacy academies",
                "Corporate trainers"
              ]}
              challenges="Need simulation tools to differentiate from competitors"
            />

            <SegmentCard
              title="Small Manufacturers"
              icon={Factory}
              color="rose"
              badge="Cost-Effective"
              audience={[
                "Contract manufacturers",
                "Generic drug producers",
                "Onboarding teams",
                "SAP/MES alternatives"
              ]}
              challenges="Cannot afford enterprise systems, need training sandbox"
            />
          </div>
        </div>

        {/* Centered Feature Cards */}
        <div className="mt-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-7xl mx-auto">
            <FeatureCard
              icon={BookOpen}
              title="Learning Mode"
              desc="Guided tutorials with step-by-step GMP workflows. Perfect for students and new hires."
              stats="42 interactive guides"
            />
            <FeatureCard
              icon={Cpu}
              title="Simulation Mode"
              desc="Real industrial scenarios with audit trails and role-based permissions."
              stats="18 simulation environments"
            />
            <FeatureCard
              icon={Award}
              title="Certification Path"
              desc="Industry-recognized certifications for QA, QC, and Production roles."
              stats="5 certification tracks"
            />
          </div>
        </div>

        <div className="mt-12">
          <Suspense
            fallback={
              <div className="rounded-3xl border bg-white shadow-sm p-8 text-sm text-slate-600 text-center">
                Loading GMP module library...
              </div>
            }
          >
            <ModuleExplorer/>
          </Suspense>
        </div>

        <div className="mt-12 rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-600 p-8 text-white">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center max-w-7xl mx-auto">
            <div>
              <h2 className="text-2xl font-bold">Ready to bridge the gap?</h2>
              <p className="text-blue-100 mt-2 text-sm">
                Join thousands of pharma professionals who use DigitizerX to master GMP workflows.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  onClick={()=>nav("/register")}
                  className="px-6 py-3 rounded-xl bg-white text-blue-700 text-sm font-medium hover:bg-blue-50 transition-colors"
                >
                  Start pharmaceutical GMP training
                </button>
                <a
                  href="https://digitizerx.space/contact"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3 rounded-xl border border-white/30 text-sm font-medium hover:bg-white/10 transition-colors"
                >
                  Schedule demo
                </a>
              </div>
            </div>

            <div className="flex gap-4 justify-start lg:justify-end">
              <div className="text-left lg:text-right">
                <div className="text-3xl font-bold">15+</div>
                <div className="text-blue-100 text-xs">Years combined pharma experience</div>
              </div>
              <div className="w-px h-12 bg-white/30"/>
              <div className="text-left lg:text-right">
                <div className="text-3xl font-bold">50+</div>
                <div className="text-blue-100 text-xs">Active manufacturing partners</div>
              </div>
            </div>
          </div>
        </div>

        <section className="mt-12 rounded-3xl border bg-white p-6 sm:p-8">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-slate-900">
              Pharmaceutical GMP workflow training for real manufacturing operations
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              DigitizerX helps pharmaceutical students, working professionals, training institutes, and manufacturers understand real GMP processes through guided digital workflows and industrial simulation. The platform covers dispensing, material movement, quality control, documentation, process flow training, and 21 CFR Part 11-ready digital operations.
            </p>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Whether you are preparing for QA, QC, warehouse, production, or compliance roles, DigitizerX provides a structured way to learn pharmaceutical manufacturing workflows with practical, industry-aligned simulation experiences.
            </p>
          </div>
        </section>

        <section className="mt-12 rounded-3xl border bg-white p-6 sm:p-8">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-slate-900">
              Frequently asked questions about DigitizerX
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
              Common questions about pharmaceutical GMP training, workflow simulation, and digital learning with DigitizerX.
            </p>
          </div>

          <div className="mt-6 space-y-4 max-w-4xl mx-auto">
            {faqItems.map((item)=>(
              <div key={item.q} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <h3 className="text-base font-semibold text-slate-900">
                  {item.q}
                </h3>
                <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-8 text-[11px] text-slate-500 text-center">
          DigitizerX v2.0 — Bridging pharmaceutical education with industrial simulation • GMP validated • 21 CFR Part 11 ready
        </div>
      </main>
    </div>
  );
}