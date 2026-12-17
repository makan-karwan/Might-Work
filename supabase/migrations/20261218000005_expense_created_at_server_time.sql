-- Issue #114: expenses are shared between the members who had joined when they were recorded, so
-- created_at decides who owes what. Members can insert expenses directly, so the database sets it:
-- whatever a client sends is replaced by the current time. Expenses cannot be updated by users
-- (see 20261211000005_shared_expenses.sql), so insert is the only way to set it.

create function public.set_expense_created_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function public.set_expense_created_at() from public, anon, authenticated;

create trigger expenses_set_created_at
  before insert on public.expenses
  for each row execute function public.set_expense_created_at();
