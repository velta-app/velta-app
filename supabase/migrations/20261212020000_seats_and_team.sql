-- Seats on planned items (amount is per seat) and a team size per project,
-- so per-member subscriptions scale with the team.
alter table public.planned_items
  add column if not exists seats integer not null default 1
    check (seats between 1 and 10000),
  add column if not exists per_member boolean not null default false;

alter table public.tags
  add column if not exists team_size integer not null default 1
    check (team_size between 1 and 10000),
  add column if not exists cash_updated_at timestamptz;

comment on column public.planned_items.seats is
  'Number of seats; amount is per seat. Ignored when per_member is true.';
comment on column public.planned_items.per_member is
  'When true, seats follow the team_size of the item''s project tag.';
comment on column public.tags.team_size is 'Members on the project, for per-member costs.';
comment on column public.tags.cash_updated_at is 'When cash_available was last set.';
