-- Add indexes to cover the existing foreign-key columns.
-- These indexes are additive and do not modify or delete business records.

create index if not exists ss_bookings_customer_id_idx on public.ss_bookings(customer_id);
create index if not exists ss_bookings_user_id_idx on public.ss_bookings(user_id);
create index if not exists ss_customers_user_id_idx on public.ss_customers(user_id);
create index if not exists ss_expenses_user_id_idx on public.ss_expenses(user_id);
create index if not exists ss_invoice_items_invoice_id_idx on public.ss_invoice_items(invoice_id);
create index if not exists ss_invoices_booking_id_idx on public.ss_invoices(booking_id);
create index if not exists ss_invoices_customer_id_idx on public.ss_invoices(customer_id);
create index if not exists ss_invoices_user_id_idx on public.ss_invoices(user_id);
create index if not exists ss_notes_user_id_idx on public.ss_notes(user_id);
create index if not exists ss_payments_booking_id_idx on public.ss_payments(booking_id);
create index if not exists ss_payments_customer_id_idx on public.ss_payments(customer_id);
create index if not exists ss_payments_invoice_id_idx on public.ss_payments(invoice_id);
create index if not exists ss_payments_user_id_idx on public.ss_payments(user_id);
create index if not exists ss_reminders_booking_id_idx on public.ss_reminders(booking_id);
create index if not exists ss_reminders_user_id_idx on public.ss_reminders(user_id);
