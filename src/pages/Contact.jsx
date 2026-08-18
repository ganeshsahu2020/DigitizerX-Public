// src/pages/Contact.jsx
import React,{useEffect,useMemo,useState}from"react";
import toast from"react-hot-toast";
import {
  LifeBuoy,
  Mail,
  ExternalLink,
  Send,
  Phone,
  MapPin,
  Clock,
  Users,
  Building2,
  Shield,
  ArrowRight,
  Sparkles,
  HelpCircle,
  MessageSquare,
  Globe,
  Github,
  Linkedin,
  Twitter,
  Copy,
  Check,
  ChevronRight
}from"lucide-react";

import PublicHeader from"../components/public/PublicHeader";
import {useAuth}from"../contexts/AuthContext";
import {supabase}from"../utils/supabaseClient";

const safe=(v)=>String(v??"").trim();
const isEmail=(v)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v||"").trim());
const cx=(...a)=>a.filter(Boolean).join(" ");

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

const ContactCard=({icon:Icon,title,children,variant="default"})=>{
  const variantClasses={
    blue:"bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200",
    emerald:"bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-200",
    amber:"bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200",
    purple:"bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200",
    default:"bg-white border-slate-200"
  };

  return(
    <div className={`rounded-2xl border p-5 ${variantClasses[variant]} hover:shadow-md transition-all`}>
      <div className="flex items-start gap-4">
        <div className={`h-10 w-10 rounded-xl bg-white grid place-items-center border ${
          variant==="blue"?"border-blue-200 text-blue-700":
          variant==="emerald"?"border-emerald-200 text-emerald-700":
          variant==="amber"?"border-amber-200 text-amber-700":
          variant==="purple"?"border-purple-200 text-purple-700":
          "border-slate-200 text-slate-700"
        }`}>
          <Icon className="h-5 w-5"/>
        </div>
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">{title}</h3>
          {children}
        </div>
      </div>
    </div>
  );
};

