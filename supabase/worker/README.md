# Worker folder (deprecated)

DigitizerX email delivery is handled by Supabase Edge Functions + Resend:

- Queue table: public.email_queue
- Drainer: supabase/functions/mailer-worker
- Provider: Resend (digitizerx.space verified)

Legacy SMTP Node worker has been archived in:
supabase/worker/_archive/