// supabase/functions/get-checklist-url/index.ts
const corsHeaders = {
  "Access-Control-Allow-Origin": "http://localhost:5173",
  "Vary": "Origin",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const bucket = Deno.env.get("STORAGE_BUCKET")!;
    const pdfPath = Deno.env.get("CHECKLIST_PDF_PATH")!;

    // If you’re using a public file, you can return its public URL directly.
    const url = Deno.env.get("CHECKLIST_PUBLIC_URL") // optional
      ?? `https://ymjnholeztepjnbcbjcr.supabase.co/storage/v1/object/public/${bucket}/${pdfPath}`;

    return new Response(JSON.stringify({ url }), {
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      headers: { "Content-Type": "application/json", ...corsHeaders },
      status: 400,
    });
  }
});
