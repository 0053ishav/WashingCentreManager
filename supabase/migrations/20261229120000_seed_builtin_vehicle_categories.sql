-- Keep built-in vehicle categories consistent for every existing and future workspace.
-- Existing custom categories are also backfilled so removing screen-level service fallbacks
-- does not hide categories already in use.

insert into public.workspace_vehicle_categories (workspace_id, category_key, icon_key)
select w.id, builtins.category_key, builtins.icon_key
from public.workspaces w
cross join (
  values
    ('car', 'car-front'),
    ('bike', 'motorcycle'),
    ('other', 'package')
) as builtins(category_key, icon_key)
on conflict (workspace_id, category_key) do nothing;

with legacy_categories as (
  select workspace_id, vehicle_category as raw_category
  from public.vehicles
  where vehicle_category is not null

  union all

  select workspace_id, vehicle_category as raw_category
  from public.wash_services
  where vehicle_category is not null

  union all

  select ws.workspace_id, category_value as raw_category
  from public.wash_services ws
  cross join lateral unnest(coalesce(ws.vehicle_categories, array[]::text[])) as category_value
),
normalized_categories as (
  select distinct
    workspace_id,
    trim(both '_' from regexp_replace(lower(btrim(raw_category)), '[^a-z0-9]+', '_', 'g')) as category_key
  from legacy_categories
  where btrim(raw_category) <> ''
)
insert into public.workspace_vehicle_categories (workspace_id, category_key, icon_key)
select
  workspace_id,
  category_key,
  case
    when category_key = 'car' then 'car-front'
    when category_key in ('bike', 'motorcycle') then 'motorcycle'
    when category_key in ('scooter', 'scooty') then 'scooter'
    when category_key = 'truck' then 'truck'
    when category_key = 'tractor' then 'tractor'
    when category_key in ('auto', 'auto_rickshaw') then 'rickshaw'
    when category_key = 'bus' then 'bus'
    when category_key = 'van' then 'van'
    else 'package'
  end
from normalized_categories
where category_key <> ''
on conflict (workspace_id, category_key) do nothing;

create or replace function public.seed_builtin_workspace_vehicle_categories()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.workspace_vehicle_categories (workspace_id, category_key, icon_key)
  values
    (new.id, 'car', 'car-front'),
    (new.id, 'bike', 'motorcycle'),
    (new.id, 'other', 'package')
  on conflict (workspace_id, category_key) do nothing;

  return new;
end;
$$;

revoke all on function public.seed_builtin_workspace_vehicle_categories() from public;

drop trigger if exists seed_builtin_vehicle_categories_after_workspace_insert
  on public.workspaces;

create trigger seed_builtin_vehicle_categories_after_workspace_insert
after insert on public.workspaces
for each row
execute function public.seed_builtin_workspace_vehicle_categories();
