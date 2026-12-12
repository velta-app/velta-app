-- Tags: custom labels on planned items, on top of the base budget buckets.
-- A tag can also carry a project budget (setup + monthly) for planning.

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  color text not null default '#8b5cf6',
  icon text,
  is_project boolean not null default false,
  setup_budget numeric(14, 2) check (setup_budget is null or setup_budget >= 0),
  monthly_budget numeric(14, 2) check (monthly_budget is null or monthly_budget >= 0),
  budget_currency public.currency_code not null default 'MXN',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index tags_user_name_key on public.tags (user_id, lower(name));
create index tags_user_id_idx on public.tags (user_id);

create table public.planned_item_tags (
  item_id uuid not null references public.planned_items (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, tag_id)
);

create index planned_item_tags_tag_id_idx on public.planned_item_tags (tag_id);
create index planned_item_tags_user_id_idx on public.planned_item_tags (user_id);

create trigger tags_touch before update on public.tags
  for each row execute function public.touch_updated_at();

alter table public.tags enable row level security;
alter table public.planned_item_tags enable row level security;

create policy "own tags" on public.tags for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A link is only valid when both the item and the tag belong to the user.
create policy "own item tags" on public.planned_item_tags for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.planned_items i where i.id = item_id and i.user_id = (select auth.uid()))
    and exists (select 1 from public.tags t where t.id = tag_id and t.user_id = (select auth.uid()))
  );

alter publication supabase_realtime add table public.tags, public.planned_item_tags;
