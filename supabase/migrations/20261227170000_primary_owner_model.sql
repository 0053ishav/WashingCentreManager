-- Primary-owner hierarchy for workspace membership.
-- Existing owners become the primary owner; all future workspaces are bootstrapped
-- with exactly one primary owner. Membership mutations remain RPC-only.

alter table public.workspace_members
  add column is_primary_owner boolean not null default false;

update public.workspace_members
   set is_primary_owner = true
 where role = 'owner';

drop index if exists public.workspace_members_one_owner_per_workspace;

create unique index workspace_members_one_primary_owner_per_workspace
  on public.workspace_members (workspace_id)
  where is_primary_owner;

do $
begin
  if exists (
    select 1
      from public.workspaces w
     where not exists (
       select 1 from public.workspace_members wm
        where wm.workspace_id = w.id
          and wm.role = 'owner'
          and wm.is_primary_owner
     )
  ) then
    raise exception 'Cannot enable primary-owner model: a workspace has no existing owner';
  end if;
end;
$;

alter table public.workspace_members
  add constraint workspace_members_primary_owner_role_check
  check (not is_primary_owner or role = 'owner');

create or replace function private.is_primary_workspace_owner(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.workspace_members wm
     where wm.workspace_id = p_workspace_id
       and wm.user_id = public.current_user_id()
       and wm.role = 'owner'
       and wm.is_primary_owner
  );
$$;

revoke all on function private.is_primary_workspace_owner(uuid) from public, anon;
grant execute on function private.is_primary_workspace_owner(uuid) to authenticated;

-- Deferred invariant: every surviving workspace has exactly one primary owner
-- at transaction commit. This permits atomic multi-row ownership operations
-- while rejecting accidental loss of the primary owner.
create or replace function private.assert_workspace_has_primary_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_count integer;
begin
  v_workspace_id := coalesce(new.workspace_id, old.workspace_id);

  if exists (select 1 from public.workspaces w where w.id = v_workspace_id) then
    select count(*) into v_count
      from public.workspace_members wm
     where wm.workspace_id = v_workspace_id
       and wm.role = 'owner'
       and wm.is_primary_owner;

    if v_count <> 1 then
      raise exception 'A workspace must have exactly one primary owner'
        using errcode = '23514';
    end if;
  end if;

  return null;
end;
$$;

revoke all on function private.assert_workspace_has_primary_owner() from public, anon, authenticated;

drop trigger if exists workspace_members_primary_owner_invariant on public.workspace_members;
create constraint trigger workspace_members_primary_owner_invariant
after insert or update or delete on public.workspace_members
deferrable initially deferred
for each row execute function private.assert_workspace_has_primary_owner();

-- New workspaces start with their creator as the primary owner.
create or replace function public.create_workspace(
  p_name text,
  p_business_currency text default 'INR'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id text := public.current_user_id();
  v_workspace_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_currency text := upper(btrim(coalesce(p_business_currency, 'INR')));
  v_claims jsonb := auth.jwt();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if char_length(v_name) not between 1 and 120 then
    raise exception 'Workspace name must be between 1 and 120 characters'
      using errcode = '22023';
  end if;

  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter ISO code'
      using errcode = '22023';
  end if;

  insert into public.profiles (id, email, display_name)
  values (
    v_user_id,
    nullif(v_claims ->> 'email', ''),
    nullif(coalesce(v_claims ->> 'name', v_claims ->> 'full_name'), '')
  )
  on conflict (id) do nothing;

  insert into public.workspaces (name, created_by, business_currency)
  values (v_name, v_user_id, v_currency)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role, is_primary_owner)
  values (v_workspace_id, v_user_id, 'owner', true);

  return v_workspace_id;
end;
$$;

revoke all on function public.create_workspace(text, text) from public, anon;
grant execute on function public.create_workspace(text, text) to authenticated;

-- Owners can administer members. Secondary owners can manage manager/viewer
-- membership and promote viewers to managers, but only the primary owner can
-- grant or revoke the owner role.
create or replace function public.update_workspace_member_role(
  p_membership_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_target_user_id text;
  v_target_role text;
  v_target_is_primary boolean;
  v_actor_is_primary boolean;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_role is null or p_role not in ('owner', 'manager', 'viewer') then
    raise exception 'Choose a valid workspace role' using errcode = '22023';
  end if;

  select wm.workspace_id, wm.user_id, wm.role, wm.is_primary_owner
    into v_workspace_id, v_target_user_id, v_target_role, v_target_is_primary
    from public.workspace_members wm
   where wm.id = p_membership_id
   for update;

  if v_workspace_id is null then
    raise exception 'Workspace member not found' using errcode = 'P0002';
  end if;

  if not private.has_workspace_role(v_workspace_id, array['owner']::text[]) then
    raise exception 'Only workspace owners can manage member roles' using errcode = '42501';
  end if;

  if v_target_is_primary then
    raise exception 'The primary owner role cannot be changed' using errcode = '42501';
  end if;

  if v_target_user_id = public.current_user_id() then
    raise exception 'You cannot change your own workspace role' using errcode = '42501';
  end if;

  v_actor_is_primary := private.is_primary_workspace_owner(v_workspace_id);

  if (v_target_role = 'owner' or p_role = 'owner') and not v_actor_is_primary then
    raise exception 'Only the primary owner can promote or demote owners' using errcode = '42501';
  end if;

  update public.workspace_members
     set role = p_role
   where id = p_membership_id;
end;
$$;

-- Removal rules mirror role changes: secondary owners can remove managers
-- and viewers; only the primary owner can remove secondary owners.
create or replace function public.remove_workspace_member(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_user_id text;
  v_role text;
  v_is_primary_owner boolean;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select wm.workspace_id, wm.user_id, wm.role, wm.is_primary_owner
    into v_workspace_id, v_user_id, v_role, v_is_primary_owner
    from public.workspace_members wm
   where wm.id = p_membership_id
   for update;

  if v_workspace_id is null then
    raise exception 'Workspace member not found' using errcode = 'P0002';
  end if;

  if not private.has_workspace_role(v_workspace_id, array['owner']::text[]) then
    raise exception 'Only workspace owners can remove members' using errcode = '42501';
  end if;

  if v_is_primary_owner or v_user_id = public.current_user_id() then
    raise exception 'The primary owner and your own membership cannot be removed' using errcode = '42501';
  end if;

  if v_role = 'owner' and not private.is_primary_workspace_owner(v_workspace_id) then
    raise exception 'Only the primary owner can remove another owner' using errcode = '42501';
  end if;

  delete from public.workspace_members where id = p_membership_id;
end;
$$;

revoke all on function public.update_workspace_member_role(uuid, text) from public, anon;
grant execute on function public.update_workspace_member_role(uuid, text) to authenticated;

revoke all on function public.remove_workspace_member(uuid) from public, anon;
grant execute on function public.remove_workspace_member(uuid) to authenticated;
