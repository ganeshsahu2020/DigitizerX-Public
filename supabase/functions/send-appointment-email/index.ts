// supabase/functions/send-appointment-email/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const FROM_EMAIL = "appointments@digitizerx.space";
const TO_EMAIL = "contact@digitizerx.space";

serve(async (req) => {
  try {
    const { appointment } = await req.json();

    // Format the email HTML
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>New Appointment - DigitizerX</title>
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f1f5f9; padding: 32px 20px;">
        <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 24px; overflow: hidden;">
          <div style="height: 6px; background: linear-gradient(90deg, #2563eb, #4f46e5, #7c3aed);"></div>
          
          <div style="padding: 24px 28px;">
            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 24px;">
              <div style="width: 48px; height: 48px; background: linear-gradient(135deg, #2563eb, #4f46e5); border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                <span style="color: white; font-size: 24px; font-weight: 800;">D</span>
              </div>
              <div>
                <div style="font-weight: 800; font-size: 20px; color: #0f172a;">DigitizerX</div>
                <div style="font-size: 12px; color: #475569;">New Appointment Booking</div>
              </div>
            </div>

            <h2 style="margin: 0 0 16px 0; font-size: 24px; color: #0f172a;">New Appointment Scheduled</h2>
            
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; margin-bottom: 24px;">
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Name:</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a;">${appointment.customer_name}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Email:</td>
                  <td style="padding: 8px 0; color: #2563eb;">${appointment.customer_email}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Phone:</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a;">${appointment.customer_phone}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Company:</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a;">${appointment.company_name || 'Not provided'}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Type:</td>
                  <td style="padding: 8px 0;"><span style="background: #dbeafe; color: #2563eb; padding: 4px 12px; border-radius: 24px; font-size: 12px;">${appointment.appointment_type}</span></td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Date:</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a;">${appointment.appointment_date}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Time:</td>
                  <td style="padding: 8px 0; font-weight: 600; color: #0f172a;">${appointment.appointment_time} ${appointment.timezone}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #475569; font-size: 14px;">Notes:</td>
                  <td style="padding: 8px 0; color: #475569;">${appointment.notes || 'None'}</td>
                </tr>
              </table>
            </div>

            <div style="text-align: center;">
              <a href="${Deno.env.get('APP_URL')}/admin/appointments" style="display: inline-block; background: linear-gradient(135deg, #2563eb, #4f46e5); color: white; text-decoration: none; padding: 12px 24px; border-radius: 12px; font-weight: 600;">
                View in Dashboard
              </a>
            </div>

            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center;">
              © ${new Date().getFullYear()} DigitizerX Technologies • GMP Validated
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    // Send via Resend (or your preferred email service)
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [TO_EMAIL],
        subject: `New Appointment: ${appointment.customer_name} - ${appointment.appointment_type}`,
        html: emailHtml,
      }),
    });

    if (!res.ok) {
      throw new Error("Failed to send email");
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});