-- Workspace-specific customer reminder message templates.
-- Messages are prefilled into WhatsApp/SMS; the app never sends them automatically.

create table if not exists public.customer_reminder_templates (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  post_visit_message text not null default 'Hello {{customer_name}} 👋

Thank you for visiting {{business_name}} for your vehicle wash!

It has been about a week, and we would be happy to make your vehicle shine again. Whenever your vehicle needs a refresh, drop by — we would love to serve you.

See you soon!
{{business_name}}
{{website_url}}',
  inactive_message text not null default 'Hello {{customer_name}} 👋

We hope you are doing well. It has been a little while since your last visit to {{business_name}}, and we would love to welcome you back.

Bring your vehicle in whenever you are ready for a fresh, clean look. We are looking forward to seeing you again!

Warm regards,
{{business_name}}
{{website_url}}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_reminder_templates_post_visit_length
    check (char_length(btrim(post_visit_message)) between 1 and 3000),
  constraint customer_reminder_templates_inactive_length
    check (char_length(btrim(inactive_message)) between 1 and 3000)
);

alter table public.customer_reminder_templates enable row level security;

drop policy if exists "Workspace members read reminder templates" on public.customer_reminder_templates;
create policy "Workspace members read reminder templates"
  on public.customer_reminder_templates for select to authenticated
  using (public.wcm_has_workspace_access(workspace_id));

drop policy if exists "Workspace members create reminder templates" on public.customer_reminder_templates;
create policy "Workspace members create reminder templates"
  on public.customer_reminder_templates for insert to authenticated
  with check (public.wcm_has_workspace_access(workspace_id));

drop policy if exists "Workspace members update reminder templates" on public.customer_reminder_templates;
create policy "Workspace members update reminder templates"
  on public.customer_reminder_templates for update to authenticated
  using (public.wcm_has_workspace_access(workspace_id))
  with check (public.wcm_has_workspace_access(workspace_id));

grant select, insert on public.customer_reminder_templates to authenticated;
revoke update, delete on public.customer_reminder_templates from authenticated;
grant update (post_visit_message, inactive_message, updated_at)
  on public.customer_reminder_templates to authenticated;

comment on table public.customer_reminder_templates is
  'Workspace-specific WhatsApp/SMS reminder text templates. Supported placeholders are {{customer_name}}, {{business_name}}, and {{website_url}}.';
