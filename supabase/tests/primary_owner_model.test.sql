-- Run with: supabase test db
-- Verifies primary-owner authority and database-enforced role boundaries.
begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(10);

insert into public.profiles (id, email) values
  ('test-primary-owner', 'primary@example.invalid'),
  ('test-secondary-owner', 'secondary@example.invalid'),
  ('test-secondary-owner-remove', 'secondary-remove@example.invalid'),
  ('test-promotable-manager', 'manager@example.invalid'),
  ('test-promotable-viewer', 'viewer@example.invalid');

insert into public.workspaces (id, name, created_by) values
  ('30000000-0000-4000-8000-000000000001', 'Primary Owner Test', 'test-primary-owner');

insert into public.workspace_members (workspace_id, user_id, role, is_primary_owner) values
  ('30000000-0000-4000-8000-000000000001', 'test-primary-owner', 'owner', true),
  ('30000000-0000-4000-8000-000000000001', 'test-secondary-owner', 'owner', false),
  ('30000000-0000-4000-8000-000000000001', 'test-secondary-owner-remove', 'owner', false),
  ('30000000-0000-4000-8000-000000000001', 'test-promotable-manager', 'manager', false),
  ('30000000-0000-4000-8000-000000000001', 'test-promotable-viewer', 'viewer', false);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-secondary-owner","role":"authenticated"}', true);

select extensions.lives_ok(
  $$select public.update_workspace_member_role(
    (select id from public.workspace_members where user_id = 'test-promotable-viewer'),
    'manager'
  )$$,
  'Secondary owner can promote a viewer to manager'
);

select extensions.throws_ok(
  $$select public.update_workspace_member_role(
    (select id from public.workspace_members where user_id = 'test-promotable-manager'),
    'owner'
  )$$,
  '42501',
  null,
  'Secondary owner cannot promote a member to owner'
);

select extensions.throws_ok(
  $select public.remove_workspace_member(
    (select id from public.workspace_members where user_id = 'test-primary-owner')
  )$,
  '42501',
  null,
  'Secondary owner cannot remove the primary owner'
);

select extensions.throws_ok(
  $select public.update_workspace_member_role(
    (select id from public.workspace_members where user_id = 'test-secondary-owner-remove'),
    'manager'
  )$,
  '42501',
  null,
  'Secondary owner cannot demote another owner'
);

select set_config('request.jwt.claims', '{"sub":"test-primary-owner","role":"authenticated"}', true);

select extensions.lives_ok(
  $$select public.update_workspace_member_role(
    (select id from public.workspace_members where user_id = 'test-promotable-manager'),
    'owner'
  )$$,
  'Primary owner can promote a manager to owner'
);

select extensions.lives_ok(
  $$select public.update_workspace_member_role(
    (select id from public.workspace_members where user_id = 'test-secondary-owner'),
    'manager'
  )$$,
  'Primary owner can demote a secondary owner'
);

select extensions.lives_ok(
  'select public.remove_workspace_member((select id from public.workspace_members where user_id = ''test-secondary-owner-remove''))',
  'Primary owner can remove a secondary owner'
);

select extensions.throws_ok(
  'select public.update_workspace_member_role((select id from public.workspace_members where user_id = ''test-primary-owner''), ''manager'')',
  '42501',
  null,
  'Primary owner cannot demote themselves'
);

select extensions.throws_ok(
  $$select public.remove_workspace_member(
    (select id from public.workspace_members where user_id = 'test-primary-owner')
  )$$,
  '42501',
  null,
  'Primary owner cannot remove themselves'
);

select extensions.is(
  (select count(*)::integer from public.workspace_members
    where workspace_id = '30000000-0000-4000-8000-000000000001'
      and is_primary_owner and role = 'owner'),
  1,
  'Exactly one primary owner remains after role changes'
);

select * from extensions.finish();
rollback;
