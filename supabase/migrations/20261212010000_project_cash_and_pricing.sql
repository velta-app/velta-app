-- Project financials: cash set aside for a project (for runway) and an
-- optional price per customer (for break-even customers).
alter table public.tags
  add column if not exists cash_available numeric(14, 2)
    check (cash_available is null or cash_available >= 0),
  add column if not exists cash_from_funds boolean not null default true,
  add column if not exists unit_price numeric(14, 2)
    check (unit_price is null or unit_price > 0);

comment on column public.tags.cash_available is
  'Cash reserved for the project, in budget_currency. Used for runway.';
comment on column public.tags.cash_from_funds is
  'When true, cash_available is reserved out of the user''s funds total.';
comment on column public.tags.unit_price is
  'Monthly price per customer, in budget_currency. Used for break-even customers.';