const FAQItem=({question,answer})=>{
  const [isOpen,setIsOpen]=useState(false);

  return(
    <div className="border-b border-slate-100 last:border-0">
      <button
        onClick={()=>setIsOpen(!isOpen)}
        className="w-full py-3 flex items-center justify-between text-left hover:text-blue-600 transition-colors"
        type="button"
      >
        <span className="text-xs font-medium text-slate-900">{question}</span>
        <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform ${isOpen?"rotate-90":""}`}/>
      </button>
      {isOpen&&(
        <div className="pb-3 text-[10px] text-slate-600 leading-relaxed">
          {answer}
        </div>
      )}
    </div>
  );
};

export default function Contact(){
  const SUPPORT_EMAIL=import.meta.env.VITE_SUPPORT_EMAIL||"contact@digitizerx.space";
  const WEBSITE_URL=import.meta.env.VITE_WEBSITE_URL||"https://digitizerx.space";

  const {user}=useAuth();

  const [copied,setCopied]=useState(false);
  const [busy,setBusy]=useState(false);

  const [formData,setFormData]=useState({
    name:user?.user_metadata?.full_name||"",
    email:user?.email||"",
    subject:"",
    message:""
  });

  useEffect(()=>{
    // If user loads later, prefill once (without clobbering user edits)
    setFormData((p)=>({
      ...p,
      name:p.name||user?.user_metadata?.full_name||"",
      email:p.email||user?.email||""
    }));
  },[user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyToClipboard=(text)=>{
    try{
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(()=>setCopied(false),2000);
    }catch{
      toast.error("Copy failed.");
    }
  };

  const insertLead=async({name,email,subject,message})=>{
    // Map Contact fields -> public.leads
    // subject -> role (topic), message -> challenge
    const payload={
      name:safe(name)||null,
      email:safe(email),
      role:safe(subject)||null,
      challenge:safe(message)||null,
      source:"contact_page",
      referer:typeof window!=="undefined"?safe(document?.referrer||window.location.href):null,
      user_agent:typeof navigator!=="undefined"?safe(navigator.userAgent):null,
      ip:null
    };

    const {data,error}=await supabase
      .from("leads")
      .insert([payload])
      .select("id")
      .single();

    if(error) throw error;
    return data;
  };

  const sendLeadEmail=async({name,email,subject,message,leadId})=>{
    const {data,error}=await supabase.functions.invoke("contact-email",{
      body:{name,email,subject,message,leadId}
    });

    if(error) throw error;
    if(!data?.ok) throw new Error(data?.error||"Email failed");
    return data;
  };

  const handleSubmit=async(e)=>{
    e.preventDefault();

    const name=safe(formData.name);
    const email=safe(formData.email);
    const subject=safe(formData.subject);
    const message=safe(formData.message);

    if(!isEmail(email)){
      toast.error("Please enter a valid email.");
      return;
    }
    if(message.length<3){
      toast.error("Please enter your message.");
      return;
    }
    if(message.length>8000){
      toast.error("Message is too long.");
      return;
    }

    setBusy(true);
    try{
      const lead=await insertLead({name,email,subject,message});
      await sendLeadEmail({name,email,subject,message,leadId:lead?.id||null});

      toast.success("Message sent. We’ll get back to you soon.");

      setFormData((p)=>({
        ...p,
        subject:"",
        message:""
      }));
    }catch(err){
      const msg=safe(err?.message)||"Failed to send message.";
      console.error("[Contact] submit error:",err);
      toast.error(msg);
    }finally{
      setBusy(false);
    }
  };

  const quickActions=[
    {icon:MessageSquare,label:"Live Chat",description:"Instant support",action:()=>window.open("https://digitizerx.space/digitizerx/support","_blank")},
    {icon:Phone,label:"Schedule Call",description:"30-min consultation",action:()=>window.open("https://digitizerx.space/digitizerx/consult","_blank")},
    {icon:HelpCircle,label:"Knowledge Base",description:"Guides & FAQs",action:()=>window.open(`${WEBSITE_URL}/docs`,"_blank")}
  ];

  const officeHours=[
    {day:"Monday - Friday",hours:"9:00 AM - 6:00 PM EST"},
    {day:"Saturday",hours:"10:00 AM - 2:00 PM EST"},
    {day:"Sunday",hours:"Closed"}
  ];

  const faqs=[
    {
      question:"How do I reset my password?",
      answer:"Go to the login page and click 'Forgot Password'. You'll receive an email with instructions to reset your password."
    },
    {
      question:"What should I include in my support message?",
      answer:"Include your account email, a clear description of the issue, steps to reproduce, and any error messages. Screenshots help too."
    },
    {
      question:"How long does support usually take?",
      answer:"We aim to respond within 24 hours on business days. Enterprise customers can receive priority response."
    },
    {
      question:"Can I request a feature?",
      answer:"Yes. Share your idea and expected workflow—we’ll review it for the roadmap."
    }
  ];

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Contact & Support"/>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-6 w-1 bg-blue-600 rounded-full"/>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">Get in Touch</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                We&apos;re here to{" "}
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  help
                </span>
              </h1>
              <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                Have questions about DigitizerX? Need help with onboarding, subscriptions, or technical issues?
                Our support team is ready to assist you.
              </p>
            </div>

            <Pill variant="blue" className="text-[10px] self-start lg:self-center">
              <LifeBuoy className="h-3 w-3"/>
              Response within 24h
            </Pill>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left */}
          <div className="lg:col-span-2 space-y-6">
            {/* Quick Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {quickActions.map((action,idx)=>(
                <button
                  key={idx}
                  onClick={action.action}
                  className="rounded-xl border bg-white p-4 hover:shadow-md transition-all group text-left"
                  type="button"
                >
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-50 to-indigo-50 grid place-items-center border border-blue-100 mb-2 group-hover:scale-110 transition-transform">
                    <action.icon className="h-4 w-4 text-blue-700"/>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{action.label}</h3>
                  <p className="text-[9px] text-slate-500 mt-1">{action.description}</p>
                </button>
              ))}
            </div>

            {/* Contact Form */}
            <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
              <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Mail className="h-5 w-5 text-blue-600"/>
                  Send us a message
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Fill out the form below and we&apos;ll get back to you as soon as possible.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Your Name</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e)=>setFormData({...formData,name:e.target.value})}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                      placeholder="John Doe"
                      required
                      disabled={busy}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e)=>setFormData({...formData,email:e.target.value})}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                      placeholder="you@company.com"
                      required
                      disabled={busy}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject</label>
                  <select
                    value={formData.subject}
                    onChange={(e)=>setFormData({...formData,subject:e.target.value})}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                    required
                    disabled={busy}
                  >
                    <option value="">Select a topic</option>
                    <option value="Account Support">Account Support</option>
                    <option value="Billing Question">Billing Question</option>
                    <option value="Technical Issue">Technical Issue</option>
                    <option value="Feature Request">Feature Request</option>
                    <option value="Enterprise Sales">Enterprise Sales</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Message</label>
                  <textarea
                    value={formData.message}
                    onChange={(e)=>setFormData({...formData,message:e.target.value})}
                    rows="5"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all resize-none"
                    placeholder="Please describe your issue or question in detail..."
                    required
                    disabled={busy}
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <p className="text-[9px] text-slate-500">
                    <Shield className="h-3 w-3 inline-block mr-1"/>
                    Your information is secure and confidential
                  </p>

                  <button
                    type="submit"
                    disabled={busy}
                    className={cx(
                      "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-medium transition-all shadow-md shadow-blue-600/20",
                      "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700",
                      "disabled:opacity-60 disabled:cursor-not-allowed"
                    )}
                  >
                    <Send className="h-3.5 w-3.5"/>
                    {busy?"Sending…":"Send Message"}
                  </button>
                </div>
              </form>
            </div>

            {/* FAQ Preview */}
            <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
              <div className="p-5 border-b bg-gradient-to-br from-white via-white to-slate-50">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-blue-600"/>
                  Frequently Asked Questions
                </h2>
              </div>
              <div className="p-5">
                <div className="space-y-1">
                  {faqs.map((faq,idx)=>(
                    <FAQItem key={idx} question={faq.question} answer={faq.answer}/>
                  ))}
                </div>
                <div className="mt-4 pt-3 border-t text-center">
                  <a
                    href={`${WEBSITE_URL}/faq`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] text-blue-600 hover:underline inline-flex items-center gap-1"
                  >
                    View all FAQs
                    <ArrowRight className="h-3 w-3"/>
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Right */}
          <div className="space-y-4">
            <ContactCard icon={Mail} title="Email Support" variant="blue">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="text-sm font-medium text-blue-700 hover:underline break-all">
                    {SUPPORT_EMAIL}
                  </a>
                  <button
                    onClick={()=>copyToClipboard(SUPPORT_EMAIL)}
                    className="p-1.5 rounded-lg hover:bg-blue-100 transition-colors"
                    title="Copy email"
                    type="button"
                  >
                    {copied?<Check className="h-3.5 w-3.5 text-emerald-600"/>:<Copy className="h-3.5 w-3.5 text-slate-400"/>}
                  </button>
                </div>
                <p className="text-[9px] text-slate-500">Response within 24 hours on business days</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Pill variant="blue" className="text-[8px]">Priority Support</Pill>
                  <Pill variant="blue" className="text-[8px]">Enterprise SLA</Pill>
                </div>
              </div>
            </ContactCard>

            <ContactCard icon={Clock} title="Office Hours" variant="emerald">
              <div className="space-y-2">
                {officeHours.map((item,idx)=>(
                  <div key={idx} className="flex justify-between text-[10px]">
                    <span className="text-slate-600">{item.day}</span>
                    <span className="font-medium text-slate-900">{item.hours}</span>
                  </div>
                ))}
                <p className="text-[9px] text-slate-500 mt-2">
                  <Clock className="h-3 w-3 inline-block mr-1"/>
                  Emergency support available 24/7 for enterprise
                </p>
              </div>
            </ContactCard>

            <ContactCard icon={MapPin} title="Office Location" variant="amber">
              <div className="space-y-2">
                <p className="text-[10px] text-slate-700 leading-relaxed">
                  <Building2 className="h-3 w-3 inline-block mr-1 text-slate-400"/>
                  DigitizerX Technologies<br/>
                  Vancouver, BC<br/>
                  Canada
                </p>
                <a
                  href="https://maps.google.com/?q=Toronto"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[9px] text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  View on map
                  <ExternalLink className="h-2.5 w-2.5"/>
                </a>
              </div>
            </ContactCard>

            <ContactCard icon={Users} title="Connect With Us" variant="purple">
              <div className="space-y-3">
                <div className="flex gap-2">
                  <a href="https://linkedin.com/company/digitizerx" target="_blank" rel="noreferrer" className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-blue-100 grid place-items-center transition-colors">
                    <Linkedin className="h-4 w-4 text-slate-700"/>
                  </a>
                  <a href="https://twitter.com/digitizerx" target="_blank" rel="noreferrer" className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-blue-100 grid place-items-center transition-colors">
                    <Twitter className="h-4 w-4 text-slate-700"/>
                  </a>
                  <a href="https://github.com/digitizerx" target="_blank" rel="noreferrer" className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-blue-100 grid place-items-center transition-colors">
                    <Github className="h-4 w-4 text-slate-700"/>
                  </a>
                </div>
                <a href={WEBSITE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:underline">
                  <Globe className="h-3 w-3"/>
                  Visit our website
                  <ExternalLink className="h-2.5 w-2.5"/>
                </a>
              </div>
            </ContactCard>

            <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 p-4 text-white">
              <div className="flex items-start gap-3">
                <Shield className="h-8 w-8 text-blue-400"/>
                <div>
                  <h4 className="text-xs font-semibold mb-1">Enterprise Ready</h4>
                  <p className="text-[9px] text-slate-300 leading-relaxed">
                    GMP validated • 21 CFR Part 11 compliant • SOC2 Type II • ISO 27001 certified
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Pill variant="blue" className="text-[8px] text-white border-white/20 bg-white/10">Audit Ready</Pill>
                    <Pill variant="blue" className="text-[8px] text-white border-white/20 bg-white/10">Data Encrypted</Pill>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-[9px] text-slate-500 p-3">
              <div className="flex items-start gap-2">
                <Sparkles className="h-3 w-3 text-blue-600 mt-0.5 flex-shrink-0"/>
                <span>
                  All inquiries are logged for quality assurance. For urgent issues, include &quot;URGENT&quot; in your subject line.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}