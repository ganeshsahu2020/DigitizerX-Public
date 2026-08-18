// src/pages/Schedule.jsx
import React,{useEffect,useMemo,useState}from"react";
import {useNavigate}from"react-router-dom";
import{
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  Building2,
  MessageSquare,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Cpu,
  Loader2,
  ChevronRight,
  Video,
  Headphones,
  Users,
  Briefcase
}from"lucide-react";
import {format,addDays,isSameDay,parseISO}from"date-fns";
import toast from"react-hot-toast";

import PublicHeader from"../components/public/PublicHeader";
import {supabase}from"../utils/supabaseClient";
import {Button}from"../components/ui/button";
import {Input}from"../components/ui/input";
import Label from"../components/ui/label";
import{
  Card,
  CardContent,
  CardTitle,
  CardDescription
}from"../components/ui/card";

const safe=(v)=>String(v??"").trim();
const isEmail=(v)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v||"").trim());

const Pill=({children,variant="default",className=""})=>{
  const variants={
    blue:"bg-blue-50 text-blue-800 border-blue-200",
    emerald:"bg-emerald-50 text-emerald-800 border-emerald-200",
    amber:"bg-amber-50 text-amber-900 border-amber-200",
    purple:"bg-purple-50 text-purple-800 border-purple-200",
    default:"bg-white text-slate-700 border-slate-200"
  };
  return(
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] ${variants[variant]||variants.default} ${className}`}>
      {children}
    </span>
  );
};

// Available time slots (9 AM to 5 PM EST, hourly)
const TIME_SLOTS=[
  "09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"
];

const APPOINTMENT_TYPES=[
  {id:"demo",title:"Product Demo",description:"See DigitizerX in action with a guided tour",icon:Video,duration:"30 min",color:"blue"},
  {id:"consultation",title:"Consultation",description:"Discuss your specific GMP training needs",icon:Users,duration:"45 min",color:"purple"},
  {id:"support",title:"Technical Support",description:"Get help with platform issues",icon:Headphones,duration:"30 min",color:"emerald"},
  {id:"enterprise",title:"Enterprise Sales",description:"Multi-site deployment & custom solutions",icon:Briefcase,duration:"60 min",color:"amber"}
];

// ✅ Static Tailwind-safe styles (no bg-${...} dynamic classes)
const TYPE_STYLES={
  blue:{orb:"bg-blue-50",border:"border-blue-200",icon:"text-blue-700",pill:"blue"},
  emerald:{orb:"bg-emerald-50",border:"border-emerald-200",icon:"text-emerald-700",pill:"emerald"},
  amber:{orb:"bg-amber-50",border:"border-amber-200",icon:"text-amber-700",pill:"amber"},
  purple:{orb:"bg-purple-50",border:"border-purple-200",icon:"text-purple-700",pill:"purple"}
};

export default function Schedule(){
  const navigate=useNavigate();
  const [step,setStep]=useState(1); // 1: Type, 2: Date/Time, 3: Details, 4: Confirm
  const [loading,setLoading]=useState(false);

  const [bookingData,setBookingData]=useState({
    appointmentType:"",
    appointmentDate:null,
    appointmentTime:"",
    customerName:"",
    customerEmail:"",
    customerPhone:"",
    companyName:"",
    notes:"",
    timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"EST"
  });

  const [bookedSlots,setBookedSlots]=useState([]);
  const [availableDates,setAvailableDates]=useState([]);

  const selectedType=useMemo(()=>APPOINTMENT_TYPES.find((t)=>t.id===bookingData.appointmentType),[bookingData.appointmentType]);

  // Generate next 14 days as available dates (skip weekends)
  useEffect(()=>{
    const dates=[];
    for(let i=1;i<=14;i++){
      const d=addDays(new Date(),i);
      if(d.getDay()!==0&&d.getDay()!==6) dates.push(d);
    }
    setAvailableDates(dates);
  },[]);

  // Fetch booked slots when date changes
  useEffect(()=>{
    if(bookingData.appointmentDate) fetchBookedSlots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[bookingData.appointmentDate]);

  const fetchBookedSlots=async()=>{
    try{
      const dateStr=format(bookingData.appointmentDate,"yyyy-MM-dd");
      const {data,error}=await supabase
        .from("appointments")
        .select("appointment_time")
        .eq("appointment_date",dateStr)
        .eq("status","scheduled");

      if(error) throw error;
      setBookedSlots((data||[]).map((d)=>d.appointment_time));
    }catch(err){
      console.error("[Schedule] fetchBookedSlots error:",err);
    }
  };

  const isTimeSlotAvailable=(time)=>!bookedSlots.includes(time);

  const handleTypeSelect=(typeId)=>{
    setBookingData((p)=>({...p,appointmentType:typeId}));
    setStep(2);
  };

  const handleDateSelect=(date)=>{
    setBookingData((p)=>({...p,appointmentDate:date,appointmentTime:""}));
  };

  const handleTimeSelect=(time)=>{
    setBookingData((p)=>({...p,appointmentTime:time}));
  };

  const handleInputChange=(e)=>{
    const {name,value}=e.target;
    setBookingData((p)=>({...p,[name]:value}));
  };

  // ✅ Edge function email (internal + customer)
  const sendEmailNotification=async(row)=>{
    const payload={
      id:row?.id||null,
      appointment_type:row?.appointment_type,
      appointment_date:row?.appointment_date,
      appointment_time:row?.appointment_time,
      timezone:row?.timezone,
      customer_name:row?.customer_name,
      customer_email:row?.customer_email,
      customer_phone:row?.customer_phone,
      company_name:row?.company_name,
      notes:row?.notes,
      referer:typeof document!=="undefined"?safe(document.referrer):null,
      user_agent:typeof navigator!=="undefined"?safe(navigator.userAgent):null,
      ip:null
    };

    const {data,error}=await supabase.functions.invoke("schedule-email",{body:payload});
    if(error) throw error;
    if(!data?.ok) throw new Error(data?.error||"Email failed");
    return data;
  };

  const handleSubmit=async(e)=>{
    e.preventDefault();
    setLoading(true);

    try{
      const customerName=safe(bookingData.customerName);
      const customerEmail=safe(bookingData.customerEmail);
      const customerPhone=safe(bookingData.customerPhone);

      if(!customerName||!customerEmail||!customerPhone){
        toast.error("Please fill in all required fields");
        return;
      }
      if(!isEmail(customerEmail)){
        toast.error("Please enter a valid email");
        return;
      }
      if(!bookingData.appointmentDate||!bookingData.appointmentTime||!bookingData.appointmentType){
        toast.error("Please select appointment type, date, and time");
        return;
      }

      const dateStr=format(bookingData.appointmentDate,"yyyy-MM-dd");

      // ✅ Align with your appointments table (no referer/user_agent/ip columns)
      const appointmentData={
        customer_name:customerName,
        customer_email:customerEmail,
        customer_phone:customerPhone,
        company_name:safe(bookingData.companyName)||null,
        appointment_date:dateStr,
        appointment_time:bookingData.appointmentTime,
        timezone:safe(bookingData.timezone)||"EST",
        appointment_type:bookingData.appointmentType,
        notes:safe(bookingData.notes)||null,
        status:"scheduled"
      };

      // Insert appointment into database
      const {data,error}=await supabase
        .from("appointments")
        .insert([appointmentData])
        .select()
        .single();

      if(error) throw error;

      // ✅ Only call email with the inserted row
      await sendEmailNotification(data);

      setStep(4);
      toast.success("Appointment booked successfully!");
    }catch(err){
      console.error("[Schedule] submit error:",err);
      const msg=safe(err?.message)||"Failed to book appointment. Please try again.";
      toast.error(msg);
    }finally{
      setLoading(false);
    }
  };

  return(
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <PublicHeader badge="Schedule Appointment"/>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-6 w-1 bg-blue-600 rounded-full"/>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">Book a Session</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Schedule time with{" "}
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              DigitizerX
            </span>
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            Choose a time that works for you. We&apos;ll confirm your appointment via email.
          </p>
        </div>

        {/* Progress Steps - Centered */}
        <div className="mb-8">
          <div className="flex items-center justify-between max-w-md mx-auto">
            {[1,2,3,4].map((num)=>(
              <div key={num} className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  step>=num
                    ?"bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20"
                    :"bg-slate-200 text-slate-600"
                }`}>
                  {step>num?<CheckCircle2 className="h-4 w-4"/>:num}
                </div>
                {num<4&&(
                  <div className={`w-12 h-0.5 mx-1 ${step>num?"bg-blue-600":"bg-slate-200"}`}/>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step 1: Select Appointment Type */}
        {step===1&&(
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 text-center sm:text-left">Select appointment type</h2>
            {/* Centered Appointment Types Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl mx-auto">
              {APPOINTMENT_TYPES.map((type)=>{
                const Icon=type.icon;
                const st=TYPE_STYLES[type.color]||TYPE_STYLES.blue;

                return(
                  <button
                    key={type.id}
                    onClick={()=>handleTypeSelect(type.id)}
                    className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-6 text-left hover:shadow-lg transition-all hover:border-blue-200 h-full flex flex-col"
                    type="button"
                  >
                    <div className={`absolute top-0 right-0 w-20 h-20 ${st.orb} rounded-full -mr-6 -mt-6 opacity-50 group-hover:scale-150 transition-transform`}/>
                    <div className={`w-12 h-12 rounded-xl ${st.orb} border ${st.border} flex items-center justify-center mb-3`}>
                      <Icon className={`h-6 w-6 ${st.icon}`}/>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 mb-1">{type.title}</h3>
                    <p className="text-xs text-slate-600 mb-2 flex-1">{type.description}</p>

                    <div className="flex items-center gap-2">
                      <Pill variant={type.color} className="text-[9px]">
                        <Clock className="h-3 w-3"/>
                        {type.duration}
                      </Pill>
                    </div>

                    <ChevronRight className="absolute bottom-4 right-4 h-5 w-5 text-slate-400 group-hover:text-blue-600 transition-colors"/>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Select Date & Time */}
        {step===2&&selectedType&&(
          <div className="space-y-6 max-w-3xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">Select date & time</h2>
              <Pill variant={selectedType.color} className="text-xs self-start sm:self-center">
                <selectedType.icon className="h-3 w-3"/>
                {selectedType.title} • {selectedType.duration}
              </Pill>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Date Selection */}
              <div className="space-y-3">
                <Label className="text-sm font-medium text-slate-700">Available Dates</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {availableDates.map((date)=>{
                    const isSelected=bookingData.appointmentDate&&isSameDay(date,bookingData.appointmentDate);
                    return(
                      <button
                        key={date.toISOString()}
                        onClick={()=>handleDateSelect(date)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          isSelected
                            ?"border-blue-600 bg-blue-50 ring-2 ring-blue-600 ring-opacity-20"
                            :"border-slate-200 hover:border-blue-200 hover:bg-blue-50/50"
                        }`}
                        type="button"
                      >
                        <div className="text-xs text-slate-500">{format(date,"EEE")}</div>
                        <div className="text-sm font-semibold text-slate-900">{format(date,"MMM d")}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Selection */}
              {bookingData.appointmentDate&&(
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-slate-700">Available Times</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {TIME_SLOTS.map((time)=>{
                      const isAvailable=isTimeSlotAvailable(time);
                      const isSelected=bookingData.appointmentTime===time;

                      return(
                        <button
                          key={time}
                          onClick={()=>isAvailable&&handleTimeSelect(time)}
                          disabled={!isAvailable}
                          className={`p-3 rounded-xl border text-center transition-all ${
                            isSelected
                              ?"border-blue-600 bg-blue-50 ring-2 ring-blue-600 ring-opacity-20"
                              :isAvailable
                                ?"border-slate-200 hover:border-blue-200 hover:bg-blue-50/50 cursor-pointer"
                                :"border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed"
                          }`}
                          type="button"
                        >
                          <span className="text-sm font-medium">
                            {format(parseISO(`2000-01-01T${time}`),"h:mm a")}
                          </span>
                          {!isAvailable&&<span className="text-[10px] block">Booked</span>}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">All times are in {bookingData.timezone}</p>
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-4">
              <Button onClick={()=>setStep(1)} variant="outline" className="px-6 py-2" type="button">
                <ArrowLeft className="h-4 w-4 mr-2"/>
                Back
              </Button>
              <Button
                onClick={()=>setStep(3)}
                disabled={!bookingData.appointmentDate||!bookingData.appointmentTime}
                className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700"
                type="button"
              >
                Continue
                <ArrowRight className="h-4 w-4 ml-2"/>
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Customer Details */}
        {step===3&&selectedType&&(
          <div className="space-y-6 max-w-2xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">Your details</h2>
              <Pill variant={selectedType.color} className="text-xs self-start sm:self-center">
                <Calendar className="h-3 w-3"/>
                {format(bookingData.appointmentDate,"MMM d")} at{" "}
                {format(parseISO(`2000-01-01T${bookingData.appointmentTime}`),"h:mm a")}
              </Pill>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="customerName" className="text-sm font-medium text-slate-700">
                    Full Name <span className="text-blue-600">*</span>
                  </Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"/>
                    <Input
                      id="customerName"
                      name="customerName"
                      value={bookingData.customerName}
                      onChange={handleInputChange}
                      className="pl-10 w-full"
                      placeholder="John Doe"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="customerEmail" className="text-sm font-medium text-slate-700">
                    Email <span className="text-blue-600">*</span>
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"/>
                    <Input
                      id="customerEmail"
                      name="customerEmail"
                      type="email"
                      value={bookingData.customerEmail}
                      onChange={handleInputChange}
                      className="pl-10 w-full"
                      placeholder="john@company.com"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="customerPhone" className="text-sm font-medium text-slate-700">
                    Phone Number <span className="text-blue-600">*</span>
                  </Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"/>
                    <Input
                      id="customerPhone"
                      name="customerPhone"
                      value={bookingData.customerPhone}
                      onChange={handleInputChange}
                      className="pl-10 w-full"
                      placeholder="+1 (555) 123-4567"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="companyName" className="text-sm font-medium text-slate-700">
                    Company
                  </Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"/>
                    <Input
                      id="companyName"
                      name="companyName"
                      value={bookingData.companyName}
                      onChange={handleInputChange}
                      className="pl-10 w-full"
                      placeholder="PharmaCorp"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes" className="text-sm font-medium text-slate-700">
                  Additional Notes
                </Label>
                <div className="relative">
                  <MessageSquare className="absolute left-3 top-3 h-4 w-4 text-slate-400"/>
                  <textarea
                    id="notes"
                    name="notes"
                    value={bookingData.notes}
                    onChange={handleInputChange}
                    rows="4"
                    className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                    placeholder="Any specific topics you'd like to discuss?"
                  />
                </div>
              </div>

              <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4 flex flex-wrap gap-3">
                <Pill variant="blue" className="text-[9px]">
                  <Cpu className="h-3 w-3"/>
                  GMP Compliant
                </Pill>
                <Pill variant="emerald" className="text-[9px]">
                  <CheckCircle2 className="h-3 w-3"/>
                  Confirmation email sent
                </Pill>
              </div>

              <div className="flex gap-3 pt-4">
                <Button type="button" onClick={()=>setStep(2)} variant="outline" className="px-6 py-2">
                  <ArrowLeft className="h-4 w-4 mr-2"/>
                  Back
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700"
                >
                  {loading?(
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin"/>
                      Booking...
                    </>
                  ):(
                    <>
                      Book Appointment
                      <ArrowRight className="h-4 w-4 ml-2"/>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* Step 4: Confirmation */}
        {step===4&&(
          <Card className="text-center max-w-2xl mx-auto">
            <CardContent className="pt-8 pb-8">
              <div className="mx-auto mb-4 relative">
                <div className="absolute inset-0 bg-emerald-500/20 blur-xl rounded-full"/>
                <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-10 w-10 text-white"/>
                </div>
              </div>

              <CardTitle className="text-2xl font-bold mb-2">
                Appointment Confirmed!
              </CardTitle>

              <CardDescription className="text-slate-600 mb-4 max-w-sm mx-auto">
                We&apos;ve scheduled your {selectedType?.title?.toLowerCase?.()||"appointment"} for{" "}
                <span className="font-semibold text-slate-900">
                  {bookingData.appointmentDate?format(bookingData.appointmentDate,"EEEE, MMMM d, yyyy"):""}
                </span>{" "}
                at{" "}
                <span className="font-semibold text-slate-900">
                  {bookingData.appointmentTime?format(parseISO(`2000-01-01T${bookingData.appointmentTime}`),"h:mm a"):""} {bookingData.timezone}
                </span>
              </CardDescription>

              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-6 inline-block mx-auto">
                <p className="text-sm text-slate-700">
                  A confirmation email has been sent to{" "}
                  <span className="font-semibold text-blue-700">{bookingData.customerEmail}</span>
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button
                  onClick={()=>navigate("/marketing")}
                  className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-8"
                  type="button"
                >
                  Return to Home
                </Button>

                <Button
                  onClick={()=>{
                    setStep(1);
                    setBookingData({
                      appointmentType:"",
                      appointmentDate:null,
                      appointmentTime:"",
                      customerName:"",
                      customerEmail:"",
                      customerPhone:"",
                      companyName:"",
                      notes:"",
                      timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"EST"
                    });
                  }}
                  variant="outline"
                  className="px-8"
                  type="button"
                >
                  Book Another
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}