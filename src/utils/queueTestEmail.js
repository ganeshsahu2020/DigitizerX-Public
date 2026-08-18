// src/utils/queueTestEmail.js
export async function queueTestEmail(template_slug, to_email, vars={}){
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-campaign?stream=1`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type":"application/json",
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
    },
    body: JSON.stringify({
      template_slug,
      segment:{since_days:36500,limit:1},
      vars,
      to_email
    })
  });
  if(!res.ok){ throw new Error(await res.text()); }
  return true;
}
