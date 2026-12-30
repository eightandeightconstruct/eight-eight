-- Phase 12b: Explicit table grants for authenticated role & security-definer item triggers
-- Fixes: "permission denied for table company_billing_settings" and prevents the same
-- error across the remaining Phase 12 tables and line-item recalculation triggers.

-- 1. Revoke public/anon and grant least-privilege access to authenticated.
--    RLS policies from Phase 12 still govern every row.
revoke all on table public.company_billing_settings from public, anon;
revoke all on table public.quotations from public, anon;
revoke all on table public.quotation_items from public, anon;
revoke all on table public.invoices from public, anon;
revoke all on table public.invoice_items from public, anon;
revoke all on table public.invoice_payments from public, anon;
revoke all on table public.payment_receipts from public, anon;
revoke all on table public.billing_history from public, anon;

grant select, insert, update on table public.company_billing_settings to authenticated;
grant select, insert, update, delete on table public.quotations to authenticated;
grant select, insert, update, delete on table public.quotation_items to authenticated;
grant select, insert, update, delete on table public.invoices to authenticated;
grant select, insert, update, delete on table public.invoice_items to authenticated;

-- Written strictly via SECURITY DEFINER RPCs:
grant select on table public.invoice_payments to authenticated;
grant select on table public.payment_receipts to authenticated;

-- Append-only audit history:
grant select, insert on table public.billing_history to authenticated;

-- 2. Make after-item trigger functions SECURITY DEFINER so authenticated writes to
--    quotation_items / invoice_items can call recalc_*_totals safely.
create or replace function public.after_quotation_item_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_quotation_totals(old.quotation_id);
  else
    perform public.recalc_quotation_totals(new.quotation_id);
    if tg_op = 'UPDATE' and old.quotation_id is distinct from new.quotation_id then
      perform public.recalc_quotation_totals(old.quotation_id);
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.after_invoice_item_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_invoice_totals(old.invoice_id);
  else
    perform public.recalc_invoice_totals(new.invoice_id);
    if tg_op = 'UPDATE' and old.invoice_id is distinct from new.invoice_id then
      perform public.recalc_invoice_totals(old.invoice_id);
    end if;
  end if;
  return null;
end;
$$;

-- 3. Ensure Phase 12 helper/RPC execute grants and reload PostgREST schema cache.
grant execute on function public.has_doc_perm(text) to authenticated;
grant execute on function public.can_view_billing_module() to authenticated;
grant execute on function public.is_trusted_billing_rpc() to authenticated;
grant execute on function public.issue_invoice(uuid) to authenticated;
grant execute on function public.void_invoice(uuid, text) to authenticated;
grant execute on function public.convert_quotation_to_invoice(uuid) to authenticated;
grant execute on function public.generate_payment_receipt(uuid, uuid, text, text) to authenticated;
grant execute on function public.void_payment_receipt(uuid, text) to authenticated;
grant execute on function public.record_invoice_payment(uuid, numeric, public.payment_method, text, date, text, boolean) to authenticated;
grant execute on function public.link_transaction_to_invoice(uuid, uuid, numeric, boolean) to authenticated;

notify pgrst, 'reload schema';