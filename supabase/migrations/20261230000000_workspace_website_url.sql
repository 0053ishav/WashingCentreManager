-- Store the optional public website on each workspace.
-- Workspace owners can update it; the existing owner-only UPDATE policy on
-- public.workspaces continues to enforce who may change workspace settings.

alter table public.workspaces
  add column if not exists website_url text;

alter table public.workspaces
  add constraint workspaces_website_url_https_domain_check
  check (
    website_url is null
    or website_url ~* '^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}$'
  );

-- Existing table-level SELECT grant exposes the new column for workspace members.
-- Keep writes column-scoped, consistent with existing workspace grants.
grant update (website_url) on public.workspaces to authenticated;

comment on column public.workspaces.website_url is
  'Optional public HTTPS website domain for this workspace, used in customer reminder messages.';
