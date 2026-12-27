-- Add permanent, sequential customer and vehicle numbers per workspace.
-- Existing records are backfilled in creation order; new numbers are allocated atomically.

alter table public.customers add column customer_number bigint;
alter table public.vehicles add column vehicle_number bigint;

with numbered_customers as (
  select id, row_number() over (
    partition by workspace_id order by created_at asc, id asc
  )::bigint as assigned_number
  from public.customers
)
update public.customers as customer
   set customer_number = numbered_customers.assigned_number
  from numbered_customers
 where customer.id = numbered_customers.id;

with numbered_vehicles as (
  select id, row_number() over (
    partition by workspace_id order by created_at asc, id asc
  )::bigint as assigned_number
  from public.vehicles
)
update public.vehicles as vehicle
   set vehicle_number = numbered_vehicles.assigned_number
  from numbered_vehicles
 where vehicle.id = numbered_vehicles.id;

alter table public.customers alter column customer_number set not null;
alter table public.vehicles alter column vehicle_number set not null;

create unique index customers_workspace_customer_number_uidx
  on public.customers (workspace_id, customer_number);
create unique index vehicles_workspace_vehicle_number_uidx
  on public.vehicles (workspace_id, vehicle_number);

create table private.workspace_entity_counters (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  entity_type text not null check (entity_type in ('customer', 'vehicle')),
  last_number bigint not null check (last_number >= 0),
  primary key (workspace_id, entity_type)
);

alter table private.workspace_entity_counters enable row level security;

insert into private.workspace_entity_counters (workspace_id, entity_type, last_number)
select workspace_id, 'customer', max(customer_number)
  from public.customers
 group by workspace_id
union all
select workspace_id, 'vehicle', max(vehicle_number)
  from public.vehicles
 group by workspace_id;

create or replace function private.assign_customer_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.workspace_entity_counters (workspace_id, entity_type, last_number)
  values (new.workspace_id, 'customer', 1)
  on conflict (workspace_id, entity_type)
  do update set last_number = private.workspace_entity_counters.last_number + 1
  returning last_number into new.customer_number;

  return new;
end;
$$;

create or replace function private.assign_vehicle_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.workspace_entity_counters (workspace_id, entity_type, last_number)
  values (new.workspace_id, 'vehicle', 1)
  on conflict (workspace_id, entity_type)
  do update set last_number = private.workspace_entity_counters.last_number + 1
  returning last_number into new.vehicle_number;

  return new;
end;
$$;

create or replace function private.prevent_customer_number_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.customer_number is distinct from old.customer_number then
    raise exception 'customer_number cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.prevent_vehicle_number_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.vehicle_number is distinct from old.vehicle_number then
    raise exception 'vehicle_number cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.assign_customer_number() from public, anon, authenticated;
revoke all on function private.assign_vehicle_number() from public, anon, authenticated;
revoke all on function private.prevent_customer_number_change() from public, anon, authenticated;
revoke all on function private.prevent_vehicle_number_change() from public, anon, authenticated;

create trigger customers_assign_customer_number
before insert on public.customers
for each row execute function private.assign_customer_number();

create trigger vehicles_assign_vehicle_number
before insert on public.vehicles
for each row execute function private.assign_vehicle_number();

create trigger customers_prevent_customer_number_change
before update on public.customers
for each row execute function private.prevent_customer_number_change();

create trigger vehicles_prevent_vehicle_number_change
before update on public.vehicles
for each row execute function private.prevent_vehicle_number_change();
