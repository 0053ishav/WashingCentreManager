-- Add a permanent, sequential, workspace-scoped wash number.
-- Existing washes are numbered in creation order; future numbers are allocated atomically.
alter table public.wash_records
  add column wash_number bigint;

with numbered_washes as (
  select id, row_number() over (
    partition by workspace_id
    order by created_at asc, id asc
  )::bigint as assigned_number
  from public.wash_records
)
update public.wash_records as wash
   set wash_number = numbered_washes.assigned_number
  from numbered_washes
 where wash.id = numbered_washes.id;

alter table public.wash_records
  alter column wash_number set not null;

create unique index wash_records_workspace_wash_number_uidx
  on public.wash_records (workspace_id, wash_number);

create table private.workspace_wash_counters (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  last_number bigint not null check (last_number >= 0)
);

alter table private.workspace_wash_counters enable row level security;

insert into private.workspace_wash_counters (workspace_id, last_number)
select workspace_id, max(wash_number)
  from public.wash_records
 group by workspace_id;

create or replace function private.assign_wash_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.workspace_wash_counters (workspace_id, last_number)
  values (new.workspace_id, 1)
  on conflict (workspace_id)
  do update set last_number = private.workspace_wash_counters.last_number + 1
  returning last_number into new.wash_number;

  return new;
end;
$$;

revoke all on function private.assign_wash_number() from public, anon, authenticated;

create trigger wash_records_assign_wash_number
before insert on public.wash_records
for each row execute function private.assign_wash_number();
