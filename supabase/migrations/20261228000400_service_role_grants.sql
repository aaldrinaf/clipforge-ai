-- The worker's access, spelled out: newer Supabase projects may not grant it by default.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
-- The credit ledger stays append-only.
revoke update, delete, truncate on public.credit_transactions from service_role;
