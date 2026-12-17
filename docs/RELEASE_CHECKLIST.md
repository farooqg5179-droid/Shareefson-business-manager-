# Shareef Sons Business Manager: update and release checklist

## Changes in this update branch
- AI invoice and quotation actions validate account ownership for linked customer and booking records.
- AI financial actions reject invalid amounts, overpayment, discounts above subtotal, and totals that do not reconcile.
- AI invoice line items are stored as readable text to match the current database column type.
- AI invoice dates and daily briefings use the Asia/Karachi calendar date.
- AI confirmation requests are claimed before execution to prevent simultaneous duplicate processing.
- Quotation reads, updates and deletes are scoped to the signed-in user.
- Local secrets, generated files and Android signing credentials are ignored by Git.
- CI validates the Vite build and type-checks the AI Edge Function.

## Production checks still required
- Review and apply the Supabase advisor recommendations for foreign-key indexes and duplicate RLS policies through a reviewed migration.
- Enable leaked-password protection in Supabase Auth settings.
- [x] Deploy the updated `ai-automation-v2` Edge Function (Supabase reports version 27, JWT verification enabled).
- Test customer, booking, quotation, invoice, payment and expense flows using a real signed-in test account.
- Test WhatsApp delivery with Meta credentials and verify delivery receipts. AI follow-up and WhatsApp actions currently prepare messages only.
- Build and install the Android APK on a physical device before releasing it.

## Data safety
This branch does not delete or rewrite existing customer, booking, invoice, payment or expense records. Database schema changes are intentionally excluded until a reviewed migration is ready.
