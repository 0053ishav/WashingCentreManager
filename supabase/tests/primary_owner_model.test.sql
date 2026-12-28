-- Run with: supabase test db
-- Exercises primary-owner authority using isolated fixtures; all data rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(19);

insert into public.profiles (id, email) values
  ('test-primary-owner', 'primary@example.invalid'),
  ('test-secondary-owner', 'secondary@example.invalid'),
  ('test-secondary-owner-remove', 'secondary-remove@example.invalid'),
  ('test-promotable-manager', 'manager@example.invalid'),
  ('test-promotable-viewer', 'viewer@example.invalid'),
  ('test-removable-viewer', 'removable@example.invalid'),
  ('test-manager-removable-viewer', 'manager-removable@example.invalid'),
  ('test-manager-actor', 'manager-actor@example.invalid');

insert into public.workspaces (id, name, created_by) values
  ('30000000-0000-4000-8000-000000000001', 'Primary Owner Test', 'test-primary-owner');

insert into public.workspace_members (workspace_id, user_id, role, is_primary_owner) values
  ('30000000-0000-4000-8000-000000000001', 'test-primary-owner', 'owner', true),
  ('30000000-0000-4000-8000-000000000001', 'test-secondary-owner', 'owner', false),
  ('30000000-0000-4000-8000-000000000001', 'test-secondary-owner-remove', 'owner', false),
  ('30000000-0000-4000-8000-000000000001', 'test-promotable-manager', 'manager', false),
  ('30000000-0000-4000-8000-000000000001', 'test-promotable-viewer', 'viewer', false),
  ('30000000-0000-4000-8000-000000000001', 'test-removable-viewer', 'viewer', false),
  ('30000000-0000-4000-8000-000000000001', 'test-manager-removable-viewer', 'viewer', false),
  ('30000000-0000-4000-8000-000000000001', 'test-manager-actor', 'manager', false);

-- Resolve fixture membership IDs before switching to the restricted authenticated role.
select set_config('test.membership_viewer', (select id::text from public.workspace_members where user_id = 'test-promotable-viewer'), true);
select set_config('test.membership_manager', (select id::text from public.workspace_members where user_id = 'test-promotable-manager'), true);
select set_config('test.membership_removable_viewer', (select id::text from public.workspace_members where user_id = 'test-removable-viewer'), true);
select set_config('test.membership_manager_removable_viewer', (select id::text from public.workspace_members where user_id = 'test-manager-removable-viewer'), true);
select set_config('test.membership_secondary_remove', (select id::text from public.workspace_members where user_id = 'test-secondary-owner-remove'), true);
select set_config('test.membership_secondary', (select id::text from public.workspace_members where user_id = 'test-secondary-owner'), true);
select set_config('test.membership_primary', (select id::text from public.workspace_members where user_id = 'test-primary-owner'), true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-secondary-owner","role":"authenticated"}', true);

select extensions.lives_ok(
  'select public.update_workspace_member_role(
    current_setting(''test.membership_viewer'')::uuid,
    ''manager''
  )',
  'Secondary owner can promote a viewer to manager'
);

select extensions.lives_ok(
  'select public.update_workspace_member_role(
    current_setting(''test.membership_manager'')::uuid,
    ''viewer''
  )',
  'Secondary owner can demote a manager to viewer'
);

select extensions.lives_ok(
  'select public.remove_workspace_member(
    current_setting(''test.membership_removable_viewer'')::uuid
  )',
  'Secondary owner can remove an ordinary member'
);

select extensions.throws_ok(
  'select public.update_workspace_member_role(
    current_setting(''test.membership_manager'')::uuid,
    ''owner''
  )',
  '42501',
  null,
  'Secondary owner cannot promote a member to owner'
);

select extensions.throws_ok(
  'select public.update_workspace_member_role(
    current_setting(''test.membership_secondary_remove'')::uuid,
    ''manager''
  )',
  '42501',
  null,
  'Secondary owner cannot demote another owner'
);

select extensions.throws_ok(
  'select public.remove_workspace_member(
    current_setting(''test.membership_secondary_remove'')::uuid
  )',
  '42501',
  null,
  'Secondary owner cannot remove another owner'
);

select extensions.throws_ok(
  'select public.update_workspace_member_role(
    current_setting(''test.membership_primary'')::uuid,
    ''manager''
  )',
  '42501',
  null,
  'Secondary owner cannot demote the primary owner'
);

select extensions.throws_ok(
  'select public.remove_workspace_member(
    current_setting(''test.membership_primary'')::uuid
  )',
  '42501',
  null,
  'Secondary owner cannot remove the primary owner'
);

select set_config('request.jwt.claims', '{"sub":"test-manager-actor","role":"authenticated"}', true);

select extensions.throws_ok(
  'select public.update_workspace_member_role(
    current_setting(''test.membership_viewer'')::uuid,
    ''manager''
  )',
  '42501',
  null,
  'Manager cannot change member roles'
);

select extensions.throws_ok(
  'select public.remove_workspace_member(
    current_setting(''test.membership_manager_removable_viewer'')::uuid
  )$,
  ''42501'',
  null,
  ''Manager cannot remove members''
);

select set_config(''request.jwt.claims'', ''{"sub":"test-primary-owner","role":"authenticated"}'', true);

select extensions.lives_ok(
  'select public.update_workspace_member_role(
    current_setting('test.membership_manager')::uuid,
    'owner'
  )',
  ''Primary owner can promote a manager to owner''
);

select extensions.lives_ok(
  'select public.update_workspace_member_role(
    current_setting('test.membership_secondary')::uuid,
    'manager'
  )',
  ''Primary owner can demote a secondary owner''
);

select extensions.lives_ok(
  'select public.remove_workspace_member(
    current_setting('test.membership_secondary_remove')::uuid
  )',
  ''Primary owner can remove a secondary owner''
);

select extensions.throws_ok(
  'select public.update_workspace_member_role(
    current_setting('test.membership_primary')::uuid,
    'manager'
  )',
  ''42501'',
  null,
  ''Primary owner cannot demote themselves''
);

select extensions.throws_ok(
  'select public.remove_workspace_member(
    current_setting('test.membership_primary')::uuid
  )',
  ''42501'',
  null,
  ''Primary owner cannot remove themselves''
);

select extensions.throws_ok(
  'select public.update_workspace_member_role(
    current_setting('test.membership_viewer')::uuid,
    'not-a-role'
  )$$,
  '22023',
  null,
  'Invalid roles are rejected'
);

select extensions.is(
  (select count(*)::integer from public.workspace_members
    where workspace_id = '30000000-0000-4000-8000-000000000001'
      and is_primary_owner and role = 'owner'),
  1,
  'Exactly one primary owner remains after all permitted changes'
);

-- Direct table writes must not bypass the RPC authorization boundary.
select extensions.throws_ok(
  'update public.workspace_members set is_primary_owner = false where id = current_setting(''test.membership_primary'')::uuid',
  '42501',
  null,
  'Authenticated users cannot directly clear the primary-owner flag'
);

select extensions.throws_ok(
  'delete from public.workspace_members where id = current_setting(''test.membership_primary'')::uuid',
  '42501',
  null,
  'Authenticated users cannot directly delete the primary owner membership'
);

select * from extensions.finish();
rollback;
