-- Allow workspace owners to delete custom vehicle categories.
-- Built-in categories remain protected at the database layer.

drop policy if exists workspace_vehicle_categories_delete_owner
  on public.workspace_vehicle_categories;

create policy workspace_vehicle_categories_delete_owner
  on public.workspace_vehicle_categories
  for delete
  to authenticated
  using (
    private.has_workspace_role(workspace_id, ARRAY['owner'::text])
    and category_key not in ('car', 'bike', 'other')
  );
